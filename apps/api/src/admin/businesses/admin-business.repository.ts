import { Injectable } from '@nestjs/common';
import { sql, type Transaction } from 'kysely';
import { DatabaseService } from '../../database/database.service';
import type { BusinessInput } from './admin-business.types';

export type AdminBusinessRow = { idx: number; businessCode: string; name: string; description: string | null; phone: string | null; email: string | null; websiteUrl: string | null; postcode: string | null; address: string | null; addressDetail: string | null; latitude: string | null; longitude: string | null; kakaoPlaceId: string | null; approvalStatus: string; publicationStatus: string; operationalStatus: string };

@Injectable()
export class AdminBusinessRepository {
  constructor(private readonly database: DatabaseService) {}

  async searchNames(keyword: string) {
    const pattern = `%${keyword.replace(/[%_]/g, '')}%`;
    return (await sql<{ idx: number; name: string }>`SELECT idx,name FROM businesses WHERE operational_status='active' AND name LIKE ${pattern} ORDER BY idx DESC LIMIT 50`.execute(this.database.db)).rows;
  }

  async list(): Promise<AdminBusinessRow[]> {
    return (await sql<AdminBusinessRow>`SELECT idx, business_code AS businessCode, name, description, phone, email, website_url AS websiteUrl, postcode, address, address_detail AS addressDetail, latitude, longitude, kakao_place_id AS kakaoPlaceId, approval_status AS approvalStatus, publication_status AS publicationStatus, operational_status AS operationalStatus FROM businesses ORDER BY idx DESC LIMIT 200`.execute(this.database.db)).rows;
  }

  async find(idx: number): Promise<AdminBusinessRow | null> {
    return (await sql<AdminBusinessRow>`SELECT idx, business_code AS businessCode, name, description, phone, email, website_url AS websiteUrl, postcode, address, address_detail AS addressDetail, latitude, longitude, kakao_place_id AS kakaoPlaceId, approval_status AS approvalStatus, publication_status AS publicationStatus, operational_status AS operationalStatus FROM businesses WHERE idx = ${idx} LIMIT 1`.execute(this.database.db)).rows[0] ?? null;
  }

  async detail(idx: number) {
    const business = await this.find(idx);
    if (!business) return null;
    const [categories, services, images] = await Promise.all([
      sql<{ categoryIdx: number }>`SELECT category_idx AS categoryIdx FROM business_categories WHERE business_idx = ${idx}`.execute(this.database.db),
      sql<{ name: string }>`SELECT name FROM business_services WHERE business_idx = ${idx} ORDER BY display_order, idx`.execute(this.database.db),
      sql<{ url: string; altText: string; role: string; displayOrder: number }>`SELECT image_url AS url, alt_text AS altText, image_role AS role, display_order AS displayOrder FROM business_images WHERE business_idx = ${idx} ORDER BY display_order, idx`.execute(this.database.db),
    ]);
    return { ...business, categoryIds: categories.rows.map(row => row.categoryIdx), services: services.rows.map(row => row.name), images: images.rows };
  }

  async existingActiveCategories(ids: number[]): Promise<number> {
    if (!ids.length) return 0;
    const keys = sql.join(ids.map(id => sql`${id}`));
    const result = await sql<{ count: number }>`SELECT COUNT(*) AS count FROM categories WHERE status_code = 'active' AND idx IN (${keys})`.execute(this.database.db);
    return Number(result.rows[0]?.count ?? 0);
  }

  private async replaceRelations(trx: Transaction<Record<string, never>>, idx: number, input: BusinessInput) {
    await sql`DELETE FROM business_categories WHERE business_idx = ${idx}`.execute(trx);
    await sql`DELETE FROM business_services WHERE business_idx = ${idx}`.execute(trx);
    await sql`DELETE FROM business_images WHERE business_idx = ${idx}`.execute(trx);
    for (const categoryIdx of input.categoryIds) await sql`INSERT INTO business_categories (business_idx, category_idx) VALUES (${idx}, ${categoryIdx})`.execute(trx);
    for (const [order, name] of input.services.entries()) await sql`INSERT INTO business_services (business_idx, name, display_order) VALUES (${idx}, ${name}, ${order})`.execute(trx);
    for (const image of input.images) await sql`INSERT INTO business_images (business_idx, image_url, alt_text, image_role, display_order) VALUES (${idx}, ${image.url}, ${image.altText}, ${image.role}, ${image.displayOrder})`.execute(trx);
  }

  // 업체 본문과 관계 행을 한 트랜잭션에 묶어 부분 저장을 방지한다.
  async create(code: string, input: BusinessInput): Promise<number> {
    return this.database.db.transaction().execute(async trx => {
      const result = await sql`INSERT INTO businesses (business_code, name, description, phone, email, website_url, postcode, address, address_detail, latitude, longitude, kakao_place_id, approval_status, publication_status) VALUES (${code}, ${input.name}, ${input.description}, ${input.phone}, ${input.email}, ${input.websiteUrl}, ${input.postcode}, ${input.address}, ${input.addressDetail}, ${input.latitude}, ${input.longitude}, ${input.kakaoPlaceId}, ${input.approvalStatus}, ${input.publicationStatus})`.execute(trx);
      const idx = Number(result.insertId);
      await this.replaceRelations(trx, idx, input);
      return idx;
    });
  }

  async update(idx: number, input: BusinessInput): Promise<void> {
    await this.database.db.transaction().execute(async trx => {
      await sql`UPDATE businesses SET name = ${input.name}, description = ${input.description}, phone = ${input.phone}, email = ${input.email}, website_url = ${input.websiteUrl}, postcode = ${input.postcode}, address = ${input.address}, address_detail = ${input.addressDetail}, latitude = ${input.latitude}, longitude = ${input.longitude}, kakao_place_id = ${input.kakaoPlaceId}, approval_status = ${input.approvalStatus}, publication_status = ${input.publicationStatus} WHERE idx = ${idx}`.execute(trx);
      await this.replaceRelations(trx, idx, input);
    });
  }
}
