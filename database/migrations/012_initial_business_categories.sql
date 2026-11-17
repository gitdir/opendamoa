-- 기존 코드를 보존하고 비어 있는 초기 카테고리만 등록한다.
INSERT INTO categories (parent_idx, code, name, display_order, status_code)
SELECT NULL, 'signs', '간판집', 1, 'active'
WHERE NOT EXISTS (SELECT 1 FROM categories WHERE code = 'signs');

INSERT INTO categories (parent_idx, code, name, display_order, status_code)
SELECT NULL, 'pos', 'POS · 키오스크', 2, 'active'
WHERE NOT EXISTS (SELECT 1 FROM categories WHERE code = 'pos');
