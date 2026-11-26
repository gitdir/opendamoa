import { Injectable } from '@nestjs/common';
import { sql, type RawBuilder } from 'kysely';
import { DatabaseService } from '../database/database.service';
import { compactSearchColumn, compactSearchText } from '../database/search-whitespace';
import type { ListFilters, PublicBusiness, PublicCategory, PublicImage, PublicPortfolio, SignFilterOptions } from './business.types';
import { SIGN_PRODUCTION_TYPES } from './sign-filters';
import { RegionRepository } from '../regions/region.repository';
import { NATIONWIDE_SERVICE_REGION } from '../regions/service-regions';
import { activePaid, publicListOrder, seoulRankingDay } from './public-list-order';

type BusinessRow = {
  idx: number; businessCode: string; legacySign: number; name: string; description: string | null;
  miniHomeCode?: string | null;
  isPaid?: number;
  serviceRegions: unknown;
  postcode: string | null; address: string | null; addressDetail: string | null;
  latitude: string | null; longitude: string | null; kakaoPlaceId: string | null;
  phone: string | null; email: string | null; websiteUrl: string | null; snsLinks: unknown;
};
type ServiceRow = { businessIdx: number; name: string };
type CategoryRow = PublicCategory & { businessIdx: number };
type ImageRow = PublicImage & { businessIdx: number };
type PortfolioRow = { idx: number; title: string; description: string | null };
type PortfolioImageRow = { portfolioIdx: number; url: string; altText: string; displayOrder: number };
const LEGACY_SIGN_EXISTS = sql`EXISTS (SELECT 1 FROM legacy_sign_mappings lm WHERE lm.business_idx = b.idx AND lm.source_table = 'gg5_write_sign')`;

// 같은 승인·공개 조건을 목록, 검색, 상세 조회에 적용한다.
export const PUBLIC_BUSINESS_CONDITION = sql`b.approval_status = 'approved' AND b.publication_status = 'published' AND b.operational_status = 'active'`;
export const MINI_HOME_JOIN = sql`LEFT JOIN business_minihomes mh ON mh.business_idx = b.idx`;
// 별도 설정이 없는 업체는 업체 코드로 미니홈을 제공하되, 이미 발급된 주소와 충돌하지 않게 한다.
export const PUBLIC_MINI_HOME_CODE = sql`CASE
  WHEN mh.visibility_status = 'published' THEN mh.public_code
  WHEN mh.idx IS NULL AND NOT EXISTS (
    SELECT 1 FROM business_minihomes reserved WHERE reserved.public_code = b.business_code
  ) THEN b.business_code
END`;
const DETAIL_COLUMNS = sql`b.idx, b.business_code AS businessCode, ${LEGACY_SIGN_EXISTS} AS legacySign, b.name, b.service_regions AS serviceRegions, b.postcode, b.address, b.address_detail AS addressDetail, b.latitude, b.longitude, b.kakao_place_id AS kakaoPlaceId, b.phone, b.email, b.website_url AS websiteUrl, b.sns_links AS snsLinks`;

function escapeLike(value: string): string { return value.replace(/[!%_]/g, character => `!${character}`); }

@Injectable()
export class BusinessRepository {
  constructor(private readonly database: DatabaseService, private readonly regionCatalog: RegionRepository) {}

