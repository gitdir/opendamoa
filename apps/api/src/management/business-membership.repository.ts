import { Injectable } from '@nestjs/common';
import { sql } from 'kysely';
import { DatabaseService } from '../database/database.service';
import { createWithPublicCode } from '../public-code/public-code';
import { EmailVerificationRepository } from '../account/email-verification.repository';
import { recordInitialMarketingConsent } from '../account/marketing-consent';
import { recordRequiredLegalConsents, requiredLegalDocumentVersions, type ConsentVersions } from '../account/legal-consent';

export type BusinessSignup = { loginId: string; email: string; displayName: string; passwordHash: string; businessName: string; registrationNumber: string; certificateKey: string; contactName: string; contactPhone: string; address: string | null; postcode: string | null; addressDetail: string | null; notes: string | null; marketing: boolean; versions: ConsentVersions };
export type ApplicationEdit = { displayName: string; loginId: string; email: string; businessName: string; registrationNumber: string; contactName: string; contactPhone: string; address: string | null; postcode: string | null; addressDetail: string | null; notes: string | null };
type ApplicationRow = ApplicationEdit & { idx: number; userIdx: number; userCode: string; certificateKey: string | null; statusCode: string; rejectionReason: string | null; businessIdx: number | null; createdAt: Date };

@Injectable()
export class BusinessMembershipRepository {
  constructor(private readonly database: DatabaseService, private readonly emailVerification: EmailVerificationRepository) {}

  async hasPublishedRequiredDocuments() { return Boolean(await requiredLegalDocumentVersions(this.database.db)); }

  async register(input: BusinessSignup, proofHash: string) {
    return createWithPublicCode('uq_users_user_code', async userCode => this.database.db.transaction().execute(async trx => {
      // 계정과 신청을 함께 생성해 등록증만 있거나 신청 없는 사업자 계정이 남지 않게 한다.
      if (!await this.emailVerification.consume(trx, proofHash, input.email, 'business')) throw new Error('EMAIL_NOT_VERIFIED');
      const user = await sql`INSERT INTO users (user_code,login_id,email,password_hash,display_name,role_code,member_type,status_code,terms_accepted_at,privacy_accepted_at) VALUES (${userCode},${input.loginId},${input.email},${input.passwordHash},${input.displayName},'user','business','active',NOW(6),NOW(6))`.execute(trx);
      await recordRequiredLegalConsents(trx, Number(user.insertId), input.versions);
      await recordInitialMarketingConsent(trx, Number(user.insertId), input.marketing, input.versions.marketing);
      await sql`INSERT INTO partner_applications (user_idx,business_name,business_registration_number,certificate_storage_key,contact_name,contact_phone,address,postcode,address_detail,notes) VALUES (${Number(user.insertId)},${input.businessName},${input.registrationNumber},${input.certificateKey},${input.contactName},${input.contactPhone},${input.address},${input.postcode},${input.addressDetail},${input.notes})`.execute(trx);
      return { userCode, statusCode: 'pending' };
    }));
  }

  async mine(userIdx: number) {
    return (await sql<{ idx: number; businessName: string; statusCode: string; rejectionReason: string | null; createdAt: Date }>`SELECT p.idx,p.business_name AS businessName,p.status_code AS statusCode,p.rejection_reason AS rejectionReason,p.created_at AS createdAt FROM partner_applications p JOIN users u ON u.idx=p.user_idx WHERE p.user_idx=${userIdx} AND u.member_type='business' ORDER BY p.idx DESC LIMIT 1`.execute(this.database.db)).rows[0] ?? null;
  }

