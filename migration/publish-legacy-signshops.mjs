import mysql from 'mysql2/promise';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

process.loadEnvFile(new URL('../apps/api/.env', import.meta.url));
const mode = process.argv[2] ?? '--plan';
if (!['--plan', '--apply'].includes(mode)) throw new Error('사용법: node migration/publish-legacy-signshops.mjs --plan|--apply');
if (process.env.DB_HOST !== '127.0.0.1' || process.env.DB_PORT !== '3306' || process.env.DB_NAME !== 'opendamoa' || process.env.OLD_DB_NAME === process.env.DB_NAME) {
  throw new Error('로컬 대상 DB 조건이 일치하지 않습니다.');
}

const connect = prefix => mysql.createConnection({
  host: process.env[`${prefix}HOST`], port: Number(process.env[`${prefix}PORT`]),
  user: process.env[`${prefix}USER`], password: process.env[`${prefix}PASSWORD`],
  database: process.env[`${prefix}NAME`], multipleStatements: false,
});
const source = await connect('OLD_DB_').catch(() => { throw new Error('원본 DB 연결 실패'); });
let target;
const backupDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'backups');

function contentHash(rows) {
  // 상태와 자동 수정 시각 외의 업체 정보를 비교해 의도하지 않은 데이터 변경을 감지한다.
  const stable = rows.map(({ approval_status, publication_status, updated_at, ...rest }) => rest);
  return createHash('sha256').update(JSON.stringify(stable)).digest('hex');
}

