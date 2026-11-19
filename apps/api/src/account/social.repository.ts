import { Injectable } from '@nestjs/common';
import { sql } from 'kysely';
import { DatabaseService } from '../database/database.service';
import { createWithPublicCode } from '../public-code/public-code';
import type { SocialProvider, VerifiedSocialIdentity } from './social-oauth.service';
import { EmailVerificationRepository } from './email-verification.repository';
import { recordInitialMarketingConsent } from './marketing-consent';
import { recordRequiredLegalConsents, requiredLegalDocumentVersions, type ConsentVersions } from './legal-consent';

export type PendingSocialRow = { idx: number; provider: SocialProvider; providerUserId: string; suggestedName: string | null; suggestedEmail: string | null };
type LinkedAccountRow = { idx: number; userCode: string; loginId: string | null; displayName: string; roleCode: string; memberType: string | null; statusCode: string };

@Injectable()
export class SocialRepository {
  constructor(private readonly database: DatabaseService, private readonly emailVerification: EmailVerificationRepository) {}

  async hasPublishedRequiredDocuments() { return Boolean(await requiredLegalDocumentVersions(this.database.db)); }

  async findLinked(provider: SocialProvider, providerUserId: string): Promise<LinkedAccountRow | null> {
    const result = await sql<LinkedAccountRow>`SELECT u.idx, u.user_code AS userCode, u.login_id AS loginId, u.display_name AS displayName, u.role_code AS roleCode, u.member_type AS memberType, u.status_code AS statusCode FROM user_social_accounts s JOIN users u ON u.idx = s.user_idx WHERE s.provider = ${provider} AND s.provider_user_id = ${providerUserId} LIMIT 1`.execute(this.database.db);
    return result.rows[0] ?? null;
  }

  async createLinkedSession(userIdx: number, tokenHash: string, expiresAt: Date): Promise<void> {
    await this.database.db.transaction().execute(async trx => {
      await sql`INSERT INTO account_sessions (user_idx, token_hash, expires_at) VALUES (${userIdx}, ${tokenHash}, ${expiresAt})`.execute(trx);
      await sql`UPDATE users SET last_login_at = NOW(6) WHERE idx = ${userIdx}`.execute(trx);
    });
  }

  async createPending(tokenHash: string, identity: VerifiedSocialIdentity, expiresAt: Date): Promise<void> {
    // 만료된 제공자 프로필은 새 인증을 저장할 때 제거해 보관 기간을 짧게 유지한다.
    await sql`DELETE FROM pending_social_auth WHERE expires_at < NOW(6)`.execute(this.database.db);
    await sql`INSERT INTO pending_social_auth (token_hash, provider, provider_user_id, suggested_name, suggested_email, expires_at) VALUES (${tokenHash}, ${identity.provider}, ${identity.providerUserId}, ${identity.suggestedName}, ${identity.suggestedEmail}, ${expiresAt})`.execute(this.database.db);
  }

  async findPending(tokenHash: string): Promise<PendingSocialRow | null> {
    const result = await sql<PendingSocialRow>`SELECT idx, provider, provider_user_id AS providerUserId, suggested_name AS suggestedName, suggested_email AS suggestedEmail FROM pending_social_auth WHERE token_hash = ${tokenHash} AND expires_at > NOW(6) LIMIT 1`.execute(this.database.db);
    return result.rows[0] ?? null;
  }

  async register(tokenHash: string, input: { email: string | null; displayName: string; marketing: boolean; versions: ConsentVersions }, sessionHashValue: string, sessionExpiresAt: Date, proofHash: string | null): Promise<{ userCode: string; loginId: null; displayName: string }> {
    return createWithPublicCode('uq_users_user_code', async userCode => this.database.db.transaction().execute(async trx => {
      const pending = (await sql<PendingSocialRow>`SELECT idx, provider, provider_user_id AS providerUserId, suggested_name AS suggestedName, suggested_email AS suggestedEmail FROM pending_social_auth WHERE token_hash = ${tokenHash} AND expires_at > NOW(6) LIMIT 1 FOR UPDATE`.execute(trx)).rows[0];
      if (!pending) throw new Error('PENDING_EXPIRED');
      // 제공자 이메일은 검증 여부가 저장되지 않으므로 실제 입력 주소의 메일 인증을 요구한다.
      // 제공자 추천 이메일은 저장하지 않고 사용자가 입력·인증한 주소만 보관한다.
      if (input.email && (!proofHash || !await this.emailVerification.consume(trx, proofHash, input.email, 'social'))) throw new Error('EMAIL_NOT_VERIFIED');
      const created = await sql`INSERT INTO users (user_code, login_id, email, password_hash, display_name, role_code, member_type, status_code, terms_accepted_at, privacy_accepted_at) VALUES (${userCode}, NULL, ${input.email}, NULL, ${input.displayName}, 'user', 'general', 'active', NOW(6), NOW(6))`.execute(trx);
      const userIdx = Number(created.insertId);
      await recordRequiredLegalConsents(trx, userIdx, input.versions);
      await recordInitialMarketingConsent(trx, userIdx, input.marketing, input.versions.marketing);
      await sql`INSERT INTO user_social_accounts (user_idx, provider, provider_user_id) VALUES (${userIdx}, ${pending.provider}, ${pending.providerUserId})`.execute(trx);
      await sql`INSERT INTO account_sessions (user_idx, token_hash, expires_at) VALUES (${userIdx}, ${sessionHashValue}, ${sessionExpiresAt})`.execute(trx);
      await sql`UPDATE users SET last_login_at = NOW(6) WHERE idx = ${userIdx}`.execute(trx);
      await sql`DELETE FROM pending_social_auth WHERE idx = ${pending.idx}`.execute(trx);
      return { userCode, loginId: null, displayName: input.displayName };
    }));
  }

  async link(tokenHash: string, userIdx: number): Promise<void> {
    await this.database.db.transaction().execute(async trx => {
      const pending = (await sql<PendingSocialRow>`SELECT idx, provider, provider_user_id AS providerUserId, suggested_name AS suggestedName, suggested_email AS suggestedEmail FROM pending_social_auth WHERE token_hash = ${tokenHash} AND expires_at > NOW(6) LIMIT 1 FOR UPDATE`.execute(trx)).rows[0];
      if (!pending) throw new Error('PENDING_EXPIRED');
      const user = (await sql<{ idx: number }>`SELECT idx FROM users WHERE idx = ${userIdx} AND role_code IN ('user', 'partner') AND member_type = 'general' AND status_code = 'active' LIMIT 1 FOR UPDATE`.execute(trx)).rows[0];
      if (!user) throw new Error('ACCOUNT_INACTIVE');
      await sql`INSERT INTO user_social_accounts (user_idx, provider, provider_user_id) VALUES (${userIdx}, ${pending.provider}, ${pending.providerUserId})`.execute(trx);
      await sql`DELETE FROM pending_social_auth WHERE idx = ${pending.idx}`.execute(trx);
    });
  }
}
