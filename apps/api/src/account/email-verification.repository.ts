import { Injectable } from '@nestjs/common';
import { timingSafeEqual } from 'node:crypto';
import { Kysely, sql } from 'kysely';
import { DatabaseService } from '../database/database.service';

export type SignupPurpose = 'general' | 'business' | 'social';
type VerificationRow = { idx: number; tokenHash: string; codeHash: string; sentAt: Date | null; expiresAt: Date; expired: number; secondsSinceSent: number | null; secondsSinceWindow: number; attemptCount: number; verifiedAt: Date | null; consumedAt: Date | null; sendCount: number; windowStartedAt: Date };

@Injectable()
export class EmailVerificationRepository {
  constructor(private readonly database: DatabaseService) {}

  async emailExists(email: string) {
    return (await sql`SELECT 1 FROM users WHERE email=${email} LIMIT 1`.execute(this.database.db)).rows.length > 0;
  }

  async sendingLimits(email: string, purpose: SignupPurpose, ipHash: string) {
    const row = (await sql<VerificationRow>`SELECT idx,token_hash AS tokenHash,code_hash AS codeHash,sent_at AS sentAt,expires_at AS expiresAt,(expires_at <= NOW(6)) AS expired,TIMESTAMPDIFF(SECOND,sent_at,NOW(6)) AS secondsSinceSent,TIMESTAMPDIFF(SECOND,window_started_at,NOW(6)) AS secondsSinceWindow,attempt_count AS attemptCount,verified_at AS verifiedAt,consumed_at AS consumedAt,send_count AS sendCount,window_started_at AS windowStartedAt FROM signup_email_verifications WHERE email=${email} AND purpose=${purpose} LIMIT 1`.execute(this.database.db)).rows[0];
    const ip = (await sql<{ count: number }>`SELECT COALESCE(SUM(send_count),0) AS count FROM signup_email_verifications WHERE ip_hash=${ipHash} AND window_started_at > DATE_SUB(NOW(6),INTERVAL 1 HOUR)`.execute(this.database.db)).rows[0];
    return { row, ipCount: Number(ip?.count ?? 0) };
  }

  // 한 이메일·가입 유형에는 최신 코드 한 개만 남겨 재발송 시 이전 코드와 증명을 무효화한다.
  async replace(email: string, purpose: SignupPurpose, tokenHash: string, codeHash: string, ipHash: string, count: number, windowStartedAt: Date) {
    await sql`INSERT INTO signup_email_verifications (email,purpose,token_hash,code_hash,ip_hash,expires_at,sent_at,window_started_at,send_count) VALUES (${email},${purpose},${tokenHash},${codeHash},${ipHash},DATE_ADD(NOW(6),INTERVAL 5 MINUTE),NOW(6),${windowStartedAt},${count}) ON DUPLICATE KEY UPDATE token_hash=VALUES(token_hash),code_hash=VALUES(code_hash),ip_hash=VALUES(ip_hash),expires_at=VALUES(expires_at),sent_at=NOW(6),window_started_at=VALUES(window_started_at),send_count=VALUES(send_count),attempt_count=0,verified_at=NULL,consumed_at=NULL`.execute(this.database.db);
  }

  async sent(tokenHash: string) { await sql`UPDATE signup_email_verifications SET sent_at=NOW(6),expires_at=DATE_ADD(NOW(6),INTERVAL 5 MINUTE) WHERE token_hash=${tokenHash}`.execute(this.database.db); }
  async failed(tokenHash: string) { await sql`UPDATE signup_email_verifications SET expires_at=NOW(6),sent_at=NULL WHERE token_hash=${tokenHash}`.execute(this.database.db); }

  async verify(tokenHash: string, codeHash: string): Promise<'ok' | 'invalid' | 'expired' | 'limited'> {
    return this.database.db.transaction().execute(async trx => {
      const row = (await sql<VerificationRow>`SELECT idx,token_hash AS tokenHash,code_hash AS codeHash,sent_at AS sentAt,expires_at AS expiresAt,(expires_at <= NOW(6)) AS expired,TIMESTAMPDIFF(SECOND,sent_at,NOW(6)) AS secondsSinceSent,TIMESTAMPDIFF(SECOND,window_started_at,NOW(6)) AS secondsSinceWindow,attempt_count AS attemptCount,verified_at AS verifiedAt,consumed_at AS consumedAt,send_count AS sendCount,window_started_at AS windowStartedAt FROM signup_email_verifications WHERE token_hash=${tokenHash} FOR UPDATE`.execute(trx)).rows[0];
      if (!row || !row.sentAt || row.consumedAt || row.expired) return 'expired';
      if (row.attemptCount >= 5) return 'limited';
      const valid = /^[a-f0-9]{64}$/.test(row.codeHash) && timingSafeEqual(Buffer.from(row.codeHash, 'hex'), Buffer.from(codeHash, 'hex'));
      if (!valid) {
        await sql`UPDATE signup_email_verifications SET attempt_count=attempt_count+1 WHERE idx=${row.idx}`.execute(trx);
        return 'invalid';
      }
      await sql`UPDATE signup_email_verifications SET verified_at=NOW(6) WHERE idx=${row.idx}`.execute(trx);
      return 'ok';
    });
  }

  async consume(trx: Kysely<Record<string, never>>, tokenHash: string, email: string, purpose: SignupPurpose) {
    const result = await sql`UPDATE signup_email_verifications SET consumed_at=NOW(6) WHERE token_hash=${tokenHash} AND email=${email} AND purpose=${purpose} AND verified_at IS NOT NULL AND sent_at IS NOT NULL AND consumed_at IS NULL AND attempt_count < 5 AND expires_at > NOW(6)`.execute(trx);
    return Number(result.numAffectedRows) === 1;
  }
}