  private conditions(filters: ListFilters): RawBuilder<unknown> {
    const parts: RawBuilder<unknown>[] = [PUBLIC_BUSINESS_CONDITION];
    // 카테고리 연결이 없는 이관 간판업체는 검증된 원본 매핑으로만 분류한다.
    if (filters.legacySign) parts.push(LEGACY_SIGN_EXISTS);
    if (filters.categories?.length) {
      const categoryMatch = sql`EXISTS (SELECT 1 FROM business_categories bc JOIN categories c ON c.idx = bc.category_idx WHERE bc.business_idx = b.idx AND c.code IN (${sql.join(filters.categories)}) AND c.status_code = 'active')`;
      parts.push(filters.categories.includes('signs') ? sql`(${categoryMatch} OR ${LEGACY_SIGN_EXISTS})` : categoryMatch);
    }
    if (filters.productionTypes?.length) {
      // 여러 제작종류는 OR로 묶고, 각 업체는 EXISTS로 한 번만 세어 페이지 수를 정확히 유지한다.
      const known = SIGN_PRODUCTION_TYPES.filter(type => type !== '기타');
      const requested = filters.productionTypes.map(type => type === '기타'
        ? sql`NOT EXISTS (SELECT 1 FROM business_services bs WHERE bs.business_idx = b.idx AND (${sql.join(known.map(name => sql`bs.name LIKE ${'%' + escapeLike(name) + '%'} ESCAPE '!'`), sql` OR `)}))`
        : sql`EXISTS (SELECT 1 FROM business_services bs WHERE bs.business_idx = b.idx AND bs.name LIKE ${'%' + escapeLike(type) + '%'} ESCAPE '!')`);
      parts.push(sql`(${sql.join(requested, sql` OR `)})`);
    }
    if (filters.region) {
      const location = filters.district ? `${filters.region} ${filters.district}` : filters.region;
      // 전지역 업체는 실제 주소와 관계없이 시·도 및 시·군·구 검색 결과에 포함한다.
      parts.push(sql`(b.address LIKE ${escapeLike(location) + '%'} ESCAPE '!' OR JSON_CONTAINS(b.service_regions, JSON_QUOTE(${NATIONWIDE_SERVICE_REGION})) = 1)`);
    }
    const keyword = compactSearchText(filters.keyword ?? '');
    if (keyword) {
      const pattern = `%${escapeLike(keyword)}%`;
      const fields = ['b.name', 'b.description', 'b.address', 'b.address_detail'];
      const matches = fields.map(field => sql`${compactSearchColumn(field)} LIKE ${pattern} ESCAPE '!'`);
      matches.push(sql`EXISTS (SELECT 1 FROM business_services bs WHERE bs.business_idx = b.idx
        AND ${compactSearchColumn('bs.name')} LIKE ${pattern} ESCAPE '!')`);
      parts.push(sql`(${sql.join(matches, sql` OR `)})`);
    }
    return sql.join(parts, sql` AND `);
  }

  async signFilters(): Promise<SignFilterOptions> {
    return { regions: await this.regionCatalog.regions(), productionTypes: [...SIGN_PRODUCTION_TYPES] };
  }

  async regions(): Promise<Array<{ name: string; districts: string[] }>> {
    return this.regionCatalog.regions();
  }
  async resolveSearchRegion(value: string): Promise<string> {
    const match = (await this.regionCatalog.regions()).find(item => [item.code,item.name,item.displayName,...item.aliases].includes(value));
    return match?.name ?? value;
  }
  async list(filters: ListFilters): Promise<{ rows: BusinessRow[]; total: number }> {
    const where = this.conditions(filters);
    const count = await sql<{ total: number }>`SELECT COUNT(*) AS total FROM businesses b WHERE ${where}`.execute(this.database.db);
    const offset = (filters.page - 1) * filters.pageSize;
    const order=publicListOrder('business',seoulRankingDay());
    // 카드에는 두 줄 미리보기만 전송하고 상세 조회에서는 전체 소개문을 유지한다.
    const rows = await sql<BusinessRow>`SELECT b.idx, b.business_code AS businessCode, ${LEGACY_SIGN_EXISTS} AS legacySign, ${activePaid} AS isPaid, b.name, LEFT(TRIM(b.description), 180) AS description, b.service_regions AS serviceRegions, b.postcode, b.address, b.address_detail AS addressDetail, b.latitude, b.longitude, b.kakao_place_id AS kakaoPlaceId, b.phone, b.email, b.website_url AS websiteUrl, b.sns_links AS snsLinks FROM businesses b WHERE ${where} ORDER BY ${order} LIMIT ${filters.pageSize} OFFSET ${offset}`.execute(this.database.db);
    return { rows: rows.rows, total: Number(count.rows[0]?.total ?? 0) };
  }

  async findByCode(code: string): Promise<BusinessRow | null> {
    const result = await sql<BusinessRow>`SELECT ${DETAIL_COLUMNS}, b.description, ${PUBLIC_MINI_HOME_CODE} AS miniHomeCode FROM businesses b ${MINI_HOME_JOIN} WHERE ${PUBLIC_BUSINESS_CONDITION} AND b.business_code = ${code} LIMIT 1`.execute(this.database.db);
    return result.rows[0] ?? null;
  }

