CREATE TABLE site_page_views (
  idx BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '사이트 페이지 조회 식별 번호',
  visit_date DATE NOT NULL COMMENT '한국 시간 기준 방문 날짜',
  visitor_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '익명 방문자 식별 해시',
  navigation_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '페이지 이동 중복 방지 코드',
  page_path VARCHAR(255) NOT NULL COMMENT '조회한 공개 페이지 경로',
  occurred_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '페이지 조회 발생 일시',
  PRIMARY KEY (idx),
  UNIQUE KEY uq_site_page_views_navigation (visitor_hash, navigation_id),
  KEY ix_site_page_views_date_visitor (visit_date, visitor_hash),
  KEY ix_site_page_views_visitor_time (visitor_hash, occurred_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='사이트 공개 페이지 조회';
