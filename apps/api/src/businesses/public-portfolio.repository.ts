import { Injectable } from '@nestjs/common';
import { sql, type RawBuilder } from 'kysely';
import { DatabaseService } from '../database/database.service';
import { compactSearchColumn, compactSearchText } from '../database/search-whitespace';
import { PUBLIC_BUSINESS_CONDITION } from './business.repository';
import { publicListOrder, seoulRankingDay } from './public-list-order';

export type PortfolioSearch = { page:number; keyword:string; region:string; district:string; concepts:string[]; category:string };
export type PortfolioCardRow = { publicCode:string; title:string; ownerBusinessIdx:number; businessCode:string; businessName:string; createdAt:Date; styleTags:unknown; imageUrl:string|null; companyImageUrl:string|null };

function escapeLike(value:string) { return value.replace(/[!%_]/g, character=>`!${character}`); }
const signsBusiness = sql`(EXISTS (SELECT 1 FROM business_categories bc JOIN categories c ON c.idx=bc.category_idx WHERE bc.business_idx=b.idx AND c.code='signs' AND c.status_code='active') OR EXISTS (SELECT 1 FROM legacy_sign_mappings lm WHERE lm.business_idx=b.idx AND lm.source_table='gg5_write_sign'))`;

@Injectable()
export class PublicPortfolioRepository {
  constructor(private readonly database:DatabaseService) {}

  private where(filters:PortfolioSearch):RawBuilder<unknown> {
    const category=filters.category==='signs'?signsBusiness:sql`EXISTS (SELECT 1 FROM business_categories bc JOIN categories c ON c.idx=bc.category_idx WHERE bc.business_idx=b.idx AND c.code=${filters.category} AND c.status_code='active')`;
    const parts:RawBuilder<unknown>[]=[sql`p.visibility_status='published'`,sql`p.public_code IS NOT NULL`,PUBLIC_BUSINESS_CONDITION,category];
    const keyword = compactSearchText(filters.keyword);
    if(keyword) {
      const pattern=`%${escapeLike(keyword)}%`;
      parts.push(sql`(${compactSearchColumn('p.title')} LIKE ${pattern} ESCAPE '!' OR ${compactSearchColumn('b.name')} LIKE ${pattern} ESCAPE '!')`);
    }
    const address=sql`COALESCE(NULLIF(p.customer_address,''),b.address)`;
    if(filters.region) parts.push(sql`${address} LIKE ${escapeLike(filters.region)+'%'} ESCAPE '!'`);
    if(filters.district) parts.push(sql`${address} LIKE ${escapeLike(filters.region+' '+filters.district)+'%'} ESCAPE '!'`);
    if(filters.concepts.length) parts.push(sql`(${sql.join(filters.concepts.map(concept=>sql`JSON_CONTAINS(p.style_tags,JSON_QUOTE(${concept}))`),sql` OR `)})`);
    return sql.join(parts,sql` AND `);
  }

  async list(filters:PortfolioSearch) {
    const where=this.where(filters),offset=(filters.page-1)*12;
    const count=await sql<{total:number}>`SELECT COUNT(*) total FROM business_portfolios p JOIN businesses b ON b.idx=p.business_idx WHERE ${where}`.execute(this.database.db);
    const order=publicListOrder('portfolio',seoulRankingDay());
    const items=await sql<PortfolioCardRow>`SELECT p.public_code AS publicCode,p.title,p.created_at AS createdAt,p.style_tags AS styleTags,b.idx AS ownerBusinessIdx,b.business_code AS businessCode,b.name AS businessName,(SELECT image_url FROM business_portfolio_images WHERE portfolio_idx=p.idx ORDER BY is_representative DESC,display_order,idx LIMIT 1) AS imageUrl,(SELECT image_url FROM business_images WHERE business_idx=b.idx ORDER BY (image_role='representative') DESC,display_order,idx LIMIT 1) AS companyImageUrl FROM business_portfolios p JOIN businesses b ON b.idx=p.business_idx WHERE ${where} ORDER BY ${order} LIMIT 12 OFFSET ${offset}`.execute(this.database.db);
    const total=Number(count.rows[0]?.total??0);
    return {items:items.rows.map(row=>({...row,styleTags:typeof row.styleTags==='string'?JSON.parse(row.styleTags) as string[]:row.styleTags??[]})),pagination:{page:filters.page,pageSize:12,total,totalPages:Math.ceil(total/12)}};
  }