  async findPublicMiniHome(code: string) {
    // 주소를 직접 열어도 업체와 미니홈이 모두 공개 상태여야 한다.
    const result = await sql<BusinessRow & { publicCode: string }>`
      SELECT ${DETAIL_COLUMNS}, ${PUBLIC_MINI_HOME_CODE} AS publicCode, COALESCE(mh.introduction, b.description) AS description
      FROM businesses b ${MINI_HOME_JOIN}
      WHERE b.idx IN (
        SELECT business_idx FROM business_minihomes WHERE public_code = ${code}
        UNION SELECT idx FROM businesses WHERE business_code = ${code}
      ) AND ${PUBLIC_MINI_HOME_CODE} = ${code} AND ${PUBLIC_BUSINESS_CONDITION} LIMIT 1
    `.execute(this.database.db);
    return result.rows[0] ?? null;
  }

  async listPublicPortfolios(businessIdx: number): Promise<PublicPortfolio[]> {
    const rows = (await sql<PortfolioRow & {customerName:string|null;customerIndustry:string|null;quoteAmount:number|null;customerAddress:string|null;customerAddressDetail:string|null;styleTags:string|null}>`SELECT p.idx,p.title,p.description,p.customer_name AS customerName,p.customer_industry AS customerIndustry,p.quote_amount AS quoteAmount,p.customer_address AS customerAddress,p.customer_address_detail AS customerAddressDetail,p.style_tags AS styleTags FROM business_portfolios p JOIN businesses b ON b.idx = p.business_idx WHERE p.business_idx = ${businessIdx} AND p.visibility_status = 'published' AND ${PUBLIC_BUSINESS_CONDITION} ORDER BY p.display_order, p.idx`.execute(this.database.db)).rows;
    if (!rows.length) return [];
    const ids = sql.join(rows.map(row => sql`${row.idx}`));
    const images = (await sql<PortfolioImageRow & {representative:number}>`SELECT portfolio_idx AS portfolioIdx, image_url AS url, alt_text AS altText, display_order AS displayOrder,is_representative AS representative FROM business_portfolio_images WHERE portfolio_idx IN (${ids}) ORDER BY is_representative DESC,display_order,idx`.execute(this.database.db)).rows;
    return rows.map(row => ({ title:row.title,description:row.description,customerName:row.customerName,customerIndustry:row.customerIndustry,quoteAmount:row.quoteAmount,customerAddress:row.customerAddress,customerAddressDetail:row.customerAddressDetail,styleTags:typeof row.styleTags==='string'?JSON.parse(row.styleTags) as string[]:row.styleTags??[],images:images.filter(image=>image.portfolioIdx===row.idx).map(({portfolioIdx:_portfolioIdx,...image})=>image) }));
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
      let storedRegions: unknown = row.serviceRegions;
      if (typeof storedRegions === 'string') { try { storedRegions = JSON.parse(storedRegions); } catch { storedRegions = []; } }
      const ownImages = images.rows.filter(image => image.businessIdx === row.idx).map(({ businessIdx: _businessIdx, ...image }) => image);
      const item: PublicBusiness = {
        businessCode: row.businessCode, legacySign: Boolean(row.legacySign), isPaid: Boolean(row.isPaid), name: row.name, description: row.description,
        serviceRegions: Array.isArray(storedRegions) ? storedRegions.filter((region): region is string => typeof region === 'string') : [],
        location: { postcode: row.postcode, address: row.address },
        representativeImage: ownImages[0] ?? null,
        services: services.rows.filter(service => service.businessIdx === row.idx).map(service => service.name),
        categories: categories.rows.filter(category => category.businessIdx === row.idx).map(({ businessIdx: _businessIdx, ...category }) => category),
        contact: { phone: row.phone, email: null, websiteUrl: null, links: [] },
      };
      if (detail) {
        item.location = { ...item.location, addressDetail: row.addressDetail, latitude: row.latitude, longitude: row.longitude, kakaoPlaceId: row.kakaoPlaceId };
        item.images = ownImages;
        let storedLinks: unknown = row.snsLinks;
        if (typeof storedLinks === 'string') { try { storedLinks = JSON.parse(storedLinks); } catch { storedLinks = []; } }
        const links = [...new Set([...(row.websiteUrl ? [row.websiteUrl] : []), ...(Array.isArray(storedLinks) ? storedLinks : [])].filter((link): link is string => {
          if (typeof link !== 'string') return false;
          try { const url = new URL(link); return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password; } catch { return false; }
        }))].slice(0, 5);
        item.contact = { phone: row.phone, email: row.email, websiteUrl: links[0] ?? null, links };
      }
      return item;
    });
  }
}
