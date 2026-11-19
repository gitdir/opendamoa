import { Injectable } from '@nestjs/common';
import { sql } from 'kysely';
import { DatabaseService } from '../database/database.service';
import { PUBLIC_BUSINESS_CONDITION } from '../businesses/business.repository';

export type SitemapKind = 'business' | 'portfolio' | 'post';
export type SitemapEntry = { path: string; lastmod?: Date };

// 상세 페이지와 동일한 공개 업체 조건을 적용해야 숨김·삭제된 업체의 주소가 노출되지 않는다.
const publicPortfolio = sql`p.visibility_status='published' AND p.public_code IS NOT NULL AND ${PUBLIC_BUSINESS_CONDITION}`;
const publicPost = sql`p.status_code='published' AND b.status_code='active' AND b.read_permission='public'`;
const signsBusiness = sql`EXISTS (SELECT 1 FROM business_categories bc JOIN categories c ON c.idx=bc.category_idx WHERE bc.business_idx=b.idx AND c.code='signs' AND c.status_code='active') OR EXISTS (SELECT 1 FROM legacy_sign_mappings lm WHERE lm.business_idx=b.idx AND lm.source_table='gg5_write_sign')`;
const posBusiness = sql`EXISTS (SELECT 1 FROM business_categories bc JOIN categories c ON c.idx=bc.category_idx WHERE bc.business_idx=b.idx AND c.code='pos' AND c.status_code='active')`;

@Injectable()
export class SitemapRepository {
  constructor(private readonly database: DatabaseService) {}

  async legacyDestination(board: string, recordId?: string): Promise<string | null> {
    if (recordId !== undefined) {
      if (board !== 'sign' || !/^[1-9]\d{0,9}$/.test(recordId)) return null;
      // 원본 글 번호만으로 업체를 추측하지 않고 이관 매핑과 현재 공개 조건을 함께 확인한다.
      const row = (await sql<{ code: string }>`SELECT b.business_code AS code FROM legacy_sign_mappings m JOIN businesses b ON b.idx=m.business_idx WHERE m.source_table='gg5_write_sign' AND m.source_record_id=${recordId} AND ${PUBLIC_BUSINESS_CONDITION} LIMIT 1`.execute(this.database.db)).rows[0];
      return row ? `/business/${row.code}` : null;
    }
    if (board === 'sign') return '/signs';
    if (board === 'pos') return '/pos';
    if (board === 'story') {
      const row = (await sql<{ code: string }>`SELECT code FROM boards WHERE code='story' AND status_code='active' AND read_permission='public' LIMIT 1`.execute(this.database.db)).rows[0];
      return row ? '/boards/story' : null;
    }
    return null;
  }

  async summary() {
    const [business, portfolio, post, pages, boards, categories] = await Promise.all([
      sql<{ total: number }>`SELECT COUNT(*) AS total FROM businesses b WHERE ${PUBLIC_BUSINESS_CONDITION}`.execute(this.database.db),
      sql<{ total: number }>`SELECT COUNT(*) AS total FROM business_portfolios p JOIN businesses b ON b.idx=p.business_idx WHERE ${publicPortfolio} AND (${signsBusiness} OR ${posBusiness})`.execute(this.database.db),
      sql<{ total: number }>`SELECT COUNT(*) AS total FROM board_posts p JOIN boards b ON b.idx=p.board_idx WHERE ${publicPost}`.execute(this.database.db),
      sql<{ slug: string }>`SELECT slug FROM pages WHERE status_code='published' ORDER BY idx`.execute(this.database.db),
      sql<{ code: string }>`SELECT code FROM boards WHERE status_code='active' AND read_permission='public' ORDER BY idx`.execute(this.database.db),
      sql<{ code: string }>`SELECT c.code FROM categories c WHERE c.parent_idx IS NULL AND c.status_code='active' AND c.code NOT IN ('signs','pos') AND EXISTS (SELECT 1 FROM menu_items m WHERE m.category_idx=c.idx AND m.parent_idx IS NULL AND m.group_code='business' AND m.is_visible=1) ORDER BY c.idx`.execute(this.database.db),
    ]);
    return {
      counts: { business: Number(business.rows[0]?.total ?? 0), portfolio: Number(portfolio.rows[0]?.total ?? 0), post: Number(post.rows[0]?.total ?? 0) },
      paths: [ '/', '/signs', '/pos', '/signs/portfolio', '/pos/portfolio', ...categories.rows.map(row => `/categories/${encodeURIComponent(row.code)}`), ...pages.rows.map(row => `/pages/${encodeURIComponent(row.slug)}`), ...boards.rows.map(row => `/boards/${encodeURIComponent(row.code)}`) ],
    };
  }

  async entries(kind: SitemapKind, offset: number, limit: number): Promise<SitemapEntry[]> {
    if (kind === 'business') {
      const rows = (await sql<{ code: string; lastmod: Date }>`SELECT b.business_code AS code,b.updated_at AS lastmod FROM businesses b WHERE ${PUBLIC_BUSINESS_CONDITION} ORDER BY b.idx LIMIT ${limit} OFFSET ${offset}`.execute(this.database.db)).rows;
      return rows.map(row => ({ path: `/business/${row.code}`, lastmod: row.lastmod }));
    }
    if (kind === 'portfolio') {
      const rows = (await sql<{ code: string; category: string; lastmod: Date }>`SELECT p.public_code AS code,CASE WHEN ${signsBusiness} THEN 'signs' ELSE 'pos' END AS category,p.updated_at AS lastmod FROM business_portfolios p JOIN businesses b ON b.idx=p.business_idx WHERE ${publicPortfolio} AND (${signsBusiness} OR ${posBusiness}) ORDER BY p.idx LIMIT ${limit} OFFSET ${offset}`.execute(this.database.db)).rows;
      return rows.map(row => ({ path: `/${row.category}/portfolio/${row.code}`, lastmod: row.lastmod }));
    }
    const rows = (await sql<{ idx: number; code: string; lastmod: Date }>`SELECT p.idx,b.code,p.updated_at AS lastmod FROM board_posts p JOIN boards b ON b.idx=p.board_idx WHERE ${publicPost} ORDER BY p.idx LIMIT ${limit} OFFSET ${offset}`.execute(this.database.db)).rows;
    return rows.map(row => ({ path: `/boards/${encodeURIComponent(row.code)}/${row.idx}`, lastmod: row.lastmod }));
  }
}
