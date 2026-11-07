import mysql from 'mysql2/promise';
import { createWithPublicCode, generatePublicCode } from '../src/public-code/public-code.ts';

if (process.env.DB_HOST !== '127.0.0.1' || process.env.DB_PORT !== '3306' || process.env.DB_NAME !== 'opendamoa') {
  throw new Error('Local OpenDamoa database target required');
}

const connection = await mysql.createConnection({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
});

try {
  // 기존 행을 새 공개 코드로 채운 뒤에만 NOT NULL 마이그레이션을 적용한다.
  for (const [table, column, indexName] of [
    ['users', 'user_code', 'uq_users_user_code'],
    ['businesses', 'business_code', 'uq_businesses_business_code'],
  ]) {
    const [rows] = await connection.query(`SELECT idx${table === 'businesses' ? ', public_code' : ''} FROM ${table} WHERE ${column} IS NULL ORDER BY idx`);
    for (const row of rows) {
      // 형식이 맞는 기존 업체 공개 코드는 유지해 이전 공유 주소를 보존한다.
      let useLegacyCode = table === 'businesses' && /^[A-Za-z0-9]{12}$/.test(row.public_code ?? '');
      await createWithPublicCode(indexName, async code => {
        const [result] = await connection.execute(`UPDATE ${table} SET ${column} = ? WHERE idx = ? AND ${column} IS NULL`, [code, row.idx]);
        if (result.affectedRows !== 1) throw new Error('Public code backfill conflict');
      }, () => {
        if (useLegacyCode) { useLegacyCode = false; return row.public_code; }
        return generatePublicCode();
      });
    }
    process.stdout.write(`${table} backfilled: ${rows.length}\n`);
  }
} finally {
  await connection.end();
}
