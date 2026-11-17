ALTER TABLE business_portfolios
  ADD COLUMN public_code CHAR(12) CHARACTER SET ascii COLLATE ascii_bin NULL COMMENT '포트폴리오 공개 식별 코드' AFTER idx,
  ADD UNIQUE KEY uq_business_portfolios_public_code (public_code),
  ADD KEY ix_business_portfolios_public_list (visibility_status, created_at, idx);
