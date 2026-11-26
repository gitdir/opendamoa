import { sql, type Kysely } from 'kysely';
import { mkdir, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { normalizeLoginId } from '../../admin/auth/login-id';
import { boardUploadRoot, storeBoardImage, verifiedUpload } from '../../boards/board.service';
import { sanitizeStoryHtml } from '../../boards/story-html';
import { archiveVersion, chooseTopic, duplicatesDraft, writeDraft, type ArchiveStory, type Draft } from './story-content';
import { StoryError, StoryGemini, storyImageExtensions, type StoryImage } from './story-gemini';

type Db = Kysely<Record<string, never>>;
const seoul = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' });
export const seoulDate = (now = new Date()) => seoul.format(now);
export function storyIntervalDays(value = process.env.STORY_AI_INTERVAL_DAYS) {
  if (value === undefined) return 2;
  const days = Number(value.trim());
  if (!/^\d+$/.test(value.trim()) || !Number.isSafeInteger(days) || days < 1) {
    throw new StoryError('STORY_AI_INTERVAL_DAYS_must_be_a_positive_integer');
  }
  return days;
}

export function isStoryIntervalElapsed(date: string, lastPublishedDate: string | undefined, days: number) {
  // 서울 날짜를 UTC 자정에 대응시켜 실제 발행 시각과 무관하게 달력 날짜 차이만 비교한다.
  return !lastPublishedDate || (Date.parse(date) - Date.parse(lastPublishedDate)) / 86_400_000 >= days;
}
const archiveQuery = (board: number) => sql<ArchiveStory>`SELECT idx,title,body FROM board_posts WHERE board_idx=${board} ORDER BY idx`;
const escape = (value: string) => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export async function publishDailyStory(db: Db, client = new StoryGemini(), now = () => new Date(), report?: (message: string) => void) {
  return db.connection().execute(async connection => {
    const lock = sql`CONCAT('od-story-ai:', LEFT(SHA2(DATABASE(), 256),32))`;
    const acquired = (await sql<{ acquired: number | null }>`SELECT GET_LOCK(${lock},0) AS acquired`.execute(connection)).rows[0]?.acquired;
    if (acquired === 0) {
      report?.('다른 스토리 발행 작업이 실행 중이어서 건너뜁니다.');
      if (!report) console.log(JSON.stringify({ date: seoulDate(now()), status: 'busy' }));
      return 'busy';
    }
    if (acquired !== 1) throw new StoryError('story_lock_unavailable');
    try { return await runLocked(connection, client, now, report); }
    finally { await sql`SELECT RELEASE_LOCK(${lock})`.execute(connection); }
  });
}

async function runLocked(db: Db, client: StoryGemini, now: () => Date, report?: (message: string) => void) {
  const started = now();
  const date = seoulDate(started);
  const log = (status: string, details: Record<string, unknown> = {}) => {
    if (!report) {
      console.log(JSON.stringify({ date, status, ...details }));
      return;
    }
    const messages: Record<string, string> = {
      already_published: '오늘 이미 발행되어 건너뜁니다.',
      attempt_limit: '오늘 실행 시도 한도에 도달해 건너뜁니다.',
      interval_not_elapsed: `발행 간격 미도래 · 마지막 발행일 ${details.lastPublishedDate} · 설정 ${details.intervalDays}일`,
      interval_elapsed: `발행 간격 충족 · 마지막 발행일 ${details.lastPublishedDate ?? '없음'} · 설정 ${details.intervalDays}일`,
      started: `오늘의 ${details.attempt}번째 생성 시도를 시작합니다.`,
      research_succeeded: `Gemini 자료 조사 완료 · 출처 ${details.sourceCount}개, 검색 질의 ${details.searchQueryCount ?? '집계 없음'}`,
      no_distinct_topic: '기존 글과 충분히 다른 주제가 없어 발행을 건너뜁니다.',
      topic_selected: `선정 주제 · ${details.topic}`,
      writing_succeeded: 'Gemini 본문 생성과 검증 완료',
      illustration_succeeded: 'Gemini 삽화 생성과 검증 완료',
      duplicate_check_passed: '발행 직전 중복 검사 통과',
      published: `게시글 ${details.idx}번 발행 완료 · ${details.title}`,
      failed: `단계 실패 · ${details.stage} · 오류 코드 ${details.reason}`,
    };
    report(messages[status]);
  };
  let stage = 'configuration';
  let attemptStarted = false;
  try {
    const rawLimit = process.env.STORY_AI_MAX_DAILY_ATTEMPTS?.trim() ?? '2';
    const maxAttempts = Number(rawLimit);
    // 기존 시도 횟수 열은 TINYINT UNSIGNED이므로 저장 가능한 범위만 허용한다.
    if (!/^\d+$/.test(rawLimit) || !Number.isSafeInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > 255) {
      throw new StoryError('STORY_AI_MAX_DAILY_ATTEMPTS_must_be_an_integer_from_1_to_255');
    }
    const state = (await sql<{ status: string; attempts: number }>`SELECT status_code AS status, attempts FROM story_ai_publications WHERE seoul_date=${date}`.execute(db)).rows[0];
    if (state?.status === 'published' || (state?.attempts ?? 0) >= maxAttempts) {
      const status = state?.status === 'published' ? 'already_published' : 'attempt_limit';
      log(status);
      return status;
    }
    const intervalDays = storyIntervalDays();
    const lastPublishedDate = (await sql<{ date: string }>`SELECT DATE_FORMAT(seoul_date,'%Y-%m-%d') AS date
      FROM story_ai_publications WHERE status_code='published' ORDER BY seoul_date DESC LIMIT 1`.execute(db)).rows[0]?.date;
    if (!isStoryIntervalElapsed(date, lastPublishedDate, intervalDays)) {
      log('interval_not_elapsed', { lastPublishedDate, intervalDays });
      return 'interval_not_elapsed';
    }
    log('interval_elapsed', { lastPublishedDate, intervalDays });
    const configuredLoginId = process.env.STORY_AI_AUTHOR_LOGIN_ID;
    if (!configuredLoginId?.trim()) throw new StoryError('STORY_AI_AUTHOR_LOGIN_ID_missing');
    const loginId = normalizeLoginId(configuredLoginId);
    if (!loginId) throw new StoryError('STORY_AI_AUTHOR_LOGIN_ID_invalid');
    // 로그인과 동일한 아이디 규칙을 적용하고, 저장에는 활성 관리자 계정의 내부 키만 사용한다.
    const account = (await sql<{ idx: number }>`SELECT idx FROM users WHERE login_id=${loginId}
      AND status_code='active' AND role_code='admin' LIMIT 1`.execute(db)).rows[0];
    if (!account) throw new StoryError('STORY_AI_AUTHOR_LOGIN_ID_active_admin_not_found');
    const author = account.idx;
    const target = (await sql<{ idx: number }>`SELECT b.idx FROM boards b
      WHERE b.code='story' AND b.status_code='active' AND b.read_permission='public'
      AND b.write_permission='admin'`.execute(db)).rows[0];
    if (!target) throw new StoryError('story_board_unavailable');
    client.validate();
    const root = boardUploadRoot();
    await mkdir(root, { recursive: true });
    await sql`INSERT INTO story_ai_publications (seoul_date,status_code,attempts,started_at,stage)
      VALUES (${date},'running',1,UTC_TIMESTAMP(3),'research')
      ON DUPLICATE KEY UPDATE status_code='running',attempts=attempts+1,started_at=UTC_TIMESTAMP(3),ended_at=NULL,stage='research',topic=NULL,research=NULL,error_code=NULL`.execute(db);
    attemptStarted = true;
    log('started', { attempt: (state?.attempts ?? 0) + 1 });
    const progress = async (next: string) => {
      stage = next;
      await sql`UPDATE story_ai_publications SET stage=${stage} WHERE seoul_date=${date}`.execute(db);
    };
    stage = 'research';
    const research = await client.research(date);
    log('research_succeeded', { sourceCount: research.sources.length, searchQueryCount: research.searchQueryCount });
    await progress('topic_selection');
    const archive = (await archiveQuery(target.idx).execute(db)).rows;
    const topic = await chooseTopic(client, research.notes, archive);
    if (!topic) {
      await sql`UPDATE story_ai_publications SET status_code='skipped',ended_at=UTC_TIMESTAMP(3),error_code='no_distinct_topic',
        research=${JSON.stringify({ sources: research.sources, retrievedAt: research.retrievedAt })} WHERE seoul_date=${date}`.execute(db);
      log('no_distinct_topic');
      return 'no_distinct_topic';
    }
    await sql`UPDATE story_ai_publications SET topic=${topic.question},research=${JSON.stringify({
      sources: research.sources, retrievedAt: research.retrievedAt, rationale: topic.rationale,
    })} WHERE seoul_date=${date}`.execute(db);
    log('topic_selected', { topic: topic.question });
    await progress('writing');
    const draft = await writeDraft(client, topic, research.notes);
    log('writing_succeeded');
    await progress('illustration');
    const image = await client.illustration(draft.imagePrompt);
    verifiedUpload({ buffer: image.buffer, size: image.buffer.length, mimetype: image.mimeType, originalname: `story.${storyImageExtensions[image.mimeType]}` });
    log('illustration_succeeded');
    await progress('duplicate_recheck');
    const current = (await archiveQuery(target.idx).execute(db)).rows;
    if (await duplicatesDraft(client, draft, current)) throw new StoryError('duplicate_story_draft');
    log('duplicate_check_passed');
    await progress('publication');
    const idx = await saveStory(db, { board: target.idx, author, draft, image, root, version: archiveVersion(current), date, now });
    log('published', { idx, title: draft.title });
    return 'published';
  } catch (error) {
    const reason = error instanceof StoryError ? error.message : 'story_storage_or_database_error';
    log('failed', { stage, reason });
    if (attemptStarted) await sql`UPDATE story_ai_publications SET status_code='failed',ended_at=UTC_TIMESTAMP(3),error_code=${reason}
      WHERE seoul_date=${date} AND status_code='running'`.execute(db);
    throw error;
  }
}

export async function saveStory(db: Db, input: {
  board: number; author: number; draft: Draft; image: StoryImage; root: string; version: string; date: string; now: () => Date;
}) {
  const { board, author, draft, image, root, version, date, now } = input;
  const extension = storyImageExtensions[image.mimeType];
  const filename = `story.${extension}`;
  const files: string[] = [];
  let readyToCommit = false;
  try {
    // 대표 이미지와 본문 첨부는 개별 삭제 수명 주기를 사용한다.
    for (let copy = 0; copy < 2; copy++) files.push(await storeBoardImage(root, image.buffer, extension));
    return await db.transaction().execute(async trx => {
      const active = (await sql<{ idx: number }>`SELECT idx FROM boards WHERE idx=${board} AND code='story'
        AND status_code='active' AND read_permission='public' AND write_permission='admin' FOR UPDATE`.execute(trx)).rows[0];
      if (!active || seoulDate(now()) !== date) throw new StoryError('story_target_changed');
      // 수동 발행이나 수정이 의미 비교 이후 들어왔으면 외부 호출 없이 이번 발행을 중단한다.
      const latest = (await sql<ArchiveStory>`${archiveQuery(board)} FOR UPDATE`.execute(trx)).rows;
      if (archiveVersion(latest) !== version) throw new StoryError('story_archive_changed');
      const claim = await sql`UPDATE story_ai_publications SET status_code='published',stage='publication',ended_at=UTC_TIMESTAMP(3)
        WHERE seoul_date=${date} AND status_code='running'`.execute(trx);
      if (claim.numAffectedRows !== 1n) throw new StoryError('story_daily_claim_lost');
      const post = await sql`INSERT INTO board_posts (board_idx,author_user_idx,title,body,body_format,status_code,is_notice)
        VALUES (${board},${author},${draft.title},'','html','published',0)`.execute(trx);
      const idx = Number(post.insertId);
      const inline = await sql`INSERT INTO board_inline_images (board_idx,author_user_idx,post_idx,stored_name,original_name,mime_type,file_size)
        VALUES (${board},${author},${idx},${files[1]},${filename},${image.mimeType},${image.buffer.length})`.execute(trx);
      const html = sanitizeStoryHtml(`<figure><img src="/boards/inline/${inline.insertId}" alt="${escape(draft.alt)}" /></figure>`
        + `<p>${escape(draft.introduction)}</p>`
        + draft.sections.map(section => `<h2>${escape(section.heading)}</h2>`
          + section.paragraphs.map(part => `<p>${escape(part)}</p>`).join('')).join('')).html;
      if (!html.includes(`/boards/inline/${inline.insertId}`)) throw new StoryError('story_html_validation_failed');
      await sql`UPDATE board_posts SET body=${html} WHERE idx=${idx}`.execute(trx);
      await sql`INSERT INTO board_attachments (post_idx,stored_name,original_name,mime_type,file_size,is_thumbnail)
        VALUES (${idx},${files[0]},${filename},${image.mimeType},${image.buffer.length},1)`.execute(trx);
      await sql`UPDATE story_ai_publications SET post_idx=${idx} WHERE seoul_date=${date}`.execute(trx);
      readyToCommit = true;
      return idx;
    });
  } catch (error) {
    // 커밋 응답이 끊긴 경우 게시된 글의 이미지를 지우지 않도록 파일을 보존한다.
    if (!readyToCommit) await Promise.allSettled(files.map(name => unlink(join(root, name))));
    throw error;
  }
}
