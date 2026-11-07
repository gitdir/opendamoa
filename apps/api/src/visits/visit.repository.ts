import { Injectable } from '@nestjs/common';
import { sql } from 'kysely';
import { DatabaseService } from '../database/database.service';

@Injectable()
export class VisitRepository {
  constructor(private readonly database: DatabaseService) {}

  async recentCount(visitorHash: string): Promise<number> {
    const result = await sql<{ count: number }>`SELECT COUNT(*) AS count FROM site_page_views WHERE visitor_hash = ${visitorHash} AND occurred_at >= UTC_TIMESTAMP(6) - INTERVAL 1 HOUR`.execute(this.database.db);
    return Number(result.rows[0]?.count ?? 0);
  }

  async record(date: string, visitorHash: string, navigationId: string, path: string): Promise<void> {
    // 고유 이동 코드가 같은 재시도는 한 번만 기록한다.
    await sql`INSERT INTO site_page_views (visit_date, visitor_hash, navigation_id, page_path, occurred_at) VALUES (${date}, ${visitorHash}, ${navigationId}, ${path}, UTC_TIMESTAMP(6)) ON DUPLICATE KEY UPDATE idx = idx`.execute(this.database.db);
  }

  async totals(dates: string[]): Promise<Array<{ visitDate: string; uv: number; pv: number }>> {
    const result = await sql<{ visitDate: string; uv: number; pv: number }>`SELECT DATE_FORMAT(visit_date, '%Y-%m-%d') AS visitDate, COUNT(DISTINCT visitor_hash) AS uv, COUNT(*) AS pv FROM site_page_views WHERE visit_date IN (${sql.join(dates)}) GROUP BY visit_date`.execute(this.database.db);
    return result.rows.map(row => ({ visitDate: row.visitDate, uv: Number(row.uv), pv: Number(row.pv) }));
  }
}
