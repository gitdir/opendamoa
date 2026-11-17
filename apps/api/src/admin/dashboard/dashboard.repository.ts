import { Injectable } from '@nestjs/common';
import { sql } from 'kysely';
import { DatabaseService } from '../../database/database.service';

@Injectable()
export class DashboardRepository {
  constructor(private readonly database: DatabaseService) {}

  async pending() {
    const result = await sql<{ businessApplications: number; partnerApplications: number; paidApplications: number; tossPos: number; inquiries: number }>`SELECT
      (SELECT COUNT(*) FROM business_applications WHERE status_code='pending') AS businessApplications,
      (SELECT COUNT(*) FROM partner_applications WHERE status_code='pending') AS partnerApplications,
      (SELECT COUNT(*) FROM paid_business_applications WHERE status_code='pending') AS paidApplications,
      (SELECT COUNT(*) FROM toss_pos_leads WHERE status_code='received') AS tossPos,
      (SELECT COUNT(*) FROM inquiries WHERE status_code='new') AS inquiries`.execute(this.database.db);
    return Object.fromEntries(Object.entries(result.rows[0] ?? {}).map(([key, value]) => [key, Number(value)]));
  }

  async activity(todayStart: string, tomorrowStart: string, yesterdayStart: string) {
    const [members, applications, toss, calls] = await Promise.all([
      sql<{ type: string; today: number; yesterday: number }>`SELECT member_type AS type,SUM(created_at>=${todayStart} AND created_at<${tomorrowStart}) AS today,SUM(created_at>=${yesterdayStart} AND created_at<${todayStart}) AS yesterday FROM users WHERE member_type IN ('general','business') AND created_at>=${yesterdayStart} AND created_at<${tomorrowStart} GROUP BY member_type`.execute(this.database.db),
      sql<{ today: number; yesterday: number }>`SELECT SUM(created_at>=${todayStart} AND created_at<${tomorrowStart}) AS today,SUM(created_at>=${yesterdayStart} AND created_at<${todayStart}) AS yesterday FROM business_applications WHERE created_at>=${yesterdayStart} AND created_at<${tomorrowStart}`.execute(this.database.db),
      sql<{ today: number; yesterday: number }>`SELECT SUM(created_at>=${todayStart} AND created_at<${tomorrowStart}) AS today,SUM(created_at>=${yesterdayStart} AND created_at<${todayStart}) AS yesterday FROM toss_pos_leads WHERE created_at>=${yesterdayStart} AND created_at<${tomorrowStart}`.execute(this.database.db),
      sql<{ today: number; yesterday: number }>`SELECT SUM(occurred_at>=${todayStart} AND occurred_at<${tomorrowStart}) AS today,SUM(occurred_at>=${yesterdayStart} AND occurred_at<${todayStart}) AS yesterday FROM business_stat_events WHERE event_type='phone_click' AND occurred_at>=${yesterdayStart} AND occurred_at<${tomorrowStart}`.execute(this.database.db),
    ]);
    const member = (type: string, day: 'today' | 'yesterday') => Number(members.rows.find(row => row.type === type)?.[day] ?? 0);
    const pair = (row: { today: number; yesterday: number } | undefined) => ({ today: Number(row?.today ?? 0), yesterday: Number(row?.yesterday ?? 0) });
    return { members: { today: member('general','today') + member('business','today'), yesterday: member('general','yesterday') + member('business','yesterday'), general: member('general','today'), business: member('business','today') }, businessApplications: pair(applications.rows[0]), tossPos: pair(toss.rows[0]), phoneClicks: pair(calls.rows[0]) };
  }

  async businesses() {
    const result = await sql<{ total: number; published: number; free: number; paid: number; expiring: number; hidden: number }>`SELECT COUNT(*) AS total,
      SUM(approval_status='approved' AND publication_status='published' AND operational_status='active') AS published,
      SUM(approval_status='approved' AND publication_status='published' AND operational_status='active' AND (paid_until IS NULL OR paid_until<=UTC_TIMESTAMP(6))) AS free,
      SUM(approval_status='approved' AND publication_status='published' AND operational_status='active' AND paid_until>UTC_TIMESTAMP(6)) AS paid,
      SUM(approval_status='approved' AND publication_status='published' AND operational_status='active' AND paid_until>UTC_TIMESTAMP(6) AND paid_until<=UTC_TIMESTAMP(6)+INTERVAL 7 DAY) AS expiring,
      SUM(publication_status='hidden' AND operational_status<>'deleted') AS hidden
      FROM businesses WHERE operational_status<>'deleted'`.execute(this.database.db);
    return Object.fromEntries(Object.entries(result.rows[0] ?? {}).map(([key, value]) => [key, Number(value ?? 0)]));
  }

  async recent() {
    const result = await sql<{ type: string; name: string; status: string; createdAt: string; path: string }>`SELECT type,name,status,createdAt,path FROM (
      SELECT 'business' AS type,business_name AS name,status_code AS status,DATE_FORMAT(created_at,'%Y-%m-%dT%H:%i:%sZ') AS createdAt,'/odadmin/applications' AS path FROM business_applications WHERE status_code='pending'
      UNION ALL SELECT 'partner',business_name,status_code,DATE_FORMAT(created_at,'%Y-%m-%dT%H:%i:%sZ'),'/odadmin/partner-applications' FROM partner_applications WHERE status_code='pending'
      UNION ALL SELECT 'paid',b.name,a.status_code,DATE_FORMAT(a.created_at,'%Y-%m-%dT%H:%i:%sZ'),'/odadmin/paid-applications' FROM paid_business_applications a JOIN businesses b ON b.idx=a.business_idx WHERE a.status_code='pending'
      UNION ALL SELECT 'toss',business_name,status_code,DATE_FORMAT(created_at,'%Y-%m-%dT%H:%i:%sZ'),'/odadmin/toss-pos' FROM toss_pos_leads WHERE status_code='received'
      UNION ALL SELECT 'inquiry',COALESCE(requested_service,'일반 상담'),status_code,DATE_FORMAT(created_at,'%Y-%m-%dT%H:%i:%sZ'),'/odadmin/inquiries' FROM inquiries WHERE status_code='new'
    ) queue ORDER BY createdAt DESC LIMIT 10`.execute(this.database.db);
    return result.rows;
  }
}
