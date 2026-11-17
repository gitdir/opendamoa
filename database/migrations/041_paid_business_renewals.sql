ALTER TABLE paid_business_applications
  ADD COLUMN request_type VARCHAR(10) NOT NULL DEFAULT 'initial' COMMENT '신규 또는 연장 신청 구분' AFTER applicant_user_idx,
  ADD COLUMN service_start_date DATE NULL COMMENT '승인 부여 시작 한국 날짜' AFTER approved_at,
  ADD COLUMN service_end_date DATE NULL COMMENT '승인 부여 종료 한국 날짜' AFTER service_start_date,
  ADD COLUMN admin_note VARCHAR(2000) NULL COMMENT '관리자 심사 메모' AFTER rejection_reason,
  ADD KEY ix_paid_applications_type_status (request_type,status_code,created_at,idx),
  ADD CONSTRAINT chk_paid_application_request_type CHECK (request_type IN ('initial','renewal'));
