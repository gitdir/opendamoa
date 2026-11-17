const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '../apps/api/.env'), quiet: true });
const mysql = require('mysql2/promise');
const { decryptMobilePhone, getMobilePhoneLast4 } = require('../apps/api/dist/toss-pos/mobile-phone.js');

const day = value => Date.parse(new Date(Date.parse(`${value.replace(' ', 'T')}Z`) + 9 * 3600000).toISOString().slice(0, 10));

async function main() {
  if (!/^[a-f0-9]{64}$/i.test(process.env.TOSS_POS_PHONE_ENCRYPTION_KEY || '')) throw new Error('휴대전화 암호화 키를 확인해 주세요.');
  const apply = process.argv.includes('--apply');
  const db = await mysql.createConnection({ host: process.env.DB_HOST, port: Number(process.env.DB_PORT), user: process.env.DB_USER, password: process.env.DB_PASSWORD, database: process.env.DB_NAME });
  try {
    const [columns] = await db.query("SHOW COLUMNS FROM toss_pos_leads LIKE 'duplicate_phone_days_ago'");
    if (!columns.length) throw new Error('051 마이그레이션을 먼저 적용해 주세요.');
    const [rows] = await db.query("SELECT idx,mobile_phone_encrypted AS encrypted,mobile_phone_last4 AS last4,DATE_FORMAT(created_at,'%Y-%m-%d %H:%i:%s.%f') AS createdAt,duplicate_phone_days_ago AS days FROM toss_pos_leads ORDER BY created_at,idx");
    const previous = new Map();
    const changes = [], failed = [];
    for (const row of rows) {
      try {
        const phone = decryptMobilePhone(row.encrypted);
        if (getMobilePhoneLast4(phone) !== row.last4) throw new Error('끝 네 자리 불일치');
        const prior = previous.get(phone);
        const days = prior ? Math.max(0, Math.round((day(row.createdAt) - day(prior)) / 86400000)) : null;
        if (days !== row.days) changes.push({ idx: row.idx, before: row.days, days });
        previous.set(phone, row.createdAt);
      } catch { failed.push(row.idx); }
    }
    console.log(`검사 ${rows.length}건 · 변경 대상 ${changes.length}건 · 검증 실패 ${failed.length}건${apply ? ' · 적용 모드' : ' · 미적용'}`);
    if (failed.length) throw new Error(`암호문 검증 실패 idx: ${failed.slice(0, 20).join(',')}`);
    if (!apply) return;
    await db.beginTransaction();
    try {
      for (const item of changes) {
        const [result] = await db.query('UPDATE toss_pos_leads SET duplicate_phone_days_ago=?,updated_at=updated_at WHERE idx=? AND duplicate_phone_days_ago <=> ?', [item.days, item.idx, item.before]);
        if (result.affectedRows !== 1) throw new Error(`동시 변경 감지 idx: ${item.idx}`);
      }
      await db.commit();
    } catch (error) { await db.rollback(); throw error; }
    console.log(`완료: ${changes.length}건 반영`);
  } finally { await db.end(); }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
