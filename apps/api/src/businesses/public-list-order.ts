import { sql } from 'kysely';

export const activePaid = sql`(b.paid_until > UTC_TIMESTAMP(6))`;

export function seoulRankingDay(now = new Date()): string {
  return new Date(now.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function publicListOrder(kind: 'business' | 'portfolio', day: string) {
  const recordId = kind === 'business' ? sql.ref('b.idx') : sql.ref('p.idx');
  // paid_until은 기존 유료 판정과 동일한 UTC 종료 시각이다. 자정 종료값은 전날까지 이용 가능한 포함 날짜로 비교한다.
  const paidEndDay = sql`DATE(b.paid_until + INTERVAL 9 HOUR - INTERVAL 1 MICROSECOND)`;
  const dailyKey = sql`CRC32(CONCAT(${kind}, ':', ${day}, ':', ${recordId}))`;
  return sql`${activePaid} DESC, CASE WHEN ${activePaid} THEN ${paidEndDay} END DESC, ${dailyKey} ASC, ${recordId} ASC`;
}
