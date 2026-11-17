ALTER TABLE pages
  ADD COLUMN content_mode VARCHAR(20) NOT NULL DEFAULT 'editor' COMMENT '콘텐츠 방식' AFTER content,
  ADD COLUMN html_file_path VARCHAR(255) NULL COMMENT 'HTML 파일 상대 경로' AFTER content_mode;