try {
  await source.query('SET SESSION TRANSACTION READ ONLY');
  await source.query('START TRANSACTION READ ONLY');
  target = await connect('DB_').catch(() => { throw new Error('로컬 DB 연결 실패'); });
  const [boardRows] = await source.query("SELECT bo_list_level, bo_read_level, bo_use_secret FROM gg5_board WHERE bo_table = 'sign'");
  const board = boardRows[0];
  if (boardRows.length !== 1 || Number(board.bo_list_level) !== 1 || Number(board.bo_read_level) !== 1 || Number(board.bo_use_secret) !== 0) {
    throw new Error('원본 게시판의 공개 규칙이 예상과 다릅니다.');
  }
  const [sourceRows] = await source.query('SELECT wr_id, wr_option, wr_is_comment, wr_parent, wr_reply FROM gg5_write_sign ORDER BY wr_id');
  const publicIds = [];
  const sourceExceptions = [];
  for (const row of sourceRows) {
    if (Number(row.wr_is_comment) === 0 && Number(row.wr_parent) === Number(row.wr_id) && !String(row.wr_reply ?? '') && !String(row.wr_option ?? '').split(',').includes('secret')) {
      publicIds.push(String(row.wr_id));
    } else sourceExceptions.push({ id: row.wr_id, reason: '원본 비공개 또는 일반 게시물 아님' });
  }
  const [mappingRows] = await target.query("SELECT m.source_record_id, m.business_idx, b.approval_status, b.publication_status, b.operational_status FROM legacy_sign_mappings m JOIN businesses b ON b.idx = m.business_idx WHERE m.source_table = 'gg5_write_sign' ORDER BY m.source_record_id");
  const mapped = new Map(mappingRows.map(row => [String(row.source_record_id), row]));
  const missingMappings = sourceRows.filter(row => !mapped.has(String(row.wr_id))).map(row => row.wr_id);
  if (missingMappings.length || mappingRows.length !== sourceRows.length) throw new Error('원본과 대상 업체 매핑이 일치하지 않습니다.');
  const targetExceptions = [];
  const candidates = [];
  for (const id of publicIds) {
    const row = mapped.get(id);
    if (row.operational_status !== 'active') targetExceptions.push({ id, reason: '대상 업체 운영 상태가 활성 아님' });
    else if (row.approval_status === 'approved' && row.publication_status === 'published') continue;
    else if (row.approval_status === 'pending' && row.publication_status === 'hidden') candidates.push(id);
    else targetExceptions.push({ id, reason: '대상 업체 상태가 초기 이관 상태와 다름' });
  }
  const summary = { sourceBusinesses: sourceRows.length, sourcePublic: publicIds.length, sourceExceptions, mappedBusinesses: mappingRows.length, alreadyPublished: publicIds.length - candidates.length - targetExceptions.length, toPublish: candidates.length, targetExceptions };
  if (mode === '--plan') {
    console.log(JSON.stringify({ mode: 'plan', ...summary }, null, 2));
  } else if (candidates.length === 0) {
    console.log(JSON.stringify({ mode: 'apply', ...summary, updated: 0, snapshot: null }));
  } else {
    // 원본에서 확인된 공개 ID와 초기 이관 상태를 동시에 조건으로 사용해 수동 변경을 덮어쓰지 않는다.
    await target.beginTransaction();
    try {
      const [locked] = await target.query("SELECT b.* , m.source_record_id FROM businesses b JOIN legacy_sign_mappings m ON m.business_idx = b.idx AND m.source_table = 'gg5_write_sign' ORDER BY b.idx FOR UPDATE");
      const lockedById = new Map(locked.map(row => [String(row.source_record_id), row]));
      if (locked.length !== mappingRows.length) throw new Error('잠긴 업체 매핑 수가 달라졌습니다.');
      for (const id of candidates) {
        const row = lockedById.get(id);
        if (!row || row.approval_status !== 'pending' || row.publication_status !== 'hidden' || row.operational_status !== 'active') throw new Error('대상 상태가 확인 중 변경됐습니다.');
      }
      const beforeHash = contentHash(locked);
      const snapshot = {
        createdAt: new Date().toISOString(), target: '127.0.0.1:3306/opendamoa',
        sourceTable: 'gg5_write_sign', sourceCount: sourceRows.length,
        contentHash: beforeHash,
        affected: candidates.map(id => {
          const row = lockedById.get(id);
          return { sourceId: id, businessIdx: row.idx, approvalStatus: row.approval_status, publicationStatus: row.publication_status, operationalStatus: row.operational_status };
        }),
      };
      await mkdir(backupDirectory, { recursive: true });
      const stamp = new Date().toISOString().replace(/[-:TZ.]/g, '').slice(0, 14);
      const backupPath = path.join(backupDirectory, `legacy_status_before_${stamp}.json`);
      await writeFile(backupPath, JSON.stringify(snapshot, null, 2), { flag: 'wx' });
      const saved = JSON.parse(await readFile(backupPath, 'utf8'));
      if (saved.affected.length !== candidates.length || saved.contentHash !== beforeHash) throw new Error('상태 스냅샷 검증 실패');
      let updated = 0;
      if (candidates.length) {
        const placeholders = candidates.map(() => '?').join(',');
        const [result] = await target.query(
          `UPDATE businesses b JOIN legacy_sign_mappings m ON m.business_idx = b.idx AND m.source_table = 'gg5_write_sign' SET b.approval_status = 'approved', b.publication_status = 'published' WHERE m.source_record_id IN (${placeholders}) AND b.approval_status = 'pending' AND b.publication_status = 'hidden' AND b.operational_status = 'active'`,
          candidates,
        );
        updated = result.affectedRows;
      }
      if (updated !== candidates.length) throw new Error('예상한 업체 수와 갱신 건수가 다릅니다.');
      const [after] = await target.query("SELECT b.*, m.source_record_id FROM businesses b JOIN legacy_sign_mappings m ON m.business_idx = b.idx AND m.source_table = 'gg5_write_sign' ORDER BY b.idx");
      if (contentHash(after) !== beforeHash) throw new Error('업체 내용이 예상과 다르게 변경됐습니다.');
      await target.commit();
      console.log(JSON.stringify({ mode: 'apply', ...summary, updated, snapshot: backupPath }));
    } catch (error) { await target.rollback(); throw error; }
  }
} catch (error) {
  // 연결 오류의 원문에는 접속 정보가 포함될 수 있으므로 공개 출력은 제한한다.
  if (error.code) console.error('상태 갱신 중 DB 오류가 발생했습니다.');
  else console.error(error.message);
  process.exitCode = 1;
} finally {
  await source.query('ROLLBACK').catch(() => {});
  await source.end();
  if (target) await target.end();
}
