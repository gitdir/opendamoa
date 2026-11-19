import { Injectable } from '@nestjs/common';
import { sql } from 'kysely';
import { DatabaseService } from '../database/database.service';

export type RecoveryPurpose = 'login_id' | 'password';
type RecoveryRow = { idx: number; email: string; userIdx: number | null; attemptCount: number; sentAt: Date | null; expired: number; consumedAt: Date | null; loginId: string | null; statusCode: string | null };

@Injectable()
export class RecoveryRepository {
  constructor(private readonly database: DatabaseService) {}

  async findMember(email: string, loginId?: string) {
    const result = await sql<{ idx: number; loginId: string }>`SELECT idx,login_id AS loginId FROM users WHERE email=${email} AND (${loginId ?? null} IS NULL OR login_id=${loginId ?? null}) AND login_id IS NOT NULL AND password_hash IS NOT NULL AND role_code IN ('user','partner') AND member_type IN ('general','business') AND status_code='active' LIMIT 1`.execute(this.database.db);
    return result.rows[0] ?? null;
  }

  async limited(email: string, purpose: RecoveryPurpose, ipHash: string) {
    const row = (await sql<{ age: number; windowAge: number; sendCount: number }>`SELECT TIMESTAMPDIFF(SECOND,created_at,NOW(6)) AS age,TIMESTAMPDIFF(SECOND,window_started_at,NOW(6)) AS windowAge,send_count AS sendCount FROM account_recovery_requests WHERE email=${email} AND purpose=${purpose}`.execute(this.database.db)).rows[0];
    const ip = (await sql<{ count: number }>`SELECT COUNT(*) AS count FROM account_recovery_requests WHERE ip_hash=${ipHash} AND created_at > DATE_SUB(NOW(6),INTERVAL 1 HOUR)`.execute(this.database.db)).rows[0];
    return Boolean(row && (Number(row.age) < 60 || (Number(row.windowAge) < 3600 && Number(row.sendCount) >= 5))) || Number(ip?.count ?? 0) >= 20;
  }

  async replace(email: string, purpose: RecoveryPurpose, userIdx: number | null, hash: string, ipHash: string, minutes: number) {
    await sql`INSERT INTO account_recovery_requests (email,purpose,user_idx,secret_hash,ip_hash,expires_at) VALUES (${email},${purpose},${userIdx},${hash},${ipHash},DATE_ADD(NOW(6),INTERVAL ${minutes} MINUTE)) ON DUPLICATE KEY UPDATE user_idx=VALUES(user_idx),secret_hash=VALUES(secret_hash),ip_hash=VALUES(ip_hash),expires_at=VALUES(expires_at),created_at=NOW(6),sent_at=NULL,attempt_count=0,consumed_at=NULL,send_count=IF(window_started_at<DATE_SUB(NOW(6),INTERVAL 1 HOUR),1,send_count+1),window_started_at=IF(window_started_at<DATE_SUB(NOW(6),INTERVAL 1 HOUR),NOW(6),window_started_at)`.execute(this.database.db);
  }
  async sent(hash: string) { await sql`UPDATE account_recovery_requests SET sent_at=NOW(6) WHERE secret_hash=${hash}`.execute(this.database.db); }
  async failed(hash: string) { await sql`UPDATE account_recovery_requests SET expires_at=NOW(6) WHERE secret_hash=${hash}`.execute(this.database.db); }

  async verifyId(email: string, hash: string) {
    return this.database.db.transaction().execute(async trx => {
      const row = (await sql<RecoveryRow>`SELECT r.idx,r.email,r.user_idx AS userIdx,r.attempt_count AS attemptCount,r.sent_at AS sentAt,(r.expires_at<=NOW(6)) AS expired,r.consumed_at AS consumedAt,u.login_id AS loginId,u.status_code AS statusCode FROM account_recovery_requests r LEFT JOIN users u ON u.idx=r.user_idx AND u.password_hash IS NOT NULL AND u.role_code IN ('user','partner') WHERE r.email=${email} AND r.purpose='login_id' FOR UPDATE`.execute(trx)).rows[0];
      if (!row || !row.sentAt || row.expired || row.consumedAt || row.attemptCount >= 5) return null;
      const result = await sql`UPDATE account_recovery_requests SET attempt_count=attempt_count+1,consumed_at=IF(secret_hash=${hash},NOW(6),NULL) WHERE idx=${row.idx}`.execute(trx);
      if (!result.numAffectedRows || row.loginId === null || row.statusCode !== 'active') return null;
      const matched = (await sql<{ matched: number }>`SELECT (secret_hash=${hash}) AS matched FROM account_recovery_requests WHERE idx=${row.idx}`.execute(trx)).rows[0];
      return matched?.matched ? row.loginId : null;
    });
  }

  async validReset(hash: string) {
    const row = (await sql<{ valid: number }>`SELECT 1 AS valid FROM account_recovery_requests WHERE secret_hash=${hash} AND purpose='password' AND sent_at IS NOT NULL AND consumed_at IS NULL AND expires_at>NOW(6) AND user_idx IS NOT NULL LIMIT 1`.execute(this.database.db)).rows[0];
    return Boolean(row);
  }

  async consumeReset(hash: string, passwordHash: string) {
    return this.database.db.transaction().execute(async trx => {
      const row = (await sql<RecoveryRow>`SELECT r.idx,r.email,r.user_idx AS userIdx,r.attempt_count AS attemptCount,r.sent_at AS sentAt,(r.expires_at<=NOW(6)) AS expired,r.consumed_at AS consumedAt,u.login_id AS loginId FROM account_recovery_requests r JOIN users u ON u.idx=r.user_idx WHERE r.secret_hash=${hash} AND r.purpose='password' FOR UPDATE`.execute(trx)).rows[0];
      if (!row || !row.userIdx || !row.sentAt || row.expired || row.consumedAt) return false;
      const updated = await sql`UPDATE users SET password_hash=${passwordHash} WHERE idx=${row.userIdx} AND login_id IS NOT NULL AND password_hash IS NOT NULL AND role_code IN ('user','partner') AND status_code='active'`.execute(trx);
      if (Number(updated.numAffectedRows) !== 1) return false;
      await sql`UPDATE account_recovery_requests SET consumed_at=NOW(6) WHERE idx=${row.idx}`.execute(trx);
      await sql`DELETE FROM account_sessions WHERE user_idx=${row.userIdx}`.execute(trx);
      return true;
    });
  }
}
