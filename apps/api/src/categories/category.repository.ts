import { Injectable } from '@nestjs/common';
import { sql } from 'kysely';
import { registrationCategory } from './registration-category';
import { DatabaseService } from '../database/database.service';
import type { PublicCategory } from '../businesses/business.types';

@Injectable()
export class CategoryRepository {
  constructor(private readonly database: DatabaseService) {}

  async forRegistration(): Promise<PublicCategory[]> {
    return (await sql<PublicCategory>`SELECT c.idx, c.parent_idx AS parentIdx, c.code, c.name, c.display_order AS displayOrder FROM categories c WHERE ${registrationCategory} ORDER BY c.display_order, c.idx`.execute(this.database.db)).rows;
  }

  async list(): Promise<PublicCategory[]> {
    const result = await sql<PublicCategory>`SELECT idx, parent_idx AS parentIdx, code, name, display_order AS displayOrder FROM categories WHERE status_code = 'active' ORDER BY CASE WHEN parent_idx IS NULL THEN 0 ELSE 1 END, parent_idx, display_order, idx`.execute(this.database.db);
    return result.rows;
  }
  async menus(): Promise<PublicCategory[]> {
    return (await sql<PublicCategory>`SELECT idx, parent_idx AS parentIdx, code, name, display_order AS displayOrder FROM categories WHERE status_code = 'active' AND parent_idx IS NULL ORDER BY display_order, idx`.execute(this.database.db)).rows;
  }
}
