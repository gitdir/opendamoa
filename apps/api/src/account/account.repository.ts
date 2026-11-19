import { Injectable } from '@nestjs/common';
import { sql } from 'kysely';
import { DatabaseService } from '../database/database.service';
import { createWithPublicCode } from '../public-code/public-code';
import { EmailVerificationRepository } from './email-verification.repository';
import { changeMarketingConsent, recordInitialMarketingConsent } from './marketing-consent';
import { recordRequiredLegalConsents, requiredLegalDocumentVersions, type ConsentVersions } from './legal-consent';

export type AccountRow = { idx: number; userCode: string; loginId: string | null; displayName: string; passwordHash: string | null; roleCode: string; memberType: 'general' | 'business' | null; statusCode: string };
export type MemberProfileRow = { loginId: string | null; displayName: string; email: string | null; memberType: 'general' | 'business'; hasPassword: number; marketingAcceptedAt: Date | null; marketingWithdrawnAt: Date | null; marketingDocumentVersion: string | null };

@Injectable()
export class AccountRepository {
  constructor(private readonly database: DatabaseService, private readonly emailVerification: EmailVerificationRepository) {}

  async findByLoginId(loginId: string): Promise<AccountRow | null> {
    const result = await sql<AccountRow>`SELECT idx, user_code AS userCode, login_id AS loginId, display_name AS displayName, password_hash AS passwordHash, role_code AS roleCode, member_type AS memberType, status_code AS statusCode FROM users WHERE login_id = ${loginId} LIMIT 1`.execute(this.database.db);
    return result.rows[0] ?? null;
  }

  async businessApprovalStatus(userIdx: number): Promise<string | null> {
    const result = await sql<{ statusCode: string | null }>`SELECT CASE WHEN EXISTS(SELECT 1 FROM partner_applications WHERE user_idx=${userIdx} AND status_code='approved') THEN 'approved' ELSE (SELECT status_code FROM partner_applications WHERE user_idx=${userIdx} ORDER BY idx DESC LIMIT 1) END AS statusCode`.execute(this.database.db);
    return result.rows[0]?.statusCode ?? null;
  }

  async loginIdExists(loginId: string): Promise<boolean> {
    const result = await sql<{ found: number }>`SELECT 1 AS found FROM users WHERE login_id = ${loginId} LIMIT 1`.execute(this.database.db);
    return result.rows.length > 0;
  }

  async hasPublishedRequiredDocuments() { return Boolean(await requiredLegalDocumentVersions(this.database.db)); }

  async createUser(loginId: string, email: string, displayName: string, passwordHash: string, marketing: boolean, proofHash: string, versions: ConsentVersions) {
    return createWithPublicCode('uq_users_user_code', async code => this.database.db.transaction().execute(async trx => {
      // 인증 증명과 계정 생성을 같은 트랜잭션으로 묶어 재사용과 부분 가입을 막는다.
      if (!await this.emailVerification.consume(trx, proofHash, email, 'general')) throw new Error('EMAIL_NOT_VERIFIED');
      const created = await sql`INSERT INTO users (user_code, login_id, email, password_hash, display_name, role_code, member_type, status_code, terms_accepted_at, privacy_accepted_at) VALUES (${code}, ${loginId}, ${email}, ${passwordHash}, ${displayName}, 'user', 'general', 'active', NOW(6), NOW(6))`.execute(trx);
      await recordRequiredLegalConsents(trx, Number(created.insertId), versions);
      await recordInitialMarketingConsent(trx, Number(created.insertId), marketing, versions.marketing);
      return code;
    }));
  }

  async createSession(userIdx: number, tokenHash: string, expiresAt: Date): Promise<void> {
    await this.database.db.transaction().execute(async trx => {
      await sql`INSERT INTO account_sessions (user_idx, token_hash, expires_at) VALUES (${userIdx}, ${tokenHash}, ${expiresAt})`.execute(trx);
      await sql`UPDATE users SET last_login_at = NOW(6) WHERE idx = ${userIdx}`.execute(trx);
    });
  }

  async findSession(tokenHash: string): Promise<Omit<AccountRow, 'passwordHash'> | null> {
    const result = await sql<Omit<AccountRow, 'passwordHash'>>`SELECT u.idx, u.user_code AS userCode, u.login_id AS loginId, u.display_name AS displayName, u.role_code AS roleCode, u.member_type AS memberType, u.status_code AS statusCode FROM account_sessions s JOIN users u ON u.idx = s.user_idx WHERE s.token_hash = ${tokenHash} AND s.expires_at > NOW(6) LIMIT 1`.execute(this.database.db);
    return result.rows[0] ?? null;
  }

