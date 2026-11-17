import { Injectable, NotFoundException } from '@nestjs/common';
import { sql, type Transaction } from 'kysely';
import { DatabaseService } from '../database/database.service';
import { createWithPublicCode } from '../public-code/public-code';

export type PortfolioInput = { title: string; description: string; visibilityStatus: 'hidden' | 'published'; displayOrder: number; customerName:string|null; customerIndustry:string|null; quoteAmount:number|null; postcode:string|null; customerAddress:string|null; customerAddressDetail:string|null; styleTags:string[]; images: Array<{ url: string; newIndex?:number; altText: string; displayOrder: number; representative:boolean }> };

@Injectable()
export class PortfolioRepository {
  constructor(private readonly database: DatabaseService) {}
  async listAdmin(page:number,businessIdx:number,q:string,visibility:string,sort:string) {
    const businessFilter=businessIdx ? sql`AND p.business_idx=${businessIdx}` : sql``;
    const searchFilter=q ? sql`AND (p.title LIKE ${`%${q}%`} OR p.customer_name LIKE ${`%${q}%`} OR b.name LIKE ${`%${q}%`})` : sql``;
    const visibilityFilter=visibility ? sql`AND p.visibility_status=${visibility}` : sql``;
    const order=sort==='oldest' ? sql`p.created_at ASC,p.idx ASC` : sort==='title' ? sql`p.title ASC,p.idx DESC` : sql`p.created_at DESC,p.idx DESC`;
    const count=await sql<{total:number}>`SELECT COUNT(*) total FROM business_portfolios p JOIN businesses b ON b.idx=p.business_idx WHERE p.visibility_status<>'deleted' ${businessFilter} ${searchFilter} ${visibilityFilter}`.execute(this.database.db);
    const rows=await sql<{idx:number;businessIdx:number;businessName:string;businessCode:string;title:string;description:string|null;visibilityStatus:string;createdAt:string;representativeImageUrl:string|null}>`SELECT p.idx,p.business_idx businessIdx,b.name businessName,b.business_code businessCode,p.title,p.description,p.visibility_status visibilityStatus,p.created_at createdAt,(SELECT image_url FROM business_portfolio_images WHERE portfolio_idx=p.idx ORDER BY is_representative DESC,display_order,idx LIMIT 1) representativeImageUrl FROM business_portfolios p JOIN businesses b ON b.idx=p.business_idx WHERE p.visibility_status<>'deleted' ${businessFilter} ${searchFilter} ${visibilityFilter} ORDER BY ${order} LIMIT 20 OFFSET ${(page-1)*20}`.execute(this.database.db);
    const total=Number(count.rows[0]?.total??0);
    return {items:rows.rows,total,page,pageSize:20,totalPages:Math.ceil(total/20)};
  }
  async businessIdx(portfolioIdx: number) { return (await sql<{ businessIdx: number }>`SELECT business_idx AS businessIdx FROM business_portfolios WHERE idx = ${portfolioIdx} AND visibility_status <> 'deleted' LIMIT 1`.execute(this.database.db)).rows[0]?.businessIdx ?? null; }
  async styleTags(portfolioIdx:number):Promise<string[]> {
    const row=(await sql<{styleTags:string[]|string|null}>`SELECT style_tags AS styleTags FROM business_portfolios WHERE idx=${portfolioIdx} LIMIT 1`.execute(this.database.db)).rows[0];
    // mysql2는 JSON 열을 배열로 반환하므로 문자열일 때만 다시 파싱한다.
    if (Array.isArray(row?.styleTags)) return row.styleTags;
    return typeof row?.styleTags==='string' ? JSON.parse(row.styleTags) as string[] : [];
  }
  async list(businessIdx: number) {
    const rows = (await sql<{ idx: number; publicCode:string|null; businessIdx: number; title: string; description: string | null; visibilityStatus: string; displayOrder: number; customerName:string|null; customerIndustry:string|null; quoteAmount:number|null; postcode:string|null; customerAddress:string|null; customerAddressDetail:string|null; styleTags:string|null; createdAt:string }>`SELECT idx, public_code AS publicCode, business_idx AS businessIdx, title, description, visibility_status AS visibilityStatus, display_order AS displayOrder,customer_name AS customerName,customer_industry AS customerIndustry,quote_amount AS quoteAmount,postcode,customer_address AS customerAddress,customer_address_detail AS customerAddressDetail,style_tags AS styleTags,created_at AS createdAt FROM business_portfolios WHERE business_idx = ${businessIdx} AND visibility_status <> 'deleted' ORDER BY created_at DESC, idx DESC`.execute(this.database.db)).rows;
    if (!rows.length) return [];
    const ids = sql.join(rows.map(row => sql`${row.idx}`));
    const images = (await sql<{ portfolioIdx: number; url: string; altText: string; representative:number }>`SELECT portfolio_idx AS portfolioIdx, image_url AS url, alt_text AS altText,is_representative AS representative FROM business_portfolio_images WHERE portfolio_idx IN (${ids}) ORDER BY display_order, idx`.execute(this.database.db)).rows;
    return rows.map(row => ({ ...row, styleTags:typeof row.styleTags === 'string' ? JSON.parse(row.styleTags) as string[] : row.styleTags ?? [], images: images.filter(image => image.portfolioIdx === row.idx).map(({ portfolioIdx: _idx, ...image }) => image) }));
  }
  async images(idx:number) { return (await sql<{url:string}>`SELECT image_url AS url FROM business_portfolio_images WHERE portfolio_idx=${idx}`.execute(this.database.db)).rows; }
  async imageReferenceCount(url:string) { return Number((await sql<{total:number}>`SELECT COUNT(*) AS total FROM business_portfolio_images WHERE image_url=${url}`.execute(this.database.db)).rows[0]?.total ?? 0); }
  async create(businessIdx: number, input: PortfolioInput, userIdx?: number) {
    return createWithPublicCode('uq_business_portfolios_public_code', publicCode => this.database.db.transaction().execute(async trx => {
      if (userIdx !== undefined) {
        const manager = (await sql`SELECT bm.idx FROM business_managers bm JOIN businesses b ON b.idx = bm.business_idx WHERE bm.user_idx = ${userIdx} AND bm.business_idx = ${businessIdx} AND b.operational_status = 'active' LIMIT 1 FOR UPDATE`.execute(trx)).rows;
        if (!manager.length) throw new NotFoundException();
      }
      const result = await sql`INSERT INTO business_portfolios (public_code,business_idx,title,description,visibility_status,display_order,customer_name,customer_industry,quote_amount,postcode,customer_address,customer_address_detail,style_tags) VALUES (${publicCode},${businessIdx},${input.title},${input.description},${input.visibilityStatus},${input.displayOrder},${input.customerName},${input.customerIndustry},${input.quoteAmount},${input.postcode},${input.customerAddress},${input.customerAddressDetail},${JSON.stringify(input.styleTags)})`.execute(trx);
      const idx = Number(result.insertId);
      for (const image of input.images) await sql`INSERT INTO business_portfolio_images (portfolio_idx,image_url,alt_text,display_order,is_representative) VALUES (${idx},${image.url},${image.altText},${image.displayOrder},${image.representative?1:0})`.execute(trx);
      return idx;
    }));
  }
  async update(idx: number, input: PortfolioInput, userIdx?: number, businessIdx?:number) {
    await this.database.db.transaction().execute(async trx => {
      if (userIdx !== undefined) await this.lockManager(trx, idx, userIdx);
      await sql`UPDATE business_portfolios SET business_idx=COALESCE(${businessIdx??null},business_idx),title=${input.title},description=${input.description},visibility_status=${input.visibilityStatus},display_order=${input.displayOrder},customer_name=${input.customerName},customer_industry=${input.customerIndustry},quote_amount=${input.quoteAmount},postcode=${input.postcode},customer_address=${input.customerAddress},customer_address_detail=${input.customerAddressDetail},style_tags=${JSON.stringify(input.styleTags)} WHERE idx=${idx} AND visibility_status<>'deleted'`.execute(trx);
      await sql`DELETE FROM business_portfolio_images WHERE portfolio_idx = ${idx}`.execute(trx);
      for (const image of input.images) await sql`INSERT INTO business_portfolio_images (portfolio_idx,image_url,alt_text,display_order,is_representative) VALUES (${idx},${image.url},${image.altText},${image.displayOrder},${image.representative?1:0})`.execute(trx);
    });
  }
  async setVisibility(idx: number, status: 'hidden' | 'published', userIdx?: number) {
    if (userIdx === undefined) await sql`UPDATE business_portfolios SET visibility_status = ${status} WHERE idx = ${idx} AND visibility_status <> 'deleted'`.execute(this.database.db);
    else await this.database.db.transaction().execute(async trx => { await this.lockManager(trx, idx, userIdx); await sql`UPDATE business_portfolios SET visibility_status = ${status} WHERE idx = ${idx} AND visibility_status <> 'deleted'`.execute(trx); });
  }
  async remove(idx: number, userIdx?: number) {
    await this.database.db.transaction().execute(async trx => {
      if (userIdx !== undefined) await this.lockManager(trx, idx, userIdx);
      await sql`UPDATE business_portfolios SET visibility_status = 'deleted' WHERE idx = ${idx} AND visibility_status <> 'deleted'`.execute(trx);
    });
  }
  private async lockManager(trx: Transaction<Record<string, never>>, portfolioIdx: number, userIdx: number) {
    // 권한 연결과 사례의 소속 업체를 쓰기 트랜잭션 안에서 함께 확인한다.
    const rows = (await sql`SELECT bm.idx FROM business_portfolios p JOIN business_managers bm ON bm.business_idx = p.business_idx AND bm.user_idx = ${userIdx} JOIN businesses b ON b.idx = p.business_idx WHERE p.idx = ${portfolioIdx} AND p.visibility_status <> 'deleted' AND b.operational_status = 'active' LIMIT 1 FOR UPDATE`.execute(trx)).rows;
    if (!rows.length) throw new NotFoundException('시공 사례를 찾을 수 없습니다.');
  }
}
