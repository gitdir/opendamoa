CREATE TABLE IF NOT EXISTS business_application_images (
  idx BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '신청 이미지 식별 번호',
  application_idx BIGINT UNSIGNED NOT NULL COMMENT '업체 신청 식별 번호',
  image_url VARCHAR(500) NOT NULL COMMENT '신청 이미지 주소',
  display_order INT NOT NULL DEFAULT 0 COMMENT '이미지 표시 순서',
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '이미지 등록 일시',
  PRIMARY KEY (idx),
  UNIQUE KEY uq_business_application_images_order (application_idx, display_order),
  CONSTRAINT fk_business_application_images_application FOREIGN KEY (application_idx) REFERENCES business_applications (idx)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='업체 신청 추가 이미지';
