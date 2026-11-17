ALTER TABLE board_attachments
  ADD COLUMN is_thumbnail TINYINT(1) NOT NULL DEFAULT 0 COMMENT '스토리 썸네일 여부' AFTER file_size,
  ADD KEY ix_board_attachments_thumbnail (post_idx,is_thumbnail,idx);
