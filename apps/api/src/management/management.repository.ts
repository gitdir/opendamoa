import { Injectable } from '@nestjs/common';
import { sql } from 'kysely';
import { DatabaseService } from '../database/database.service';
import { createWithPublicCode } from '../public-code/public-code';

export type ApplicationInput = { categoryIdx: number; businessName: string; description: string | null; phone: string | null; address: string | null };

@Injectable()
export class ManagementRepository {
  constructor(private readonly database: DatabaseService) {}

  async categoryActive(idx: number) { return (await sql<{ idx: number }>`SELECT idx FROM categories WHERE idx = ${idx} AND status_code = 'active' LIMIT 1`.execute(this.database.db)).rows.length > 0; }
  async createApplication(userIdx: number, input: ApplicationInput) {
    const result = await sql`INSERT INTO business_applications (applicant_user_idx, category_idx, business_name, description, phone, address) VALUES (${userIdx}, ${input.categoryIdx}, ${input.businessName}, ${input.description}, ${input.phone}, ${input.address})`.execute(this.database.db);
    return Number(result.insertId);
  }
  async applications() { return (await sql`SELECT a.idx, u.user_code AS applicantUserCode, a.category_idx AS categoryIdx, a.business_name AS businessName, a.description, a.phone, a.address, a.status_code AS statusCode, a.business_idx AS businessIdx, a.created_at AS createdAt FROM business_applications a JOIN users u ON u.idx = a.applicant_user_idx ORDER BY a.idx DESC LIMIT 200`.execute(this.database.db)).rows; }

  async reviewApplication(idx: number, reviewerCode: string, decision: 'approved' | 'rejected') {
    return this.database.db.transaction().execute(async trx => {
      const [application] = (await sql<{ applicantIdx: number; memberType: string; categoryIdx: number; businessName: string; description: string | null; phone: string | null; address: string | null; statusCode: string }>`SELECT a.applicant_user_idx AS applicantIdx,u.member_type AS memberType,a.category_idx AS categoryIdx,a.business_name AS businessName,a.description,a.phone,a.address,a.status_code AS statusCode FROM business_applications a JOIN users u ON u.idx=a.applicant_user_idx WHERE a.idx = ${idx} FOR UPDATE`.execute(trx)).rows;
      if (!application) return 'missing';
      if (application.statusCode !== 'pending') return 'reviewed';
      if (application.memberType !== 'business' || !(await sql<{ idx: number }>`SELECT idx FROM partner_applications WHERE user_idx=${application.applicantIdx} AND status_code='approved' LIMIT 1`.execute(trx)).rows.length) return 'member_type_invalid';
      const [reviewer] = (await sql<{ idx: number }>`SELECT idx FROM users WHERE user_code = ${reviewerCode} AND role_code = 'admin' AND status_code = 'active' LIMIT 1`.execute(trx)).rows;
      if (!reviewer) return 'reviewer_missing';
      if (decision === 'rejected') {
        await sql`UPDATE business_applications SET status_code = 'rejected', reviewed_by_user_idx = ${reviewer.idx}, reviewed_at = NOW(6) WHERE idx = ${idx}`.execute(trx);
        return 'rejected';
      }
      const [category] = (await sql<{ idx: number }>`SELECT idx FROM categories WHERE idx = ${application.categoryIdx} AND status_code = 'active' LIMIT 1`.execute(trx)).rows;
      if (!category) return 'category_inactive';
      // 신청 잠금과 업체·권한·심사 결과를 한 트랜잭션에 묶어 중복 승인을 막는다.
      const businessIdx = await createWithPublicCode('uq_businesses_business_code', async code => {
        const result = await sql`INSERT INTO businesses (business_code, name, description, phone, address, approval_status, publication_status) VALUES (${code}, ${application.businessName}, ${application.description}, ${application.phone}, ${application.address}, 'approved', 'hidden')`.execute(trx);
        return Number(result.insertId);
      });
      await sql`INSERT INTO business_categories (business_idx, category_idx) VALUES (${businessIdx}, ${application.categoryIdx})`.execute(trx);
      await sql`INSERT INTO business_managers (business_idx, user_idx) VALUES (${businessIdx}, ${application.applicantIdx})`.execute(trx);
      await sql`UPDATE business_applications SET business_idx = ${businessIdx}, status_code = 'approved', reviewed_by_user_idx = ${reviewer.idx}, reviewed_at = NOW(6) WHERE idx = ${idx}`.execute(trx);
      return 'approved';
    });
  }

