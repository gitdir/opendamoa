ALTER TABLE menu_items
  ADD COLUMN is_home_visible TINYINT(1) NOT NULL DEFAULT 0 COMMENT '메인 업체 목록 노출 여부' AFTER is_visible;

-- 기존 홈의 간판·POS 목록 노출을 유지하고 다른 메뉴는 기본 비노출로 둔다.
UPDATE menu_items m
JOIN categories c ON c.idx = m.category_idx
SET m.is_home_visible = 1
WHERE m.parent_idx IS NULL
  AND m.group_code = 'business'
  AND m.target_type = 'category'
  AND c.code IN ('signs', 'pos');
