import { Injectable, NotFoundException } from '@nestjs/common';
import { sql, type Transaction } from 'kysely';
import { DatabaseService } from '../database/database.service';

export type PortfolioInput = { title: string; description: string | null; visibilityStatus: 'hidden' | 'published'; displayOrder: number; images: Array<{ url: string; altText: string; displayOrder: number }> };

@Injectable()
export class PortfolioRepository {
  constructor(private readonly database: DatabaseService) {}
  async businessIdx(portfolioIdx: number) { return (await sql<{ businessIdx: number }>`SELECT business_idx AS businessIdx FROM business_portfolios WHERE idx = ${portfolioIdx} AND visibility_status <> 'deleted' LIMIT 1`.execute(this.database.db)).rows[0]?.businessIdx ?? null; }
  async list(businessIdx: number) {
    const rows = (await sql<{ idx: number; businessIdx: number; title: string; description: string | null; visibilityStatus: string; displayOrder: number }>`SELECT idx, business_idx AS businessIdx, title, description, visibility_status AS visibilityStatus, display_order AS displayOrder FROM business_portfolios WHERE business_idx = ${businessIdx} AND visibility_status <> 'deleted' ORDER BY display_order, idx`.execute(this.database.db)).rows;
    if (!rows.length) return [];
    const ids = sql.join(rows.map(row => sql`${row.idx}`));
    const images = (await sql<{ portfolioIdx: number; url: string; altText: string }>`SELECT portfolio_idx AS portfolioIdx, image_url AS url, alt_text AS altText FROM business_portfolio_images WHERE portfolio_idx IN (${ids}) ORDER BY display_order, idx`.execute(this.database.db)).rows;
    return rows.map(row => ({ ...row, images: images.filter(image => image.portfolioIdx === row.idx).map(({ portfolioIdx: _idx, ...image }) => image) }));
  }
  async create(businessIdx: number, input: PortfolioInput, userIdx?: number) {
    return this.database.db.transaction().execute(async trx => {
      if (userIdx !== undefined) {
        const manager = (await sql`SELECT bm.idx FROM business_managers bm JOIN businesses b ON b.idx = bm.business_idx WHERE bm.user_idx = ${userIdx} AND bm.business_idx = ${businessIdx} AND b.operational_status = 'active' LIMIT 1 FOR UPDATE`.execute(trx)).rows;
        if (!manager.length) throw new NotFoundException();
      }
      const result = await sql`INSERT INTO business_portfolios (business_idx, title, description, visibility_status, display_order) VALUES (${businessIdx}, ${input.title}, ${input.description}, ${input.visibilityStatus}, ${input.displayOrder})`.execute(trx);
      const idx = Number(result.insertId);
      for (const image of input.images) await sql`INSERT INTO business_portfolio_images (portfolio_idx, image_url, alt_text, display_order) VALUES (${idx}, ${image.url}, ${image.altText}, ${image.displayOrder})`.execute(trx);
      return idx;
    });
  }
  async update(idx: number, input: PortfolioInput, userIdx?: number) {
    await this.database.db.transaction().execute(async trx => {
      if (userIdx !== undefined) await this.lockManager(trx, idx, userIdx);
      await sql`UPDATE business_portfolios SET title = ${input.title}, description = ${input.description}, visibility_status = ${input.visibilityStatus}, display_order = ${input.displayOrder} WHERE idx = ${idx} AND visibility_status <> 'deleted'`.execute(trx);
      await sql`DELETE FROM business_portfolio_images WHERE portfolio_idx = ${idx}`.execute(trx);
      for (const image of input.images) await sql`INSERT INTO business_portfolio_images (portfolio_idx, image_url, alt_text, display_order) VALUES (${idx}, ${image.url}, ${image.altText}, ${image.displayOrder})`.execute(trx);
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
