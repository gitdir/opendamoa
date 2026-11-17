const path = require('node:path');
require('dotenv').config({ path:path.resolve(__dirname,'../apps/api/.env'), quiet:true });
const mysql = require('mysql2/promise');
const { generatePublicCode } = require('../apps/api/dist/public-code/public-code');

async function main() {
  const db = await mysql.createConnection({ host:process.env.DB_HOST, port:Number(process.env.DB_PORT), user:process.env.DB_USER, password:process.env.DB_PASSWORD, database:process.env.DB_NAME });
  try {
    const [rows] = await db.execute('SELECT idx FROM business_portfolios WHERE public_code IS NULL ORDER BY idx');
    let updated = 0;
    for (const row of rows) {
      let saved = false;
      for (let attempt = 0; attempt < 10 && !saved; attempt++) {
        try {
          const [result] = await db.execute('UPDATE business_portfolios SET public_code=? WHERE idx=? AND public_code IS NULL', [generatePublicCode(),row.idx]);
          saved = result.affectedRows === 1;
        } catch (error) {
          if (error.code !== 'ER_DUP_ENTRY' || !String(error.sqlMessage).includes('uq_business_portfolios_public_code')) throw error;
        }
      }
      if (!saved) throw new Error(`Portfolio public code backfill failed for idx ${row.idx}`);
      updated++;
    }
    const [[remaining]] = await db.execute('SELECT COUNT(*) AS total FROM business_portfolios WHERE public_code IS NULL');
    console.log(JSON.stringify({ updated, remaining:remaining.total }));
  } finally { await db.end(); }
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
