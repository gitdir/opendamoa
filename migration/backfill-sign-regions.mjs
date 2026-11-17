import mysql from 'mysql2/promise';
import { readFile, writeFile } from 'node:fs/promises';

const migrationPath = new URL('../database/migrations/028_backfill_legacy_sign_service_regions.sql', import.meta.url);
const mode = process.argv[2] ?? '--plan';
if (!['--plan', '--write-sql', '--apply'].includes(mode)) throw new Error('사용법: --plan | --write-sql | --apply');

process.loadEnvFile(new URL('../apps/api/.env', import.meta.url));
if (process.env.DB_HOST !== '127.0.0.1' || process.env.DB_PORT !== '3306' || process.env.DB_NAME !== 'opendamoa' || process.env.OLD_DB_NAME === process.env.DB_NAME) {
  throw new Error('로컬 OpenDamoa 대상 DB 설정을 확인하세요.');
}

const connect = prefix => mysql.createConnection({
  host: process.env[`${prefix}HOST`], port: Number(process.env[`${prefix}PORT`]),
  user: process.env[`${prefix}USER`], password: process.env[`${prefix}PASSWORD`],
  database: process.env[`${prefix}NAME`], multipleStatements: false,
});

const source = await connect('OLD_DB_');
const target = await connect('DB_');
try {
  await source.query('SET SESSION TRANSACTION READ ONLY');
  await source.query('START TRANSACTION READ ONLY');
  const [sourceRows] = await source.query('SELECT wr_id, wr_6 FROM gg5_write_sign');
  const [targetRows] = await target.query("SELECT m.source_record_id, m.business_idx, b.service_regions FROM legacy_sign_mappings m JOIN businesses b ON b.idx = m.business_idx WHERE m.source_table = 'gg5_write_sign'");
  const byId = new Map(targetRows.map(row => [String(row.source_record_id), row]));
  const sourceById = new Map(sourceRows.map(row => [String(row.wr_id), row]));
  const entries = sourceRows.map(row => ({ id: String(row.wr_id), regions: String(row.wr_6 ?? '').split(',').map(region => region.trim()).filter(Boolean) })).filter(row => row.regions.length);
  const unmatched = entries.filter(row => !byId.has(row.id));
  const orphanMappings = targetRows.filter(row => !sourceById.has(String(row.source_record_id)));
  const alreadyApplied = entries.filter(row => JSON.stringify(byId.get(row.id)?.service_regions) === JSON.stringify(row.regions));
  const conflicts = entries.filter(row => { const value = byId.get(row.id)?.service_regions; return value != null && (!Array.isArray(value) || value.length > 0) && JSON.stringify(value) !== JSON.stringify(row.regions); });
  const plan = { sourceCount: sourceRows.length, sourceNonempty: entries.length, mappedCount: targetRows.length,
    unmatchedCount: unmatched.length, orphanMappingCount: orphanMappings.length, conflictCount: conflicts.length, alreadyAppliedCount: alreadyApplied.length,
    pendingCount: entries.length - unmatched.length - conflicts.length - alreadyApplied.length,
    examples: entries.slice(0, 5).map(row => ({ legacyId: row.id, source: sourceById.get(row.id).wr_6, before: byId.get(row.id)?.service_regions ?? null, after: row.regions })) };
  if (mode === '--plan') { console.log(JSON.stringify(plan, null, 2)); }
  else {
    if (unmatched.length || orphanMappings.length) throw new Error('원본 ID와 대상 매핑이 일치하지 않아 중단합니다.');
    // 모든 원본 ID를 SQL에 기록하되 대상 JSON이 비어 있을 때만 채워 재실행과 수동 수정 보존을 보장한다.
    const groups = new Map();
    for (const entry of entries) {
      const key = JSON.stringify(entry.regions);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(entry.id);
    }
    const statements = [...groups].sort(([a], [b]) => a.localeCompare(b, 'ko')).map(([key, ids]) => {
      const regions = JSON.parse(key);
      return `UPDATE businesses b\nJOIN legacy_sign_mappings m ON m.business_idx = b.idx AND m.source_table = 'gg5_write_sign'\nSET b.service_regions = JSON_ARRAY(${regions.map(region => target.escape(region)).join(', ')})\nWHERE m.source_record_id IN (${ids.map(id => target.escape(id)).join(', ')})\n  AND (b.service_regions IS NULL OR JSON_LENGTH(b.service_regions) = 0)`;
    });
    const migrationSql = `-- gg5_write_sign.wr_6 원본 ID 스냅샷. 기존 비어 있지 않은 시공 가능 지역은 보존한다.\n-- 원본 DB는 읽기 전용이며 대상은 로컬 opendamoa만 허용한다.\nSTART TRANSACTION;\n${statements.map(statement => `${statement};`).join('\n\n')}\nCOMMIT;\n`;
    if (mode === '--write-sql') {
      await writeFile(migrationPath, migrationSql, { flag: 'wx' });
      console.log(JSON.stringify({ ...plan, sqlFile: 'database/migrations/028_backfill_legacy_sign_service_regions.sql', statements: statements.length }, null, 2));
    } else {
      if (await readFile(migrationPath, 'utf8') !== migrationSql) throw new Error('SQL 파일과 현재 원본 값이 다릅니다. 실행을 중단합니다.');
      await target.beginTransaction();
      try {
        let changed = 0;
        for (const statement of statements) {
          const [result] = await target.query(statement);
          changed += result.changedRows;
        }
        const [afterRows] = await target.query("SELECT m.source_record_id, b.service_regions FROM legacy_sign_mappings m JOIN businesses b ON b.idx = m.business_idx WHERE m.source_table = 'gg5_write_sign'");
        const afterById = new Map(afterRows.map(row => [String(row.source_record_id), row.service_regions]));
        for (const entry of entries) {
          if (conflicts.some(row => row.id === entry.id)) continue;
          if (JSON.stringify(afterById.get(entry.id)) !== JSON.stringify(entry.regions)) throw new Error(`업데이트 검증 실패: 원본 ID ${entry.id}`);
        }
        await target.commit();
        console.log(JSON.stringify({ ...plan, changed, verified: entries.length - conflicts.length, samples: plan.examples.map(item => ({ ...item, saved: afterById.get(item.legacyId) })) }, null, 2));
      } catch (error) { await target.rollback(); throw error; }
    }
  }
} finally { await source.rollback(); await source.end(); await target.end(); }
