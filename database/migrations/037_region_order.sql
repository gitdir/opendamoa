CREATE TABLE IF NOT EXISTS region_provinces (
  idx BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '지역 번호',
  code VARCHAR(20) NOT NULL COMMENT '지역 고정 코드',
  name VARCHAR(30) NOT NULL COMMENT '지역 표시 이름',
  sort_order INT UNSIGNED NOT NULL COMMENT '지역 표시 순서',
  PRIMARY KEY (idx),
  UNIQUE KEY uq_region_provinces_code (code),
  UNIQUE KEY uq_region_provinces_name (name),
  KEY ix_region_provinces_order (sort_order, idx)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='시도 지역 표시 순서';

INSERT IGNORE INTO region_provinces (code, name, sort_order) VALUES
('seoul','서울',1),('gyeonggi','경기',2),('incheon','인천',3),('busan','부산',4),
('daegu','대구',5),('gwangju','광주',6),('daejeon','대전',7),('ulsan','울산',8),
('sejong','세종',9),('gangwon','강원',10),('chungbuk','충북',11),('chungnam','충남',12),
('jeonbuk','전북',13),('jeonnam','전남',14),('gyeongbuk','경북',15),('gyeongnam','경남',16),('jeju','제주',17);
