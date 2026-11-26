import { BadRequestException, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { sql, type Transaction } from 'kysely';
import { registrationCategory } from '../../categories/registration-category';
import { DatabaseService } from '../../database/database.service';
import type { BusinessInput } from './admin-business.types';

export type AdminBusinessRow = { idx: number; businessCode: string; name: string; description: string | null; phone: string | null; contactMobile: string | null; serviceRegions: unknown; keywords: unknown; snsLinks: unknown; email: string | null; websiteUrl: string | null; postcode: string | null; address: string | null; addressDetail: string | null; latitude: string | null; longitude: string | null; kakaoPlaceId: string | null; approvalStatus: string; publicationStatus: string; operationalStatus: string };

@Injectable()
export class AdminBusinessRepository {
  constructor(private readonly database: DatabaseService) {}

  async searchNames(keyword: string) {
    const pattern = `%${keyword.replace(/[%_]/g, '')}%`;
    return (await sql<{ idx: number; name: string }>`SELECT idx,name FROM businesses WHERE operational_status='active' AND name LIKE ${pattern} ORDER BY idx DESC LIMIT 50`.execute(this.database.db)).rows;
  }

  async list(): Promise<AdminBusinessRow[]> {
    return (await sql<AdminBusinessRow>`SELECT idx, business_code AS businessCode, name, description, phone, contact_mobile AS contactMobile, service_regions AS serviceRegions, keywords, sns_links AS snsLinks, email, website_url AS websiteUrl, postcode, address, address_detail AS addressDetail, latitude, longitude, kakao_place_id AS kakaoPlaceId, approval_status AS approvalStatus, publication_status AS publicationStatus, operational_status AS operationalStatus FROM businesses ORDER BY idx DESC LIMIT 200`.execute(this.database.db)).rows;
  }

  async cards(filters: { page: number; keyword: string; categoryIdx: number | null; source: string; approval: string; publication: string; sort: string }) {
    const conditions = [sql`1=1`];
    if (filters.keyword) {
      const pattern = `%${filters.keyword.replace(/[\\%_]/g, value => `\\${value}`)}%`;
      conditions.push(sql`(b.name LIKE ${pattern} OR b.phone LIKE ${pattern} OR b.address LIKE ${pattern})`);
    }
    if (filters.categoryIdx) conditions.push(sql`(EXISTS (SELECT 1 FROM business_categories bc WHERE bc.business_idx=b.idx AND bc.category_idx=${filters.categoryIdx}) OR (EXISTS (SELECT 1 FROM categories c WHERE c.idx=${filters.categoryIdx} AND c.code='signs') AND EXISTS (SELECT 1 FROM legacy_sign_mappings lm WHERE lm.business_idx=b.idx)))`);
    if (filters.approval) conditions.push(sql`b.approval_status=${filters.approval}`);
    if (filters.publication) conditions.push(sql`b.publication_status=${filters.publication}`);
    if (filters.source === 'legacy') conditions.push(sql`EXISTS (SELECT 1 FROM legacy_sign_mappings lm WHERE lm.business_idx=b.idx)`);
    if (filters.source === 'application') conditions.push(sql`NOT EXISTS (SELECT 1 FROM legacy_sign_mappings lm WHERE lm.business_idx=b.idx) AND (EXISTS (SELECT 1 FROM business_applications ba WHERE ba.business_idx=b.idx) OR EXISTS (SELECT 1 FROM partner_applications pa WHERE pa.business_idx=b.idx))`);
    if (filters.source === 'other') conditions.push(sql`NOT EXISTS (SELECT 1 FROM legacy_sign_mappings lm WHERE lm.business_idx=b.idx) AND NOT EXISTS (SELECT 1 FROM business_applications ba WHERE ba.business_idx=b.idx) AND NOT EXISTS (SELECT 1 FROM partner_applications pa WHERE pa.business_idx=b.idx)`);
    const where = sql.join(conditions, sql` AND `);
    const order = ({ latest:sql`b.created_at DESC,b.idx DESC`, oldest:sql`b.created_at ASC,b.idx ASC`, name:sql`b.name ASC,b.idx DESC`, views:sql`b.detail_view_count DESC,b.idx DESC`, phones:sql`b.phone_click_count DESC,b.idx DESC` } as const)[filters.sort as 'latest'];
    const total = Number((await sql<{ count: number }>`SELECT COUNT(*) AS count FROM businesses b WHERE ${where}`.execute(this.database.db)).rows[0]?.count ?? 0);
    const pageSize = 20;
    const offset = (filters.page - 1) * pageSize;
    const rows = (await sql<AdminBusinessRow & { createdAt: Date; detailViewCount: number; minihomeViewCount: number; phoneClickCount: number; registrationSource: string }>`
      SELECT b.idx,b.business_code AS businessCode,b.name,b.description,b.phone,b.contact_mobile AS contactMobile,b.service_regions AS serviceRegions,b.keywords,b.sns_links AS snsLinks,b.email,b.website_url AS websiteUrl,b.postcode,b.address,b.address_detail AS addressDetail,b.latitude,b.longitude,b.kakao_place_id AS kakaoPlaceId,b.approval_status AS approvalStatus,b.publication_status AS publicationStatus,b.operational_status AS operationalStatus,b.created_at AS createdAt,b.detail_view_count AS detailViewCount,b.minihome_view_count AS minihomeViewCount,b.phone_click_count AS phoneClickCount,
      CASE WHEN EXISTS (SELECT 1 FROM legacy_sign_mappings lm WHERE lm.business_idx=b.idx) THEN 'legacy' WHEN EXISTS (SELECT 1 FROM business_applications ba WHERE ba.business_idx=b.idx) OR EXISTS (SELECT 1 FROM partner_applications pa WHERE pa.business_idx=b.idx) THEN 'application' ELSE 'other' END AS registrationSource
      FROM businesses b WHERE ${where} ORDER BY ${order} LIMIT ${pageSize} OFFSET ${offset}`.execute(this.database.db)).rows;
    if (!rows.length) return { items: [], pagination: { page: filters.page, pageSize, total, totalPages: Math.ceil(total / pageSize) } };
    const ids = sql.join(rows.map(row => sql`${row.idx}`));
    const [images, categories] = await Promise.all([
      sql<{ businessIdx: number; url: string }>`SELECT business_idx AS businessIdx,image_url AS url FROM business_images WHERE business_idx IN (${ids}) ORDER BY business_idx,(image_role='representative') DESC,display_order,idx`.execute(this.database.db),
      sql<{ businessIdx: number; names: string }>`SELECT bc.business_idx AS businessIdx,GROUP_CONCAT(c.name ORDER BY c.display_order,c.idx SEPARATOR ', ') AS names FROM business_categories bc JOIN categories c ON c.idx=bc.category_idx WHERE bc.business_idx IN (${ids}) GROUP BY bc.business_idx`.execute(this.database.db),
    ]);
    const imageByBusiness = new Map<number, string>();
    for (const image of images.rows) if (!imageByBusiness.has(Number(image.businessIdx))) imageByBusiness.set(Number(image.businessIdx), image.url);
    const categoriesByBusiness = new Map(categories.rows.map(row => [Number(row.businessIdx), row.names]));
    return { items: rows.map(row => ({ ...row, representativeImageUrl:imageByBusiness.get(Number(row.idx)) ?? null, categoryNames:categoriesByBusiness.get(Number(row.idx)) ?? null })), pagination: { page: filters.page, pageSize, total, totalPages: Math.ceil(total / pageSize) } };
  }

  async find(idx: number): Promise<AdminBusinessRow | null> {
    return (await sql<AdminBusinessRow>`SELECT idx, business_code AS businessCode, name, description, phone, contact_mobile AS contactMobile, service_regions AS serviceRegions, keywords, sns_links AS snsLinks, email, website_url AS websiteUrl, postcode, address, address_detail AS addressDetail, latitude, longitude, kakao_place_id AS kakaoPlaceId, approval_status AS approvalStatus, publication_status AS publicationStatus, operational_status AS operationalStatus FROM businesses WHERE idx = ${idx} LIMIT 1`.execute(this.database.db)).rows[0] ?? null;
  }

  async setPublication(idx: number, status: 'published' | 'hidden') {
    return this.database.db.transaction().execute(async trx => {
      const business = (await sql<{ approvalStatus: string; operationalStatus: string }>`SELECT approval_status AS approvalStatus,operational_status AS operationalStatus FROM businesses WHERE idx=${idx} LIMIT 1 FOR UPDATE`.execute(trx)).rows[0];
      if (!business) return 'missing' as const;
      if (status === 'published' && (business.approvalStatus !== 'approved' || business.operationalStatus !== 'active')) return 'ineligible' as const;
      await sql`UPDATE businesses SET publication_status=${status} WHERE idx=${idx}`.execute(trx);
      return 'saved' as const;
    });
  }

  async detail(idx: number) {
    const business = await this.find(idx);
    if (!business) return null;
    const [categories, services, images, miniHome] = await Promise.all([
      // 레거시 간판 업체는 별도 매핑만 있으므로 관리자 편집 화면에도 간판집 분류를 표시한다.
      sql<{ categoryIdx: number }>`SELECT category_idx AS categoryIdx FROM business_categories WHERE business_idx = ${idx}
        UNION SELECT c.idx AS categoryIdx FROM categories c WHERE c.code = 'signs' AND c.status_code = 'active'
        AND EXISTS (SELECT 1 FROM legacy_sign_mappings lm WHERE lm.business_idx = ${idx})
        ORDER BY categoryIdx`.execute(this.database.db),
      sql<{ name: string }>`SELECT name FROM business_services WHERE business_idx = ${idx} ORDER BY display_order, idx`.execute(this.database.db),
      sql<{ url: string; altText: string; role: string; displayOrder: number }>`SELECT image_url AS url, alt_text AS altText, image_role AS role, display_order AS displayOrder FROM business_images WHERE business_idx = ${idx} ORDER BY display_order, idx`.execute(this.database.db),
      sql<{ visibilityStatus: string }>`SELECT visibility_status AS visibilityStatus FROM business_minihomes WHERE business_idx = ${idx}`.execute(this.database.db),
    ]);
    return { ...business, miniHomeEnabled: (miniHome.rows[0]?.visibilityStatus ?? 'published') === 'published', categoryIds: categories.rows.map(row => row.categoryIdx), services: services.rows.map(row => row.name), images: images.rows };
  }

  async existingActiveCategories(ids: number[], registration = false): Promise<number> {
    if (!ids.length) return 0;
    const keys = sql.join(ids.map(id => sql`${id}`));
    const eligible = registration ? registrationCategory : sql`c.status_code = 'active'`;
    const result = await sql<{ count: number }>`SELECT COUNT(*) AS count FROM categories c WHERE ${eligible} AND c.idx IN (${keys})`.execute(this.database.db);
    return Number(result.rows[0]?.count ?? 0);
  }

  async representativeImage(idx: number) {
    return (await sql<{ url: string }>`SELECT image_url AS url FROM business_images WHERE business_idx=${idx} AND image_role='representative' ORDER BY display_order,idx LIMIT 1`.execute(this.database.db)).rows[0]?.url ?? null;
  }
  async hasImage(idx: number, url: string) {
    return (await sql`SELECT idx FROM business_images WHERE business_idx=${idx} AND image_url=${url} LIMIT 1`.execute(this.database.db)).rows.length > 0;
  }

  async replaceRepresentativeImage(idx: number, url: string, alt: string) {
    return this.database.db.transaction().execute(async trx => {
      const business = (await sql`SELECT idx FROM businesses WHERE idx=${idx} LIMIT 1 FOR UPDATE`.execute(trx)).rows[0];
      if (!business) return false;
      const existing = (await sql<{ idx: number }>`SELECT idx FROM business_images WHERE business_idx=${idx} AND image_role='representative' ORDER BY idx LIMIT 1 FOR UPDATE`.execute(trx)).rows[0];
      if (existing) await sql`UPDATE business_images SET image_url=${url},alt_text=${alt} WHERE idx=${existing.idx}`.execute(trx);
      else await sql`INSERT INTO business_images (business_idx,image_url,alt_text,image_role,display_order) VALUES (${idx},${url},${alt},'representative',0)`.execute(trx);
      return true;
    });
  }

  async imageReferenceCount(url: string) {
    return Number((await sql<{ count: number }>`SELECT (SELECT COUNT(*) FROM business_images WHERE image_url=${url})+(SELECT COUNT(*) FROM business_applications WHERE representative_image_url=${url})+(SELECT COUNT(*) FROM business_application_images WHERE image_url=${url}) AS count`.execute(this.database.db)).rows[0]?.count ?? 0);
  }

  async replaceImageGallery(idx: number, existingUrls: string[], newUrls: string[], representative: string) {
    return this.database.db.transaction().execute(async trx => {
      const business = (await sql<{ name: string }>`SELECT name FROM businesses WHERE idx=${idx} LIMIT 1 FOR UPDATE`.execute(trx)).rows[0];
      if (!business) return null;
      const previous = (await sql<{ url: string; altText: string }>`SELECT image_url AS url,alt_text AS altText FROM business_images WHERE business_idx=${idx} ORDER BY display_order,idx FOR UPDATE`.execute(trx)).rows;
      if (previous.length > 5) throw new BadRequestException('기존 이미지가 5장을 초과합니다. 관리자에게 확인해 주세요.');
      if (existingUrls.some(url => !previous.some(row => row.url === url)) || new Set(existingUrls).size !== existingUrls.length) throw new BadRequestException('업체에 등록되지 않은 이미지가 포함되어 있습니다.');
      const urls = [...existingUrls, ...newUrls];
      if (urls.length > 5 || (urls.length && !urls.includes(representative)) || (!urls.length && representative)) throw new BadRequestException('이미지는 최대 5장이고 대표이미지는 한 장이어야 합니다.');
      await sql`DELETE FROM business_images WHERE business_idx=${idx}`.execute(trx);
      for (const [order, url] of urls.entries()) {
        const alt = previous.find(row => row.url === url)?.altText ?? business.name;
        await sql`INSERT INTO business_images (business_idx,image_url,alt_text,image_role,display_order) VALUES (${idx},${url},${alt},${url === representative ? 'representative' : 'gallery'},${order})`.execute(trx);
      }
      return previous.map(row => row.url).filter(url => !urls.includes(url));
    });
  }

  private async replaceRelations(trx: Transaction<Record<string, never>>, idx: number, input: BusinessInput, replaceImages = true) {
    await sql`DELETE FROM business_categories WHERE business_idx = ${idx}`.execute(trx);
    await sql`DELETE FROM business_services WHERE business_idx = ${idx}`.execute(trx);
    if (replaceImages) await sql`DELETE FROM business_images WHERE business_idx = ${idx}`.execute(trx);
    for (const categoryIdx of input.categoryIds) await sql`INSERT INTO business_categories (business_idx, category_idx) VALUES (${idx}, ${categoryIdx})`.execute(trx);
    for (const [order, name] of input.services.entries()) await sql`INSERT INTO business_services (business_idx, name, display_order) VALUES (${idx}, ${name}, ${order})`.execute(trx);
    if (replaceImages) for (const image of input.images) await sql`INSERT INTO business_images (business_idx, image_url, alt_text, image_role, display_order) VALUES (${idx}, ${image.url}, ${image.altText}, ${image.role}, ${image.displayOrder})`.execute(trx);
  }

  // 업체 본문과 관계 행을 한 트랜잭션에 묶어 부분 저장을 방지한다.
  async create(code: string, input: BusinessInput): Promise<number> {
    return this.database.db.transaction().execute(async trx => {
      const result = await sql`INSERT INTO businesses (business_code, name, description, phone, contact_mobile, service_regions, keywords, sns_links, email, website_url, postcode, address, address_detail, latitude, longitude, kakao_place_id, approval_status, publication_status) VALUES (${code}, ${input.name}, ${input.description}, ${input.phone}, ${input.contactMobile ?? null}, ${JSON.stringify(input.serviceRegions ?? [])}, ${JSON.stringify(input.keywords ?? [])}, ${JSON.stringify(input.snsLinks ?? [])}, ${input.email}, ${input.websiteUrl}, ${input.postcode}, ${input.address}, ${input.addressDetail}, ${input.latitude}, ${input.longitude}, ${input.kakaoPlaceId}, ${input.approvalStatus}, ${input.publicationStatus})`.execute(trx);
      const idx = Number(result.insertId);
      await this.replaceRelations(trx, idx, input);
      return idx;
    });
  }

  async update(idx: number, input: BusinessInput, miniHomeEnabled?: boolean): Promise<void> {
    await this.database.db.transaction().execute(async trx => {
      const currentImages = (await sql<{ url: string; altText: string; role: string; displayOrder: number }>`SELECT image_url AS url,alt_text AS altText,image_role AS role,display_order AS displayOrder FROM business_images WHERE business_idx=${idx} ORDER BY display_order,idx FOR UPDATE`.execute(trx)).rows;
      const replaceImages = JSON.stringify(currentImages.map(image => [image.url,image.altText,image.role,Number(image.displayOrder)])) !== JSON.stringify(input.images.map(image => [image.url,image.altText,image.role,image.displayOrder]));
      await sql`UPDATE businesses SET name = ${input.name}, description = ${input.description}, phone = ${input.phone}, contact_mobile = CASE WHEN ${input.contactMobile === undefined} THEN contact_mobile ELSE ${input.contactMobile ?? null} END, service_regions = CASE WHEN ${input.serviceRegions === undefined} THEN service_regions ELSE ${input.serviceRegions ? JSON.stringify(input.serviceRegions) : null} END, keywords = CASE WHEN ${input.keywords === undefined} THEN keywords ELSE ${input.keywords ? JSON.stringify(input.keywords) : null} END, sns_links = CASE WHEN ${input.snsLinks === undefined} THEN sns_links ELSE ${input.snsLinks ? JSON.stringify(input.snsLinks) : null} END, email = ${input.email}, website_url = ${input.websiteUrl}, postcode = ${input.postcode}, address = ${input.address}, address_detail = ${input.addressDetail}, latitude = ${input.latitude}, longitude = ${input.longitude}, kakao_place_id = ${input.kakaoPlaceId}, approval_status = ${input.approvalStatus}, publication_status = ${input.publicationStatus} WHERE idx = ${idx}`.execute(trx);
      await this.replaceRelations(trx, idx, input, replaceImages);
      if (miniHomeEnabled !== undefined) {
        // 공개 여부를 처음 저장할 때도 기본 주소를 유지하고, 비공개 설정은 명시적으로 기록한다.
        const existing = await sql`SELECT idx FROM business_minihomes WHERE business_idx = ${idx} FOR UPDATE`.execute(trx);
        const visibility = miniHomeEnabled ? 'published' : 'hidden';
        if (existing.rows.length) {
          await sql`UPDATE business_minihomes SET visibility_status = ${visibility} WHERE business_idx = ${idx}`.execute(trx);
        } else {
          await sql`INSERT INTO business_minihomes (business_idx, public_code, visibility_status)
            SELECT b.idx, CASE WHEN EXISTS (SELECT 1 FROM business_minihomes reserved WHERE reserved.public_code = b.business_code)
              THEN ${randomUUID()} ELSE b.business_code END, ${visibility}
            FROM businesses b WHERE b.idx = ${idx}`.execute(trx);
        }
      }
    });
  }
}
