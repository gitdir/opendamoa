import { Injectable } from '@nestjs/common';
import { sql } from 'kysely';
import { DatabaseService } from '../database/database.service';
import { createWithPublicCode } from '../public-code/public-code';
import type { BusinessProfile } from './business-profile';
import { registrationCategory } from '../categories/registration-category';

export type ApplicationInput = { categoryIdx: number; businessName: string; description: string | null; phone: string | null; address: string | null };
const jsonValue = (value: unknown): string | null => value == null ? null : typeof value === 'string' ? value : JSON.stringify(value);
const jsonArray = (value: unknown): string[] => { if (value == null) return []; const parsed: unknown = typeof value === 'string' ? JSON.parse(value) : value; return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : []; };

@Injectable()
export class ManagementRepository {
  constructor(private readonly database: DatabaseService) {}

  async categoryActive(idx: number) { return (await sql<{ idx: number }>`SELECT c.idx FROM categories c WHERE c.idx = ${idx} AND ${registrationCategory} LIMIT 1`.execute(this.database.db)).rows.length > 0; }
  async activeAdmin(userIdx: number) { return (await sql<{ idx: number }>`SELECT idx FROM users WHERE idx=${userIdx} AND role_code='admin' AND status_code='active' LIMIT 1`.execute(this.database.db)).rows.length > 0; }
  async approvedBusinessMember(userIdx: number) { return (await sql<{ idx: number }>`SELECT u.idx FROM users u WHERE u.idx=${userIdx} AND u.member_type='business' AND u.status_code='active' AND EXISTS(SELECT 1 FROM partner_applications p WHERE p.user_idx=u.idx AND p.status_code='approved') LIMIT 1`.execute(this.database.db)).rows.length > 0; }
  async createApplication(userIdx: number, input: ApplicationInput) {
    return this.database.db.transaction().execute(async trx => {
      const member = (await sql<{ idx: number }>`SELECT u.idx FROM users u WHERE u.idx=${userIdx} AND u.member_type='business' AND u.status_code='active' AND EXISTS(SELECT 1 FROM partner_applications p WHERE p.user_idx=u.idx AND p.status_code='approved') LIMIT 1 FOR UPDATE`.execute(trx)).rows[0];
      if (!member) return null;
      const result = await sql`INSERT INTO business_applications (applicant_user_idx, category_idx, business_name, description, phone, address) VALUES (${userIdx}, ${input.categoryIdx}, ${input.businessName}, ${input.description}, ${input.phone}, ${input.address})`.execute(trx);
      return Number(result.insertId);
    });
  }
  async createProfileApplication(userIdx: number, input: BusinessProfile, imageUrl: string | null, additionalImages: string[] = []) {
    return this.database.db.transaction().execute(async trx => {
      const member = (await sql<{ idx: number }>`SELECT u.idx FROM users u WHERE u.idx=${userIdx} AND u.member_type='business' AND u.status_code='active' AND EXISTS(SELECT 1 FROM partner_applications p WHERE p.user_idx=u.idx AND p.status_code='approved') LIMIT 1 FOR UPDATE`.execute(trx)).rows[0];
      if (!member) return null;
      const category = (await sql<{ idx: number }>`SELECT c.idx FROM categories c WHERE c.idx=${input.categoryIdx} AND ${registrationCategory} LIMIT 1`.execute(trx)).rows[0];
      if (!category) return 'category_inactive';
      const result = await sql`INSERT INTO business_applications (applicant_user_idx,category_idx,business_name,description,phone,email,contact_mobile,address,postcode,address_detail,latitude,longitude,services,service_regions,keywords,sns_links,representative_image_url) VALUES (${userIdx},${input.categoryIdx},${input.name},${input.description},${input.phone},${input.email},${input.contactMobile},${input.address},${input.postcode},${input.addressDetail},${input.latitude},${input.longitude},${JSON.stringify(input.services)},${JSON.stringify(input.serviceRegions)},${JSON.stringify(input.keywords)},${JSON.stringify(input.snsLinks)},${imageUrl})`.execute(trx);
      const applicationIdx = Number(result.insertId);
      for (const [order, url] of additionalImages.entries()) await sql`INSERT INTO business_application_images (application_idx,image_url,display_order) VALUES (${applicationIdx},${url},${order + 1})`.execute(trx);
      return applicationIdx;
    });
  }
  async myApplications(userIdx: number) {
    return (await sql`SELECT a.idx,a.business_name AS businessName,c.name AS categoryName,a.service_regions AS serviceRegions,a.services,a.status_code AS statusCode,a.rejection_reason AS rejectionReason,a.created_at AS createdAt,(a.representative_image_url IS NOT NULL OR EXISTS(SELECT 1 FROM business_application_images ai WHERE ai.application_idx=a.idx)) AS hasImage FROM business_applications a JOIN categories c ON c.idx=a.category_idx WHERE a.applicant_user_idx=${userIdx} ORDER BY a.idx DESC`.execute(this.database.db)).rows;
  }
  async applicationOwnedBy(idx: number, userIdx: number) { return (await sql<{idx:number}>`SELECT idx FROM business_applications WHERE idx=${idx} AND applicant_user_idx=${userIdx} LIMIT 1`.execute(this.database.db)).rows.length > 0; }
  async publicImageVisible(url: string) {
    const result=await sql<{ visible:number }>`SELECT (EXISTS(SELECT 1 FROM business_images bi JOIN businesses b ON b.idx=bi.business_idx WHERE bi.image_url=${url} AND b.approval_status='approved' AND b.publication_status='published' AND b.operational_status='active') OR EXISTS(SELECT 1 FROM business_portfolio_images pi JOIN business_portfolios p ON p.idx=pi.portfolio_idx JOIN businesses b ON b.idx=p.business_idx WHERE pi.image_url=${url} AND p.visibility_status='published' AND b.approval_status='approved' AND b.publication_status='published' AND b.operational_status='active')) AS visible`.execute(this.database.db);
    return Boolean(result.rows[0]?.visible);
  }
  async imageReferenceCount(url: string) {
    const [row] = (await sql<{ count: number }>`SELECT (SELECT COUNT(*) FROM business_images WHERE image_url=${url}) + (SELECT COUNT(*) FROM business_applications WHERE representative_image_url=${url}) + (SELECT COUNT(*) FROM business_application_images WHERE image_url=${url}) AS count`.execute(this.database.db)).rows;
    return Number(row?.count ?? 0);
  }
  async applicationCards(input: { page: number; keyword: string; status: string }) {
    const conditions = [sql`a.status_code IN ('pending','rejected')`];
    if (input.keyword) {
      const pattern = `%${input.keyword.replace(/[\\%_]/g, value => `\\${value}`)}%`;
      conditions.push(sql`(a.business_name LIKE ${pattern} OR u.display_name LIKE ${pattern} OR u.login_id LIKE ${pattern} OR a.phone LIKE ${pattern} OR a.address LIKE ${pattern})`);
    }
    if (input.status) conditions.push(sql`a.status_code=${input.status}`);
    const where = sql.join(conditions, sql` AND `);
    const total = Number((await sql<{ count: number }>`SELECT COUNT(*) AS count FROM business_applications a JOIN users u ON u.idx=a.applicant_user_idx WHERE ${where}`.execute(this.database.db)).rows[0]?.count ?? 0);
    const pageSize = 20;
    const items = (await sql`SELECT a.idx,a.business_name AS businessName,c.name AS categoryName,u.display_name AS applicantName,u.login_id AS loginId,a.address,a.created_at AS createdAt,a.status_code AS statusCode,(a.representative_image_url IS NOT NULL OR EXISTS(SELECT 1 FROM business_application_images ai WHERE ai.application_idx=a.idx)) AS hasImage FROM business_applications a JOIN users u ON u.idx=a.applicant_user_idx JOIN categories c ON c.idx=a.category_idx WHERE ${where} ORDER BY CASE WHEN a.status_code='pending' THEN 0 ELSE 1 END,a.created_at DESC,a.idx DESC LIMIT ${pageSize} OFFSET ${(input.page - 1) * pageSize}`.execute(this.database.db)).rows;
    return { items, pagination:{ page:input.page,pageSize,total,totalPages:Math.ceil(total / pageSize) } };
  }
  async applicationDetail(idx: number) {
    const item = (await sql`SELECT a.idx,a.category_idx AS categoryIdx,a.business_name AS businessName,c.name AS categoryName,u.display_name AS applicantName,u.login_id AS loginId,a.description,a.phone,a.email,a.contact_mobile AS contactMobile,a.postcode,a.address,a.address_detail AS addressDetail,a.services,a.service_regions AS serviceRegions,a.keywords,a.sns_links AS snsLinks,a.status_code AS statusCode,a.rejection_reason AS rejectionReason,a.created_at AS createdAt,a.reviewed_at AS reviewedAt FROM business_applications a JOIN users u ON u.idx=a.applicant_user_idx JOIN categories c ON c.idx=a.category_idx WHERE a.idx=${idx} LIMIT 1`.execute(this.database.db)).rows[0];
    if (!item) return null;
    const images = (await sql<{ idx: number; displayOrder: number; url: string }>`SELECT idx,display_order AS displayOrder,image_url AS url FROM business_application_images WHERE application_idx=${idx} ORDER BY display_order,idx`.execute(this.database.db)).rows;
    const representative = (await sql<{ imageUrl: string | null }>`SELECT representative_image_url AS imageUrl FROM business_applications WHERE idx=${idx}`.execute(this.database.db)).rows[0]?.imageUrl;
    return { ...item, images:[...(representative ? [{ idx:0,displayOrder:0,url:representative }] : []),...images] };
  }
  async applicationImage(idx: number) { return (await sql<{ imageUrl: string | null }>`SELECT COALESCE(a.representative_image_url,(SELECT ai.image_url FROM business_application_images ai WHERE ai.application_idx=a.idx ORDER BY ai.display_order,ai.idx LIMIT 1)) AS imageUrl FROM business_applications a WHERE a.idx=${idx} LIMIT 1`.execute(this.database.db)).rows[0]?.imageUrl ?? null; }
  async applicationExtraImage(applicationIdx: number, imageIdx: number) { return (await sql<{ imageUrl: string }>`SELECT image_url AS imageUrl FROM business_application_images WHERE application_idx=${applicationIdx} AND idx=${imageIdx} LIMIT 1`.execute(this.database.db)).rows[0]?.imageUrl ?? null; }