  async detail(code:string,category='signs') {
    const categoryCondition=category==='signs'?signsBusiness:sql`EXISTS (SELECT 1 FROM business_categories bc JOIN categories c ON c.idx=bc.category_idx WHERE bc.business_idx=b.idx AND c.code=${category} AND c.status_code='active')`;
    const row=(await sql<PortfolioCardRow & {idx:number;description:string|null;customerName:string|null;customerIndustry:string|null;customerAddress:string|null}>`SELECT p.idx,p.public_code AS publicCode,p.title,p.description,p.customer_name AS customerName,p.customer_industry AS customerIndustry,p.customer_address AS customerAddress,p.created_at AS createdAt,p.style_tags AS styleTags,b.idx AS ownerBusinessIdx,b.business_code AS businessCode,b.name AS businessName,(SELECT image_url FROM business_portfolio_images WHERE portfolio_idx=p.idx ORDER BY is_representative DESC,display_order,idx LIMIT 1) AS imageUrl,(SELECT image_url FROM business_images WHERE business_idx=b.idx ORDER BY (image_role='representative') DESC,display_order,idx LIMIT 1) AS companyImageUrl FROM business_portfolios p JOIN businesses b ON b.idx=p.business_idx WHERE p.public_code=${code} AND p.visibility_status='published' AND ${PUBLIC_BUSINESS_CONDITION} AND ${categoryCondition} LIMIT 1`.execute(this.database.db)).rows[0];
    if(!row)return null;
    const images=(await sql<{url:string;altText:string}>`SELECT image_url AS url,alt_text AS altText FROM business_portfolio_images WHERE portfolio_idx=${row.idx} ORDER BY is_representative DESC,display_order,idx`.execute(this.database.db)).rows;
    const {idx:_idx,...publicRow}=row;
    return {...publicRow,styleTags:typeof row.styleTags==='string'?JSON.parse(row.styleTags) as string[]:row.styleTags??[],images};
  }

  async related(code:string,category='signs') {
    const categoryCondition=category==='signs'?signsBusiness:sql`EXISTS (SELECT 1 FROM business_categories bc JOIN categories c ON c.idx=bc.category_idx WHERE bc.business_idx=b.idx AND c.code=${category} AND c.status_code='active')`;
    // 상세 하단 갤러리는 페이지네이션이 없어 공개 조건과 자기 자신 제외를 먼저 적용한 뒤 요청마다 새로 추린다.
    return (await sql<{publicCode:string;title:string;imageUrl:string|null}>`SELECT p.public_code AS publicCode,p.title,(SELECT image_url FROM business_portfolio_images WHERE portfolio_idx=p.idx ORDER BY is_representative DESC,display_order,idx LIMIT 1) AS imageUrl FROM business_portfolios current_portfolio JOIN businesses b ON b.idx=current_portfolio.business_idx JOIN business_portfolios p ON p.business_idx=b.idx AND p.idx<>current_portfolio.idx WHERE current_portfolio.public_code=${code} AND current_portfolio.visibility_status='published' AND p.visibility_status='published' AND p.public_code IS NOT NULL AND ${PUBLIC_BUSINESS_CONDITION} AND ${categoryCondition} ORDER BY RAND() LIMIT 16`.execute(this.database.db)).rows;
  }

  async businessGallery(businessCode:string,category='signs') {
    const categoryCondition=category==='signs'?signsBusiness:sql`EXISTS (SELECT 1 FROM business_categories bc JOIN categories c ON c.idx=bc.category_idx WHERE bc.business_idx=b.idx AND c.code=${category} AND c.status_code='active')`;
    return (await sql<{publicCode:string;title:string;imageUrl:string|null}>`SELECT p.public_code AS publicCode,p.title,(SELECT image_url FROM business_portfolio_images WHERE portfolio_idx=p.idx ORDER BY is_representative DESC,display_order,idx LIMIT 1) AS imageUrl FROM businesses b JOIN business_portfolios p ON p.business_idx=b.idx WHERE b.business_code=${businessCode} AND p.visibility_status='published' AND p.public_code IS NOT NULL AND ${PUBLIC_BUSINESS_CONDITION} AND ${categoryCondition} ORDER BY RAND() LIMIT 16`.execute(this.database.db)).rows;
  }
}