  async list(input: { q: string; status: string; sort: 'newest' | 'oldest'; page: number; size: number }) {
    const term = `%${input.q}%`;
    // 로그인 ID와 사업자번호는 ASCII 전용이므로 한글 등 비ASCII 검색어는 해당 열과 비교하지 않는다.
    const asciiMatches = /^[\x00-\x7F]*$/.test(input.q)
      ? sql`OR u.login_id LIKE ${term} OR p.business_registration_number LIKE ${term}`
      : sql``;
    const filter = sql`WHERE u.member_type='business' ${input.status ? sql`AND p.status_code=${input.status}` : sql``}
      ${input.q ? sql`AND (u.display_name LIKE ${term} OR u.email LIKE ${term} OR p.business_name LIKE ${term} OR p.contact_name LIKE ${term} ${asciiMatches})` : sql``}`;
    const total = (await sql<{ total: number }>`SELECT COUNT(*) AS total FROM partner_applications p JOIN users u ON u.idx=p.user_idx ${filter}`.execute(this.database.db)).rows[0]?.total ?? 0;
    const order = input.sort === 'oldest' ? sql`ASC` : sql`DESC`;
    const items = (await sql<Omit<ApplicationRow, 'userIdx' | 'certificateKey'> & { hasCertificate: boolean }>`SELECT p.idx,u.user_code AS userCode,u.display_name AS displayName,u.login_id AS loginId,u.email,p.business_name AS businessName,p.business_registration_number AS registrationNumber,(p.certificate_storage_key IS NOT NULL) AS hasCertificate,p.contact_name AS contactName,p.contact_phone AS contactPhone,p.address,p.postcode,p.address_detail AS addressDetail,p.notes,p.status_code AS statusCode,p.rejection_reason AS rejectionReason,p.business_idx AS businessIdx,p.created_at AS createdAt FROM partner_applications p JOIN users u ON u.idx=p.user_idx ${filter} ORDER BY p.created_at ${order},p.idx ${order} LIMIT ${input.size} OFFSET ${(input.page - 1) * input.size}`.execute(this.database.db)).rows;
    return { items, total, page: input.page, pageSize: input.size };
  }

  async detail(idx: number): Promise<ApplicationRow | null> {
    return (await sql<ApplicationRow>`SELECT p.idx,p.user_idx AS userIdx,u.user_code AS userCode,u.display_name AS displayName,u.login_id AS loginId,u.email,p.business_name AS businessName,p.business_registration_number AS registrationNumber,p.certificate_storage_key AS certificateKey,p.contact_name AS contactName,p.contact_phone AS contactPhone,p.address,p.postcode,p.address_detail AS addressDetail,p.notes,p.status_code AS statusCode,p.rejection_reason AS rejectionReason,p.business_idx AS businessIdx,p.created_at AS createdAt FROM partner_applications p JOIN users u ON u.idx=p.user_idx WHERE p.idx=${idx} AND u.member_type='business' LIMIT 1`.execute(this.database.db)).rows[0] ?? null;
  }

  async assignedBusinesses(userIdx: number) {
    return (await sql<{ idx: number; name: string }>`SELECT b.idx,b.name FROM business_managers bm JOIN businesses b ON b.idx=bm.business_idx WHERE bm.user_idx=${userIdx} ORDER BY b.name,b.idx`.execute(this.database.db)).rows;
  }

