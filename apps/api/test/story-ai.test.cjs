const { test } = require('node:test');
const assert = require('node:assert/strict');
const { mkdtemp, readdir, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { DummyDriver, Kysely, MysqlAdapter, MysqlIntrospector, MysqlQueryCompiler } = require('kysely');
const { StoryGemini } = require('../dist/cron/story/story-gemini');
const { chooseTopic, duplicatesDraft, validateDraft, writeDraft } = require('../dist/cron/story/story-content');
const { publishDailyStory, seoulDate, storyIntervalDays, isStoryIntervalElapsed } = require('../dist/cron/story/story-publication');

const time = () => new Date('2026-11-26T15:00:00.000Z');
const paragraph = '손님이 몰리는 시간을 기록하고 매장 입구에서 주문 대기 줄이 통행을 막는지 살펴보세요. 주문과 상품 수령 위치를 나누고 현장 근무자에게 동선을 확인 받은 뒤 바닥 표시를 조정합니다.';
const draft = {
  title:'주문과 수령 동선 나누기', introduction:paragraph,
  sections:['출입구 동선 확인', '수령 위치 안내', '혼잡 시간 점검', '통행 공간 확보'].map(heading => ({
    heading, paragraphs:Array(3).fill(paragraph.padEnd(160, '가')),
  })),
  alt:'주문과 수령 위치가 나뉜 매장 카운터', imagePrompt:'매장 카운터',
};
const candidates = ['주문 대기 동선 설계', '간판 야간 밝기 확인', '재고 표시 기준 정하기'].map(question => ({ question, rationale:'실제 매장에서 확인할 항목' }));

test('첫 글도 주제 승인을 거치며 원고의 편집 기준 위반은 거절한다', async () => {
  const topic = await chooseTopic({ async structured(instructions, input) {
    assert.match(instructions, /실제 위험과 법적으로 중요한 사실/);
    if (!input.matches) return { candidates: [{question:'가맹점 폐업과 붕괴 사례', rationale:'폐업 사례 모음'}, ...candidates] };
    assert.deepEqual(input.matches[0].existing, []);
    return { index:1 };
  } }, '조사 자료', []);
  assert.deepEqual(topic, candidates[0]);
  await assert.rejects(writeDraft({ async structured(instructions, input) {
    assert.match(instructions, /성공을 보장하지 않으며/);
    if (input.topic) {
      assert.match(instructions, /제목과 소제목에도 같은 관점/);
      return draft;
    }
    assert.deepEqual(input.sections, draft.sections);
    assert.match(instructions, /마지막 문단/);
    return { approved:0 };
  } }, topic, '조사 자료'), /story_editorial_policy_rejected/);
});

test('발행 간격 1·2·3일은 서울 자정 기준이며 첫 발행은 바로 가능하다', () => {
  const last = '2026-11-26';
  for (const days of [1, 2, 3]) {
    const boundary = new Date(Date.parse('2026-11-25T15:00:00Z') + days * 86_400_000);
    assert.equal(storyIntervalDays(String(days)), days);
    assert.equal(isStoryIntervalElapsed(seoulDate(new Date(boundary.getTime() - 1)), last, days), false);
    assert.equal(isStoryIntervalElapsed(seoulDate(boundary), last, days), true);
    assert.equal(isStoryIntervalElapsed(last, undefined, days), true);
  }
  for (const value of ['', '0', '-1', '1.5', '1e2', '9007199254740992']) {
    assert.throws(() => storyIntervalDays(value), /STORY_AI_INTERVAL_DAYS_must_be_a_positive_integer/);
  }
});

test('서울 날짜 경계와 한글 본문 길이 및 마크업 검증', () => {
  assert.equal(seoulDate(time()), '2026-11-27');
  assert.equal(seoulDate(new Date(time().getTime()-1)), '2026-11-26');
  assert.equal(validateDraft(draft), draft);
  assert.throws(() => validateDraft({ ...draft, introduction:'  ' }), /invalid_story_draft/);
  assert.throws(() => validateDraft({ ...draft, alt:'<img>' }), /invalid_story_draft/);
});

test('도입과 4~6개 섹션의 문단에 최소 1,500자 기준을 적용한다', () => {
  const sized = length => ({ ...draft, introduction: '가'.repeat(length % 12 + 12),
    sections: draft.sections.map(section => ({ ...section, paragraphs: Array(3).fill('나'.repeat(Math.floor(length / 12) - 1)) })),
  });
  for (const length of [1500, 2201, 3500]) {
    validateDraft(sized(length), (actual, valid) => assert.deepEqual([actual, valid], [length, true]));
  }
  assert.throws(() => validateDraft(sized(1499), (actual, valid) => assert.deepEqual([actual, valid], [1499, false])), /invalid_story_length/);
  assert.throws(() => validateDraft({ ...draft, sections: draft.sections.slice(1) }), /invalid_story_sections/);
  assert.throws(() => validateDraft({ ...draft, sections: [...draft.sections, ...draft.sections] }), /invalid_story_sections/);
  for (const heading of ['결론', '1. 서론', '<script>', draft.sections[1].heading]) {
    assert.throws(() => validateDraft({ ...draft, sections: [{...draft.sections[0], heading}, ...draft.sections.slice(1)] }), /invalid_story_heading/);
  }
  assert.throws(() => validateDraft({ ...draft, sections: [{...draft.sections[0], paragraphs:['문단 하나']}, ...draft.sections.slice(1)] }), /invalid_story_paragraphs/);
});

test('오래된 수동 글도 의미 비교 후보로 사용하고 모두 겹치면 선택하지 않는다', async () => {
  const archive = [{ idx:1,title:'매장 주문 대기 동선 설계법',body:'<p>수령대를 분리해 줄을 정리합니다.</p>' },
    ...Array.from({ length:20 }, (_,i) => ({ idx:100+i,title:'회계 관리',body:'정산과 회계' }))];
  const client = { structured: async (_instructions, input) => {
    if (!input.matches) return { candidates };
    assert.equal(input.matches[0].existing[0].idx,1);
    return { index:-1 };
  } };
  assert.equal(await chooseTopic(client, '모의 조사', archive), null);
  assert.equal(await duplicatesDraft({ structured: async (_instruction, input) => {
    assert.equal(input.existing[0].idx,1);
    return { duplicate:1 };
  } }, draft, archive), true);
});

test('키가 비어 있으면 Gemini 요청을 시작하지 않는다', t => {
  const original = process.env.GEMINI_API_KEY;
  t.after(() => { if (original === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = original; });
  delete process.env.GEMINI_API_KEY;
  assert.throws(() => new StoryGemini().validate(), /missing_gemini_api_key/);
});

test('조사는 실제 웹 검색 결과와 출처를 요구하며 이미지 요청을 한 장으로 제한한다', async t => {
  const requests = [];
  const key = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = 'mock-key';
  t.after(() => {
    if (key === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = key;
  });
  const client = new StoryGemini({ async generateContent(params) {
    requests.push(params);
    if (requests.length === 4) throw { status: 429, message: 'provider private error' };
    if (requests.length === 5) throw { status: 503 };
    const parts = requests.length === 3 ? [{ inlineData:{ data:'YWJj', mimeType:'image/png' } }]
      : [{ text: requests.length === 6 ? '{"index":0}' : '조사 노트' }];
    return { candidates:[{ finishReason:'STOP', content:{parts}, ...(requests.length === 2 ? {
      groundingMetadata:{webSearchQueries:['소상공인'],groundingChunks:[{web:{uri:'https://example.test/report'}}]},
    } : {}) }] };
  } });
  client.validate();
  await assert.rejects(client.research('2026-11-27'), /research_sources_missing/);
  assert.deepEqual((await client.research('2026-11-27')).sources, ['https://example.test/report']);
  assert.deepEqual(requests[1].config.tools,[{googleSearch:{}}]);
  assert.match(requests[1].config.systemInstruction,/건설적인 관점/);
  assert.equal(requests[1].config.httpOptions.retryOptions.attempts,1);
  assert.equal((await client.illustration('상점')).mimeType,'image/png');
  assert.equal(requests[2].config.candidateCount,1);
  assert.equal(requests[2].config.imageConfig.aspectRatio,'16:9');
  await assert.rejects(client.illustration('상점'), { message:'gemini_quota_or_rate_limit' });
  assert.equal(requests.length,4);
  assert.deepEqual(await client.structured('비교',{}, {type:'object'},100), {index:0});
  assert.equal(requests.length,6);
});

test('잠금 충돌, 발행 실패 정리, 재시도 발행, 같은 날짜 호출 생략', async t => {
  const root = await mkdtemp(join(tmpdir(),'story-ai-'));
  const oldRoot = process.env.BOARD_UPLOAD_DIR;
  const oldAuthor = process.env.STORY_AI_AUTHOR_LOGIN_ID;
  const oldInterval = process.env.STORY_AI_INTERVAL_DAYS;
  const oldMaxAttempts = process.env.STORY_AI_MAX_DAILY_ATTEMPTS;
  process.env.BOARD_UPLOAD_DIR = root;
  process.env.STORY_AI_AUTHOR_LOGIN_ID = ' Story_Admin ';
  t.after(async () => {
    if (oldRoot === undefined) delete process.env.BOARD_UPLOAD_DIR; else process.env.BOARD_UPLOAD_DIR = oldRoot;
    if (oldAuthor === undefined) delete process.env.STORY_AI_AUTHOR_LOGIN_ID; else process.env.STORY_AI_AUTHOR_LOGIN_ID = oldAuthor;
    if (oldInterval === undefined) delete process.env.STORY_AI_INTERVAL_DAYS; else process.env.STORY_AI_INTERVAL_DAYS = oldInterval;
    if (oldMaxAttempts === undefined) delete process.env.STORY_AI_MAX_DAILY_ATTEMPTS; else process.env.STORY_AI_MAX_DAILY_ATTEMPTS = oldMaxAttempts;
    await rm(root,{recursive:true,force:true});
  });
  let locked=false, attempts=0, status, pending, failure=true, researchCalls=0, imageCalls=0, commits=0;
  let eligibleAuthor=true;
  let shortDraft=false;
  let lastPublishedDate='2026-11-26';
  let reachedResearch, releaseResearch;
  const entered = new Promise(resolve => { reachedResearch=resolve; });
  const proceed = new Promise(resolve => { releaseResearch=resolve; });
  class Driver extends DummyDriver {
    async acquireConnection() {
      return { executeQuery: async ({sql,parameters}) => {
        if (sql.includes('GET_LOCK')) { if (locked) return { rows:[{acquired:0}] }; locked=true; return { rows:[{acquired:1}] }; }
        if (sql.includes('RELEASE_LOCK')) { locked=false; return {rows:[]}; }
        if (sql.includes('AS attempts')) {
          assert.match(sql, /story_ai_publications[\s\S]+COUNT\(\*\) FROM story_ai_attempts/);
          return {rows:[{attempts}]};
        }
        if (sql.startsWith('SELECT DATE_FORMAT')) {
          assert.match(sql, /story_ai_publications WHERE status_code='published'\s+UNION ALL SELECT MAX\(seoul_date\) FROM story_ai_attempts WHERE status_code='published'/);
          return { rows: lastPublishedDate ? [{date:lastPublishedDate}] : [] };
        }
        if (sql.startsWith('SELECT idx FROM users')) {
          assert.deepEqual(parameters, ['story_admin']);
          assert.match(sql, /login_id=\?\s+AND status_code='active' AND role_code='admin'/);
          return {rows:eligibleAuthor ? [{idx:10}] : []};
        }
        if (sql.startsWith('SELECT b.idx') || sql.startsWith('SELECT idx FROM boards')) return {rows:[{idx:12}]};
        if (sql.startsWith('SELECT idx,title,body')) return {rows:[]};
        if (sql.startsWith('INSERT INTO story_ai_attempts')) { attempts++; assert.equal(parameters[1],attempts); status='running'; }
        if (sql.includes("SET status_code='failed'")) { assert.equal(parameters[2],attempts); status='failed'; }
        if (sql.includes("SET status_code='published'")) {
          assert.equal(parameters[1],attempts);
          pending='published';
          return {rows:[],numAffectedRows:1n};
        }
        if (sql.startsWith('INSERT INTO board_posts')) {
          assert.equal(parameters[1],10);
          return {rows:[],insertId:70n + BigInt(commits)};
        }
        if (sql.startsWith('INSERT INTO board_inline_images')) return {rows:[],insertId:39n};
        if (sql.startsWith('UPDATE board_posts')) {
          assert.match(parameters[0], /\/boards\/inline\/39[^>]*\/>\s*<\/figure><p>[^<]+<\/p><h2>/);
          assert.equal(parameters[0].match(/<h2>/g).length,4);
          assert.equal(parameters[0].match(/<p>/g).length,13);
        }
        if (sql.startsWith('INSERT INTO board_attachments') && failure) throw Error('fixture storage failure');
        return {rows:[]};
      } };
    }
    async commitTransaction() { status=pending; lastPublishedDate=seoulDate(time()); commits++; pending=undefined; }
    async rollbackTransaction() { pending=undefined; }
  }
  const db = new Kysely({ dialect: {
    createDriver:()=>new Driver(), createAdapter:()=>new MysqlAdapter(),
    createQueryCompiler:()=>new MysqlQueryCompiler(), createIntrospector:db=>new MysqlIntrospector(db),
  } });
  t.after(() => db.destroy());
  const image=Buffer.alloc(18);
  image.write('RIFF'); image.writeUInt32LE(10,4); image.write('WEBP',8);
  const client = { validate(){}, async research() { researchCalls++; reachedResearch(); await proceed; return {notes:'조사',sources:['https://example.test'],retrievedAt:time().toISOString()}; },
    async structured(_instructions,input) {
      if (input.matches) return { index:0 };
      if (input.sections) return { approved:1 };
      if (input.topic && shortDraft) return { ...draft, sections: draft.sections.map(section => ({ ...section, paragraphs: ['짧은 문단', '다음 문단'] })) };
      return input.topic ? { ...draft, title: commits ? '혼잡 시간 인력 배치' : draft.title } : { candidates };
    },
    async illustration() { imageCalls++; return { buffer:image, mimeType:'image/webp' }; } };
  delete process.env.STORY_AI_INTERVAL_DAYS;
  delete process.env.STORY_AI_MAX_DAILY_ATTEMPTS;
  status='failed';
  attempts=2;
  assert.equal(await publishDailyStory(db,client,time),'attempt_limit');
  process.env.STORY_AI_MAX_DAILY_ATTEMPTS='10';
  assert.equal(await publishDailyStory(db,client,time),'interval_not_elapsed');
  assert.equal(attempts,2);
  attempts=10;
  assert.equal(await publishDailyStory(db,client,time),'attempt_limit');
  for (const value of ['', '0', '-1', '1.5', 'abc', '256']) {
    process.env.STORY_AI_MAX_DAILY_ATTEMPTS=value;
    await assert.rejects(publishDailyStory(db,client,time), /STORY_AI_MAX_DAILY_ATTEMPTS_must_be_an_integer_from_1_to_255/);
  }
  assert.equal(researchCalls,0);
  assert.equal(imageCalls,0);
  assert.equal(attempts,10);
  delete process.env.STORY_AI_MAX_DAILY_ATTEMPTS;
  status=undefined;
  attempts=0;
  assert.equal(storyIntervalDays(),2);
  const skipMessages = [];
  assert.equal(await publishDailyStory(db,client,time,message => skipMessages.push(message)),'interval_not_elapsed');
  assert.deepEqual(skipMessages, ['발행 간격 미도래 · 마지막 발행일 2026-11-26 · 설정 2일']);
  process.env.STORY_AI_INTERVAL_DAYS='3';
  assert.equal(await publishDailyStory(db,client,time),'interval_not_elapsed');
  process.env.STORY_AI_INTERVAL_DAYS='0';
  await assert.rejects(publishDailyStory(db,client,time), /STORY_AI_INTERVAL_DAYS_must_be_a_positive_integer/);
  assert.equal(researchCalls,0);
  assert.equal(imageCalls,0);
  assert.equal(attempts,0);
  delete process.env.STORY_AI_INTERVAL_DAYS;
  lastPublishedDate=undefined;
  delete process.env.STORY_AI_AUTHOR_LOGIN_ID;
  await assert.rejects(publishDailyStory(db,client,time), /STORY_AI_AUTHOR_LOGIN_ID_missing/);
  for (const value of ['10','admin@example.test','관리자']) {
    process.env.STORY_AI_AUTHOR_LOGIN_ID = value;
    await assert.rejects(publishDailyStory(db,client,time), /STORY_AI_AUTHOR_LOGIN_ID_invalid/);
  }
  process.env.STORY_AI_AUTHOR_LOGIN_ID = ' Story_Admin ';
  eligibleAuthor=false;
  await assert.rejects(publishDailyStory(db,client,time), /STORY_AI_AUTHOR_LOGIN_ID_active_admin_not_found/);
  assert.equal(researchCalls,0);
  assert.equal(attempts,0);
  eligibleAuthor=true;
  const first = publishDailyStory(db,client,time);
  await entered;
  assert.equal(await publishDailyStory(db,client,time),'busy');
  releaseResearch();
  await assert.rejects(first,/fixture storage failure/);
  assert.deepEqual(await readdir(root),[]);
  assert.equal(status,'failed');
  failure=false;
  assert.equal(await publishDailyStory(db,client,time),'published');
  assert.equal(commits,1);
  assert.equal((await readdir(root)).length,2);
  assert.equal(await publishDailyStory(db,client,time),'attempt_limit');
  process.env.STORY_AI_MAX_DAILY_ATTEMPTS='3';
  assert.equal(await publishDailyStory(db,client,time),'published');
  assert.equal(commits,2);
  assert.equal((await readdir(root)).length,4);
  assert.equal(await publishDailyStory(db,client,time),'attempt_limit');
  process.env.STORY_AI_MAX_DAILY_ATTEMPTS='4';
  shortDraft=true;
  const lengthMessages = [];
  await assert.rejects(publishDailyStory(db,client,time,message => lengthMessages.push(message)), /invalid_story_length/);
  assert.ok(lengthMessages.some(message => /검증 실패 · 실제 \d+자, 최소 1,500자/.test(message)));
  assert.equal(commits,2);
  assert.equal(imageCalls,3);
  attempts=0;
  const tomorrow = () => new Date(time().getTime()+86_400_000);
  assert.equal(await publishDailyStory(db,client,tomorrow),'interval_not_elapsed');
  assert.equal(researchCalls,4);
  assert.equal(imageCalls,3);
});
