import { readFileSync } from 'node:fs';
import mysql from 'mysql2/promise';

const env = Object.fromEntries(readFileSync(new URL('../apps/api/.env', import.meta.url), 'utf8').split(/\r?\n/)
  .filter(line => /^[A-Za-z_][A-Za-z0-9_]*=/.test(line))
  .map(line => { const split = line.indexOf('='); return [line.slice(0, split), line.slice(split + 1).replace(/^['"]|['"]$/g, '')]; }));
if (env.DB_HOST !== '127.0.0.1' || env.DB_PORT !== '3306' || env.DB_NAME !== 'opendamoa') throw new Error('로컬 opendamoa 대상만 조사할 수 있습니다.');
const db = await mysql.createConnection({ host: env.DB_HOST, port: Number(env.DB_PORT), user: env.DB_USER, password: env.DB_PASSWORD, database: env.DB_NAME });
try {
  const queries = {
    accounts: 'SELECT role_code, status_code, COUNT(*) AS count FROM users GROUP BY role_code, status_code',
    managerAccounts: 'SELECT u.role_code, u.status_code, COUNT(DISTINCT u.idx) AS count FROM users u JOIN business_managers bm ON bm.user_idx=u.idx GROUP BY u.role_code,u.status_code',
    socialAccounts: 'SELECT COUNT(DISTINCT user_idx) AS count FROM user_social_accounts',
    existingApplications: 'SELECT status_code, COUNT(*) AS count FROM business_applications GROUP BY status_code',
    memberTypeColumn: "SELECT COUNT(*) AS count FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='users' AND column_name='member_type'",
    migrationTable: "SELECT COUNT(*) AS count FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='partner_applications'",
    missingColumnComments: "SELECT COUNT(*) AS count FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name IN ('users','partner_applications') AND (column_comment IS NULL OR column_comment='')",
    partnerTableComment: "SELECT table_comment AS comment FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='partner_applications'",
  };
  for (const [name, query] of Object.entries(queries)) console.log(name, (await db.query(query))[0]);
} finally { await db.end(); }
