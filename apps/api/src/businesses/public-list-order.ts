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
  if (kind === 'business') {
    // 공개 카드가 고르는 첫 이미지의 URL만 검사해 실제 표시 순서와 우선순위를 맞춘다.
    const firstImageUrl = sql`(SELECT bi.image_url FROM business_images bi WHERE bi.business_idx = b.idx ORDER BY CASE WHEN bi.image_role = 'representative' THEN 0 ELSE 1 END, bi.display_order, bi.idx LIMIT 1)`;
    // MariaDB와 MySQL이 공통 지원하는 REGEXP 연산자로 기존 URL별 대소문자 규칙을 유지한다.
    const hasDisplayableImage = sql`COALESCE(LOWER(${firstImageUrl}) REGEXP ${'^/uploads/legacy/signshops/(sign|sign_portfolio)/[a-f0-9]{64}\\.[a-z0-9]+$'} OR (${firstImageUrl} COLLATE utf8mb4_bin) REGEXP ${'^/business-images/[a-f0-9]{64}\\.(jpg|png|webp)$'}, 0)`;
    return sql`${activePaid} DESC, CASE WHEN ${activePaid} THEN ${paidEndDay} END DESC, ${hasDisplayableImage} DESC, ${dailyKey} ASC, ${recordId} ASC`;
  }
  return sql`${activePaid} DESC, CASE WHEN ${activePaid} THEN ${paidEndDay} END DESC, ${dailyKey} ASC, ${recordId} ASC`;
}
