ALTER TABLE users
  ADD COLUMN terms_document_version CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL COMMENT '동의한 이용약관 문서 해시',
  ADD COLUMN privacy_document_version CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL COMMENT '동의한 개인정보 문서 해시';