  async businessExists(idx: number) { return (await sql<{ idx: number }>`SELECT idx FROM businesses WHERE idx = ${idx} AND operational_status <> 'deleted' LIMIT 1`.execute(this.database.db)).rows.length > 0; }
  async userByCode(code: string) { return (await sql<{ idx: number; memberType: string | null; statusCode: string; approvedApplication: number }>`SELECT u.idx,u.member_type AS memberType,u.status_code AS statusCode, EXISTS(SELECT 1 FROM partner_applications p WHERE p.user_idx=u.idx AND p.status_code='approved') AS approvedApplication FROM users u WHERE u.user_code = ${code} LIMIT 1`.execute(this.database.db)).rows[0] ?? null; }
  async managers(businessIdx: number) { return (await sql<{ userCode: string; displayName: string; roleCode: string }>`SELECT u.user_code AS userCode, u.display_name AS displayName, bm.role_code AS roleCode FROM business_managers bm JOIN users u ON u.idx = bm.user_idx WHERE bm.business_idx = ${businessIdx} ORDER BY bm.idx`.execute(this.database.db)).rows; }
  async linkManager(businessIdx: number, userIdx: number) { await sql`INSERT INTO business_managers (business_idx, user_idx) VALUES (${businessIdx}, ${userIdx})`.execute(this.database.db); }
  async unlinkManager(businessIdx: number, userIdx: number) { return sql`DELETE FROM business_managers WHERE business_idx = ${businessIdx} AND user_idx = ${userIdx}`.execute(this.database.db); }
  async managedBusinesses(userIdx: number) { return (await sql<{ businessCode: string; name: string; description: string | null; phone: string | null; address: string | null }>`SELECT b.business_code AS businessCode, b.name, b.description, b.phone, b.address FROM businesses b JOIN business_managers bm ON bm.business_idx = b.idx JOIN users u ON u.idx=bm.user_idx WHERE bm.user_idx = ${userIdx} AND u.member_type='business' AND u.status_code='active' AND EXISTS(SELECT 1 FROM partner_applications p WHERE p.user_idx=u.idx AND p.status_code='approved') AND b.operational_status = 'active' ORDER BY b.idx DESC`.execute(this.database.db)).rows; }
  async managedBusinessIdx(userIdx: number, code: string) { return (await sql<{ idx: number }>`SELECT b.idx FROM businesses b JOIN business_managers bm ON bm.business_idx = b.idx JOIN users u ON u.idx=bm.user_idx WHERE bm.user_idx = ${userIdx} AND u.member_type='business' AND u.status_code='active' AND EXISTS(SELECT 1 FROM partner_applications p WHERE p.user_idx=u.idx AND p.status_code='approved') AND b.business_code = ${code} AND b.operational_status = 'active' LIMIT 1`.execute(this.database.db)).rows[0]?.idx ?? null; }
  async managesIdx(userIdx: number, businessIdx: number) { return (await sql<{ idx: number }>`SELECT bm.idx FROM business_managers bm JOIN businesses b ON b.idx = bm.business_idx JOIN users u ON u.idx=bm.user_idx WHERE bm.user_idx = ${userIdx} AND bm.business_idx = ${businessIdx} AND u.member_type='business' AND u.status_code='active' AND EXISTS(SELECT 1 FROM partner_applications p WHERE p.user_idx=u.idx AND p.status_code='approved') AND b.operational_status = 'active' LIMIT 1`.execute(this.database.db)).rows.length > 0; }
  async updateManagedBusiness(userIdx: number, idx: number, name: string, description: string | null, phone: string | null, address: string | null) { await sql`UPDATE businesses b JOIN business_managers bm ON bm.business_idx = b.idx AND bm.user_idx = ${userIdx} JOIN users u ON u.idx=bm.user_idx SET b.name = ${name}, b.description = ${description}, b.phone = ${phone}, b.address = ${address} WHERE b.idx = ${idx} AND u.member_type='business' AND u.status_code='active' AND EXISTS(SELECT 1 FROM partner_applications p WHERE p.user_idx=u.idx AND p.status_code='approved') AND b.operational_status = 'active'`.execute(this.database.db); }
  async setBusinessOperation(idx: number, status: 'active' | 'suspended' | 'deleted') { await sql`UPDATE businesses SET operational_status = ${status}, publication_status = 'hidden' WHERE idx = ${idx}`.execute(this.database.db); }
}
