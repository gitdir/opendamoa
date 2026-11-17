ALTER TABLE business_portfolios
  ADD COLUMN customer_name VARCHAR(150) NULL COMMENT '시공받은 업체명',
  ADD COLUMN customer_industry VARCHAR(100) NULL COMMENT '시공받은 업체 업종',
  ADD COLUMN quote_amount BIGINT UNSIGNED NULL COMMENT '총 견적금액 원',
  ADD COLUMN postcode VARCHAR(5) NULL COMMENT '시공받은 업체 우편번호',
  ADD COLUMN customer_address VARCHAR(255) NULL COMMENT '시공받은 업체 기본 주소',
  ADD COLUMN customer_address_detail VARCHAR(255) NULL COMMENT '시공받은 업체 상세 주소',
  ADD COLUMN style_tags JSON NULL COMMENT '시공 느낌 태그 목록';

ALTER TABLE business_portfolio_images
  ADD COLUMN is_representative TINYINT(1) NOT NULL DEFAULT 0 COMMENT '대표 이미지 여부';

UPDATE business_portfolio_images i
JOIN (SELECT portfolio_idx, MIN(idx) AS first_idx FROM business_portfolio_images GROUP BY portfolio_idx) first_image
  ON first_image.first_idx = i.idx
SET i.is_representative = 1
WHERE NOT EXISTS (
  SELECT 1 FROM (SELECT portfolio_idx FROM business_portfolio_images WHERE is_representative = 1) representative
  WHERE representative.portfolio_idx = i.portfolio_idx
);
