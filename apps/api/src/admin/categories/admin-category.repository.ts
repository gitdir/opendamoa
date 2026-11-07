import { Injectable } from '@nestjs/common';
import { sql } from 'kysely';
import { DatabaseService } from '../../database/database.service';

export type CategoryRecord = { idx: number; parentIdx: number | null; code: string; name: string; displayOrder: number; statusCode: string };
export type CategoryInput = Omit<CategoryRecord, 'idx'>;

@Injectable()
export class AdminCategoryRepository {
  constructor(private readonly database: DatabaseService) {}

  async list(): Promise<CategoryRecord[]> {
    return (await sql<CategoryRecord>`SELECT idx, parent_idx AS parentIdx, code, name, display_order AS displayOrder, status_code AS statusCode FROM categories ORDER BY display_order, idx`.execute(this.database.db)).rows;
  }
  async find(idx: number): Promise<CategoryRecord | null> {
    return (await sql<CategoryRecord>`SELECT idx, parent_idx AS parentIdx, code, name, display_order AS displayOrder, status_code AS statusCode FROM categories WHERE idx = ${idx} LIMIT 1`.execute(this.database.db)).rows[0] ?? null;
  }
  async create(input: CategoryInput): Promise<number> {
    const result = await sql`INSERT INTO categories (parent_idx, code, name, display_order, status_code) VALUES (${input.parentIdx}, ${input.code}, ${input.name}, ${input.displayOrder}, ${input.statusCode})`.execute(this.database.db);
    return Number(result.insertId);
  }
  async update(idx: number, input: CategoryInput): Promise<void> {
    await sql`UPDATE categories SET parent_idx = ${input.parentIdx}, code = ${input.code}, name = ${input.name}, display_order = ${input.displayOrder}, status_code = ${input.statusCode} WHERE idx = ${idx}`.execute(this.database.db);
  }
}
