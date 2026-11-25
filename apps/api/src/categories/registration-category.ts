import { sql } from 'kysely';

// 메뉴를 목록에서 제거하면 기존 업체는 유지하고 신규 등록만 닫는다.
export const registrationCategory = sql`c.status_code = 'active' AND c.parent_idx IS NULL AND EXISTS (
  SELECT 1 FROM menu_items m WHERE m.category_idx = c.idx AND m.parent_idx IS NULL
    AND m.group_code = 'business' AND m.target_type = 'category'
)`;
