import { Injectable } from '@nestjs/common';
import { sql, type RawBuilder } from 'kysely';
import { DatabaseService } from '../database/database.service';
import type { ListFilters, PublicBusiness, PublicCategory, PublicImage, PublicPortfolio, SignFilterOptions } from './business.types';
import { SIGN_PRODUCTION_TYPES } from './sign-filters';

type BusinessRow = {
  idx: number; businessCode: string; legacySign: number; name: string; description: string | null;
  postcode: string | null; address: string | null; addressDetail: string | null;
  latitude: string | null; longitude: string | null; kakaoPlaceId: string | null;
  phone: string | null; email: string | null; websiteUrl: string | null;
};
type ServiceRow = { businessIdx: number; name: string };
type CategoryRow = PublicCategory & { businessIdx: number };
type ImageRow = PublicImage & { businessIdx: number };
type PortfolioRow = { idx: number; title: string; description: string | null };
type PortfolioImageRow = { portfolioIdx: number; url: string; altText: string; displayOrder: number };
const LEGACY_SIGN_EXISTS = sql`EXISTS (SELECT 1 FROM legacy_sign_mappings lm WHERE lm.business_idx = b.idx AND lm.source_table = 'gg5_write_sign')`;

// 같은 승인·공개 조건을 목록, 검색, 상세 조회에 적용한다.
export const PUBLIC_BUSINESS_CONDITION = sql`b.approval_status = 'approved' AND b.publication_status = 'published' AND b.operational_status = 'active'`;

function escapeLike(value: string): string { return value.replace(/[!%_]/g, character => `!${character}`); }

@Injectable()
export class BusinessRepository {
  constructor(private readonly database: DatabaseService) {}

  private conditions(filters: ListFilters): RawBuilder<unknown> {
    const parts: RawBuilder<unknown>[] = [PUBLIC_BUSINESS_CONDITION];
    // 카테고리 연결이 없는 이관 간판업체는 검증된 원본 매핑으로만 분류한다.
    if (filters.legacySign) parts.push(LEGACY_SIGN_EXISTS);
    if (filters.category) parts.push(sql`EXISTS (SELECT 1 FROM business_categories bc JOIN categories c ON c.idx = bc.category_idx WHERE bc.business_idx = b.idx AND c.code = ${filters.category} AND c.status_code = 'active')`);
    if (filters.productionTypes?.length) {
      // 여러 제작종류는 OR로 묶고, 각 업체는 EXISTS로 한 번만 세어 페이지 수를 정확히 유지한다.
      const known = SIGN_PRODUCTION_TYPES.filter(type => type !== '기타');
      const requested = filters.productionTypes.map(type => type === '기타'
        ? sql`NOT EXISTS (SELECT 1 FROM business_services bs WHERE bs.business_idx = b.idx AND (${sql.join(known.map(name => sql`bs.name LIKE ${'%' + escapeLike(name) + '%'} ESCAPE '!'`), sql` OR `)}))`
        : sql`EXISTS (SELECT 1 FROM business_services bs WHERE bs.business_idx = b.idx AND bs.name LIKE ${'%' + escapeLike(type) + '%'} ESCAPE '!')`);
      parts.push(sql`(${sql.join(requested, sql` OR `)})`);
    }
    if (filters.region) parts.push(sql`b.address LIKE ${escapeLike(filters.region) + '%'} ESCAPE '!'`);
    if (filters.district) parts.push(sql`b.address LIKE ${escapeLike(filters.region! + ' ' + filters.district) + '%'} ESCAPE '!'`);
    if (filters.keyword) {
      const pattern = `%${escapeLike(filters.keyword)}%`;
      parts.push(sql`(b.name LIKE ${pattern} ESCAPE '!' OR b.description LIKE ${pattern} ESCAPE '!' OR b.address LIKE ${pattern} ESCAPE '!' OR b.address_detail LIKE ${pattern} ESCAPE '!' OR EXISTS (SELECT 1 FROM business_services bs WHERE bs.business_idx = b.idx AND bs.name LIKE ${pattern} ESCAPE '!'))`);
    }
    return sql.join(parts, sql` AND `);
  }

  async signFilters(): Promise<SignFilterOptions> {
    const result = await sql<{ address: string | null }>`SELECT DISTINCT b.address FROM businesses b WHERE ${PUBLIC_BUSINESS_CONDITION} AND ${LEGACY_SIGN_EXISTS} AND b.address IS NOT NULL`.execute(this.database.db);
    const regions = new Map<string, Set<string>>();
    for (const { address } of result.rows) {
      const [region, district] = (address ?? '').trim().split(/\s+/);
      if (!region) continue;
      if (!regions.has(region)) regions.set(region, new Set());
      if (district && /[시군구]$/.test(district)) regions.get(region)!.add(district);
    }
    return { regions: [...regions].sort(([a], [b]) => a.localeCompare(b, 'ko')).map(([name, districts]) => ({ name, districts: [...districts].sort((a, b) => a.localeCompare(b, 'ko')) })), productionTypes: [...SIGN_PRODUCTION_TYPES] };
  }

