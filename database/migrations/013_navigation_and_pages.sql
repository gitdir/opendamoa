CREATE TABLE IF NOT EXISTS pages (
  idx BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '페이지 식별 번호',
  slug VARCHAR(80) NOT NULL COMMENT '페이지 주소 코드',
  title VARCHAR(150) NOT NULL COMMENT '페이지 제목',
  content TEXT NOT NULL COMMENT '페이지 본문',
  image_url VARCHAR(500) NULL COMMENT '페이지 이미지 주소',
  seo_title VARCHAR(150) NULL COMMENT '검색 제목',
  seo_description VARCHAR(300) NULL COMMENT '검색 설명',
  status_code VARCHAR(20) NOT NULL DEFAULT 'draft' COMMENT '게시 상태',
  PRIMARY KEY (idx), UNIQUE KEY uq_pages_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='관리자 작성 페이지';

CREATE TABLE IF NOT EXISTS menu_items (
  idx BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '메뉴 식별 번호',
  parent_idx BIGINT UNSIGNED NULL COMMENT '상위 메뉴 식별 번호',
  group_code VARCHAR(20) NOT NULL COMMENT '메뉴 분류',
  label VARCHAR(100) NOT NULL COMMENT '메뉴 표시 이름',
  target_type VARCHAR(20) NOT NULL COMMENT '연결 대상 유형',
  category_idx BIGINT UNSIGNED NULL COMMENT '업체 카테고리 식별 번호',
  page_idx BIGINT UNSIGNED NULL COMMENT '콘텐츠 페이지 식별 번호',
  target_url VARCHAR(500) NULL COMMENT '내부 또는 외부 주소',
  display_order INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '메뉴 표시 순서',
  is_visible TINYINT(1) NOT NULL DEFAULT 1 COMMENT '메뉴 표시 여부',
  PRIMARY KEY (idx), KEY ix_menu_parent_order (parent_idx, display_order, idx),
  KEY ix_menu_group_order (group_code, display_order, idx),
  CONSTRAINT fk_menu_parent FOREIGN KEY (parent_idx) REFERENCES menu_items (idx),
  CONSTRAINT fk_menu_category FOREIGN KEY (category_idx) REFERENCES categories (idx),
  CONSTRAINT fk_menu_page FOREIGN KEY (page_idx) REFERENCES pages (idx),
  CONSTRAINT chk_menu_group CHECK (group_code IN ('business', 'custom')),
  CONSTRAINT chk_menu_target CHECK (target_type IN ('category', 'internal', 'page', 'external'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='공개 내비게이션 메뉴';

-- 초기 링크는 등록되지 않은 경우에만 추가해 반복 실행과 기존 관리자 변경을 보존한다.
INSERT INTO menu_items (group_code,label,target_type,category_idx,target_url,display_order)
SELECT 'business','간판집','category',idx,'/signs',1 FROM categories WHERE code='signs'
AND NOT EXISTS (SELECT 1 FROM menu_items WHERE category_idx=categories.idx AND parent_idx IS NULL);
INSERT INTO menu_items (group_code,label,target_type,category_idx,target_url,display_order)
SELECT 'business','POS · 키오스크','category',idx,'/pos',2 FROM categories WHERE code='pos'
AND NOT EXISTS (SELECT 1 FROM menu_items WHERE category_idx=categories.idx AND parent_idx IS NULL);
INSERT INTO menu_items (group_code,label,target_type,target_url,display_order)
SELECT 'custom','홈페이지 · 랜딩 제작','internal','/websites',1
WHERE NOT EXISTS (SELECT 1 FROM menu_items WHERE parent_idx IS NULL AND target_url='/websites');
INSERT INTO menu_items (group_code,label,target_type,target_url,display_order)
SELECT 'custom','스토리','internal','/stories',2
WHERE NOT EXISTS (SELECT 1 FROM menu_items WHERE parent_idx IS NULL AND target_url='/stories');
INSERT INTO menu_items (parent_idx,group_code,label,target_type,target_url,display_order)
SELECT m.idx,'business','업체 리스트','internal','/signs',1 FROM menu_items m WHERE m.target_url='/signs' AND m.parent_idx IS NULL
AND NOT EXISTS (SELECT 1 FROM menu_items c WHERE c.parent_idx=m.idx AND c.target_url='/signs');
INSERT INTO menu_items (parent_idx,group_code,label,target_type,target_url,display_order)
SELECT m.idx,'business','포트폴리오','internal','/signs/portfolio',2 FROM menu_items m WHERE m.target_url='/signs' AND m.parent_idx IS NULL
AND NOT EXISTS (SELECT 1 FROM menu_items c WHERE c.parent_idx=m.idx AND c.target_url='/signs/portfolio');
