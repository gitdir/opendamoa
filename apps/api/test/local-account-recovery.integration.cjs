// 명시적으로 실행할 때만 로컬 DB에 임시 계정을 만들고 마지막에 제거한다.
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const path = require('node:path');
const mysql = require('mysql2');
const { Kysely, MysqlDialect } = require('kysely');
const dotenv = require('dotenv');
const { RecoveryRepository } = require('../dist/account/recovery.repository.js');
const { RecoveryService } = require('../dist/account/recovery.service.js');
const { hashPassword, verifyPassword } = require('../dist/admin/auth/password.js');

dotenv.config({ path: path.join(__dirname, '../.env'), quiet: true });
if (!['127.0.0.1', 'localhost'].includes(process.env.DB_HOST) || process.env.DB_NAME !== 'opendamoa' || Number(process.env.DB_PORT) !== 3306) throw new Error('로컬 DB 전용 테스트');

const pool = mysql.createPool({ host:process.env.DB_HOST, port:Number(process.env.DB_PORT), user:process.env.DB_USER, password:process.env.DB_PASSWORD, database:process.env.DB_NAME });
const db = new Kysely({ dialect:new MysqlDialect({ pool }) });
const suffix = randomBytes(5).toString('hex');
const loginId = `recoverytest${suffix}`;
const displayName = `복구검증${suffix}`;
const email = process.env.SMTP_FROM_EMAIL;
let userIdx = null;

async function api(path, body) {
  const response = await fetch(`http://127.0.0.1:3001/account/recovery/${path}`, { method:'POST', headers:{ Origin:'http://localhost:81', 'Content-Type':'application/json' }, body:JSON.stringify(body) });
  return { status:response.status, body:await response.json() };
}

(async () => {
  const conn = await pool.promise().getConnection();
  try {
    const [existing] = await conn.query('SELECT idx FROM users WHERE email=? LIMIT 1', [email]);
    if (existing.length) throw new Error('SMTP 발신 주소가 기존 계정에 등록돼 있어 테스트를 중단함');
    const [created] = await conn.query("INSERT INTO users (user_code,login_id,email,password_hash,display_name,role_code,member_type,status_code) VALUES (?,?,?,?,?,'user','general','active')", [randomBytes(9).toString('base64url').slice(0,12),loginId,email,await hashPassword('LocalPass123!'),displayName]);
    userIdx = created.insertId;
    const smtp = {};
    for (const [purpose, route, body] of [['login_id','login-id/request',{ email }],['password','password/request',{ email,loginId }]]) {
      const result = await api(route, body);
      const [rows] = await conn.query('SELECT sent_at AS sentAt FROM account_recovery_requests WHERE email=? AND purpose=?', [email,purpose]);
      smtp[purpose] = result.status === 201 && Boolean(rows[0]?.sentAt);
    }
    await conn.query('DELETE FROM account_recovery_requests WHERE email=?', [email]);

    const repository = new RecoveryRepository({ db });
    const service = new RecoveryService(repository);
    let mailText = '';
    service.mail = async (_to,_subject,text) => { mailText = text; };
    await service.requestId(email, '127.0.0.1');
    const code = mailText.match(/\b\d{6}\b/)?.[0];
    assert.ok(code);
    assert.equal((await api('login-id/verify',{ email,code:code === '000000' ? '111111' : '000000' })).status, 400);
    const found = await api('login-id/verify',{ email,code });
    assert.equal(found.status, 201);
    assert.ok(found.body.loginId.startsWith('re'));
    assert.equal((await api('login-id/verify',{ email,code })).status, 400);
    await conn.query("DELETE FROM account_recovery_requests WHERE email=? AND purpose='login_id'", [email]);

    await service.requestPassword(loginId,email,'127.0.0.1');
    let token = mailText.match(/\/account-recovery\/reset#([A-Za-z0-9_-]{43})/)?.[1];
    assert.ok(token);
    assert.equal((await api('password/validate',{token})).body.valid,true);
    await conn.query("UPDATE account_recovery_requests SET expires_at=DATE_SUB(NOW(6),INTERVAL 1 SECOND) WHERE email=? AND purpose='password'", [email]);
    assert.equal((await api('password/validate',{token})).body.valid,false);
    assert.equal((await api('password/reset',{token,password:'NewLocalPass123!',confirmation:'NewLocalPass123!'})).status,400);
    await conn.query("DELETE FROM account_recovery_requests WHERE email=? AND purpose='password'", [email]);

    await service.requestPassword(loginId,email,'127.0.0.1');
    token = mailText.match(/\/account-recovery\/reset#([A-Za-z0-9_-]{43})/)?.[1];
    assert.ok(token);
    await conn.query('INSERT INTO account_sessions (user_idx,token_hash,expires_at) VALUES (?,?,DATE_ADD(NOW(6),INTERVAL 1 DAY))', [userIdx,randomBytes(32).toString('hex')]);
    const reset = await api('password/reset',{token,password:'NewLocalPass123!',confirmation:'NewLocalPass123!'});
    assert.equal(reset.status,201);
    assert.equal(reset.body.reset,true);
    assert.equal((await api('password/reset',{token,password:'AgainLocalPass123!',confirmation:'AgainLocalPass123!'})).status,400);
    const [sessions] = await conn.query('SELECT COUNT(*) AS n FROM account_sessions WHERE user_idx=?',[userIdx]);
    assert.equal(sessions[0].n,0);
    const [users] = await conn.query('SELECT password_hash AS passwordHash FROM users WHERE idx=?',[userIdx]);
    assert.equal(await verifyPassword('NewLocalPass123!',users[0].passwordHash),true);
    console.log(JSON.stringify({ smtpAccepted:smtp, idRecovery:true, tokenExpiry:true, tokenReuseBlocked:true, sessionsInvalidated:true, passwordPersisted:true }));
  } finally {
    if (userIdx) {
      await conn.query('DELETE FROM account_recovery_requests WHERE user_idx=? OR email=?',[userIdx,email]);
      await conn.query('DELETE FROM account_sessions WHERE user_idx=?',[userIdx]);
      await conn.query('DELETE FROM users WHERE idx=?',[userIdx]);
    }
    conn.release();
    await db.destroy();
  }
})().catch(error => { console.error(`LOCAL_RECOVERY_TEST_FAILED:${error.code || error.name || 'unknown'}`); process.exitCode=1; });