  async updateApplication(idx: number, input: BusinessProfile, images: Array<{ idx?: number; newIndex?: number; representative: boolean }>, newUrls: string[]) {
    return this.database.db.transaction().execute(async trx => {
      const application = (await sql<{ statusCode:string; representativeUrl:string | null }>`SELECT status_code AS statusCode,representative_image_url AS representativeUrl FROM business_applications WHERE idx=${idx} FOR UPDATE`.execute(trx)).rows[0];
      if (!application) return 'missing';
      if (application.statusCode === 'approved') return 'reviewed';
      const category = (await sql<{idx:number}>`SELECT idx FROM categories WHERE idx=${input.categoryIdx} AND status_code='active' LIMIT 1`.execute(trx)).rows[0];
      if (!category) return 'category_inactive';
      const existing = (await sql<{idx:number;url:string}>`SELECT idx,image_url AS url FROM business_application_images WHERE application_idx=${idx} FOR UPDATE`.execute(trx)).rows;
      const byId = new Map<number,string>(existing.map(image => [Number(image.idx), image.url]));
      const retained = new Set<number>();
      const urls: string[] = [];
      for (const image of images) {
        if (image.idx === 0) { if (!application.representativeUrl || retained.has(0)) return 'invalid_images'; retained.add(0); urls.push(application.representativeUrl); }
        else if (image.idx !== undefined) { if (!byId.has(image.idx) || retained.has(image.idx)) return 'invalid_images'; retained.add(image.idx); urls.push(byId.get(image.idx)!); }
        else if (image.newIndex !== undefined && Number.isSafeInteger(image.newIndex) && image.newIndex >= 0 && image.newIndex < newUrls.length) urls.push(newUrls[image.newIndex]);
        else return 'invalid_images';
      }
      if (urls.length > 5 || new Set(urls).size !== urls.length || (urls.length > 0 && images.filter(image => image.representative).length !== 1)) return 'invalid_images';
      const representativeIndex = images.findIndex(image => image.representative);
      const representativeUrl = representativeIndex >= 0 ? urls[representativeIndex] : null;
      // 관리자가 기준 주소를 고치면 기존 좌표는 더 이상 검증된 위치가 아니므로 비운다.
      await sql`UPDATE business_applications SET category_idx=${input.categoryIdx},business_name=${input.name},description=${input.description},phone=${input.phone},email=${input.email},contact_mobile=${input.contactMobile},postcode=${input.postcode},latitude=IF(NOT(address <=> ${input.address}),NULL,latitude),longitude=IF(NOT(address <=> ${input.address}),NULL,longitude),address=${input.address},address_detail=${input.addressDetail},services=${JSON.stringify(input.services)},service_regions=${JSON.stringify(input.serviceRegions)},keywords=${JSON.stringify(input.keywords)},sns_links=${JSON.stringify(input.snsLinks)},representative_image_url=${representativeUrl} WHERE idx=${idx}`.execute(trx);
      await sql`DELETE FROM business_application_images WHERE application_idx=${idx}`.execute(trx);
      let order = 1;
      for (const [position,url] of urls.entries()) if (position !== representativeIndex) await sql`INSERT INTO business_application_images (application_idx,image_url,display_order) VALUES (${idx},${url},${order++})`.execute(trx);
      return { removed:[...(application.representativeUrl ? [application.representativeUrl] : []),...existing.map(image => image.url)].filter(url => !urls.includes(url)) };
    });
  }

