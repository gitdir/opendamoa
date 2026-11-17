CREATE TABLE boards (
  idx BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '게시판 식별 번호',
  code VARCHAR(80) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '게시판 주소 코드',
  name VARCHAR(150) NOT NULL COMMENT '게시판 이름',
  board_type VARCHAR(20) NOT NULL DEFAULT 'list' COMMENT '게시판 표시 유형',
  status_code VARCHAR(20) NOT NULL DEFAULT 'active' COMMENT '게시판 운영 상태',
  read_permission VARCHAR(20) NOT NULL DEFAULT 'public' COMMENT '게시글 읽기 권한',
  write_permission VARCHAR(20) NOT NULL DEFAULT 'admin' COMMENT '게시글 쓰기 권한',
  posts_per_page TINYINT UNSIGNED NOT NULL DEFAULT 20 COMMENT '한 페이지 게시글 수',
  display_order INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '게시판 표시 순서',
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '게시판 생성 일시',
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6) COMMENT '게시판 수정 일시',
  PRIMARY KEY (idx), UNIQUE KEY uq_boards_code (code), KEY ix_boards_order (display_order,idx),
  CONSTRAINT chk_boards_type CHECK (board_type IN ('list','gallery')),
  CONSTRAINT chk_boards_status CHECK (status_code IN ('active','inactive')),
  CONSTRAINT chk_boards_read CHECK (read_permission IN ('public','member')),
  CONSTRAINT chk_boards_write CHECK (write_permission IN ('admin','member')),
  CONSTRAINT chk_boards_page_size CHECK (posts_per_page BETWEEN 1 AND 100)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='공통 게시판 설정';

CREATE TABLE board_posts (
  idx BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '게시글 식별 번호',
  board_idx BIGINT UNSIGNED NOT NULL COMMENT '소속 게시판 식별 번호',
  author_user_idx BIGINT UNSIGNED NOT NULL COMMENT '작성 사용자 식별 번호',
  title VARCHAR(200) NOT NULL COMMENT '게시글 제목',
  body TEXT NOT NULL COMMENT '게시글 일반 텍스트 본문',
  status_code VARCHAR(20) NOT NULL DEFAULT 'published' COMMENT '게시글 공개 상태',
  is_notice TINYINT(1) NOT NULL DEFAULT 0 COMMENT '상단 공지 여부',
  views INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '조회 횟수',
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '게시글 생성 일시',
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6) COMMENT '게시글 수정 일시',
  PRIMARY KEY (idx), KEY ix_board_posts_list (board_idx,status_code,is_notice,idx), KEY ix_board_posts_author (author_user_idx,idx),
  CONSTRAINT fk_board_posts_board FOREIGN KEY (board_idx) REFERENCES boards (idx),
  CONSTRAINT fk_board_posts_author FOREIGN KEY (author_user_idx) REFERENCES users (idx),
  CONSTRAINT chk_board_posts_status CHECK (status_code IN ('published','hidden'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='공통 게시글';

CREATE TABLE board_attachments (
  idx BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '첨부파일 식별 번호',
  post_idx BIGINT UNSIGNED NOT NULL COMMENT '게시글 식별 번호',
  stored_name VARCHAR(80) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '저장 파일 이름',
  original_name VARCHAR(255) NOT NULL COMMENT '원본 다운로드 이름',
  mime_type VARCHAR(100) NOT NULL COMMENT '검증된 파일 유형',
  file_size INT UNSIGNED NOT NULL COMMENT '파일 크기',
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '파일 등록 일시',
  PRIMARY KEY (idx), UNIQUE KEY uq_board_attachment_file (stored_name), KEY ix_board_attachments_post (post_idx,idx),
  CONSTRAINT fk_board_attachments_post FOREIGN KEY (post_idx) REFERENCES board_posts (idx)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='게시글 첨부파일';

ALTER TABLE menu_items
  ADD COLUMN board_idx BIGINT UNSIGNED NULL COMMENT '연결 게시판 식별 번호' AFTER page_idx,
  ADD KEY ix_menu_board (board_idx),
  ADD CONSTRAINT fk_menu_board FOREIGN KEY (board_idx) REFERENCES boards (idx);
ALTER TABLE menu_items DROP CHECK chk_menu_target;
ALTER TABLE menu_items ADD CONSTRAINT chk_menu_target CHECK (target_type IN ('category','internal','page','external','board'));
