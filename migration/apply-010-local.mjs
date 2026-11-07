import { readFileSync } from 'node:fs';
import mysql from 'mysql2/promise';

const env = Object.fromEntries(readFileSync(new URL('../apps/api/.env', import.meta.url), 'utf8').split(/\r?\n/)
  .filter(line => /^[A-Za-z_][A-Za-z0-9_]*=/.test(line))
  .map(line => { const i = line.indexOf('='); return [line.slice(0, i), line.slice(i + 1).replace(/^['"]|['"]$/g, '')]; }));
if (env.DB_HOST !== '127.0.0.1' || env.DB_PORT !== '3306' || env.DB_NAME !== 'opendamoa') throw new Error('로컬 opendamoa가 아니므로 중단합니다.');
const db = await mysql.createConnection({ host: env.DB_HOST, port: Number(env.DB_PORT), user: env.DB_USER, password: env.DB_PASSWORD, database: env.DB_NAME });
try {
  const [columns] = await db.query("SELECT COUNT(*) AS n FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='users' AND column_name='member_type'");
  const [tables] = await db.query("SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='partner_applications'");
  if (columns[0].n || tables[0].n) throw new Error('010 변경이 일부 또는 전부 존재합니다. 수동 확인이 필요합니다.');
  const [members] = await db.query("SELECT COUNT(*) AS n FROM users WHERE role_code <> 'admin'");
  if (members[0].n) throw new Error('기존 회원 유형 검토가 필요하므로 자동 적용을 중단합니다.');
  const sql = readFileSync(new URL('../database/migrations/010_member_types_and_partner_applications.sql', import.meta.url), 'utf8');
  for (const statement of sql.replace(/^--.*$/gm, '').split(';').map(part => part.trim()).filter(Boolean)) await db.query(statement);
  console.log('010 마이그레이션을 로컬 opendamoa에 적용했습니다.');
} finally { await db.end(); }
