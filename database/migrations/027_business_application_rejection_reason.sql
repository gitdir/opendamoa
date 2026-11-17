ALTER TABLE business_applications
  ADD COLUMN rejection_reason VARCHAR(1000) NULL COMMENT '업체 신청 반려 사유' AFTER status_code;