  async list(filters: ListFilters): Promise<{ rows: BusinessRow[]; total: number }> {
    const where = this.conditions(filters);
    const count = await sql<{ total: number }>`SELECT COUNT(*) AS total FROM businesses b WHERE ${where}`.execute(this.database.db);
    const offset = (filters.page - 1) * filters.pageSize;
    const rows = await sql<BusinessRow>`SELECT b.idx, b.business_code AS businessCode, ${LEGACY_SIGN_EXISTS} AS legacySign, b.name, b.description, b.postcode, b.address, b.address_detail AS addressDetail, b.latitude, b.longitude, b.kakao_place_id AS kakaoPlaceId, b.phone, b.email, b.website_url AS websiteUrl FROM businesses b WHERE ${where} ORDER BY b.idx DESC LIMIT ${filters.pageSize} OFFSET ${offset}`.execute(this.database.db);
    return { rows: rows.rows, total: Number(count.rows[0]?.total ?? 0) };
  }

  async findByCode(code: string): Promise<BusinessRow | null> {
    const result = await sql<BusinessRow>`SELECT b.idx, b.business_code AS businessCode, ${LEGACY_SIGN_EXISTS} AS legacySign, b.name, b.description, b.postcode, b.address, b.address_detail AS addressDetail, b.latitude, b.longitude, b.kakao_place_id AS kakaoPlaceId, b.phone, b.email, b.website_url AS websiteUrl FROM businesses b WHERE ${PUBLIC_BUSINESS_CONDITION} AND b.business_code = ${code} LIMIT 1`.execute(this.database.db);
    return result.rows[0] ?? null;
  }

  async listPublicPortfolios(businessIdx: number): Promise<PublicPortfolio[]> {
    const rows = (await sql<PortfolioRow>`SELECT p.idx, p.title, p.description FROM business_portfolios p JOIN businesses b ON b.idx = p.business_idx WHERE p.business_idx = ${businessIdx} AND p.visibility_status = 'published' AND ${PUBLIC_BUSINESS_CONDITION} ORDER BY p.display_order, p.idx`.execute(this.database.db)).rows;
    if (!rows.length) return [];
    const ids = sql.join(rows.map(row => sql`${row.idx}`));
    const images = (await sql<PortfolioImageRow>`SELECT portfolio_idx AS portfolioIdx, image_url AS url, alt_text AS altText, display_order AS displayOrder FROM business_portfolio_images WHERE portfolio_idx IN (${ids}) ORDER BY display_order, idx`.execute(this.database.db)).rows;
    return rows.map(row => ({ title: row.title, description: row.description, images: images.filter(image => image.portfolioIdx === row.idx).map(({ portfolioIdx: _portfolioIdx, ...image }) => image) }));
  }

  // 한 페이지의 관계 데이터를 종류별로 한 번씩 읽어 업체별 반복 쿼리를 피한다.
  async enrich(rows: BusinessRow[], detail = false): Promise<PublicBusiness[]> {
    if (!rows.length) return [];
    const ids = rows.map(row => row.idx);
    const keys = sql.join(ids.map(id => sql`${id}`));
    const [services, categories, images] = await Promise.all([
      sql<ServiceRow>`SELECT business_idx AS businessIdx, name FROM business_services WHERE business_idx IN (${keys}) ORDER BY display_order, idx`.execute(this.database.db),
      sql<CategoryRow>`SELECT bc.business_idx AS businessIdx, c.idx, c.parent_idx AS parentIdx, c.code, c.name, c.display_order AS displayOrder FROM business_categories bc JOIN categories c ON c.idx = bc.category_idx WHERE bc.business_idx IN (${keys}) AND c.status_code = 'active' ORDER BY c.display_order, c.idx`.execute(this.database.db),
      sql<ImageRow>`SELECT business_idx AS businessIdx, image_url AS url, alt_text AS altText, image_role AS role, display_order AS displayOrder FROM business_images WHERE business_idx IN (${keys}) ORDER BY CASE WHEN image_role = 'representative' THEN 0 ELSE 1 END, display_order, idx`.execute(this.database.db),
    ]);
    return rows.map(row => {
      const ownImages = images.rows.filter(image => image.businessIdx === row.idx).map(({ businessIdx: _businessIdx, ...image }) => image);
      const item: PublicBusiness = {
        businessCode: row.businessCode, legacySign: Boolean(row.legacySign), name: row.name, description: row.description,
        location: { postcode: row.postcode, address: row.address },
        representativeImage: ownImages[0] ?? null,
        services: services.rows.filter(service => service.businessIdx === row.idx).map(service => service.name),
        categories: categories.rows.filter(category => category.businessIdx === row.idx).map(({ businessIdx: _businessIdx, ...category }) => category),
        contact: { phone: row.phone, email: null, websiteUrl: null },
      };
      if (detail) {
        item.location = { ...item.location, addressDetail: row.addressDetail, latitude: row.latitude, longitude: row.longitude, kakaoPlaceId: row.kakaoPlaceId };
        item.images = ownImages;
        item.contact = { phone: row.phone, email: row.email, websiteUrl: row.websiteUrl };
      }
      return item;
    });
  }
}
