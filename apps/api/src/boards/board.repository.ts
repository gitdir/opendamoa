import { Injectable } from '@nestjs/common';
import { sql } from 'kysely';
import { DatabaseService } from '../database/database.service';
import { compactSearchColumn, compactSearchText } from '../database/search-whitespace';

export type BoardRow = { idx: number; code: string; name: string; boardType: 'list' | 'gallery'; statusCode: 'active' | 'inactive'; readPermission: 'public' | 'member'; writePermission: 'admin' | 'member'; postsPerPage: number; displayOrder: number };
export type PostRow = { idx: number; boardIdx: number; authorUserIdx: number; authorName: string; title: string; body: string; bodyFormat: 'text' | 'html'; statusCode: 'published' | 'hidden'; isNotice: number; views: number; createdAt: string; updatedAt: string; thumbnail: string | null };
export type AttachmentRow = { idx: number; postIdx: number; storedName: string; originalName: string; mimeType: string; fileSize: number; isThumbnail: number };
const fields = sql`idx,code,name,board_type AS boardType,status_code AS statusCode,read_permission AS readPermission,write_permission AS writePermission,posts_per_page AS postsPerPage,display_order AS displayOrder`;
const thumbnail = sql`(SELECT CONCAT('/boards/files/',a.idx) FROM board_attachments a WHERE a.post_idx=p.idx AND a.mime_type IN ('image/jpeg','image/png','image/webp','image/gif') ORDER BY a.is_thumbnail DESC,a.idx LIMIT 1)`;
const postFields = sql`p.idx,p.board_idx AS boardIdx,p.author_user_idx AS authorUserIdx,u.display_name AS authorName,p.title,p.body,p.body_format AS bodyFormat,p.status_code AS statusCode,p.is_notice AS isNotice,p.views,p.created_at AS createdAt,p.updated_at AS updatedAt,${thumbnail} AS thumbnail`;

