ALTER TABLE pages
  ADD COLUMN show_title TINYINT(1) NOT NULL DEFAULT 1 COMMENT '페이지 제목 표시 여부' AFTER title;
