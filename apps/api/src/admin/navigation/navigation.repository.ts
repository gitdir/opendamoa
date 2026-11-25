import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { sql } from 'kysely';
import { DatabaseService } from '../../database/database.service';

export type MenuRow = { idx: number; parentIdx: number | null; groupCode: 'business' | 'custom'; label: string; targetType: 'category' | 'internal' | 'page' | 'external' | 'board'; categoryIdx: number | null; pageIdx: number | null; boardIdx: number | null; targetUrl: string | null; displayOrder: number; isVisible: number; isHomeVisible: number; isEvent: number; portfolioStyleGroupIdx:number|null; categoryCode: string | null; categoryStatus: string | null; pageSlug: string | null; pageStatus: string | null; boardCode: string | null; boardStatus: string | null };
export type MenuInput = Pick<MenuRow, 'parentIdx' | 'groupCode' | 'label' | 'targetType' | 'categoryIdx' | 'pageIdx' | 'boardIdx' | 'targetUrl' | 'displayOrder' | 'isVisible' | 'isHomeVisible' | 'isEvent' | 'portfolioStyleGroupIdx'>;
export type PageRow = { idx: number; slug: string; title: string; showTitle: number; content: string; contentMode: 'editor' | 'html_file'; htmlFilePath: string | null; imageUrl: string | null; seoTitle: string | null; seoDescription: string | null; statusCode: 'draft' | 'published' };
export type PageInput = Omit<PageRow, 'idx'>;