  async reviewApplication(idx: number, reviewerCode: string, decision: 'approved' | 'rejected', reason?: string) {
    return this.database.db.transaction().execute(async trx => {
      const [application] = (await sql<{ applicantIdx: number; memberType: string; categoryIdx: number; businessName: string; description: string | null; phone: string | null; email: string | null; contactMobile: string | null; postcode: string | null; address: string | null; addressDetail: string | null; latitude: number | null; longitude: number | null; services: unknown; serviceRegions: unknown; keywords: unknown; snsLinks: unknown; imageUrl: string | null; statusCode: string }>`SELECT a.applicant_user_idx AS applicantIdx,u.member_type AS memberType,a.category_idx AS categoryIdx,a.business_name AS businessName,a.description,a.phone,a.email,a.contact_mobile AS contactMobile,a.postcode,a.address,a.address_detail AS addressDetail,a.latitude,a.longitude,a.services,a.service_regions AS serviceRegions,a.keywords,a.sns_links AS snsLinks,a.representative_image_url AS imageUrl,a.status_code AS statusCode FROM business_applications a JOIN users u ON u.idx=a.applicant_user_idx WHERE a.idx = ${idx} FOR UPDATE`.execute(trx)).rows;
      if (!application) return 'missing';
      if (application.statusCode !== 'pending') return 'reviewed';
      if (application.memberType !== 'business' || !(await sql<{ idx: number }>`SELECT idx FROM partner_applications WHERE user_idx=${application.applicantIdx} AND status_code='approved' LIMIT 1`.execute(trx)).rows.length) return 'member_type_invalid';
      const [reviewer] = (await sql<{ idx: number }>`SELECT idx FROM users WHERE user_code = ${reviewerCode} AND role_code = 'admin' AND status_code = 'active' LIMIT 1`.execute(trx)).rows;
      if (!reviewer) return 'reviewer_missing';
      if (decision === 'rejected') {
        await sql`UPDATE business_applications SET status_code = 'rejected', rejection_reason=${reason ?? null}, reviewed_by_user_idx = ${reviewer.idx}, reviewed_at = NOW(6) WHERE idx = ${idx}`.execute(trx);
        return 'rejected';
      }
      const [category] = (await sql<{ idx: number }>`SELECT idx FROM categories WHERE idx = ${application.categoryIdx} AND status_code = 'active' LIMIT 1`.execute(trx)).rows;
      if (!category) return 'category_inactive';
      // 신청 잠금과 업체·권한·심사 결과를 한 트랜잭션에 묶어 중복 승인을 막는다.
      const businessIdx = await createWithPublicCode('uq_businesses_business_code', async code => {
        const result = await sql`INSERT INTO businesses (business_code, name, description, phone, email, contact_mobile, postcode, address, address_detail, latitude, longitude, service_regions, keywords, sns_links, approval_status, publication_status) VALUES (${code}, ${application.businessName}, ${application.description}, ${application.phone}, ${application.email}, ${application.contactMobile}, ${application.postcode}, ${application.address}, ${application.addressDetail}, ${application.latitude}, ${application.longitude}, ${jsonValue(application.serviceRegions)}, ${jsonValue(application.keywords)}, ${jsonValue(application.snsLinks)}, 'approved', 'hidden')`.execute(trx);
        return Number(result.insertId);
      });
      await sql`INSERT INTO business_categories (business_idx, category_idx) VALUES (${businessIdx}, ${application.categoryIdx})`.execute(trx);
      const services = jsonArray(application.services);
      for (const [order, service] of services.entries()) await sql`INSERT INTO business_services (business_idx,name,display_order) VALUES (${businessIdx},${service},${order})`.execute(trx);
      if (application.imageUrl) await sql`INSERT INTO business_images (business_idx,image_url,alt_text,image_role,display_order) VALUES (${businessIdx},${application.imageUrl},${application.businessName},'representative',0)`.execute(trx);
      const extraImages = (await sql<{ imageUrl: string; displayOrder: number }>`SELECT image_url AS imageUrl,display_order AS displayOrder FROM business_application_images WHERE application_idx=${idx} ORDER BY display_order,idx`.execute(trx)).rows;
      for (const image of extraImages) await sql`INSERT INTO business_images (business_idx,image_url,alt_text,image_role,display_order) VALUES (${businessIdx},${image.imageUrl},${application.businessName},${application.imageUrl ? 'gallery' : image.displayOrder === 1 ? 'representative' : 'gallery'},${image.displayOrder})`.execute(trx);
      await sql`INSERT INTO business_managers (business_idx, user_idx) VALUES (${businessIdx}, ${application.applicantIdx})`.execute(trx);
      await sql`UPDATE business_applications SET business_idx = ${businessIdx}, status_code = 'approved', reviewed_by_user_idx = ${reviewer.idx}, reviewed_at = NOW(6) WHERE idx = ${idx}`.execute(trx);
      return 'approved';
    });
  }

