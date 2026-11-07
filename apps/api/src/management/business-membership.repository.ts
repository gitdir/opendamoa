import { Injectable } from '@nestjs/common';
import { sql } from 'kysely';
import { DatabaseService } from '../database/database.service';
import { createWithPublicCode } from '../public-code/public-code';
import { EmailVerificationRepository } from '../account/email-verification.repository';

export type BusinessSignup = { loginId: string; email: string; displayName: string; passwordHash: string; businessName: string; registrationNumber: string; certificateKey: string; contactName: string; contactPhone: string; address: string | null; notes: string | null; marketing: boolean };
type ApplicationRow = { idx: number; userIdx: number; userCode: string; businessName: string; registrationNumber: string; certificateKey: string; contactName: string; contactPhone: string; address: string | null; notes: string | null; statusCode: string; rejectionReason: string | null; businessIdx: number | null; createdAt: Date };

@Injectable()
export class BusinessMembershipRepository {
  constructor(private readonly database: DatabaseService, private readonly emailVerification: EmailVerificationRepository) {}

  async register(input: BusinessSignup, sessionTokenHash: string, sessionExpiresAt: Date, proofHash: string) {
    return createWithPublicCode('uq_users_user_code', async userCode => this.database.db.transaction().execute(async trx => {
      // 계정과 신청을 함께 생성해 등록증만 있거나 신청 없는 사업자 계정이 남지 않게 한다.
      if (!await this.emailVerification.consume(trx, proofHash, input.email, 'business')) throw new Error('EMAIL_NOT_VERIFIED');
      const user = await sql`INSERT INTO users (user_code,login_id,email,password_hash,display_name,role_code,member_type,status_code,terms_accepted_at,privacy_accepted_at,marketing_accepted_at) VALUES (${userCode},${input.loginId},${input.email},${input.passwordHash},${input.displayName},'user','business','active',NOW(6),NOW(6),${input.marketing ? sql`NOW(6)` : sql`NULL`})`.execute(trx);
      await sql`INSERT INTO partner_applications (user_idx,business_name,business_registration_number,certificate_storage_key,contact_name,contact_phone,address,notes) VALUES (${Number(user.insertId)},${input.businessName},${input.registrationNumber},${input.certificateKey},${input.contactName},${input.contactPhone},${input.address},${input.notes})`.execute(trx);
      await sql`INSERT INTO account_sessions (user_idx,token_hash,expires_at) VALUES (${Number(user.insertId)},${sessionTokenHash},${sessionExpiresAt})`.execute(trx);
      return { userCode, statusCode: 'pending' };
    }));
  }

  async mine(userIdx: number) {
    return (await sql<{ idx: number; businessName: string; statusCode: string; rejectionReason: string | null; createdAt: Date }>`SELECT p.idx,p.business_name AS businessName,p.status_code AS statusCode,p.rejection_reason AS rejectionReason,p.created_at AS createdAt FROM partner_applications p JOIN users u ON u.idx=p.user_idx WHERE p.user_idx=${userIdx} AND u.member_type='business' ORDER BY p.idx DESC LIMIT 1`.execute(this.database.db)).rows[0] ?? null;
  }

  async list() {
    return (await sql<Omit<ApplicationRow, 'userIdx' | 'certificateKey' | 'registrationNumber'>>`SELECT p.idx,u.user_code AS userCode,p.business_name AS businessName,p.contact_name AS contactName,p.contact_phone AS contactPhone,p.address,p.notes,p.status_code AS statusCode,p.rejection_reason AS rejectionReason,p.business_idx AS businessIdx,p.created_at AS createdAt FROM partner_applications p JOIN users u ON u.idx=p.user_idx ORDER BY p.idx DESC LIMIT 200`.execute(this.database.db)).rows;
  }

  async detail(idx: number): Promise<ApplicationRow | null> {
    return (await sql<ApplicationRow>`SELECT p.idx,p.user_idx AS userIdx,u.user_code AS userCode,p.business_name AS businessName,p.business_registration_number AS registrationNumber,p.certificate_storage_key AS certificateKey,p.contact_name AS contactName,p.contact_phone AS contactPhone,p.address,p.notes,p.status_code AS statusCode,p.rejection_reason AS rejectionReason,p.business_idx AS businessIdx,p.created_at AS createdAt FROM partner_applications p JOIN users u ON u.idx=p.user_idx WHERE p.idx=${idx} LIMIT 1`.execute(this.database.db)).rows[0] ?? null;
  }

  async ownerCertificate(userIdx: number) {
    return (await sql<{ certificateKey: string }>`SELECT certificate_storage_key AS certificateKey FROM partner_applications WHERE user_idx=${userIdx} LIMIT 1`.execute(this.database.db)).rows[0]?.certificateKey ?? null;
  }

  async review(idx: number, reviewerCode: string, input: { decision: 'approve' | 'reject'; businessIdx?: number; categoryIdx?: number; reason?: string }) {
    return this.database.db.transaction().execute(async trx => {
      const application = (await sql<{ userIdx: number; businessName: string; address: string | null; statusCode: string }>`SELECT user_idx AS userIdx,business_name AS businessName,address,status_code AS statusCode FROM partner_applications WHERE idx=${idx} FOR UPDATE`.execute(trx)).rows[0];
      if (!application) return 'missing';
      if (application.statusCode !== 'pending') return 'reviewed';
      const reviewer = (await sql<{ idx: number }>`SELECT idx FROM users WHERE user_code=${reviewerCode} AND role_code='admin' AND status_code='active' LIMIT 1`.execute(trx)).rows[0];
      if (!reviewer) return 'reviewer_missing';
      if (input.decision === 'reject') {
        await sql`UPDATE partner_applications SET status_code='rejected',rejection_reason=${input.reason},reviewed_by_user_idx=${reviewer.idx},reviewed_at=NOW(6) WHERE idx=${idx}`.execute(trx);
        return 'rejected';
      }
      let businessIdx = input.businessIdx;
      if (businessIdx) {
        const existing = (await sql<{ idx: number }>`SELECT idx FROM businesses WHERE idx=${businessIdx} AND operational_status='active' LIMIT 1 FOR UPDATE`.execute(trx)).rows[0];
        if (!existing) return 'business_missing';
      } else {
        const category = (await sql<{ idx: number }>`SELECT idx FROM categories WHERE idx=${input.categoryIdx ?? 0} AND status_code='active' LIMIT 1`.execute(trx)).rows[0];
        if (!category) return 'category_missing';
        businessIdx = await createWithPublicCode('uq_businesses_business_code', async businessCode => {
          const created = await sql`INSERT INTO businesses (business_code,name,address,approval_status,publication_status) VALUES (${businessCode},${application.businessName},${application.address},'approved','hidden')`.execute(trx);
          return Number(created.insertId);
        });
        await sql`INSERT INTO business_categories (business_idx,category_idx) VALUES (${businessIdx},${category.idx})`.execute(trx);
      }
      // 업체 연결과 심사 완료를 한 트랜잭션에서 저장한다. 로그인 성공만으로 관리 권한을 주지 않는다.
      await sql`INSERT INTO business_managers (business_idx,user_idx) VALUES (${businessIdx},${application.userIdx})`.execute(trx);
      await sql`UPDATE partner_applications SET status_code='approved',business_idx=${businessIdx},reviewed_by_user_idx=${reviewer.idx},reviewed_at=NOW(6) WHERE idx=${idx}`.execute(trx);
      return 'approved';
    });
  }
}
