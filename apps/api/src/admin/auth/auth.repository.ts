import { Injectable } from '@nestjs/common';
import { sql } from 'kysely';
import { DatabaseService } from '../../database/database.service';

export type AdminAccount = { idx: number; userCode: string; loginId: string; email: string; displayName: string; passwordHash: string; roleCode: string; statusCode: string };

@Injectable()
export class AuthRepository {
  constructor(private readonly database: DatabaseService) {}

  async findByLoginId(loginId: string): Promise<AdminAccount | null> {
    const result = await sql<AdminAccount>`SELECT idx, user_code AS userCode, login_id AS loginId, email, display_name AS displayName, password_hash AS passwordHash, role_code AS roleCode, status_code AS statusCode FROM users WHERE login_id = ${loginId} LIMIT 1`.execute(this.database.db);
    return result.rows[0] ?? null;
  }

  async createSession(userIdx: number, tokenHash: string, expiresAt: Date): Promise<void> {
    await this.database.db.transaction().execute(async trx => {
      await sql`INSERT INTO account_sessions (user_idx, token_hash, expires_at) VALUES (${userIdx}, ${tokenHash}, ${expiresAt})`.execute(trx);
      await sql`UPDATE users SET last_login_at = NOW(6) WHERE idx = ${userIdx}`.execute(trx);
    });
  }

  async findSession(tokenHash: string): Promise<Pick<AdminAccount, 'idx' | 'userCode' | 'loginId' | 'email' | 'displayName' | 'roleCode' | 'statusCode'> | null> {
    const result = await sql<AdminAccount>`SELECT u.idx, u.user_code AS userCode, u.login_id AS loginId, u.email, u.display_name AS displayName, u.role_code AS roleCode, u.status_code AS statusCode FROM account_sessions s JOIN users u ON u.idx = s.user_idx WHERE s.token_hash = ${tokenHash} AND s.expires_at > NOW(6) LIMIT 1`.execute(this.database.db);
    return result.rows[0] ?? null;
  }

  async deleteSession(tokenHash: string): Promise<void> {
    await sql`DELETE FROM account_sessions WHERE token_hash = ${tokenHash}`.execute(this.database.db);
  }
}
