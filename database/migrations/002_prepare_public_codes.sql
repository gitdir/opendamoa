-- 공개 코드 백필 전 단계: 기존 업체 코드는 최종 단계까지 보존
ALTER TABLE users
  ADD COLUMN user_code CHAR(12) CHARACTER SET ascii COLLATE ascii_bin NULL COMMENT '사용자 공개 식별 코드' AFTER idx,
  ADD UNIQUE KEY uq_users_user_code (user_code);

ALTER TABLE businesses
  ADD COLUMN business_code CHAR(12) CHARACTER SET ascii COLLATE ascii_bin NULL COMMENT '업체 공개 식별 코드' AFTER idx,
  ADD UNIQUE KEY uq_businesses_business_code (business_code);
