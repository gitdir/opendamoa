import { readFileSync } from 'node:fs';
import mysql from 'mysql2/promise';

const env = Object.fromEntries(readFileSync(new URL('../apps/api/.env', import.meta.url), 'utf8').split(/\r?\n/)
  .filter(line => /^[A-Za-z_][A-Za-z0-9_]*=/.test(line))
  .map(line => { const split = line.indexOf('='); return [line.slice(0, split), line.slice(split + 1).replace(/^['"]|['"]$/g, '')]; }));
if (env.DB_HOST !== '127.0.0.1' || env.DB_PORT !== '3306' || env.DB_NAME !== 'opendamoa') throw new Error('로컬 opendamoa 데이터베이스에만 적용할 수 있습니다.');
const db = await mysql.createConnection({ host: env.DB_HOST, port: 3306, user: env.DB_USER, password: env.DB_PASSWORD, database: env.DB_NAME });
try {
  const [existing] = await db.query("SELECT COUNT(*) AS count FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='signup_email_verifications'");
  if (existing[0].count) { console.log('011: already applied'); process.exitCode = 0; }
  else {
    const sql = readFileSync(new URL('../database/migrations/011_signup_email_verifications.sql', import.meta.url), 'utf8');
    if (!/^CREATE TABLE signup_email_verifications\s*\(/.test(sql.trim()) || /\b(DROP|TRUNCATE|DELETE|UPDATE|ALTER)\b/i.test(sql)) throw new Error('예상한 비파괴적 CREATE TABLE 마이그레이션이 아닙니다.');
    await db.query(sql);
    const [verified] = await db.query("SELECT COUNT(*) AS count FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='signup_email_verifications'");
    if (verified[0].count !== 1) throw new Error('마이그레이션 검증 실패');
    console.log('011: applied and verified on local opendamoa');
  }
  const [columns] = await db.query("SELECT COUNT(*) AS count, SUM(column_comment='') AS missing_comments FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='signup_email_verifications'");
  const [indexes] = await db.query("SELECT COUNT(DISTINCT index_name) AS count FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name='signup_email_verifications'");
  if (columns[0].count !== 14 || Number(columns[0].missing_comments) !== 0 || indexes[0].count < 4) throw new Error('인증 테이블 열·주석·인덱스 검증 실패');
  console.log(`011: ${columns[0].count} columns, ${indexes[0].count} indexes, Korean comments present`);
} finally { await db.end(); }
