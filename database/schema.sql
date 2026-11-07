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
  login_id VARCHAR(40) CHARACTER SET ascii COLLATE ascii_general_ci NOT NULL COMMENT '계정 로그인 아이디',
  email VARCHAR(255) NOT NULL COMMENT '연락 및 복구 이메일',
  password_hash VARCHAR(255) NULL COMMENT '비밀번호 해시 또는 소셜 전용 계정의 빈 값',
  display_name VARCHAR(100) NOT NULL COMMENT '표시 이름',
  role_code VARCHAR(30) NOT NULL DEFAULT 'user' COMMENT '사용자 권한 코드',
  member_type VARCHAR(20) NULL COMMENT '회원 가입 유형',
  status_code VARCHAR(30) NOT NULL DEFAULT 'active' COMMENT '계정 상태 코드',
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '계정 생성 일시',
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6) COMMENT '계정 수정 일시',
  terms_accepted_at DATETIME(6) NULL COMMENT '이용약관 동의 일시',
  privacy_accepted_at DATETIME(6) NULL COMMENT '개인정보 수집 이용 동의 일시',
  marketing_accepted_at DATETIME(6) NULL COMMENT '선택 마케팅 수신 동의 일시',
  PRIMARY KEY (idx), UNIQUE KEY uq_users_user_code (user_code), UNIQUE KEY uq_users_login_id (login_id), UNIQUE KEY uq_users_email (email), KEY ix_users_role_status (role_code, status_code),
  CONSTRAINT chk_users_member_type CHECK ((role_code = 'admin' AND member_type IS NULL) OR (role_code IN ('user', 'partner') AND member_type IN ('general', 'business')))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='사용자 계정';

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

CREATE TABLE businesses (
  idx BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '업체 식별 번호',
  business_code CHAR(12) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '업체 공개 식별 코드',
  name VARCHAR(150) NOT NULL COMMENT '업체 이름',
  description TEXT NULL COMMENT '업체 소개',
  phone VARCHAR(30) NULL COMMENT '업체 대표 전화번호',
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
  business_idx BIGINT UNSIGNED NOT NULL COMMENT '작성 업체 식별 번호',
  title VARCHAR(200) NOT NULL COMMENT '시공 사례 제목',
  description TEXT NULL COMMENT '시공 사례 설명',
  visibility_status VARCHAR(30) NOT NULL DEFAULT 'hidden' COMMENT '시공 사례 공개 상태 코드',
  display_order INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '시공 사례 표시 순서',
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '시공 사례 등록 일시',
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6) COMMENT '시공 사례 수정 일시',
  PRIMARY KEY (idx), KEY ix_business_portfolios_list (business_idx, visibility_status, display_order),
  CONSTRAINT fk_business_portfolios_business FOREIGN KEY (business_idx) REFERENCES businesses (idx)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='업체 작성 시공 사례';

CREATE TABLE business_portfolio_images (
  idx BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '시공 사례 이미지 식별 번호',
  portfolio_idx BIGINT UNSIGNED NOT NULL COMMENT '시공 사례 식별 번호',
  image_url VARCHAR(500) NOT NULL COMMENT '이미지 저장 주소',
  alt_text VARCHAR(255) NOT NULL COMMENT '이미지 대체 설명',
  display_order INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '이미지 표시 순서',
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
  PRIMARY KEY (idx), UNIQUE KEY uq_business_stat_events_dedupe (dedupe_key), KEY ix_business_stat_events_business_time (business_idx, occurred_at), KEY ix_business_stat_events_type_time (event_type, occurred_at),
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
  address VARCHAR(255) NULL COMMENT '신청 업체 주소',
  status_code VARCHAR(20) NOT NULL DEFAULT 'pending' COMMENT '신청 심사 상태 코드',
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
  certificate_storage_key VARCHAR(255) NOT NULL COMMENT '비공개 등록증 저장 키',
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

