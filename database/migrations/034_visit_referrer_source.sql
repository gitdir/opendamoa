ALTER TABLE site_page_views
  ADD COLUMN referrer_source VARCHAR(20) NULL COMMENT '방문 유입 경로 분류';
