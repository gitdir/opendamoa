import { Injectable } from '@nestjs/common';
import { sql } from 'kysely';
import { DatabaseService } from '../database/database.service';

@Injectable()
export class VisitRepository {
  constructor(private readonly database: DatabaseService) {}

  async isAdminSession(tokenHash: string): Promise<boolean> {
    return (await sql`SELECT s.idx FROM account_sessions s JOIN users u ON u.idx=s.user_idx WHERE s.token_hash=${tokenHash} AND s.expires_at>NOW(6) AND u.role_code='admin' AND u.status_code='active' LIMIT 1`.execute(this.database.db)).rows.length > 0;
  }

  async recentCount(visitorHash: string): Promise<number> {
    const result = await sql<{ count: number }>`SELECT COUNT(*) AS count FROM site_page_views WHERE visitor_hash = ${visitorHash} AND occurred_at >= UTC_TIMESTAMP(6) - INTERVAL 1 HOUR`.execute(this.database.db);
    return Number(result.rows[0]?.count ?? 0);
  }

  async record(date: string, visitorHash: string, navigationId: string, path: string, source: string): Promise<void> {
    // 고유 이동 코드가 같은 재시도는 한 번만 기록한다.
    await sql`INSERT INTO site_page_views (visit_date, visitor_hash, navigation_id, page_path, referrer_source, occurred_at) VALUES (${date}, ${visitorHash}, ${navigationId}, ${path}, ${source}, UTC_TIMESTAMP(6)) ON DUPLICATE KEY UPDATE idx = idx`.execute(this.database.db);
  }

  async totals(dates: string[]): Promise<Array<{ visitDate: string; uv: number; pv: number }>> {
    const result = await sql<{ visitDate: string; uv: number; pv: number }>`SELECT DATE_FORMAT(visit_date, '%Y-%m-%d') AS visitDate, COUNT(DISTINCT visitor_hash) AS uv, COUNT(*) AS pv FROM site_page_views WHERE visit_date IN (${sql.join(dates)}) GROUP BY visit_date`.execute(this.database.db);
    return result.rows.map(row => ({ visitDate: row.visitDate, uv: Number(row.uv), pv: Number(row.pv) }));
  }
  async uniqueVisitors(startDate: string, endDate: string): Promise<number> {
    const result = await sql<{ count: number }>`SELECT COUNT(DISTINCT visitor_hash) AS count FROM site_page_views WHERE visit_date>=${startDate} AND visit_date<${endDate}`.execute(this.database.db);
    return Number(result.rows[0]?.count ?? 0);
  }

  async report(startDate: string, endDate: string, startUtc: string, endUtc: string) {
    const [daily, visitors, pages, sources, events, topViews, topCalls, members, operations] = await Promise.all([
      sql<{ date: string; uv: number; pv: number }>`SELECT DATE_FORMAT(visit_date,'%Y-%m-%d') AS date, COUNT(DISTINCT visitor_hash) AS uv, COUNT(*) AS pv FROM site_page_views WHERE visit_date>=${startDate} AND visit_date<${endDate} GROUP BY visit_date ORDER BY visit_date`.execute(this.database.db),
      sql<{ uv: number }>`SELECT COUNT(DISTINCT visitor_hash) AS uv FROM site_page_views WHERE visit_date>=${startDate} AND visit_date<${endDate}`.execute(this.database.db),
      sql<{ path: string; pv: number }>`SELECT page_path AS path,COUNT(*) AS pv FROM site_page_views WHERE visit_date>=${startDate} AND visit_date<${endDate} GROUP BY page_path ORDER BY pv DESC,page_path LIMIT 10`.execute(this.database.db),
      sql<{ source: string | null; count: number }>`SELECT referrer_source AS source,COUNT(*) AS count FROM site_page_views WHERE visit_date>=${startDate} AND visit_date<${endDate} GROUP BY referrer_source`.execute(this.database.db),
      sql<{ type: string; count: number }>`SELECT event_type AS type,COUNT(*) AS count FROM business_stat_events WHERE occurred_at>=${startUtc} AND occurred_at<${endUtc} GROUP BY event_type`.execute(this.database.db),
      sql<{ businessCode: string; name: string; category: string | null; count: number }>`SELECT b.business_code AS businessCode,b.name,(SELECT GROUP_CONCAT(c.name ORDER BY c.name SEPARATOR ', ') FROM business_categories bc JOIN categories c ON c.idx=bc.category_idx WHERE bc.business_idx=b.idx) AS category,COUNT(*) AS count FROM business_stat_events e JOIN businesses b ON b.idx=e.business_idx WHERE e.occurred_at>=${startUtc} AND e.occurred_at<${endUtc} AND e.event_type='detail_view' GROUP BY b.idx,b.business_code,b.name ORDER BY count DESC,b.idx LIMIT 10`.execute(this.database.db),
      sql<{ businessCode: string; name: string; category: string | null; count: number }>`SELECT b.business_code AS businessCode,b.name,(SELECT GROUP_CONCAT(c.name ORDER BY c.name SEPARATOR ', ') FROM business_categories bc JOIN categories c ON c.idx=bc.category_idx WHERE bc.business_idx=b.idx) AS category,COUNT(*) AS count FROM business_stat_events e JOIN businesses b ON b.idx=e.business_idx WHERE e.occurred_at>=${startUtc} AND e.occurred_at<${endUtc} AND e.event_type='phone_click' GROUP BY b.idx,b.business_code,b.name ORDER BY count DESC,b.idx LIMIT 10`.execute(this.database.db),
      sql<{ type: string; count: number }>`SELECT member_type AS type,COUNT(*) AS count FROM users WHERE created_at>=${startUtc} AND created_at<${endUtc} AND member_type IN ('general','business') GROUP BY member_type`.execute(this.database.db),
      sql<{ published: number; paid: number; free: number; pending: number }>`SELECT (SELECT COUNT(*) FROM businesses WHERE approval_status='approved' AND publication_status='published' AND operational_status='active') AS published,(SELECT COUNT(*) FROM businesses WHERE approval_status='approved' AND publication_status='published' AND operational_status='active' AND paid_until>UTC_TIMESTAMP(6)) AS paid,(SELECT COUNT(*) FROM businesses WHERE approval_status='approved' AND publication_status='published' AND operational_status='active' AND (paid_until IS NULL OR paid_until<=UTC_TIMESTAMP(6))) AS free,(SELECT COUNT(*) FROM business_applications WHERE status_code='pending') AS pending`.execute(this.database.db),
    ]);
    return { daily: daily.rows, uv: Number(visitors.rows[0]?.uv ?? 0), pages: pages.rows, sources: sources.rows, events: events.rows, topViews: topViews.rows, topCalls: topCalls.rows, members: members.rows, operations: operations.rows[0] };
  }
}
