const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '../apps/api/.env'), quiet: true });
const mysql = require('mysql2/promise');
const { encryptMobilePhone, decryptMobilePhone, getMobilePhoneLast4, normalizeKoreanMobilePhone } = require('../apps/api/dist/toss-pos/mobile-phone.js');

async function main() {
  // 키가 없을 때 DB를 변경하지 않도록 첫 연결 전에 검사한다.
  if (!/^[a-f0-9]{64}$/i.test(process.env.TOSS_POS_PHONE_ENCRYPTION_KEY || '')) throw new Error('암호화 키가 없거나 형식이 잘못됐습니다.');
  const db = await mysql.createConnection({ host:process.env.DB_HOST, port:Number(process.env.DB_PORT), user:process.env.DB_USER, password:process.env.DB_PASSWORD, database:process.env.DB_NAME });
  try {
    const [columns] = await db.query('SHOW COLUMNS FROM toss_pos_leads');
    const names = new Set(columns.map(row => row.Field));
    if (!names.has('mobile_phone_encrypted') || !names.has('mobile_phone_last4')) throw new Error('038 마이그레이션을 먼저 적용해 주세요.');
    const legacy = names.has('mobile_phone');
    let cursor = '0';
    let migrated = 0;
    let verified = 0;
    const failed = [];
    while (true) {
      const [rows] = await db.query(`SELECT idx,${legacy ? 'mobile_phone,' : ''}mobile_phone_encrypted,mobile_phone_last4 FROM toss_pos_leads WHERE idx>? ORDER BY idx LIMIT 200`, [cursor]);
      if (!rows.length) break;
      for (const row of rows) {
        cursor = String(row.idx);
        try {
          const plain = legacy && row.mobile_phone != null ? normalizeKoreanMobilePhone(row.mobile_phone) : null;
          if (legacy && row.mobile_phone != null && !plain) throw new Error('유효하지 않은 기존 번호');
          if (!row.mobile_phone_encrypted) {
            if (!plain) throw new Error('암호문과 원본 모두 없음');
            const payload = encryptMobilePhone(plain);
            const last4 = getMobilePhoneLast4(plain);
            const [result] = await db.query('UPDATE toss_pos_leads SET mobile_phone_encrypted=?,mobile_phone_last4=?,updated_at=updated_at WHERE idx=? AND mobile_phone_encrypted IS NULL AND mobile_phone=?', [payload,last4,row.idx,row.mobile_phone]);
            if (result.affectedRows !== 1) throw new Error('동시 변경 감지');
            row.mobile_phone_encrypted = payload;
            row.mobile_phone_last4 = last4;
            migrated++;
          }
          const decrypted = decryptMobilePhone(row.mobile_phone_encrypted);
          if (getMobilePhoneLast4(decrypted) !== row.mobile_phone_last4 || plain && plain !== decrypted) throw new Error('암호문 검증 실패');
          verified++;
        } catch { failed.push(row.idx); }
      }
    }
    if (failed.length) throw new Error(`검증 실패 ${failed.length}건 (idx: ${failed.slice(0,20).join(',')}) — 이전 평문 열 유지`);
    if (legacy) {
      const [[remaining]] = await db.query('SELECT COUNT(*) AS n FROM toss_pos_leads WHERE mobile_phone_encrypted IS NULL OR mobile_phone_last4 IS NULL OR mobile_phone_last4 NOT REGEXP \'^[0-9]{4}$\'');
      if (Number(remaining.n)) throw new Error(`미이관 ${remaining.n}건 — 이전 평문 열 유지`);
      await db.query('ALTER TABLE toss_pos_leads MODIFY COLUMN mobile_phone_encrypted TEXT NOT NULL COMMENT \'AES-256-GCM 암호화 휴대전화\', MODIFY COLUMN mobile_phone_last4 CHAR(4) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT \'휴대전화 끝 네 자리\', DROP COLUMN mobile_phone');
    }
    console.log(`완료: 이관 ${migrated}건, 검증 ${verified}건, 평문 열 ${legacy ? '제거' : '없음'}`);
  } finally { await db.end(); }
}
main().catch(error => { console.error(error.message); process.exitCode=1; });
