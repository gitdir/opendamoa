ALTER TABLE board_posts
  ADD COLUMN body_format VARCHAR(10) NOT NULL DEFAULT 'text' COMMENT '본문 저장 형식' AFTER body;

CREATE TABLE board_inline_images (
  idx BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '본문 이미지 식별 번호',
  board_idx BIGINT UNSIGNED NOT NULL COMMENT '소속 게시판 식별 번호',
  author_user_idx BIGINT UNSIGNED NOT NULL COMMENT '업로드 사용자 식별 번호',
  post_idx BIGINT UNSIGNED NULL COMMENT '연결 게시글 식별 번호',
  stored_name VARCHAR(80) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '저장 파일 이름',
  original_name VARCHAR(255) NOT NULL COMMENT '원본 파일 이름',
  mime_type VARCHAR(30) NOT NULL COMMENT '검증된 이미지 유형',
  file_size INT UNSIGNED NOT NULL COMMENT '이미지 파일 크기',
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '업로드 일시',
  PRIMARY KEY (idx), UNIQUE KEY uq_board_inline_images_file (stored_name),
  KEY ix_board_inline_images_post (post_idx,idx), KEY ix_board_inline_images_owner (author_user_idx,created_at),
  CONSTRAINT fk_board_inline_images_board FOREIGN KEY (board_idx) REFERENCES boards (idx),
  CONSTRAINT fk_board_inline_images_author FOREIGN KEY (author_user_idx) REFERENCES users (idx),
  CONSTRAINT fk_board_inline_images_post FOREIGN KEY (post_idx) REFERENCES board_posts (idx)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='스토리 본문 이미지';
