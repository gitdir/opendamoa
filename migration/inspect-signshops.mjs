import mysql from 'mysql2/promise';

// 원본 조사 전용 설정을 API의 로컬 비밀 환경 파일에서 읽고 DB_* 대상 설정과 분리한다.
process.loadEnvFile(new URL('../apps/api/.env', import.meta.url));

const required = ['OLD_DB_HOST', 'OLD_DB_PORT', 'OLD_DB_USER', 'OLD_DB_PASSWORD', 'OLD_DB_NAME'];
if (required.some(key => !process.env[key])) throw new Error('레거시 DB 접속 설정이 필요합니다.');
if (process.env.OLD_DB_NAME === process.env.DB_NAME) throw new Error('원본과 로컬 대상 데이터베이스가 같을 수 없습니다.');

const tables = ['gg5_write_sign', 'gg5_write_sign_portfolio'];
let connection;
try {
  connection = await mysql.createConnection({
    host: process.env.OLD_DB_HOST,
    port: Number(process.env.OLD_DB_PORT),
    user: process.env.OLD_DB_USER,
    password: process.env.OLD_DB_PASSWORD,
    database: process.env.OLD_DB_NAME,
    multipleStatements: false,
  });
} catch {
  throw new Error('레거시 DB 연결에 실패했습니다. 네트워크와 읽기 권한을 확인하세요.');
}

try {
  await connection.query('SET SESSION TRANSACTION READ ONLY');
  await connection.query('START TRANSACTION READ ONLY');
  for (const table of tables) {
    const [columns] = await connection.execute(
      'SELECT COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE, COLUMN_KEY FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? ORDER BY ORDINAL_POSITION',
      [process.env.OLD_DB_NAME, table],
    );
    if (!columns.length) throw new Error(`필수 원본 테이블이 없습니다: ${table}`);
    const [indexes] = await connection.execute(
      'SELECT INDEX_NAME, COLUMN_NAME, SEQ_IN_INDEX, NON_UNIQUE FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? ORDER BY INDEX_NAME, SEQ_IN_INDEX',
      [process.env.OLD_DB_NAME, table],
    );
    const [count] = await connection.query(`SELECT COUNT(*) AS row_count FROM \`${table}\``);
    process.stdout.write(`${JSON.stringify({ table, rowCount: Number(count[0].row_count), columns, indexes })}\n`);
  }
} finally {
  await connection.query('ROLLBACK');
  await connection.end();
}
