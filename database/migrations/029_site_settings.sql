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
  extra_meta TEXT NULL COMMENT '추가 메타 태그 원문',
  head_code TEXT NULL COMMENT '공개 문서 머리 코드',
  body_start_code TEXT NULL COMMENT '공개 본문 시작 코드',
  body_end_code TEXT NULL COMMENT '공개 본문 끝 코드',
  updated_by_user_idx BIGINT UNSIGNED NULL COMMENT '마지막 수정 관리자 식별 번호',
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '설정 생성 일시',
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6) COMMENT '설정 수정 일시',
  PRIMARY KEY (idx),
  CONSTRAINT fk_site_settings_updater FOREIGN KEY (updated_by_user_idx) REFERENCES users (idx)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='사이트 전역 설정';

INSERT INTO site_settings (idx, site_name, default_title, title_suffix, description, allow_indexing)
VALUES (1, '오픈다모아', '오픈다모아', ' | 오픈다모아', '매장 오픈에 필요한 업체를 한곳에서', 1);