  async businessExists(idx: number) { return (await sql<{ idx: number }>`SELECT idx FROM businesses WHERE idx = ${idx} AND operational_status <> 'deleted' LIMIT 1`.execute(this.database.db)).rows.length > 0; }
  async userByCode(code: string) { return (await sql<{ idx: number; memberType: string | null; statusCode: string; approvedApplication: number }>`SELECT u.idx,u.member_type AS memberType,u.status_code AS statusCode, EXISTS(SELECT 1 FROM partner_applications p WHERE p.user_idx=u.idx AND p.status_code='approved') AS approvedApplication FROM users u WHERE u.user_code = ${code} LIMIT 1`.execute(this.database.db)).rows[0] ?? null; }
  async managers(businessIdx: number) { return (await sql<{ userCode: string; displayName: string; roleCode: string }>`SELECT u.user_code AS userCode, u.display_name AS displayName, bm.role_code AS roleCode FROM business_managers bm JOIN users u ON u.idx = bm.user_idx WHERE bm.business_idx = ${businessIdx} ORDER BY bm.idx`.execute(this.database.db)).rows; }
  async managerOptions(businessIdx: number) {
    const [available, assigned] = await Promise.all([
      sql<{ userCode: string; loginId: string; displayName: string }>`SELECT u.user_code AS userCode,u.login_id AS loginId,u.display_name AS displayName FROM users u WHERE u.member_type='business' AND u.status_code='active' AND EXISTS(SELECT 1 FROM partner_applications p WHERE p.user_idx=u.idx AND p.status_code='approved') ORDER BY u.login_id,u.idx`.execute(this.database.db),
      sql<{ userCode: string; eligible: number }>`SELECT u.user_code AS userCode,(u.status_code='active' AND EXISTS(SELECT 1 FROM partner_applications p WHERE p.user_idx=u.idx AND p.status_code='approved')) AS eligible FROM business_managers bm JOIN users u ON u.idx=bm.user_idx WHERE bm.business_idx=${businessIdx} AND u.member_type='business' ORDER BY bm.idx`.execute(this.database.db),
    ]);
    return { available:available.rows, assigned:assigned.rows };
  }
  async replaceBusinessManagers(businessIdx: number, codes: string[]): Promise<'saved' | 'missing' | 'conflict' | 'invalid'> {
    return this.database.db.transaction().execute(async trx => {
      const business = (await sql`SELECT idx FROM businesses WHERE idx=${businessIdx} AND operational_status<>'deleted' LIMIT 1 FOR UPDATE`.execute(trx)).rows[0];
      if (!business) return 'missing';
      const assigned = (await sql<{ userIdx: number; userCode: string; eligible: number }>`SELECT bm.user_idx AS userIdx,u.user_code AS userCode,(u.status_code='active' AND EXISTS(SELECT 1 FROM partner_applications p WHERE p.user_idx=u.idx AND p.status_code='approved')) AS eligible FROM business_managers bm JOIN users u ON u.idx=bm.user_idx WHERE bm.business_idx=${businessIdx} AND u.member_type='business' FOR UPDATE`.execute(trx)).rows;
      if (assigned.length > 3 || assigned.some(row => !row.eligible)) return 'conflict';
      const selected = codes.length ? (await sql<{ idx: number; userCode: string }>`SELECT u.idx,u.user_code AS userCode FROM users u WHERE u.user_code IN (${sql.join(codes.map(code => sql`${code}`))}) AND u.member_type='business' AND u.status_code='active' AND EXISTS(SELECT 1 FROM partner_applications p WHERE p.user_idx=u.idx AND p.status_code='approved') FOR UPDATE`.execute(trx)).rows : [];
      if (selected.length !== codes.length) return 'invalid';
      const selectedCodes = new Set(codes);
      for (const row of assigned) if (!selectedCodes.has(row.userCode)) await sql`DELETE FROM business_managers WHERE business_idx=${businessIdx} AND user_idx=${row.userIdx}`.execute(trx);
      const assignedCodes = new Set(assigned.map(row => row.userCode));
      for (const row of selected) if (!assignedCodes.has(row.userCode)) await sql`INSERT INTO business_managers (business_idx,user_idx) VALUES (${businessIdx},${row.idx})`.execute(trx);
      return 'saved';
    });
  }
  async linkManager(businessIdx: number, userIdx: number) {
    return this.database.db.transaction().execute(async trx => {
      await sql`SELECT idx FROM businesses WHERE idx=${businessIdx} LIMIT 1 FOR UPDATE`.execute(trx);
      const count = Number((await sql<{ count: number }>`SELECT COUNT(*) AS count FROM business_managers bm JOIN users u ON u.idx=bm.user_idx WHERE bm.business_idx=${businessIdx} AND u.member_type='business'`.execute(trx)).rows[0]?.count ?? 0);
      if (count >= 3) return 'limit';
      await sql`INSERT INTO business_managers (business_idx,user_idx) VALUES (${businessIdx},${userIdx})`.execute(trx);
      return 'linked';
    });
  }
  async unlinkManager(businessIdx: number, userIdx: number) { return sql`DELETE FROM business_managers WHERE business_idx = ${businessIdx} AND user_idx = ${userIdx}`.execute(this.database.db); }
  async managedBusinesses(userIdx: number, monthStartUtc: string, nextMonthUtc: string) {
    // KST 월 경계는 서비스에서 UTC로 변환한다. 기존 누적 수는 업체 카운터를 사용하고 월간 수는 실제 이벤트만 센다.
    const monthly = sql`(SELECT COUNT(*) FROM business_stat_events e WHERE e.business_idx=b.idx AND e.event_type='phone_click' AND e.occurred_at>=${monthStartUtc} AND e.occurred_at<${nextMonthUtc})`;
    const image = sql`(SELECT bi.image_url FROM business_images bi WHERE bi.business_idx=b.idx ORDER BY (bi.image_role='representative') DESC,bi.display_order,bi.idx LIMIT 1)`;
    const categories = sql`(SELECT GROUP_CONCAT(c.name ORDER BY bc.idx SEPARATOR ', ') FROM business_categories bc JOIN categories c ON c.idx=bc.category_idx WHERE bc.business_idx=b.idx)`;
    const services = sql`(SELECT GROUP_CONCAT(bs.name ORDER BY bs.display_order,bs.idx SEPARATOR ', ') FROM business_services bs WHERE bs.business_idx=b.idx)`;
    if (await this.activeAdmin(userIdx)) return (await sql`SELECT b.business_code AS businessCode,b.name,b.description,b.phone,b.service_regions AS serviceRegions,b.approval_status AS approvalStatus,b.publication_status AS publicationStatus,b.operational_status AS operationalStatus,DATE_FORMAT(b.paid_until,'%Y-%m-%dT%H:%i:%s.%fZ') AS paidUntil,EXISTS(SELECT 1 FROM paid_business_applications pa WHERE pa.business_idx=b.idx AND pa.status_code='pending') AS hasPendingPaidApplication,b.phone_click_count AS phoneClickCount,${monthly} AS monthlyPhoneClickCount,${image} AS representativeImageUrl,${categories} AS categoryNames,${services} AS serviceNames FROM businesses b WHERE b.operational_status<>'deleted' ORDER BY b.idx DESC`.execute(this.database.db)).rows;
    return (await sql`SELECT b.business_code AS businessCode,b.name,b.description,b.phone,b.service_regions AS serviceRegions,b.approval_status AS approvalStatus,b.publication_status AS publicationStatus,b.operational_status AS operationalStatus,DATE_FORMAT(b.paid_until,'%Y-%m-%dT%H:%i:%s.%fZ') AS paidUntil,EXISTS(SELECT 1 FROM paid_business_applications pa WHERE pa.business_idx=b.idx AND pa.status_code='pending') AS hasPendingPaidApplication,b.phone_click_count AS phoneClickCount,${monthly} AS monthlyPhoneClickCount,${image} AS representativeImageUrl,${categories} AS categoryNames,${services} AS serviceNames FROM businesses b JOIN business_managers bm ON bm.business_idx=b.idx JOIN users u ON u.idx=bm.user_idx WHERE bm.user_idx=${userIdx} AND u.status_code='active' AND (u.member_type='general' OR (u.member_type='business' AND EXISTS(SELECT 1 FROM partner_applications p WHERE p.user_idx=u.idx AND p.status_code='approved'))) AND b.operational_status='active' ORDER BY b.idx DESC`.execute(this.database.db)).rows;
  }

