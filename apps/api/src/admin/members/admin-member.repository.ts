import { Injectable } from '@nestjs/common';
import { sql } from 'kysely';
import { DatabaseService } from '../../database/database.service';

export type MemberRow = { idx: number; userCode: string; loginId: string | null; displayName: string; roleCode: string; memberType: 'general' | 'business' | null; email: string | null; statusCode: string; createdAt: Date; lastLoginAt: Date | null };
type MemberListRow = MemberRow & { hasNaver: number; hasKakao: number };

@Injectable()
export class AdminMemberRepository {
  constructor(private readonly database: DatabaseService) {}

  async list(keyword: string, memberType: string, statusCode: string, page: number) {
    const pattern = `%${keyword.replace(/[!%_]/g, '!$&')}%`;
    const search = keyword ? sql`AND (display_name LIKE ${pattern} ESCAPE '!' OR login_id LIKE ${pattern} ESCAPE '!' OR email LIKE ${pattern} ESCAPE '!')` : sql``;
    const type = memberType === 'admin' ? sql`AND role_code = 'admin'` : memberType ? sql`AND member_type = ${memberType}` : sql``;
    const status = statusCode ? sql`AND status_code = ${statusCode}` : sql``;
    const where = sql`role_code IN ('admin','user','partner') ${search} ${type} ${status}`;
    const count = await sql<{ total: number }>`SELECT COUNT(*) AS total FROM users WHERE ${where}`.execute(this.database.db);
    // 이메일 도메인과 무관하게 실제 연결 여부만 관리자 목록에 제공한다.
    const items = await sql<MemberListRow>`SELECT idx, user_code AS userCode, login_id AS loginId, display_name AS displayName,
      role_code AS roleCode, member_type AS memberType, email, status_code AS statusCode, created_at AS createdAt, last_login_at AS lastLoginAt,
      EXISTS (SELECT 1 FROM user_social_accounts s WHERE s.user_idx=u.idx AND s.provider='naver') AS hasNaver,
      EXISTS (SELECT 1 FROM user_social_accounts s WHERE s.user_idx=u.idx AND s.provider='kakao') AS hasKakao
      FROM users u WHERE ${where} ORDER BY created_at DESC, idx DESC LIMIT ${20} OFFSET ${(page - 1) * 20}`.execute(this.database.db);
    return { items: items.rows, total: Number(count.rows[0]?.total ?? 0), page, pageSize: 20 };
  }

  async detail(idx: number): Promise<MemberRow | null> {
    const result = await sql<MemberRow>`SELECT idx, user_code AS userCode, login_id AS loginId, display_name AS displayName, role_code AS roleCode, member_type AS memberType, email, status_code AS statusCode, created_at AS createdAt, last_login_at AS lastLoginAt FROM users WHERE idx = ${idx} AND role_code IN ('admin','user','partner') LIMIT 1`.execute(this.database.db);
    return result.rows[0] ?? null;
  }

  async update(idx: number, displayName: string, statusCode: string) {
    await sql`UPDATE users SET display_name = ${displayName}, status_code = ${statusCode} WHERE idx = ${idx} AND role_code IN ('admin','user','partner')`.execute(this.database.db);
  }

  async changePassword(idx: number, hash: string) {
    await this.database.db.transaction().execute(async trx => {
      await sql`UPDATE users SET password_hash = ${hash} WHERE idx = ${idx} AND role_code IN ('admin','user','partner')`.execute(trx);
      await sql`DELETE FROM account_sessions WHERE user_idx = ${idx}`.execute(trx);
    });
  }
}
