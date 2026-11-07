-- 002 적용과 암호학적 난수 백필 완료 후 실행
ALTER TABLE users
  MODIFY COLUMN user_code CHAR(12) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '사용자 공개 식별 코드';

ALTER TABLE businesses
  MODIFY COLUMN business_code CHAR(12) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT '업체 공개 식별 코드',
  DROP INDEX uq_businesses_public_code,
  DROP COLUMN public_code;