  async deleteSession(tokenHash: string): Promise<void> { await sql`DELETE FROM account_sessions WHERE token_hash = ${tokenHash}`.execute(this.database.db); }

  async memberProfile(userIdx: number): Promise<MemberProfileRow | null> {
    const result = await sql<MemberProfileRow>`SELECT login_id AS loginId, display_name AS displayName, email, member_type AS memberType, (password_hash IS NOT NULL) AS hasPassword, marketing_accepted_at AS marketingAcceptedAt, marketing_withdrawn_at AS marketingWithdrawnAt, marketing_document_version AS marketingDocumentVersion FROM users WHERE idx = ${userIdx} AND role_code IN ('user', 'partner') AND status_code = 'active' LIMIT 1`.execute(this.database.db);
    return result.rows[0] ?? null;
  }

  async updateMemberProfile(userIdx: number, displayName: string, email: string | null, proofHash: string | null): Promise<void> {
    await this.database.db.transaction().execute(async trx => {
      const current = (await sql<{ email: string | null; memberType: string; passwordHash: string | null }>`SELECT email, member_type AS memberType, password_hash AS passwordHash FROM users WHERE idx = ${userIdx} AND role_code IN ('user', 'partner') AND status_code = 'active' FOR UPDATE`.execute(trx)).rows[0];
      if (!current) throw new Error('ACCOUNT_INACTIVE');
      if (!email && (current.memberType !== 'general' || current.passwordHash !== null)) throw new Error('EMAIL_REQUIRED');
      if (email !== current.email && email && (!proofHash || !await this.emailVerification.consume(trx, proofHash, email, 'general'))) throw new Error('EMAIL_NOT_VERIFIED');
      await sql`UPDATE users SET display_name = ${displayName}, email = ${email} WHERE idx = ${userIdx}`.execute(trx);
    });
  }

  changeMarketingConsent(userIdx: number, accepted: boolean) { return changeMarketingConsent(this.database.db, userIdx, accepted); }

  async memberPasswordHash(userIdx: number): Promise<string | null> {
    const result = await sql<{ passwordHash: string | null }>`SELECT password_hash AS passwordHash FROM users WHERE idx = ${userIdx} AND role_code IN ('user', 'partner') AND status_code = 'active' LIMIT 1`.execute(this.database.db);
    return result.rows[0]?.passwordHash ?? null;
  }

  async replaceMemberPassword(userIdx: number, oldHash: string, newHash: string): Promise<boolean> {
    const result = await sql`UPDATE users SET password_hash = ${newHash} WHERE idx = ${userIdx} AND password_hash = ${oldHash} AND role_code IN ('user', 'partner') AND status_code = 'active'`.execute(this.database.db);
    return Number(result.numAffectedRows) === 1;
  }

  async memberSocialProviders(userIdx: number): Promise<string[]> {
    const result = await sql<{ provider: string }>`SELECT provider FROM user_social_accounts WHERE user_idx = ${userIdx} ORDER BY provider`.execute(this.database.db);
    return result.rows.map(row => row.provider);
  }

  async memberBusinesses(userIdx: number) {
    const result = await sql<{ businessCode: string; name: string; approvalStatus: string; publicationStatus: string; operationalStatus: string }>`SELECT b.business_code AS businessCode, b.name, b.approval_status AS approvalStatus, b.publication_status AS publicationStatus, b.operational_status AS operationalStatus FROM business_managers bm JOIN businesses b ON b.idx = bm.business_idx JOIN users u ON u.idx=bm.user_idx WHERE bm.user_idx = ${userIdx} AND u.status_code='active' AND (u.member_type='general' OR (u.member_type='business' AND EXISTS(SELECT 1 FROM partner_applications p WHERE p.user_idx=u.idx AND p.status_code='approved'))) AND b.operational_status='active' ORDER BY bm.idx DESC`.execute(this.database.db);
    return result.rows;
  }

  async memberApplications(userIdx: number) {
    const result = await sql<{ businessName: string; statusCode: string; createdAt: Date }>`SELECT business_name AS businessName, status_code AS statusCode, created_at AS createdAt FROM business_applications WHERE applicant_user_idx = ${userIdx} ORDER BY idx DESC LIMIT 50`.execute(this.database.db);
    return result.rows;
  }
}