@Injectable()
export class NavigationRepository {
  constructor(private readonly database: DatabaseService) {}
  async menus(): Promise<MenuRow[]> {
    return (await sql<MenuRow>`SELECT m.idx,m.parent_idx AS parentIdx,m.group_code AS groupCode,m.label,m.target_type AS targetType,m.category_idx AS categoryIdx,m.page_idx AS pageIdx,m.board_idx AS boardIdx,m.target_url AS targetUrl,m.display_order AS displayOrder,m.is_visible AS isVisible,m.is_home_visible AS isHomeVisible,m.is_event AS isEvent,m.portfolio_style_group_idx AS portfolioStyleGroupIdx,c.code AS categoryCode,c.status_code AS categoryStatus,p.slug AS pageSlug,p.status_code AS pageStatus,b.code AS boardCode,b.status_code AS boardStatus FROM menu_items m LEFT JOIN categories c ON c.idx=m.category_idx LEFT JOIN pages p ON p.idx=m.page_idx LEFT JOIN boards b ON b.idx=m.board_idx ORDER BY CASE m.group_code WHEN 'business' THEN 0 ELSE 1 END,m.display_order,m.idx`.execute(this.database.db)).rows;
  }
  async menu(idx: number) { return (await this.menus()).find(row => row.idx === idx) ?? null; }
  async deleteMenuTree(idx: number, childIds: number[]) {
    await this.database.db.transaction().execute(async trx => {
      const parent = (await sql<{ idx: number }>`SELECT idx FROM menu_items WHERE idx=${idx} AND parent_idx IS NULL FOR UPDATE`.execute(trx)).rows[0];
      if (!parent) throw new NotFoundException('상위 메뉴를 찾을 수 없습니다.');
      const { rows: children } = await sql<{ idx: number }>`SELECT idx FROM menu_items WHERE parent_idx=${idx} FOR UPDATE`.execute(trx);
      const confirmed = new Set(childIds);
      // 확인창 이후 하위 메뉴가 추가되거나 이동했으면 삭제하지 않는다.
      if (children.length !== confirmed.size || children.some(child => !confirmed.has(child.idx))) {
        throw new ConflictException('하위 메뉴 목록이 변경되었습니다. 목록을 확인한 뒤 다시 시도해 주세요.');
      }
      await sql`DELETE FROM menu_items WHERE parent_idx=${idx}`.execute(trx);
      await sql`DELETE FROM menu_items WHERE idx=${idx}`.execute(trx);
    });
  }
  async styleGroupEnabled(idx:number){return !!(await sql`SELECT idx FROM portfolio_style_groups WHERE idx=${idx} AND is_enabled=1 LIMIT 1`.execute(this.database.db)).rows.length;}
  async saveMenu(input: MenuInput, idx?: number) {
    if (idx) await sql`UPDATE menu_items SET parent_idx=${input.parentIdx},group_code=${input.groupCode},label=${input.label},target_type=${input.targetType},category_idx=${input.categoryIdx},page_idx=${input.pageIdx},board_idx=${input.boardIdx},target_url=${input.targetUrl},display_order=${input.displayOrder},is_visible=${input.isVisible},is_home_visible=${input.isHomeVisible},is_event=${input.isEvent},portfolio_style_group_idx=${input.portfolioStyleGroupIdx} WHERE idx=${idx}`.execute(this.database.db);
    else await sql`INSERT INTO menu_items (parent_idx,group_code,label,target_type,category_idx,page_idx,board_idx,target_url,display_order,is_visible,is_home_visible,is_event,portfolio_style_group_idx) VALUES (${input.parentIdx},${input.groupCode},${input.label},${input.targetType},${input.categoryIdx},${input.pageIdx},${input.boardIdx},${input.targetUrl},${input.displayOrder},${input.isVisible},${input.isHomeVisible},${input.isEvent},${input.portfolioStyleGroupIdx})`.execute(this.database.db);
  }
  async board(idx: number) { return (await sql<{idx:number;code:string}>`SELECT idx,code FROM boards WHERE idx=${idx} LIMIT 1`.execute(this.database.db)).rows[0] ?? null; }
  async category(idx: number) { return (await sql<{ idx: number; code: string }>`SELECT idx,code FROM categories WHERE idx=${idx} AND parent_idx IS NULL AND status_code='active' LIMIT 1`.execute(this.database.db)).rows[0] ?? null; }
  async page(idx: number): Promise<PageRow | null> { return (await sql<PageRow>`SELECT idx,slug,title,show_title AS showTitle,content,content_mode AS contentMode,html_file_path AS htmlFilePath,image_url AS imageUrl,seo_title AS seoTitle,seo_description AS seoDescription,status_code AS statusCode FROM pages WHERE idx=${idx} LIMIT 1`.execute(this.database.db)).rows[0] ?? null; }
  async pageBySlug(slug: string): Promise<PageRow | null> { return (await sql<PageRow>`SELECT idx,slug,title,show_title AS showTitle,content,content_mode AS contentMode,html_file_path AS htmlFilePath,image_url AS imageUrl,seo_title AS seoTitle,seo_description AS seoDescription,status_code AS statusCode FROM pages WHERE slug=${slug} LIMIT 1`.execute(this.database.db)).rows[0] ?? null; }
  async pages(): Promise<PageRow[]> { return (await sql<PageRow>`SELECT idx,slug,title,show_title AS showTitle,content,content_mode AS contentMode,html_file_path AS htmlFilePath,image_url AS imageUrl,seo_title AS seoTitle,seo_description AS seoDescription,status_code AS statusCode FROM pages ORDER BY idx DESC`.execute(this.database.db)).rows; }
  async savePage(input: PageInput, idx?: number) {
    if (idx) await sql`UPDATE pages SET slug=${input.slug},title=${input.title},show_title=${input.showTitle},content=${input.content},content_mode=${input.contentMode},html_file_path=${input.htmlFilePath},image_url=${input.imageUrl},seo_title=${input.seoTitle},seo_description=${input.seoDescription},status_code=${input.statusCode} WHERE idx=${idx}`.execute(this.database.db);
    else await sql`INSERT INTO pages (slug,title,show_title,content,content_mode,html_file_path,image_url,seo_title,seo_description,status_code) VALUES (${input.slug},${input.title},${input.showTitle},${input.content},${input.contentMode},${input.htmlFilePath},${input.imageUrl},${input.seoTitle},${input.seoDescription},${input.statusCode})`.execute(this.database.db);
  }
}
