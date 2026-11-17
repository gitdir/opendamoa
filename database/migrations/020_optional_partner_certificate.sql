-- 관리자 신청 수정에서 등록증만 삭제할 수 있도록 저장 키를 선택 사항으로 변경
ALTER TABLE partner_applications
  MODIFY COLUMN certificate_storage_key VARCHAR(255) NULL COMMENT '비공개 등록증 저장 키';
