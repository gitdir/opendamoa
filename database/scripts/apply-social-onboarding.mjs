import { readFile } from 'node:fs/promises';
import mysql from 'mysql2/promise';

if (process.env.DB_HOST !== '127.0.0.1' || process.env.DB_PORT !== '3306' || process.env.DB_NAME !== 'opendamoa') {
  throw new Error('로컬 opendamoa 데이터베이스 설정만 허용합니다.');
}

const connection = await mysql.createConnection({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
});

try {
  const [tables] = await connection.query("SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = 'opendamoa' AND TABLE_NAME IN ('users', 'user_social_accounts', 'pending_social_auth')");
  const [columns] = await connection.query("SELECT COLUMN_NAME, IS_NULLABLE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = 'opendamoa' AND TABLE_NAME = 'users' AND COLUMN_NAME IN ('password_hash', 'terms_accepted_at', 'privacy_accepted_at', 'marketing_accepted_at')");
  const tableNames = new Set(tables.map(row => row.TABLE_NAME));
  const columnNames = new Set(columns.map(row => row.COLUMN_NAME));
  const applied = tableNames.has('pending_social_auth') && columns.length === 4 && columns.find(row => row.COLUMN_NAME === 'password_hash')?.IS_NULLABLE === 'YES';
  console.log(JSON.stringify({ target: '127.0.0.1:3306/opendamoa', baseTablesPresent: tableNames.has('users') && tableNames.has('user_social_accounts'), migrationApplied: applied, pendingTablePresent: tableNames.has('pending_social_auth'), userColumns: [...columnNames] }));
  if (process.argv.includes('--apply')) {
    if (applied) throw new Error('009 마이그레이션이 이미 적용되었습니다.');
    if (!tableNames.has('users') || !tableNames.has('user_social_accounts') || tableNames.has('pending_social_auth') || columnNames.size !== 1 || !columnNames.has('password_hash')) throw new Error('예상한 마이그레이션 이전 스키마와 다릅니다.');
    // 기존 사용자 행은 그대로 두고 비밀번호 NULL 허용과 대기 세션 구조만 추가한다.
    const sql = await readFile(new URL('../migrations/009_social_onboarding.sql', import.meta.url), 'utf8');
    const statements = sql.split(';').map(statement => statement.trim()).filter(Boolean);
    if (statements.length !== 2 || !statements[0].startsWith('ALTER TABLE users') || !statements[1].startsWith('CREATE TABLE pending_social_auth')) throw new Error('예상하지 못한 SQL 형식입니다.');
    for (const statement of statements) await connection.query(statement);
    console.log('009 로컬 마이그레이션 적용 완료');
  }
} finally {
  await connection.end();
}
