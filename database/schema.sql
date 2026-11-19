-- OpenDamoa 초기 구조. 전용 빈 데이터베이스에서 순서대로 한 번만 실행한다.
CREATE TABLE signup_email_verifications (
  idx BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '가입 이메일 인증 식별 번호',
  email VARCHAR(255) NOT NULL COMMENT '인증 대상 이메일',
  purpose VARCHAR(20) NOT NULL COMMENT '가입 유형',
  token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '인증 요청 토큰 해시',
  code_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '인증번호 보안 해시',
  ip_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '발송 제한 주소 해시',
  expires_at DATETIME(6) NOT NULL COMMENT '인증번호 만료 일시',
  sent_at DATETIME(6) NULL COMMENT '메일 발송 완료 일시',
  window_started_at DATETIME(6) NOT NULL COMMENT '발송 횟수 기간 시작 일시',
  send_count SMALLINT UNSIGNED NOT NULL DEFAULT 1 COMMENT '기간 내 발송 횟수',
  attempt_count SMALLINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '인증 시도 횟수',
  verified_at DATETIME(6) NULL COMMENT '이메일 인증 완료 일시',
  consumed_at DATETIME(6) NULL COMMENT '가입 증명 사용 일시',
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '인증 요청 생성 일시',
  PRIMARY KEY (idx), UNIQUE KEY uq_signup_email_purpose (email, purpose), UNIQUE KEY uq_signup_email_token (token_hash),
  KEY ix_signup_email_ip_sent (ip_hash, sent_at), KEY ix_signup_email_expiry (expires_at),
  CONSTRAINT chk_signup_email_purpose CHECK (purpose IN ('general', 'business', 'social'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='가입 전 이메일 인증';

CREATE TABLE users (
  idx BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '사용자 식별 번호',
  user_code CHAR(12) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '사용자 공개 식별 코드',
  login_id VARCHAR(40) CHARACTER SET ascii COLLATE ascii_general_ci NULL COMMENT '비밀번호 로그인 아이디',
  email VARCHAR(255) NULL COMMENT '인증된 연락 및 복구 이메일',
  password_hash VARCHAR(255) NULL COMMENT '비밀번호 해시 또는 소셜 전용 계정의 빈 값',
  display_name VARCHAR(100) NOT NULL COMMENT '표시 이름',
  role_code VARCHAR(30) NOT NULL DEFAULT 'user' COMMENT '사용자 권한 코드',
  member_type VARCHAR(20) NULL COMMENT '회원 가입 유형',
  status_code VARCHAR(30) NOT NULL DEFAULT 'active' COMMENT '계정 상태 코드',
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '계정 생성 일시',
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6) COMMENT '계정 수정 일시',
  last_login_at DATETIME(6) NULL COMMENT '마지막 로그인 일시',
  terms_accepted_at DATETIME(6) NULL COMMENT '이용약관 동의 일시',
  privacy_accepted_at DATETIME(6) NULL COMMENT '개인정보 수집 이용 동의 일시',
  terms_document_version CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL COMMENT '동의한 이용약관 문서 해시',
  privacy_document_version CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL COMMENT '동의한 개인정보 문서 해시',
  marketing_accepted_at DATETIME(6) NULL COMMENT '선택 마케팅 수신 동의 일시',
  marketing_withdrawn_at DATETIME(6) NULL COMMENT '마케팅 수신 동의 철회 일시',
  marketing_document_version CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL COMMENT '수락한 마케팅 문서 해시',
  PRIMARY KEY (idx), UNIQUE KEY uq_users_user_code (user_code), UNIQUE KEY uq_users_login_id (login_id), UNIQUE KEY uq_users_email (email), UNIQUE KEY uq_users_display_name (display_name), KEY ix_users_role_status (role_code, status_code), KEY ix_users_member_created (member_type, created_at),
  CONSTRAINT chk_users_member_type CHECK ((role_code = 'admin' AND member_type IS NULL) OR (role_code IN ('user', 'partner') AND member_type IN ('general', 'business')))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='사용자 계정';

CREATE TABLE account_recovery_requests (
  idx BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '계정 복구 요청 식별 번호',
  email VARCHAR(255) NOT NULL COMMENT '복구 요청 이메일',
  purpose VARCHAR(20) NOT NULL COMMENT '복구 목적',
  user_idx BIGINT UNSIGNED NULL COMMENT '복구 대상 사용자 식별 번호',
  secret_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '인증번호 또는 재설정 토큰 해시',
  ip_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '요청 주소 해시',
  expires_at DATETIME(6) NOT NULL COMMENT '복구 요청 만료 일시',
  sent_at DATETIME(6) NULL COMMENT '메일 발송 완료 일시',
  attempt_count SMALLINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '인증 실패 횟수',
  window_started_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '발송 제한 기간 시작 일시',
  send_count SMALLINT UNSIGNED NOT NULL DEFAULT 1 COMMENT '기간 내 발송 횟수',
  consumed_at DATETIME(6) NULL COMMENT '복구 요청 사용 일시',
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '복구 요청 생성 일시',
  PRIMARY KEY (idx),
  UNIQUE KEY uq_recovery_email_purpose (email, purpose),
  UNIQUE KEY uq_recovery_secret (secret_hash),
  KEY ix_recovery_ip_created (ip_hash, created_at),
  KEY ix_recovery_user (user_idx),
  CONSTRAINT fk_recovery_user FOREIGN KEY (user_idx) REFERENCES users (idx),
  CONSTRAINT chk_recovery_purpose CHECK (purpose IN ('login_id', 'password'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='계정 복구 인증 요청';

CREATE TABLE user_marketing_consent_events (
  idx BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '마케팅 동의 이력 식별 번호',
  user_idx BIGINT UNSIGNED NOT NULL COMMENT '사용자 식별 번호',
  action_code VARCHAR(20) NOT NULL COMMENT '동의 또는 철회 코드',
  document_version CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL COMMENT '동의 문서 해시',
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '상태 변경 일시',
  PRIMARY KEY (idx),
  KEY ix_marketing_events_user_created (user_idx, created_at),
  CONSTRAINT fk_marketing_events_user FOREIGN KEY (user_idx) REFERENCES users (idx),
  CONSTRAINT chk_marketing_events_action CHECK (action_code IN ('opt_in', 'withdraw'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='사용자 마케팅 수신 동의 변경 이력';

CREATE TABLE user_social_accounts (
  idx BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '소셜 계정 연결 식별 번호',
  user_idx BIGINT UNSIGNED NOT NULL COMMENT '연결 사용자 식별 번호',
  provider VARCHAR(20) NOT NULL COMMENT '소셜 제공자 코드',
  provider_user_id VARCHAR(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL COMMENT '제공자 사용자 식별자',
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '소셜 계정 연결 일시',
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6) COMMENT '소셜 계정 수정 일시',
  PRIMARY KEY (idx),
  UNIQUE KEY uq_user_social_provider_identity (provider, provider_user_id),
  UNIQUE KEY uq_user_social_user_provider (user_idx, provider),
  CONSTRAINT fk_user_social_accounts_user FOREIGN KEY (user_idx) REFERENCES users (idx)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='사용자 소셜 계정 연결';

CREATE TABLE pending_social_auth (
  idx BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '소셜 인증 대기 식별 번호',
  token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '인증 대기 토큰 해시',
  provider VARCHAR(20) NOT NULL COMMENT '소셜 제공자 코드',
  provider_user_id VARCHAR(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL COMMENT '제공자 사용자 식별자',
  suggested_name VARCHAR(100) NULL COMMENT '제공자 추천 표시 이름',
  suggested_email VARCHAR(255) NULL COMMENT '제공자 추천 이메일',
  expires_at DATETIME(6) NOT NULL COMMENT '인증 대기 만료 일시',
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '인증 대기 생성 일시',
  PRIMARY KEY (idx), UNIQUE KEY uq_pending_social_auth_token (token_hash), KEY ix_pending_social_auth_expiry (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='소셜 계정 연결 대기 정보';

CREATE TABLE admin_sessions (
  idx BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '관리자 세션 식별 번호',
  user_idx BIGINT UNSIGNED NOT NULL COMMENT '관리자 사용자 식별 번호',
  token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '세션 토큰 해시',
  expires_at DATETIME(6) NOT NULL COMMENT '세션 만료 일시',
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '세션 생성 일시',
  PRIMARY KEY (idx),
  UNIQUE KEY uq_admin_sessions_token_hash (token_hash),
  KEY ix_admin_sessions_user (user_idx),
  KEY ix_admin_sessions_expiry (expires_at),
  CONSTRAINT fk_admin_sessions_user FOREIGN KEY (user_idx) REFERENCES users (idx)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='관리자 로그인 세션';

CREATE TABLE categories (
  idx BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '카테고리 식별 번호',
  parent_idx BIGINT UNSIGNED NULL COMMENT '상위 카테고리 식별 번호',
  code VARCHAR(60) NOT NULL COMMENT '카테고리 코드',
  name VARCHAR(100) NOT NULL COMMENT '카테고리 이름',
  display_order INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '카테고리 표시 순서',
  status_code VARCHAR(30) NOT NULL DEFAULT 'active' COMMENT '카테고리 상태 코드',
  PRIMARY KEY (idx), UNIQUE KEY uq_categories_code (code), KEY ix_categories_parent_order (parent_idx, display_order),
  CONSTRAINT fk_categories_parent FOREIGN KEY (parent_idx) REFERENCES categories (idx)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='계층형 업체 카테고리';

CREATE TABLE pages (
  idx BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '페이지 식별 번호',
  slug VARCHAR(80) NOT NULL COMMENT '페이지 주소 코드',
  title VARCHAR(150) NOT NULL COMMENT '페이지 제목',
  show_title TINYINT(1) NOT NULL DEFAULT 1 COMMENT '페이지 제목 표시 여부',
  content TEXT NOT NULL COMMENT '페이지 본문',
  content_mode VARCHAR(20) NOT NULL DEFAULT 'editor' COMMENT '콘텐츠 방식',
  html_file_path VARCHAR(255) NULL COMMENT 'HTML 파일 상대 경로',
  image_url VARCHAR(500) NULL COMMENT '페이지 이미지 주소',
  seo_title VARCHAR(150) NULL COMMENT '검색 제목',
  seo_description VARCHAR(300) NULL COMMENT '검색 설명',
  status_code VARCHAR(20) NOT NULL DEFAULT 'draft' COMMENT '게시 상태',
  PRIMARY KEY (idx), UNIQUE KEY uq_pages_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='관리자 작성 페이지';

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
  body_format VARCHAR(10) NOT NULL DEFAULT 'text' COMMENT '본문 저장 형식',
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
  is_thumbnail TINYINT(1) NOT NULL DEFAULT 0 COMMENT '스토리 썸네일 여부',
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '파일 등록 일시',
  PRIMARY KEY (idx), UNIQUE KEY uq_board_attachment_file (stored_name), KEY ix_board_attachments_post (post_idx,idx), KEY ix_board_attachments_thumbnail (post_idx,is_thumbnail,idx),
  CONSTRAINT fk_board_attachments_post FOREIGN KEY (post_idx) REFERENCES board_posts (idx)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='게시글 첨부파일';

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
  UNIQUE KEY uq_portfolio_style_group_label (group_idx, label),
  KEY ix_portfolio_style_option_order (group_idx, is_enabled, display_order, idx),
  CONSTRAINT fk_portfolio_style_option_group FOREIGN KEY (group_idx) REFERENCES portfolio_style_groups (idx)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='포트폴리오 스타일 선택 옵션';

CREATE TABLE menu_items (
  idx BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '메뉴 식별 번호',
  parent_idx BIGINT UNSIGNED NULL COMMENT '상위 메뉴 식별 번호',
  group_code VARCHAR(20) NOT NULL COMMENT '메뉴 분류',
  label VARCHAR(100) NOT NULL COMMENT '메뉴 표시 이름',
  target_type VARCHAR(20) NOT NULL COMMENT '연결 대상 유형',
  category_idx BIGINT UNSIGNED NULL COMMENT '업체 카테고리 식별 번호',
  page_idx BIGINT UNSIGNED NULL COMMENT '콘텐츠 페이지 식별 번호',
  board_idx BIGINT UNSIGNED NULL COMMENT '연결 게시판 식별 번호',
  target_url VARCHAR(500) NULL COMMENT '내부 또는 외부 주소',
  display_order INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '메뉴 표시 순서',
  is_visible TINYINT(1) NOT NULL DEFAULT 1 COMMENT '메뉴 표시 여부',
  is_home_visible TINYINT(1) NOT NULL DEFAULT 0 COMMENT '메인 업체 목록 노출 여부',
  is_event TINYINT(1) NOT NULL DEFAULT 0 COMMENT '메뉴 EVENT 표시 여부',
  portfolio_style_group_idx BIGINT UNSIGNED NULL COMMENT '최상위 업체 메뉴 포트폴리오 스타일 그룹 식별 번호',
  PRIMARY KEY (idx), KEY ix_menu_parent_order (parent_idx, display_order, idx),
  KEY ix_menu_group_order (group_code, display_order, idx),
  KEY ix_menu_board (board_idx),
  KEY ix_menu_portfolio_style_group (portfolio_style_group_idx),
  CONSTRAINT fk_menu_parent FOREIGN KEY (parent_idx) REFERENCES menu_items (idx),
  CONSTRAINT fk_menu_category FOREIGN KEY (category_idx) REFERENCES categories (idx),
  CONSTRAINT fk_menu_page FOREIGN KEY (page_idx) REFERENCES pages (idx),
  CONSTRAINT fk_menu_board FOREIGN KEY (board_idx) REFERENCES boards (idx),
  CONSTRAINT fk_menu_portfolio_style_group FOREIGN KEY (portfolio_style_group_idx) REFERENCES portfolio_style_groups (idx),
  CONSTRAINT chk_menu_group CHECK (group_code IN ('business', 'custom')),
  CONSTRAINT chk_menu_target CHECK (target_type IN ('category', 'internal', 'page', 'external', 'board'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='공개 내비게이션 메뉴';

CREATE TABLE businesses (
  idx BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '업체 식별 번호',
  business_code CHAR(12) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '업체 공개 식별 코드',
  name VARCHAR(150) NOT NULL COMMENT '업체 이름',
  description TEXT NULL COMMENT '업체 소개',
  service_regions JSON NULL COMMENT '시공 가능 지역 목록',
  keywords JSON NULL COMMENT '업체 검색어 목록',
  sns_links JSON NULL COMMENT '업체 온라인 채널 주소 목록',
  phone VARCHAR(30) NULL COMMENT '업체 대표 전화번호',
  contact_mobile VARCHAR(30) NULL COMMENT '담당자 휴대전화',
  email VARCHAR(255) NULL COMMENT '업체 문의 이메일',
  website_url VARCHAR(500) NULL COMMENT '업체 웹사이트 주소',
  postcode VARCHAR(10) NULL COMMENT '우편번호',
  address VARCHAR(255) NULL COMMENT '기본 주소',
  address_detail VARCHAR(255) NULL COMMENT '상세 주소',
  latitude DECIMAL(10,7) NULL COMMENT '위도 좌표',
  longitude DECIMAL(10,7) NULL COMMENT '경도 좌표',
  kakao_place_id VARCHAR(30) NULL COMMENT '카카오 장소 식별자',
  approval_status VARCHAR(30) NOT NULL DEFAULT 'pending' COMMENT '업체 심사 상태 코드',
  publication_status VARCHAR(30) NOT NULL DEFAULT 'hidden' COMMENT '업체 공개 상태 코드',
  operational_status VARCHAR(20) NOT NULL DEFAULT 'active' COMMENT '업체 운영 상태 코드',
  phone_click_count BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '누적 전화 버튼 클릭 수',
  detail_view_count BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '누적 업체 상세 조회 수',
  minihome_view_count BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '누적 미니홈 조회 수',
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '업체 등록 일시',
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6) COMMENT '업체 수정 일시',
  PRIMARY KEY (idx), UNIQUE KEY uq_businesses_business_code (business_code), KEY ix_businesses_publication_approval (publication_status, approval_status, idx), KEY ix_businesses_kakao_place (kakao_place_id), KEY ix_businesses_operational_publication (operational_status, publication_status, approval_status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='공개 업체 정보';

CREATE TABLE business_managers (
  idx BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '업체 관리자 관계 식별 번호',
  business_idx BIGINT UNSIGNED NOT NULL COMMENT '관리 대상 업체 식별 번호',
  user_idx BIGINT UNSIGNED NOT NULL COMMENT '관리 사용자 식별 번호',
  role_code VARCHAR(30) NOT NULL DEFAULT 'manager' COMMENT '업체 관리 권한 코드',
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '관리 관계 생성 일시',
  PRIMARY KEY (idx), UNIQUE KEY uq_business_managers_pair (business_idx, user_idx), KEY ix_business_managers_user (user_idx),
  CONSTRAINT fk_business_managers_business FOREIGN KEY (business_idx) REFERENCES businesses (idx),
  CONSTRAINT fk_business_managers_user FOREIGN KEY (user_idx) REFERENCES users (idx)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='업체 소유자와 관리자 관계';

CREATE TABLE business_categories (
  idx BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '업체 카테고리 관계 식별 번호',
  business_idx BIGINT UNSIGNED NOT NULL COMMENT '업체 식별 번호',
  category_idx BIGINT UNSIGNED NOT NULL COMMENT '카테고리 식별 번호',
  PRIMARY KEY (idx), UNIQUE KEY uq_business_categories_pair (business_idx, category_idx), KEY ix_business_categories_category (category_idx, business_idx),
  CONSTRAINT fk_business_categories_business FOREIGN KEY (business_idx) REFERENCES businesses (idx),
  CONSTRAINT fk_business_categories_category FOREIGN KEY (category_idx) REFERENCES categories (idx)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='업체 카테고리 관계';

CREATE TABLE business_services (
  idx BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '업체 서비스 식별 번호',
  business_idx BIGINT UNSIGNED NOT NULL COMMENT '업체 식별 번호',
  name VARCHAR(100) NOT NULL COMMENT '서비스 이름',
  display_order INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '서비스 표시 순서',
  PRIMARY KEY (idx), UNIQUE KEY uq_business_services_name (business_idx, name), KEY ix_business_services_order (business_idx, display_order),
  CONSTRAINT fk_business_services_business FOREIGN KEY (business_idx) REFERENCES businesses (idx)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='업체 제공 서비스';

CREATE TABLE business_images (
  idx BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '업체 이미지 식별 번호',
  business_idx BIGINT UNSIGNED NOT NULL COMMENT '업체 식별 번호',
  image_url VARCHAR(500) NOT NULL COMMENT '이미지 저장 주소',
  alt_text VARCHAR(255) NOT NULL COMMENT '이미지 대체 설명',
  image_role VARCHAR(30) NOT NULL DEFAULT 'gallery' COMMENT '대표 또는 갤러리 구분 코드',
  display_order INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '이미지 표시 순서',
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '이미지 등록 일시',
  PRIMARY KEY (idx), KEY ix_business_images_order (business_idx, image_role, display_order),
  CONSTRAINT fk_business_images_business FOREIGN KEY (business_idx) REFERENCES businesses (idx)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='업체 대표 및 갤러리 이미지';

CREATE TABLE business_minihomes (
  idx BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '미니홈 식별 번호',
  business_idx BIGINT UNSIGNED NOT NULL COMMENT '소속 업체 식별 번호',
  public_code VARCHAR(40) NOT NULL COMMENT '미니홈 공개 주소 코드',
  introduction TEXT NULL COMMENT '미니홈 소개 문구',
  visibility_status VARCHAR(30) NOT NULL DEFAULT 'hidden' COMMENT '미니홈 공개 상태 코드',
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '미니홈 생성 일시',
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6) COMMENT '미니홈 수정 일시',
  PRIMARY KEY (idx), UNIQUE KEY uq_business_minihomes_business (business_idx), UNIQUE KEY uq_business_minihomes_code (public_code),
  CONSTRAINT fk_business_minihomes_business FOREIGN KEY (business_idx) REFERENCES businesses (idx)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='업체별 공개 미니홈';

CREATE TABLE business_portfolios (
  idx BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '시공 사례 식별 번호',
  public_code CHAR(12) CHARACTER SET ascii COLLATE ascii_bin NULL COMMENT '포트폴리오 공개 식별 코드',
  business_idx BIGINT UNSIGNED NOT NULL COMMENT '작성 업체 식별 번호',
  title VARCHAR(200) NOT NULL COMMENT '시공 사례 제목',
  description TEXT NULL COMMENT '시공 사례 설명',
  visibility_status VARCHAR(30) NOT NULL DEFAULT 'hidden' COMMENT '시공 사례 공개 상태 코드',
  display_order INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '시공 사례 표시 순서',
  customer_name VARCHAR(150) NULL COMMENT '시공받은 업체명',
  customer_industry VARCHAR(100) NULL COMMENT '시공받은 업체 업종',
  quote_amount BIGINT UNSIGNED NULL COMMENT '총 견적금액 원',
  postcode VARCHAR(5) NULL COMMENT '시공받은 업체 우편번호',
  customer_address VARCHAR(255) NULL COMMENT '시공받은 업체 기본 주소',
  customer_address_detail VARCHAR(255) NULL COMMENT '시공받은 업체 상세 주소',
  style_tags JSON NULL COMMENT '시공 느낌 태그 목록',
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '시공 사례 등록 일시',
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6) COMMENT '시공 사례 수정 일시',
  PRIMARY KEY (idx), UNIQUE KEY uq_business_portfolios_public_code (public_code), KEY ix_business_portfolios_list (business_idx, visibility_status, display_order), KEY ix_business_portfolios_public_list (visibility_status, created_at, idx),
  CONSTRAINT fk_business_portfolios_business FOREIGN KEY (business_idx) REFERENCES businesses (idx)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='업체 작성 시공 사례';

CREATE TABLE business_portfolio_images (
  idx BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '시공 사례 이미지 식별 번호',
  portfolio_idx BIGINT UNSIGNED NOT NULL COMMENT '시공 사례 식별 번호',
  image_url VARCHAR(500) NOT NULL COMMENT '이미지 저장 주소',
  alt_text VARCHAR(255) NOT NULL COMMENT '이미지 대체 설명',
  display_order INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '이미지 표시 순서',
  is_representative TINYINT(1) NOT NULL DEFAULT 0 COMMENT '대표 이미지 여부',
  PRIMARY KEY (idx), KEY ix_business_portfolio_images_order (portfolio_idx, display_order),
  CONSTRAINT fk_business_portfolio_images_portfolio FOREIGN KEY (portfolio_idx) REFERENCES business_portfolios (idx)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='시공 사례 이미지';

CREATE TABLE business_stat_events (
  idx BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '통계 이벤트 식별 번호',
  business_idx BIGINT UNSIGNED NOT NULL COMMENT '대상 업체 식별 번호',
  event_type VARCHAR(30) NOT NULL COMMENT '조회 또는 전화 클릭 구분 코드',
  source_page VARCHAR(30) NOT NULL COMMENT '상세 또는 미니홈 출처 코드',
  dedupe_key CHAR(64) NOT NULL COMMENT '단기 중복 방지 해시',
  occurred_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '이벤트 발생 일시',
  PRIMARY KEY (idx), UNIQUE KEY uq_business_stat_events_dedupe (dedupe_key), KEY ix_business_stat_events_business_time (business_idx, occurred_at), KEY ix_business_stat_events_type_time (event_type, occurred_at), KEY ix_business_stat_events_business_type_time (business_idx, event_type, occurred_at),
  CONSTRAINT fk_business_stat_events_business FOREIGN KEY (business_idx) REFERENCES businesses (idx)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='업체 조회 및 전화 클릭 이벤트';

CREATE TABLE referral_partners (
  idx BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '추천 제휴사 식별 번호',
  code VARCHAR(60) NOT NULL COMMENT '추천 제휴사 코드',
  name VARCHAR(150) NOT NULL COMMENT '추천 제휴사 이름',
  status_code VARCHAR(30) NOT NULL DEFAULT 'active' COMMENT '추천 제휴사 상태 코드',
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '추천 제휴사 등록 일시',
  PRIMARY KEY (idx), UNIQUE KEY uq_referral_partners_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='외부 추천 제휴사';

CREATE TABLE toss_pos_leads (
  idx BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '토스 POS 상담 식별 번호',
  request_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '중복 접수 방지 코드',
  store_open_status VARCHAR(10) NOT NULL COMMENT '매장 오픈 상태',
  toss_pos_usage VARCHAR(20) NOT NULL COMMENT '토스 POS 사용 경험',
  business_registration_number CHAR(10) NULL COMMENT '사업자등록번호',
  industry VARCHAR(50) NULL COMMENT '상담 업종',
  store_stage VARCHAR(40) NULL COMMENT '매장 운영 상황 원문',
  business_name VARCHAR(150) NULL COMMENT '상호명',
  opening_region VARCHAR(150) NULL COMMENT '예정 매장 오픈지역',
  contact_name VARCHAR(100) NOT NULL COMMENT '담당자 이름',
  mobile_phone_encrypted TEXT NOT NULL COMMENT 'AES-256-GCM 암호화 휴대전화',
  mobile_phone_last4 CHAR(4) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '휴대전화 끝 네 자리',
  inquiry_content VARCHAR(1000) NULL COMMENT '상담 문의 내용',
  submitted_ip VARCHAR(45) NULL COMMENT '상담 접수 IP 주소',
  status_code VARCHAR(20) NOT NULL DEFAULT 'received' COMMENT '상담 처리 상태',
  privacy_consent_at DATETIME(6) NOT NULL COMMENT '개인정보 수집 동의 일시 UTC',
  partner_share_consent_at DATETIME(6) NULL COMMENT '제3자 제공 동의 일시 UTC',
  duplicate_28d TINYINT(1) NOT NULL DEFAULT 0 COMMENT '접수 전 28일 중복 여부',
  duplicate_phone_days_ago INT UNSIGNED NULL COMMENT '동일 휴대전화 직전 상담 접수 경과 일수',
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '상담 신청 일시 UTC',
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6) COMMENT '상담 수정 일시 UTC',
  status_updated_at DATETIME(6) NULL COMMENT '상태 변경 일시 UTC',
  status_updated_by_user_idx BIGINT UNSIGNED NULL COMMENT '상태 변경 관리자 식별 번호',
  version INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '동시 수정 확인 번호',
  PRIMARY KEY (idx),
  UNIQUE KEY uq_toss_pos_leads_request (request_id),
  KEY ix_toss_pos_leads_created (created_at,idx),
  KEY ix_toss_pos_leads_status_created (status_code,created_at,idx),
  KEY ix_toss_pos_leads_phone_last4 (mobile_phone_last4),
  KEY ix_toss_pos_leads_business_number_created (business_registration_number,created_at),
  CONSTRAINT fk_toss_pos_leads_status_admin FOREIGN KEY (status_updated_by_user_idx) REFERENCES users (idx),
  CONSTRAINT chk_toss_pos_leads_open CHECK (store_open_status IN ('open','planned')),
  CONSTRAINT chk_toss_pos_leads_usage CHECK (toss_pos_usage IN ('experienced','inexperienced','unknown')),
  CONSTRAINT chk_toss_pos_leads_status CHECK (status_code IN ('received','invalid','transferred','completed'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='토스 POS 상담 신청';


CREATE TABLE inquiries (
  idx BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '상담 문의 식별 번호',
  public_code VARCHAR(40) NOT NULL COMMENT '문의 공개 식별 코드',
  customer_name VARCHAR(100) NOT NULL COMMENT '문의 고객 이름',
  customer_phone VARCHAR(30) NOT NULL COMMENT '문의 고객 전화번호',
  customer_email VARCHAR(255) NULL COMMENT '문의 고객 이메일',
  category_idx BIGINT UNSIGNED NULL COMMENT '요청 카테고리 식별 번호',
  requested_service VARCHAR(150) NULL COMMENT '요청 서비스 이름',
  business_idx BIGINT UNSIGNED NULL COMMENT '배정 업체 식별 번호',
  referral_partner_idx BIGINT UNSIGNED NULL COMMENT '추천 제휴사 식별 번호',
  lead_source VARCHAR(30) NOT NULL COMMENT '문의 유입 경로 코드',
  external_lead_code VARCHAR(100) NULL COMMENT '제휴사 외부 문의 코드',
  message TEXT NOT NULL COMMENT '고객 문의 내용',
  status_code VARCHAR(30) NOT NULL DEFAULT 'new' COMMENT '문의 처리 상태 코드',
  internal_note TEXT NULL COMMENT '관리자 내부 메모',
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '문의 접수 일시',
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6) COMMENT '문의 수정 일시',
  PRIMARY KEY (idx), UNIQUE KEY uq_inquiries_public_code (public_code), UNIQUE KEY uq_inquiries_referral_external (referral_partner_idx, external_lead_code), KEY ix_inquiries_status_time (status_code, created_at), KEY ix_inquiries_business_time (business_idx, created_at), KEY ix_inquiries_source_time (lead_source, created_at),
  CONSTRAINT fk_inquiries_category FOREIGN KEY (category_idx) REFERENCES categories (idx),
  CONSTRAINT fk_inquiries_business FOREIGN KEY (business_idx) REFERENCES businesses (idx),
  CONSTRAINT fk_inquiries_referral_partner FOREIGN KEY (referral_partner_idx) REFERENCES referral_partners (idx)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='고객 상담 문의';

CREATE TABLE inquiry_commissions (
  idx BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '문의 수수료 식별 번호',
  inquiry_idx BIGINT UNSIGNED NOT NULL COMMENT '대상 문의 식별 번호',
  referral_partner_idx BIGINT UNSIGNED NOT NULL COMMENT '수수료 제휴사 식별 번호',
  agreed_amount_krw INT UNSIGNED NOT NULL COMMENT '합의 수수료 원화 금액',
  qualification_status VARCHAR(30) NOT NULL DEFAULT 'pending' COMMENT '적격 판정 상태 코드',
  settlement_status VARCHAR(30) NOT NULL DEFAULT 'unsettled' COMMENT '정산 상태 코드',
  qualified_at DATETIME(6) NULL COMMENT '적격 판정 일시',
  settled_at DATETIME(6) NULL COMMENT '정산 완료 일시',
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '수수료 기록 생성 일시',
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6) COMMENT '수수료 기록 수정 일시',
  PRIMARY KEY (idx), UNIQUE KEY uq_inquiry_commissions_inquiry (inquiry_idx), KEY ix_inquiry_commissions_partner_status (referral_partner_idx, settlement_status),
  CONSTRAINT fk_inquiry_commissions_inquiry FOREIGN KEY (inquiry_idx) REFERENCES inquiries (idx),
  CONSTRAINT fk_inquiry_commissions_partner FOREIGN KEY (referral_partner_idx) REFERENCES referral_partners (idx)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='추천 문의 수수료';

CREATE TABLE favorites (
  idx BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '찜 식별 번호',
  user_idx BIGINT UNSIGNED NOT NULL COMMENT '찜 사용자 식별 번호',
  business_idx BIGINT UNSIGNED NOT NULL COMMENT '찜 업체 식별 번호',
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '찜 등록 일시',
  PRIMARY KEY (idx), UNIQUE KEY uq_favorites_user_business (user_idx, business_idx), KEY ix_favorites_business (business_idx),
  CONSTRAINT fk_favorites_user FOREIGN KEY (user_idx) REFERENCES users (idx),
  CONSTRAINT fk_favorites_business FOREIGN KEY (business_idx) REFERENCES businesses (idx)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='사용자 업체 찜';

CREATE TABLE site_page_views (
  idx BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '사이트 페이지 조회 식별 번호',
  visit_date DATE NOT NULL COMMENT '한국 시간 기준 방문 날짜',
  visitor_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '익명 방문자 식별 해시',
  navigation_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '페이지 이동 중복 방지 코드',
  page_path VARCHAR(255) NOT NULL COMMENT '조회한 공개 페이지 경로',
  referrer_source VARCHAR(20) NULL COMMENT '방문 유입 경로 분류',
  occurred_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '페이지 조회 발생 일시',
  PRIMARY KEY (idx),
  UNIQUE KEY uq_site_page_views_navigation (visitor_hash, navigation_id),
  KEY ix_site_page_views_date_visitor (visit_date, visitor_hash),
  KEY ix_site_page_views_visitor_time (visitor_hash, occurred_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='사이트 공개 페이지 조회';

CREATE TABLE account_sessions (
  idx BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '일반 계정 세션 식별 번호',
  user_idx BIGINT UNSIGNED NOT NULL COMMENT '로그인 사용자 식별 번호',
  token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '세션 토큰 해시',
  expires_at DATETIME(6) NOT NULL COMMENT '세션 만료 일시',
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '세션 생성 일시',
  PRIMARY KEY (idx), UNIQUE KEY uq_account_sessions_token (token_hash), KEY ix_account_sessions_user (user_idx, expires_at),
  CONSTRAINT fk_account_sessions_user FOREIGN KEY (user_idx) REFERENCES users (idx)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='일반 사용자 로그인 세션';

CREATE TABLE business_applications (
  idx BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '업체 등록 신청 식별 번호',
  applicant_user_idx BIGINT UNSIGNED NOT NULL COMMENT '신청 사용자 식별 번호',
  category_idx BIGINT UNSIGNED NOT NULL COMMENT '신청 업체 카테고리 식별 번호',
  business_idx BIGINT UNSIGNED NULL COMMENT '승인 후 생성 업체 식별 번호',
  business_name VARCHAR(150) NOT NULL COMMENT '신청 업체 이름',
  description TEXT NULL COMMENT '신청 업체 소개',
  phone VARCHAR(30) NULL COMMENT '신청 업체 연락처',
  email VARCHAR(255) NULL COMMENT '신청 업체 이메일',
  contact_mobile VARCHAR(30) NULL COMMENT '신청 담당자 휴대전화',
  address VARCHAR(255) NULL COMMENT '신청 업체 주소',
  postcode VARCHAR(10) NULL COMMENT '신청 우편번호',
  address_detail VARCHAR(255) NULL COMMENT '신청 상세 주소',
  latitude DECIMAL(10,7) NULL COMMENT '신청 위도 좌표',
  longitude DECIMAL(10,7) NULL COMMENT '신청 경도 좌표',
  services JSON NULL COMMENT '신청 제작 종류 목록',
  service_regions JSON NULL COMMENT '신청 시공 가능 지역 목록',
  keywords JSON NULL COMMENT '신청 검색어 목록',
  sns_links JSON NULL COMMENT '신청 온라인 채널 주소 목록',
  representative_image_url VARCHAR(500) NULL COMMENT '신청 대표 이미지 주소',
  status_code VARCHAR(20) NOT NULL DEFAULT 'pending' COMMENT '신청 심사 상태 코드',
  rejection_reason VARCHAR(1000) NULL COMMENT '업체 신청 반려 사유',
  reviewed_by_user_idx BIGINT UNSIGNED NULL COMMENT '심사 관리자 식별 번호',
  reviewed_at DATETIME(6) NULL COMMENT '신청 심사 일시',
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '신청 생성 일시',
  PRIMARY KEY (idx), UNIQUE KEY uq_business_applications_business (business_idx),
  KEY ix_business_applications_status (status_code, created_at), KEY ix_business_applications_applicant (applicant_user_idx, created_at),
  CONSTRAINT fk_business_applications_applicant FOREIGN KEY (applicant_user_idx) REFERENCES users (idx),
  CONSTRAINT fk_business_applications_category FOREIGN KEY (category_idx) REFERENCES categories (idx),
  CONSTRAINT fk_business_applications_business FOREIGN KEY (business_idx) REFERENCES businesses (idx),
  CONSTRAINT fk_business_applications_reviewer FOREIGN KEY (reviewed_by_user_idx) REFERENCES users (idx)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='사용자 업체 등록 신청';

CREATE TABLE business_application_images (
  idx BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '신청 이미지 식별 번호',
  application_idx BIGINT UNSIGNED NOT NULL COMMENT '업체 신청 식별 번호',
  image_url VARCHAR(500) NOT NULL COMMENT '신청 이미지 주소',
  display_order INT NOT NULL DEFAULT 0 COMMENT '이미지 표시 순서',
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '이미지 등록 일시',
  PRIMARY KEY (idx),
  UNIQUE KEY uq_business_application_images_order (application_idx, display_order),
  CONSTRAINT fk_business_application_images_application FOREIGN KEY (application_idx) REFERENCES business_applications (idx)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='업체 신청 추가 이미지';

CREATE TABLE legacy_sign_mappings (
  idx BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '레거시 식별자 매핑 번호',
  source_table VARCHAR(60) NOT NULL COMMENT '레거시 원본 테이블 이름',
  source_record_id VARCHAR(80) NOT NULL COMMENT '레거시 원본 레코드 식별자',
  business_idx BIGINT UNSIGNED NULL COMMENT '이관 대상 업체 식별 번호',
  portfolio_idx BIGINT UNSIGNED NULL COMMENT '이관 대상 시공 사례 식별 번호',
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '매핑 생성 일시',
  PRIMARY KEY (idx), UNIQUE KEY uq_legacy_sign_mappings_source (source_table, source_record_id),
  UNIQUE KEY uq_legacy_sign_mappings_business (business_idx), UNIQUE KEY uq_legacy_sign_mappings_portfolio (portfolio_idx),
  CONSTRAINT fk_legacy_sign_mappings_business FOREIGN KEY (business_idx) REFERENCES businesses (idx),
  CONSTRAINT fk_legacy_sign_mappings_portfolio FOREIGN KEY (portfolio_idx) REFERENCES business_portfolios (idx)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='레거시 간판 업체와 사례 매핑';
CREATE TABLE partner_applications (
  idx BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '사업자회원 신청 식별 번호',
  user_idx BIGINT UNSIGNED NOT NULL COMMENT '신청 회원 식별 번호',
  business_idx BIGINT UNSIGNED NULL COMMENT '승인 연결 업체 식별 번호',
  business_name VARCHAR(150) NOT NULL COMMENT '신청 업체 이름',
  business_registration_number CHAR(10) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '사업자등록번호 숫자',
  certificate_storage_key VARCHAR(255) NULL COMMENT '비공개 등록증 저장 키',
  contact_name VARCHAR(100) NOT NULL COMMENT '담당자 이름',
  contact_phone VARCHAR(30) NOT NULL COMMENT '담당자 연락처',
  address VARCHAR(255) NULL COMMENT '신청 업체 주소',
  notes TEXT NULL COMMENT '추가 요청 내용',
  status_code VARCHAR(20) NOT NULL DEFAULT 'pending' COMMENT '신청 심사 상태 코드',
  rejection_reason VARCHAR(1000) NULL COMMENT '신청 반려 사유',
  reviewed_by_user_idx BIGINT UNSIGNED NULL COMMENT '심사 관리자 식별 번호',
  reviewed_at DATETIME(6) NULL COMMENT '신청 심사 일시',
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '신청 생성 일시',
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6) COMMENT '신청 수정 일시',
  PRIMARY KEY (idx),
  UNIQUE KEY uq_partner_applications_user (user_idx),
  KEY ix_partner_applications_status (status_code, created_at),
  KEY ix_partner_applications_business (business_idx),
  CONSTRAINT chk_partner_applications_status CHECK (status_code IN ('pending', 'approved', 'rejected')),
  CONSTRAINT fk_partner_applications_user FOREIGN KEY (user_idx) REFERENCES users (idx),
  CONSTRAINT fk_partner_applications_business FOREIGN KEY (business_idx) REFERENCES businesses (idx),
  CONSTRAINT fk_partner_applications_reviewer FOREIGN KEY (reviewed_by_user_idx) REFERENCES users (idx)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='사업자회원 등록 심사 신청';

CREATE TABLE site_settings (
  idx BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '사이트 설정 식별 번호',
  site_name VARCHAR(150) NOT NULL COMMENT '사이트 이름',
  default_title VARCHAR(200) NOT NULL COMMENT '기본 페이지 제목',
  title_suffix VARCHAR(100) NOT NULL COMMENT '페이지 제목 접미사',
  description VARCHAR(500) NOT NULL COMMENT '기본 메타 설명',
  keywords VARCHAR(500) NULL COMMENT '기본 검색 키워드',
  canonical_url VARCHAR(255) NULL COMMENT '사이트 대표 주소',
  allow_indexing TINYINT(1) NOT NULL DEFAULT 1 COMMENT '검색 색인 허용 여부',
  og_site_name VARCHAR(150) NULL COMMENT '공유 사이트 이름',
  og_title VARCHAR(200) NULL COMMENT '기본 공유 제목',
  og_description VARCHAR(500) NULL COMMENT '기본 공유 설명',
  og_image_url VARCHAR(255) NULL COMMENT '기본 공유 이미지 주소',
  favicon_url VARCHAR(255) NULL COMMENT '사이트 아이콘 주소',
  apple_touch_icon_url VARCHAR(255) NULL COMMENT '애플 홈 화면 아이콘 주소',
  android_icon_192_url VARCHAR(255) NULL COMMENT '안드로이드 192픽셀 아이콘 주소',
  android_icon_512_url VARCHAR(255) NULL COMMENT '안드로이드 512픽셀 아이콘 주소',
  maskable_icon_url VARCHAR(255) NULL COMMENT '마스커블 PWA 아이콘 주소',
  extra_meta TEXT NULL COMMENT '추가 메타 태그 원문',
  head_code TEXT NULL COMMENT '공개 문서 머리 코드',
  body_start_code TEXT NULL COMMENT '공개 본문 시작 코드',
  body_end_code TEXT NULL COMMENT '공개 본문 끝 코드',
  business_company_name VARCHAR(150) NULL COMMENT '푸터 사업자 상호',
  business_representative_name VARCHAR(100) NULL COMMENT '푸터 대표자 이름',
  business_registration_number VARCHAR(30) NULL COMMENT '푸터 사업자등록번호',
  mail_order_business_number VARCHAR(100) NULL COMMENT '푸터 통신판매업 신고번호',
  business_address VARCHAR(500) NULL COMMENT '푸터 사업자 주소',
  business_contact VARCHAR(100) NULL COMMENT '푸터 사업자 연락처',
  business_email VARCHAR(255) NULL COMMENT '푸터 사업자 이메일',
  toss_pos_lead_notification_emails TEXT NULL COMMENT '토스 POS 상담 DB 접수 알림 이메일 목록',
  privacy_policy LONGTEXT NULL COMMENT '개인정보처리방침 본문',
  privacy_policy_format VARCHAR(10) NOT NULL DEFAULT 'text' COMMENT '개인정보처리방침 본문 형식',
  terms_of_service LONGTEXT NULL COMMENT '이용약관 본문',
  terms_of_service_format VARCHAR(10) NOT NULL DEFAULT 'text' COMMENT '이용약관 본문 형식',
  marketing_consent LONGTEXT NULL COMMENT '마케팅 정보 수신 동의 본문',
  marketing_consent_format VARCHAR(10) NOT NULL DEFAULT 'html' COMMENT '마케팅 동의 본문 형식',
  marketing_consent_published TINYINT(1) NOT NULL DEFAULT 0 COMMENT '마케팅 동의 문서 게시 여부',
  updated_by_user_idx BIGINT UNSIGNED NULL COMMENT '마지막 수정 관리자 식별 번호',
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '설정 생성 일시',
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6) COMMENT '설정 수정 일시',
  PRIMARY KEY (idx),
  CONSTRAINT fk_site_settings_updater FOREIGN KEY (updated_by_user_idx) REFERENCES users (idx)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='사이트 전역 설정';

ALTER TABLE businesses ADD COLUMN paid_until DATETIME(6) NULL COMMENT '?좊즺 ?몄텧 醫낅즺 UTC ?쇱떆';

CREATE TABLE paid_business_settings (
  idx BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '?ㅼ젙 ?앸퀎 踰덊샇',
  bank_name VARCHAR(100) NOT NULL DEFAULT '' COMMENT '?낃툑 ??됰챸',
  account_number VARCHAR(100) NOT NULL DEFAULT '' COMMENT '?낃툑 怨꾩쥖踰덊샇',
  account_holder VARCHAR(100) NOT NULL DEFAULT '' COMMENT '?덇툑二?,
  instructions TEXT NULL COMMENT '怨꾩쥖 ?댁껜 ?덈궡',
  updated_by_user_idx BIGINT UNSIGNED NULL COMMENT '留덉?留??섏젙 愿由ъ옄 ?앸퀎 踰덊샇',
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6) COMMENT '留덉?留??섏젙 ?쇱떆',
  PRIMARY KEY (idx),
  CONSTRAINT fk_paid_settings_admin FOREIGN KEY (updated_by_user_idx) REFERENCES users (idx)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='?좊즺 ?낆껜 ?낃툑 ?ㅼ젙';
INSERT INTO paid_business_settings (idx) VALUES (1);

CREATE TABLE paid_business_plans (
  idx BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '?붽툑???앸퀎 踰덊샇',
  period_months TINYINT UNSIGNED NOT NULL COMMENT '?댁슜 湲곌컙 媛쒖썡 ??,
  original_price BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '?뺢? ??,
  discount_amount BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '?좎씤 湲덉븸 ??,
  PRIMARY KEY (idx), UNIQUE KEY uq_paid_plan_period (period_months)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='?좊즺 ?낆껜 湲곌컙蹂??붽툑??;
INSERT INTO paid_business_plans (period_months) VALUES (3),(6),(12);

CREATE TABLE paid_business_applications (
  request_type VARCHAR(10) NOT NULL DEFAULT 'initial' COMMENT '신규 또는 연장 신청 구분',
  service_start_date DATE NULL COMMENT '승인 부여 시작 한국 날짜',
  service_end_date DATE NULL COMMENT '승인 부여 종료 한국 날짜',
  admin_note VARCHAR(2000) NULL COMMENT '관리자 심사 메모',
  idx BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '?좊즺 ?좎껌 ?앸퀎 踰덊샇',
  business_idx BIGINT UNSIGNED NOT NULL COMMENT '?좎껌 ?낆껜 ?앸퀎 踰덊샇',
  applicant_user_idx BIGINT UNSIGNED NOT NULL COMMENT '?좎껌 怨꾩젙 ?앸퀎 踰덊샇',
  period_months TINYINT UNSIGNED NOT NULL COMMENT '?좎껌 湲곌컙 媛쒖썡 ??,
  original_price BIGINT UNSIGNED NOT NULL COMMENT '?좎껌 ?뱀떆 ?뺢? ??,
  discount_amount BIGINT UNSIGNED NOT NULL COMMENT '?좎껌 ?뱀떆 ?좎씤 湲덉븸 ??,
  final_amount BIGINT UNSIGNED NOT NULL COMMENT '?좎껌 ?뱀떆 ?낃툑 湲덉븸 ??,
  depositor_name VARCHAR(100) NOT NULL COMMENT '?낃툑???대쫫',
  bank_name VARCHAR(100) NOT NULL COMMENT '?좎껌 ?뱀떆 ??됰챸',
  account_number VARCHAR(100) NOT NULL COMMENT '?좎껌 ?뱀떆 怨꾩쥖踰덊샇',
  account_holder VARCHAR(100) NOT NULL COMMENT '?좎껌 ?뱀떆 ?덇툑二?,
  instructions TEXT NULL COMMENT '?좎껌 ?뱀떆 ?낃툑 ?덈궡',
  status_code VARCHAR(20) NOT NULL DEFAULT 'pending' COMMENT '?좎껌 ?ъ궗 ?곹깭',
  pending_business_idx BIGINT UNSIGNED GENERATED ALWAYS AS (CASE WHEN status_code='pending' THEN business_idx ELSE NULL END) STORED COMMENT '以묐났 ?湲??좎껌 ?쒗븳???낆껜 ?앸퀎 踰덊샇',
  rejection_reason TEXT NULL COMMENT '諛섎젮 ?ъ쑀',
  payment_confirmed_at DATETIME(6) NULL COMMENT '?낃툑 ?뺤씤 UTC ?쇱떆',
  confirmed_amount BIGINT UNSIGNED NULL COMMENT '愿由ъ옄 ?뺤씤 ?낃툑????,
  reviewed_by_user_idx BIGINT UNSIGNED NULL COMMENT '?ъ궗 愿由ъ옄 ?앸퀎 踰덊샇',
  approved_at DATETIME(6) NULL COMMENT '?뱀씤 UTC ?쇱떆',
  resulting_paid_until DATETIME(6) NULL COMMENT '?뱀씤 ???좊즺 醫낅즺 UTC ?쇱떆',
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '?좎껌 UTC ?쇱떆',
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6) COMMENT '?섏젙 UTC ?쇱떆',
  PRIMARY KEY (idx), UNIQUE KEY uq_paid_pending_business (pending_business_idx),
  KEY ix_paid_applications_status_created (status_code, created_at, idx),
  KEY ix_paid_applications_business_created (business_idx, created_at),
  KEY ix_paid_applications_type_status (request_type,status_code,created_at,idx),
  CONSTRAINT fk_paid_application_business FOREIGN KEY (business_idx) REFERENCES businesses (idx),
  CONSTRAINT fk_paid_application_applicant FOREIGN KEY (applicant_user_idx) REFERENCES users (idx),
  CONSTRAINT chk_paid_application_request_type CHECK (request_type IN ('initial','renewal')),
  CONSTRAINT fk_paid_application_reviewer FOREIGN KEY (reviewed_by_user_idx) REFERENCES users (idx)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='?낆껜蹂??좊즺 ?깅줉 ?좎껌怨??낃툑 ?ъ궗 ?대젰';
CREATE TABLE region_provinces (
  idx BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '지역 번호',
  code VARCHAR(20) NOT NULL COMMENT '지역 고정 코드',
  name VARCHAR(30) NOT NULL COMMENT '지역 표시 이름',
  sort_order INT UNSIGNED NOT NULL COMMENT '지역 표시 순서',
  PRIMARY KEY (idx),
  UNIQUE KEY uq_region_provinces_code (code),
  UNIQUE KEY uq_region_provinces_name (name),
  KEY ix_region_provinces_order (sort_order, idx)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='시도 지역 표시 순서';
CREATE TABLE IF NOT EXISTS landing_customers (
  idx BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '랜딩 고객 번호',
  business_name VARCHAR(100) NOT NULL COMMENT '상호',
  contact_name VARCHAR(50) NOT NULL COMMENT '담당자 이름',
  mobile_phone_encrypted TEXT NOT NULL COMMENT '담당자 휴대전화 암호문',
  mobile_phone_last4 CHAR(4) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '담당자 휴대전화 끝 네 자리',
  email VARCHAR(255) NULL COMMENT '담당자 이메일',
  business_key VARCHAR(63) CHARACTER SET ascii COLLATE ascii_general_ci NOT NULL COMMENT 'OURPLACE 하위 도메인 키',
  toss_event TINYINT(1) NOT NULL DEFAULT 0 COMMENT '토스 POS 특별혜택 대상 여부',
  service_start_date DATE NOT NULL COMMENT '서비스 시작일',
  service_end_date DATE NOT NULL COMMENT '서비스 종료일',
  billing_cycle VARCHAR(10) NULL COMMENT '결제 주기',
  next_payment_date DATE NULL COMMENT '다음 결제 예정일',
  acquisition_source VARCHAR(20) NOT NULL COMMENT '유입 경로',
  status_code VARCHAR(10) NOT NULL COMMENT '설정 이용 상태',
  memo VARCHAR(2000) NULL COMMENT '관리자 내부 메모',
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '등록 시각 UTC',
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6) COMMENT '수정 시각 UTC',
  PRIMARY KEY (idx),
  UNIQUE KEY uq_landing_customers_business_key (business_key),
  KEY ix_landing_customers_status_end (status_code, service_end_date),
  KEY ix_landing_customers_end (service_end_date),
  KEY ix_landing_customers_source (acquisition_source),
  KEY ix_landing_customers_phone_last4 (mobile_phone_last4),
  CONSTRAINT chk_landing_customers_period CHECK (service_end_date > service_start_date),
  CONSTRAINT chk_landing_customers_cycle CHECK (billing_cycle IS NULL OR billing_cycle IN ('monthly','quarterly','annual')),
  CONSTRAINT chk_landing_customers_source CHECK (acquisition_source IN ('toss_pos','direct','referral','other')),
  CONSTRAINT chk_landing_customers_status CHECK (status_code IN ('active','ended')),
  CONSTRAINT chk_landing_customers_toss CHECK (toss_event IN (0,1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='OURPLACE 랜딩 고객';

CREATE TABLE IF NOT EXISTS landing_customer_payments (
  idx BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '랜딩 고객 결제 번호',
  landing_customer_idx BIGINT UNSIGNED NOT NULL COMMENT '랜딩 고객 번호',
  payment_date DATE NOT NULL COMMENT '확정 결제일',
  amount_krw BIGINT UNSIGNED NOT NULL COMMENT '결제 금액 원',
  applied_start_date DATE NOT NULL COMMENT '결제 적용 시작일',
  applied_end_date DATE NOT NULL COMMENT '결제 적용 종료일',
  billing_cycle VARCHAR(10) NOT NULL COMMENT '결제 주기',
  memo VARCHAR(1000) NULL COMMENT '결제 메모',
  correction_reason VARCHAR(500) NULL COMMENT '최근 결제 정정 사유',
  version INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '정정 동시성 번호',
  created_by_user_idx BIGINT UNSIGNED NOT NULL COMMENT '결제 등록 관리자 번호',
  updated_by_user_idx BIGINT UNSIGNED NOT NULL COMMENT '최근 수정 관리자 번호',
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '등록 시각 UTC',
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6) COMMENT '수정 시각 UTC',
  PRIMARY KEY (idx),
  KEY ix_landing_payments_customer_date (landing_customer_idx, payment_date, idx),
  CONSTRAINT fk_landing_payments_customer FOREIGN KEY (landing_customer_idx) REFERENCES landing_customers (idx),
  CONSTRAINT fk_landing_payments_created_by FOREIGN KEY (created_by_user_idx) REFERENCES users (idx),
  CONSTRAINT fk_landing_payments_updated_by FOREIGN KEY (updated_by_user_idx) REFERENCES users (idx),
  CONSTRAINT chk_landing_payments_period CHECK (applied_end_date > applied_start_date),
  CONSTRAINT chk_landing_payments_cycle CHECK (billing_cycle IN ('monthly','quarterly','annual'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='OURPLACE 랜딩 고객 확정 결제 내역';

