CREATE TABLE portfolio_style_groups (
  idx BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '포트폴리오 스타일 그룹 식별 번호',
  name VARCHAR(100) NOT NULL COMMENT '관리용 스타일 그룹 이름',
  display_order INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '스타일 그룹 표시 순서',
  is_enabled TINYINT(1) NOT NULL DEFAULT 1 COMMENT '스타일 그룹 사용 여부',
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '등록 UTC 일시',
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6) COMMENT '수정 UTC 일시',
  PRIMARY KEY (idx), UNIQUE KEY uq_portfolio_style_group_name (name),
  KEY ix_portfolio_style_group_order (is_enabled, display_order, idx)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='포트폴리오 스타일 그룹';

CREATE TABLE portfolio_style_options (
  idx BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '포트폴리오 스타일 옵션 식별 번호',
  group_idx BIGINT UNSIGNED NOT NULL COMMENT '스타일 그룹 식별 번호',
  value VARCHAR(100) NOT NULL COMMENT '변경하지 않는 포트폴리오 저장값',
  label VARCHAR(100) NOT NULL COMMENT '화면에 표시할 스타일 이름',
  display_order INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '옵션 표시 순서',
  is_enabled TINYINT(1) NOT NULL DEFAULT 1 COMMENT '옵션 선택 가능 여부',
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '등록 UTC 일시',
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6) COMMENT '수정 UTC 일시',
  PRIMARY KEY (idx), UNIQUE KEY uq_portfolio_style_group_value (group_idx, value),
  KEY ix_portfolio_style_option_order (group_idx, is_enabled, display_order, idx),
  CONSTRAINT fk_portfolio_style_option_group FOREIGN KEY (group_idx) REFERENCES portfolio_style_groups (idx)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='포트폴리오 스타일 선택 옵션';

ALTER TABLE menu_items
  ADD COLUMN portfolio_style_group_idx BIGINT UNSIGNED NULL COMMENT '최상위 업체 메뉴 포트폴리오 스타일 그룹 식별 번호' AFTER is_event,
  ADD KEY ix_menu_portfolio_style_group (portfolio_style_group_idx),
  ADD CONSTRAINT fk_menu_portfolio_style_group FOREIGN KEY (portfolio_style_group_idx) REFERENCES portfolio_style_groups (idx);

INSERT INTO portfolio_style_groups (name,display_order) VALUES ('스타일1',0);
INSERT INTO portfolio_style_options (group_idx,value,label,display_order)
SELECT g.idx, seed.value, seed.value, seed.display_order FROM portfolio_style_groups g JOIN (
  SELECT '간판' value,1 display_order UNION ALL SELECT '전광판',2 UNION ALL SELECT '현수막',3 UNION ALL SELECT 'LED간판',4 UNION ALL SELECT '배너',5 UNION ALL SELECT '시트지',6 UNION ALL SELECT '아크릴',7 UNION ALL SELECT '스카시',8 UNION ALL SELECT '채널',9 UNION ALL SELECT '가림막',10 UNION ALL SELECT '기타',11 UNION ALL SELECT '모던',12 UNION ALL SELECT '심플',13 UNION ALL SELECT '고급',14 UNION ALL SELECT '럭셔리',15 UNION ALL SELECT '감성',16 UNION ALL SELECT '미니멀',17 UNION ALL SELECT '깔끔한',18 UNION ALL SELECT '세련된',19 UNION ALL SELECT '트렌디',20 UNION ALL SELECT '빈티지',21 UNION ALL SELECT '레트로',22 UNION ALL SELECT '클래식',23 UNION ALL SELECT '프리미엄',24 UNION ALL SELECT '유니크',25 UNION ALL SELECT '감각적인',26 UNION ALL SELECT '화려한',27 UNION ALL SELECT '밝은',28 UNION ALL SELECT '따뜻한',29 UNION ALL SELECT '자연친화',30 UNION ALL SELECT '친환경',31 UNION ALL SELECT '카페감성',32 UNION ALL SELECT '인스타감성',33 UNION ALL SELECT '입체간판',34 UNION ALL SELECT '채널간판',35 UNION ALL SELECT '포토존',36 UNION ALL SELECT '야간조명',37 UNION ALL SELECT '가독성',38 UNION ALL SELECT '브랜드형',39 UNION ALL SELECT '맞춤디자인',40
) seed WHERE g.name='스타일1';

-- 기존 간판 포트폴리오만 기존 스타일1에 연결한다. 다른 업종의 메뉴는 자동 배정하지 않는다.
UPDATE menu_items m JOIN categories c ON c.idx=m.category_idx
SET m.portfolio_style_group_idx=(SELECT idx FROM portfolio_style_groups WHERE name='스타일1')
WHERE m.parent_idx IS NULL AND m.group_code='business' AND c.code='signs';