  async update(idx: number, input: ApplicationEdit, reviewerCode: string, certificateKey?: string, removeCertificate = false, businessIdx?: number) {
    return this.database.db.transaction().execute(async trx => {
      const record = (await sql<{ userIdx: number; certificateKey: string | null }>`SELECT p.user_idx AS userIdx,p.certificate_storage_key AS certificateKey FROM partner_applications p JOIN users u ON u.idx=p.user_idx WHERE p.idx=${idx} AND u.member_type='business' FOR UPDATE`.execute(trx)).rows[0];
      if (!record) return null;
      const reviewer = (await sql<{ idx: number }>`SELECT idx FROM users WHERE user_code=${reviewerCode} AND role_code='admin' AND status_code='active' LIMIT 1`.execute(trx)).rows[0];
      if (!reviewer) return null;
      const duplicate = (await sql<{ idx: number }>`SELECT idx FROM users WHERE idx<>${record.userIdx} AND (login_id=${input.loginId} OR email=${input.email}) LIMIT 1`.execute(trx)).rows[0];
      if (duplicate) return 'duplicate';
      if (businessIdx) {
        const business = (await sql<{ idx: number }>`SELECT idx FROM businesses WHERE idx=${businessIdx} AND operational_status='active' FOR UPDATE`.execute(trx)).rows[0];
        if (!business) return 'business_missing';
        const assigned = (await sql<{ idx: number }>`SELECT idx FROM business_managers WHERE business_idx=${businessIdx} AND user_idx=${record.userIdx} LIMIT 1`.execute(trx)).rows[0];
        if (!assigned) {
          const count = Number((await sql<{ total: number }>`SELECT COUNT(*) AS total FROM business_managers bm JOIN users u ON u.idx=bm.user_idx WHERE bm.business_idx=${businessIdx} AND u.member_type='business'`.execute(trx)).rows[0]?.total ?? 0);
          if (count >= 3) return 'manager_limit';
          await sql`INSERT INTO business_managers (business_idx,user_idx) VALUES (${businessIdx},${record.userIdx})`.execute(trx);
        }
      }
      await sql`UPDATE users SET display_name=${input.displayName},login_id=${input.loginId},email=${input.email} WHERE idx=${record.userIdx}`.execute(trx);
      await sql`UPDATE partner_applications SET business_name=${input.businessName},business_registration_number=${input.registrationNumber},contact_name=${input.contactName},contact_phone=${input.contactPhone},address=${input.address},postcode=${input.postcode},address_detail=${input.addressDetail},notes=${input.notes}${certificateKey ? sql`,certificate_storage_key=${certificateKey}` : removeCertificate ? sql`,certificate_storage_key=NULL` : sql``} WHERE idx=${idx}`.execute(trx);
      return { previousCertificateKey: record.certificateKey };
    });
  }

  async certificateReferenceCount(key: string) {
    return Number((await sql<{ total: number }>`SELECT COUNT(*) AS total FROM partner_applications WHERE certificate_storage_key=${key}`.execute(this.database.db)).rows[0]?.total ?? 0);
  }

  async ownerCertificate(userIdx: number) {
    return (await sql<{ certificateKey: string }>`SELECT certificate_storage_key AS certificateKey FROM partner_applications WHERE user_idx=${userIdx} LIMIT 1`.execute(this.database.db)).rows[0]?.certificateKey ?? null;
  }

  async review(idx: number, reviewerCode: string, input: { decision: 'approve' | 'reject'; reason?: string }) {
    return this.database.db.transaction().execute(async trx => {
      const application = (await sql<{ userIdx: number; businessName: string; address: string | null; postcode: string | null; addressDetail: string | null; statusCode: string; certificateKey: string | null }>`SELECT user_idx AS userIdx,business_name AS businessName,address,postcode,address_detail AS addressDetail,status_code AS statusCode,certificate_storage_key AS certificateKey FROM partner_applications WHERE idx=${idx} FOR UPDATE`.execute(trx)).rows[0];
      if (!application) return 'missing';
      if (application.statusCode !== 'pending') return 'reviewed';
      if (input.decision === 'approve' && !application.certificateKey) return 'certificate_missing';
      const reviewer = (await sql<{ idx: number }>`SELECT idx FROM users WHERE user_code=${reviewerCode} AND role_code='admin' AND status_code='active' LIMIT 1`.execute(trx)).rows[0];
      if (!reviewer) return 'reviewer_missing';
      if (input.decision === 'reject') {
        await sql`UPDATE partner_applications SET status_code='rejected',rejection_reason=${input.reason},reviewed_by_user_idx=${reviewer.idx},reviewed_at=NOW(6) WHERE idx=${idx}`.execute(trx);
        return 'rejected';
      }
      // 승인 여부는 업체 관리 권한과 별도로 저장한다.
      await sql`UPDATE partner_applications SET status_code='approved',reviewed_by_user_idx=${reviewer.idx},reviewed_at=NOW(6) WHERE idx=${idx}`.execute(trx);
      const user = (await sql<{ email: string }>`SELECT email FROM users WHERE idx=${application.userIdx} LIMIT 1`.execute(trx)).rows[0];
      return { statusCode: 'approved' as const, email: user.email };
    });
  }
}
