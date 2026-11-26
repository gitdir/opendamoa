import { Injectable, NotFoundException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { sql } from 'kysely';
import { DatabaseService } from '../database/database.service';
import { MINI_HOME_JOIN, PUBLIC_BUSINESS_CONDITION, PUBLIC_MINI_HOME_CODE } from './business.repository';

type EventType = 'detail_view' | 'minihome_view' | 'phone_click';
type BusinessEventRow = { idx: number; phone: string | null };

@Injectable()
export class BusinessEventRepository {
  constructor(private readonly database: DatabaseService) {}

  async isAdminSession(tokenHash: string): Promise<boolean> {
    return (await sql`SELECT s.idx FROM account_sessions s JOIN users u ON u.idx=s.user_idx WHERE s.token_hash=${tokenHash} AND s.expires_at>NOW(6) AND u.role_code='admin' AND u.status_code='active' LIMIT 1`.execute(this.database.db)).rows.length > 0;
  }

  async record(code: string, eventType: EventType, eventId: string, source: string): Promise<boolean> {
    const dedupeKey = createHash('sha256').update(`${code}:${eventType}:${eventId}`).digest('hex');
    try {
      return await this.database.db.transaction().execute(async trx => {
        const business = (await sql<BusinessEventRow>`SELECT b.idx, b.phone FROM businesses b WHERE ${PUBLIC_BUSINESS_CONDITION} AND b.business_code = ${code} LIMIT 1 FOR UPDATE`.execute(trx)).rows[0];
        if (!business) throw new NotFoundException('업체를 찾을 수 없습니다.');
        if (source === 'minihome' && !(await sql`SELECT b.idx FROM businesses b ${MINI_HOME_JOIN} WHERE b.idx=${business.idx} AND ${PUBLIC_MINI_HOME_CODE} IS NOT NULL`.execute(trx)).rows.length) throw new NotFoundException('미니홈을 찾을 수 없습니다.');
        if (eventType === 'phone_click' && !/^[+\d][\d\s().-]{5,29}$/.test(business.phone?.trim() ?? '')) throw new NotFoundException('전화번호를 찾을 수 없습니다.');
        // 이벤트 삽입과 누적 수 증가는 같은 트랜잭션에서 처리해 수치가 어긋나지 않게 한다.
        await sql`INSERT INTO business_stat_events (business_idx, event_type, source_page, dedupe_key, occurred_at) VALUES (${business.idx}, ${eventType}, ${source}, ${dedupeKey}, UTC_TIMESTAMP(6))`.execute(trx);
        if (eventType === 'detail_view') await sql`UPDATE businesses SET detail_view_count = detail_view_count + 1 WHERE idx = ${business.idx}`.execute(trx);
        else if (eventType === 'minihome_view') await sql`UPDATE businesses SET minihome_view_count = minihome_view_count + 1 WHERE idx = ${business.idx}`.execute(trx);
        else await sql`UPDATE businesses SET phone_click_count = phone_click_count + 1 WHERE idx = ${business.idx}`.execute(trx);
        return true;
      });
    } catch (error) {
      const dbError = error as { code?: string; sqlMessage?: string };
      if (dbError.code === 'ER_DUP_ENTRY' && dbError.sqlMessage?.includes('uq_business_stat_events_dedupe')) return false;
      throw error;
    }
  }
}