  async setManagedPublication(userIdx: number, code: string, status: 'published' | 'hidden') {
    return this.database.db.transaction().execute(async trx => {
      const row = (await sql<{idx:number;approvalStatus:string;operationalStatus:string}>`SELECT b.idx,b.approval_status AS approvalStatus,b.operational_status AS operationalStatus FROM businesses b JOIN users u ON u.idx=${userIdx} WHERE b.business_code=${code} AND u.status_code='active' AND (u.role_code='admin' OR (b.operational_status='active' AND EXISTS(SELECT 1 FROM business_managers bm WHERE bm.business_idx=b.idx AND bm.user_idx=u.idx) AND (u.member_type='general' OR (u.member_type='business' AND EXISTS(SELECT 1 FROM partner_applications p WHERE p.user_idx=u.idx AND p.status_code='approved'))))) LIMIT 1 FOR UPDATE`.execute(trx)).rows[0];
      if (!row) return 'forbidden' as const;
      if (row.approvalStatus !== 'approved' || row.operationalStatus !== 'active') return 'ineligible' as const;
      await sql`UPDATE businesses SET publication_status=${status} WHERE idx=${row.idx}`.execute(trx);
      return 'saved' as const;
    });
  }
  async managedBusinessIdx(userIdx: number, code: string) {
    if (await this.activeAdmin(userIdx)) return (await sql<{ idx: number }>`SELECT idx FROM businesses WHERE business_code=${code} LIMIT 1`.execute(this.database.db)).rows[0]?.idx ?? null;
    return (await sql<{ idx: number }>`SELECT b.idx FROM businesses b JOIN business_managers bm ON bm.business_idx=b.idx JOIN users u ON u.idx=bm.user_idx WHERE bm.user_idx=${userIdx} AND u.status_code='active' AND (u.member_type='general' OR (u.member_type='business' AND EXISTS(SELECT 1 FROM partner_applications p WHERE p.user_idx=u.idx AND p.status_code='approved'))) AND b.business_code=${code} AND b.operational_status='active' LIMIT 1`.execute(this.database.db)).rows[0]?.idx ?? null;
  }
  async managedBusinessProfile(idx: number) {
    const business = (await sql`SELECT business_code AS businessCode,name,description,phone,email,contact_mobile AS contactMobile,postcode,address,address_detail AS addressDetail,latitude,longitude,service_regions AS serviceRegions,keywords,sns_links AS snsLinks,approval_status AS approvalStatus,publication_status AS publicationStatus FROM businesses WHERE idx=${idx} LIMIT 1`.execute(this.database.db)).rows[0];
    if (!business) return null;
    const [categories, services, images] = await Promise.all([
      sql<{ categoryIdx: number }>`SELECT category_idx AS categoryIdx FROM business_categories WHERE business_idx=${idx} ORDER BY idx`.execute(this.database.db),
      sql<{ name: string }>`SELECT name FROM business_services WHERE business_idx=${idx} ORDER BY display_order,idx`.execute(this.database.db),
      sql<{ url: string; role: string }>`SELECT image_url AS url,image_role AS role FROM business_images WHERE business_idx=${idx} ORDER BY display_order,idx`.execute(this.database.db),
    ]);
    return { ...business, categoryIdx: categories.rows[0]?.categoryIdx ?? null, services: services.rows.map(row => row.name), images: images.rows, representativeImageUrl: images.rows.find(row => row.role === 'representative')?.url ?? null };
  }
  async updateManagedProfile(userIdx: number, idx: number, input: BusinessProfile, imageUrl?: string) {
    return this.database.db.transaction().execute(async trx => {
      const authorized = (await sql<{ idx: number }>`SELECT b.idx FROM businesses b JOIN users u ON u.idx=${userIdx} WHERE b.idx=${idx} AND u.status_code='active' AND (u.role_code='admin' OR (b.operational_status='active' AND EXISTS(SELECT 1 FROM business_managers bm WHERE bm.business_idx=b.idx AND bm.user_idx=u.idx) AND (u.member_type='general' OR (u.member_type='business' AND EXISTS(SELECT 1 FROM partner_applications p WHERE p.user_idx=u.idx AND p.status_code='approved'))))) LIMIT 1 FOR UPDATE`.execute(trx)).rows[0];
      if (!authorized) return false;
      const category = (await sql<{ idx: number }>`SELECT idx FROM categories WHERE idx=${input.categoryIdx} AND status_code='active' LIMIT 1`.execute(trx)).rows[0];
      if (!category) return 'category_inactive';
      await sql`UPDATE businesses SET name=${input.name},description=${input.description},phone=${input.phone},email=${input.email},contact_mobile=${input.contactMobile},postcode=${input.postcode},address=${input.address},address_detail=${input.addressDetail},latitude=${input.latitude},longitude=${input.longitude},service_regions=${JSON.stringify(input.serviceRegions)},keywords=${JSON.stringify(input.keywords)},sns_links=${JSON.stringify(input.snsLinks)} WHERE idx=${idx}`.execute(trx);
      const categoryRows = (await sql<{ idx: number; categoryIdx: number }>`SELECT idx,category_idx AS categoryIdx FROM business_categories WHERE business_idx=${idx} ORDER BY idx FOR UPDATE`.execute(trx)).rows;
      if (!categoryRows.length) await sql`INSERT INTO business_categories (business_idx,category_idx) VALUES (${idx},${category.idx})`.execute(trx);
      else if (categoryRows[0].categoryIdx !== category.idx) {
        if (categoryRows.some(row => row.categoryIdx === category.idx)) await sql`DELETE FROM business_categories WHERE idx=${categoryRows[0].idx}`.execute(trx);
        else await sql`UPDATE business_categories SET category_idx=${category.idx} WHERE idx=${categoryRows[0].idx}`.execute(trx);
      }
      await sql`DELETE FROM business_services WHERE business_idx=${idx}`.execute(trx);
      for (const [order, service] of input.services.entries()) await sql`INSERT INTO business_services (business_idx,name,display_order) VALUES (${idx},${service},${order})`.execute(trx);
      if (imageUrl) {
        await sql`DELETE FROM business_images WHERE business_idx=${idx} AND image_role='representative'`.execute(trx);
        await sql`INSERT INTO business_images (business_idx,image_url,alt_text,image_role,display_order) VALUES (${idx},${imageUrl},${input.name},'representative',0)`.execute(trx);
      }
      return true;
    });
  }
  async managesIdx(userIdx: number, businessIdx: number) {
    if (await this.activeAdmin(userIdx)) return await this.businessExists(businessIdx);
    return (await sql<{ idx: number }>`SELECT bm.idx FROM business_managers bm JOIN businesses b ON b.idx=bm.business_idx JOIN users u ON u.idx=bm.user_idx WHERE bm.user_idx=${userIdx} AND bm.business_idx=${businessIdx} AND u.status_code='active' AND (u.member_type='general' OR (u.member_type='business' AND EXISTS(SELECT 1 FROM partner_applications p WHERE p.user_idx=u.idx AND p.status_code='approved'))) AND b.operational_status='active' LIMIT 1`.execute(this.database.db)).rows.length > 0;
  }
  async updateAdminManagedBusiness(idx: number, name: string, description: string | null, phone: string | null, address: string | null) { await sql`UPDATE businesses SET name=${name},description=${description},phone=${phone},address=${address} WHERE idx=${idx}`.execute(this.database.db); }
  async updateManagedBusiness(userIdx: number, idx: number, name: string, description: string | null, phone: string | null, address: string | null) { await sql`UPDATE businesses b JOIN business_managers bm ON bm.business_idx=b.idx AND bm.user_idx=${userIdx} JOIN users u ON u.idx=bm.user_idx SET b.name=${name},b.description=${description},b.phone=${phone},b.address=${address} WHERE b.idx=${idx} AND u.status_code='active' AND (u.member_type='general' OR (u.member_type='business' AND EXISTS(SELECT 1 FROM partner_applications p WHERE p.user_idx=u.idx AND p.status_code='approved'))) AND b.operational_status='active'`.execute(this.database.db); }
  async setBusinessOperation(idx: number, status: 'active' | 'suspended' | 'deleted') { await sql`UPDATE businesses SET operational_status = ${status}, publication_status = 'hidden' WHERE idx = ${idx}`.execute(this.database.db); }
}