@Injectable()
export class BoardRepository {
  constructor(private readonly database: DatabaseService) {}
  async boards() { return (await sql<BoardRow>`SELECT ${fields} FROM boards ORDER BY display_order,idx`.execute(this.database.db)).rows; }
  async board(code: string) { return (await sql<BoardRow>`SELECT ${fields} FROM boards WHERE code=${code} LIMIT 1`.execute(this.database.db)).rows[0] ?? null; }
  async boardByIdx(idx: number) { return (await sql<BoardRow>`SELECT ${fields} FROM boards WHERE idx=${idx} LIMIT 1`.execute(this.database.db)).rows[0] ?? null; }
  async userIdx(userCode: string) { return (await sql<{idx:number}>`SELECT idx FROM users WHERE user_code=${userCode} AND status_code='active' LIMIT 1`.execute(this.database.db)).rows[0]?.idx ?? null; }
  async saveBoard(input: Omit<BoardRow,'idx'>, idx?: number) {
    if (idx) await sql`UPDATE boards SET name=${input.name},board_type=${input.boardType},status_code=${input.statusCode},read_permission=${input.readPermission},write_permission=${input.writePermission},posts_per_page=${input.postsPerPage},display_order=${input.displayOrder} WHERE idx=${idx}`.execute(this.database.db);
    else await sql`INSERT INTO boards (code,name,board_type,status_code,read_permission,write_permission,posts_per_page,display_order) VALUES (${input.code},${input.name},${input.boardType},${input.statusCode},${input.readPermission},${input.writePermission},${input.postsPerPage},${input.displayOrder})`.execute(this.database.db);
  }
  async post(boardIdx: number, idx: number) { return (await sql<PostRow>`SELECT ${postFields} FROM board_posts p JOIN users u ON u.idx=p.author_user_idx WHERE p.board_idx=${boardIdx} AND p.idx=${idx} LIMIT 1`.execute(this.database.db)).rows[0] ?? null; }
  async list(boardIdx: number, query: string, page: number, size: number, includeHidden: boolean) {
    const keyword = compactSearchText(query);
    const pattern = `%${keyword}%`;
    const filter = keyword ? sql`AND (${compactSearchColumn('p.title')} LIKE ${pattern}
      OR ${compactSearchColumn('p.body')} LIKE ${pattern} OR ${compactSearchColumn('u.display_name')} LIKE ${pattern})` : sql``;
    const visibility = includeHidden ? sql`` : sql`AND p.status_code='published'`;
    const count = (await sql<{total:number}>`SELECT COUNT(*) AS total FROM board_posts p JOIN users u ON u.idx=p.author_user_idx WHERE p.board_idx=${boardIdx} ${visibility} ${filter}`.execute(this.database.db)).rows[0]?.total ?? 0;
    const rows = (await sql<PostRow>`SELECT ${postFields} FROM board_posts p JOIN users u ON u.idx=p.author_user_idx WHERE p.board_idx=${boardIdx} ${visibility} ${filter} ORDER BY p.is_notice DESC,p.idx DESC LIMIT ${size} OFFSET ${(page-1)*size}`.execute(this.database.db)).rows;
    return { items: rows, page, total: Number(count), totalPages: Math.ceil(Number(count)/size) };
  }
  async latestPublicStories() {
    // 게시 시각 열이 없는 게시판은 생성 시각을 기준으로 정렬하고 동일 시각은 게시글 번호로 순서를 고정한다.
    return (await sql<Pick<PostRow, 'idx' | 'title' | 'thumbnail'>>`
      SELECT p.idx, p.title, ${thumbnail} AS thumbnail
      FROM board_posts p JOIN boards b ON b.idx = p.board_idx
      WHERE b.code = 'story' AND b.status_code = 'active' AND b.read_permission = 'public'
        AND p.status_code = 'published' AND p.created_at <= UTC_TIMESTAMP(6)
      ORDER BY p.created_at DESC, p.idx DESC LIMIT 5
    `.execute(this.database.db)).rows;
  }
  async adjacent(boardIdx: number, idx: number, direction: 'previous'|'next') {
    const comparison = direction === 'previous' ? sql`p.idx < ${idx}` : sql`p.idx > ${idx}`;
    const order = direction === 'previous' ? sql`DESC` : sql`ASC`;
    return (await sql<{idx:number;title:string}>`SELECT p.idx,p.title FROM board_posts p WHERE p.board_idx=${boardIdx} AND p.status_code='published' AND ${comparison} ORDER BY p.idx ${order} LIMIT 1`.execute(this.database.db)).rows[0] ?? null;
  }
  async view(idx: number) { await sql`UPDATE board_posts SET views=views+1 WHERE idx=${idx}`.execute(this.database.db); }
  async savePost(input: {boardIdx:number;authorUserIdx:number;title:string;body:string;bodyFormat:'text'|'html';statusCode:string;isNotice:number}, idx?: number) {
    if (idx) { await sql`UPDATE board_posts SET title=${input.title},body=${input.body},body_format=${input.bodyFormat},status_code=${input.statusCode},is_notice=${input.isNotice} WHERE idx=${idx} AND board_idx=${input.boardIdx}`.execute(this.database.db); return idx; }
    const result = await sql`INSERT INTO board_posts (board_idx,author_user_idx,title,body,body_format,status_code,is_notice) VALUES (${input.boardIdx},${input.authorUserIdx},${input.title},${input.body},${input.bodyFormat},${input.statusCode},${input.isNotice})`.execute(this.database.db);
    return Number(result.insertId);
  }
  async deletePost(idx: number) {
    return this.database.db.transaction().execute(async transaction => {
      const images=(await sql<{storedName:string}>`SELECT stored_name AS storedName FROM board_inline_images WHERE post_idx=${idx}`.execute(transaction)).rows;
      await sql`DELETE FROM board_attachments WHERE post_idx=${idx}`.execute(transaction);
      await sql`DELETE FROM board_inline_images WHERE post_idx=${idx}`.execute(transaction);
      await sql`DELETE FROM board_posts WHERE idx=${idx}`.execute(transaction);
      return images;
    });
  }
  async pruneInlineImages(postIdx:number,keepIds:number[]) {
    return this.database.db.transaction().execute(async trx => {
      const images=(await sql<{idx:number;storedName:string}>`SELECT idx,stored_name AS storedName FROM board_inline_images WHERE post_idx=${postIdx} FOR UPDATE`.execute(trx)).rows;
      const removed=images.filter(image=>!keepIds.includes(image.idx));
      for (const image of removed) await sql`DELETE FROM board_inline_images WHERE idx=${image.idx}`.execute(trx);
      return removed;
    });
  }
  async attachments(postIdx: number) { return (await sql<AttachmentRow>`SELECT idx,post_idx AS postIdx,stored_name AS storedName,original_name AS originalName,mime_type AS mimeType,file_size AS fileSize,is_thumbnail AS isThumbnail FROM board_attachments WHERE post_idx=${postIdx} ORDER BY idx`.execute(this.database.db)).rows; }
  async attachment(idx: number) { return (await sql<AttachmentRow & {boardIdx:number;statusCode:string;boardStatus:string;readPermission:string}>`SELECT a.idx,a.post_idx AS postIdx,a.stored_name AS storedName,a.original_name AS originalName,a.mime_type AS mimeType,a.file_size AS fileSize,p.board_idx AS boardIdx,p.status_code AS statusCode,b.status_code AS boardStatus,b.read_permission AS readPermission FROM board_attachments a JOIN board_posts p ON p.idx=a.post_idx JOIN boards b ON b.idx=p.board_idx WHERE a.idx=${idx} LIMIT 1`.execute(this.database.db)).rows[0] ?? null; }
  async addAttachment(postIdx:number, storedName:string, originalName:string, mimeType:string, size:number) { const result = await sql`INSERT INTO board_attachments (post_idx,stored_name,original_name,mime_type,file_size) VALUES (${postIdx},${storedName},${originalName},${mimeType},${size})`.execute(this.database.db); return Number(result.insertId); }
  async setThumbnail(postIdx:number,fileIdx:number) { await this.database.db.transaction().execute(async trx => { await sql`UPDATE board_attachments SET is_thumbnail=0 WHERE post_idx=${postIdx} AND is_thumbnail=1`.execute(trx); await sql`UPDATE board_attachments SET is_thumbnail=1 WHERE post_idx=${postIdx} AND idx=${fileIdx} AND mime_type IN ('image/jpeg','image/png','image/webp')`.execute(trx); }); }
  async removeAttachment(idx:number) { await sql`DELETE FROM board_attachments WHERE idx=${idx}`.execute(this.database.db); }
  async addInlineImage(boardIdx:number,userIdx:number,storedName:string,originalName:string,mimeType:string,size:number) { const result=await sql`INSERT INTO board_inline_images (board_idx,author_user_idx,stored_name,original_name,mime_type,file_size) VALUES (${boardIdx},${userIdx},${storedName},${originalName},${mimeType},${size})`.execute(this.database.db); return Number(result.insertId); }
  async inlineImage(idx:number) { return (await sql<{idx:number;boardIdx:number;authorUserIdx:number;postIdx:number|null;storedName:string;originalName:string;mimeType:string;statusCode:string|null;boardStatus:string;readPermission:string}>`SELECT i.idx,i.board_idx AS boardIdx,i.author_user_idx AS authorUserIdx,i.post_idx AS postIdx,i.stored_name AS storedName,i.original_name AS originalName,i.mime_type AS mimeType,p.status_code AS statusCode,b.status_code AS boardStatus,b.read_permission AS readPermission FROM board_inline_images i JOIN boards b ON b.idx=i.board_idx LEFT JOIN board_posts p ON p.idx=i.post_idx WHERE i.idx=${idx} LIMIT 1`.execute(this.database.db)).rows[0] ?? null; }
  async removeExpiredInlineImages() {
    return this.database.db.transaction().execute(async trx => {
      const rows=(await sql<{idx:number;storedName:string}>`SELECT idx,stored_name AS storedName FROM board_inline_images WHERE post_idx IS NULL AND created_at < DATE_SUB(NOW(6),INTERVAL 24 HOUR) ORDER BY idx LIMIT 100 FOR UPDATE`.execute(trx)).rows;
      for (const row of rows) await sql`DELETE FROM board_inline_images WHERE idx=${row.idx}`.execute(trx);
      return rows;
    });
  }
  async linkInlineImages(ids:number[],boardIdx:number,postIdx:number,userIdx:number,admin:boolean) {
    await this.database.db.transaction().execute(async trx => {
      for (const id of ids) {
        const item=(await sql<{postIdx:number|null;authorUserIdx:number}>`SELECT post_idx AS postIdx,author_user_idx AS authorUserIdx FROM board_inline_images WHERE idx=${id} AND board_idx=${boardIdx} FOR UPDATE`.execute(trx)).rows[0];
        if (!item || (item.postIdx !== null && item.postIdx !== postIdx) || (item.postIdx === null && item.authorUserIdx !== userIdx && !admin)) throw new Error('INLINE_IMAGE_NOT_OWNED');
        if (item.postIdx === null) await sql`UPDATE board_inline_images SET post_idx=${postIdx} WHERE idx=${id}`.execute(trx);
      }
    });
  }
}
