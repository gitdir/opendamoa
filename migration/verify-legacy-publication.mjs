import mysql from 'mysql2/promise';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

process.loadEnvFile(new URL('../apps/api/.env', import.meta.url));
if (process.env.DB_HOST !== '127.0.0.1' || process.env.DB_PORT !== '3306' || process.env.DB_NAME !== 'opendamoa') throw new Error('로컬 대상 DB 조건 불일치');
const backupDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'backups');
const snapshotPath = path.resolve(process.argv[2] ?? '');
if (path.dirname(snapshotPath) !== backupDirectory || !path.basename(snapshotPath).startsWith('legacy_status_before_')) throw new Error('상태 스냅샷 경로가 올바르지 않습니다.');
const snapshot = JSON.parse(await readFile(snapshotPath, 'utf8'));
if (snapshot.target !== '127.0.0.1:3306/opendamoa') throw new Error('상태 스냅샷 대상 불일치');
const db = await mysql.createConnection({ host: process.env.DB_HOST, port: Number(process.env.DB_PORT), user: process.env.DB_USER, password: process.env.DB_PASSWORD, database: process.env.DB_NAME });
try {
  await db.query('SET SESSION TRANSACTION READ ONLY');
  await db.query('START TRANSACTION READ ONLY');
  const [rows] = await db.query("SELECT b.*, m.source_record_id FROM businesses b JOIN legacy_sign_mappings m ON m.business_idx = b.idx AND m.source_table = 'gg5_write_sign' ORDER BY b.idx");
  const hash = createHash('sha256').update(JSON.stringify(rows.map(({ approval_status, publication_status, updated_at, ...rest }) => rest))).digest('hex');
  const [counts] = await db.query("SELECT (SELECT COUNT(*) FROM businesses) AS businesses, (SELECT COUNT(*) FROM legacy_sign_mappings WHERE source_table='gg5_write_sign') AS business_mappings, (SELECT COUNT(*) FROM legacy_sign_mappings WHERE source_table='gg5_write_sign_portfolio') AS portfolio_mappings, (SELECT COUNT(*) FROM business_images) AS business_images, (SELECT COUNT(*) FROM business_portfolio_images) AS portfolio_images, (SELECT COUNT(*) FROM business_portfolios) AS portfolios, (SELECT COUNT(*) FROM business_managers) AS managers, (SELECT COUNT(*) FROM business_applications) AS applications, (SELECT COUNT(*) FROM users) AS users");
  const errors = [];
  if (rows.length !== snapshot.affected.length || rows.length !== 347) errors.push('이관 업체 건수 불일치');
  if (hash !== snapshot.contentHash) errors.push('상태 외 업체 정보 변경');
  if (rows.some(row => row.approval_status !== 'approved' || row.publication_status !== 'published' || row.operational_status !== 'active')) errors.push('공개 상태 불일치');
  if (Number(counts[0].businesses) !== 347 || Number(counts[0].business_mappings) !== 347 || Number(counts[0].portfolio_mappings) !== 1) errors.push('업체·매핑 건수 불일치');
  if (Number(counts[0].business_images) !== 340 || Number(counts[0].portfolio_images) !== 2 || Number(counts[0].portfolios) !== 1) errors.push('사례·이미지 연결 건수 불일치');
  if (Number(counts[0].managers) !== 0 || Number(counts[0].applications) !== 0 || Number(counts[0].users) !== 1) errors.push('사용자·관리자·신청 건수 변경');
  console.log(JSON.stringify({ mappedBusinesses: rows.length, status: 'approved/published/active', contentUnchanged: hash === snapshot.contentHash, relatedCounts: counts[0], errors }));
  if (errors.length) process.exitCode = 1;
} finally {
  await db.query('ROLLBACK');
  await db.end();
}
