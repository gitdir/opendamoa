-- gg5_write_sign.wr_6 원본 ID 스냅샷. 기존 비어 있지 않은 시공 가능 지역은 보존한다.
-- 원본 DB는 읽기 전용이며 대상은 로컬 opendamoa만 허용한다.
START TRANSACTION;
UPDATE businesses b
JOIN legacy_sign_mappings m ON m.business_idx = b.idx AND m.source_table = 'gg5_write_sign'
SET b.service_regions = JSON_ARRAY('강원')
WHERE m.source_record_id IN ('55', '254', '255', '256', '257', '258', '259', '260', '261', '262', '263', '264', '265', '266', '267', '268', '269', '270', '271', '272', '273', '274', '275', '276', '277', '278', '279', '280', '281', '282', '283', '284', '285')
  AND (b.service_regions IS NULL OR JSON_LENGTH(b.service_regions) = 0);

UPDATE businesses b
JOIN legacy_sign_mappings m ON m.business_idx = b.idx AND m.source_table = 'gg5_write_sign'
SET b.service_regions = JSON_ARRAY('경기')
WHERE m.source_record_id IN ('3', '11', '12', '20', '21', '22', '23', '25', '32', '36', '43', '45', '49')
  AND (b.service_regions IS NULL OR JSON_LENGTH(b.service_regions) = 0);

UPDATE businesses b
JOIN legacy_sign_mappings m ON m.business_idx = b.idx AND m.source_table = 'gg5_write_sign'
SET b.service_regions = JSON_ARRAY('경남')
WHERE m.source_record_id IN ('39', '54')
  AND (b.service_regions IS NULL OR JSON_LENGTH(b.service_regions) = 0);

UPDATE businesses b
JOIN legacy_sign_mappings m ON m.business_idx = b.idx AND m.source_table = 'gg5_write_sign'
SET b.service_regions = JSON_ARRAY('경북')
WHERE m.source_record_id IN ('35', '47')
  AND (b.service_regions IS NULL OR JSON_LENGTH(b.service_regions) = 0);

UPDATE businesses b
JOIN legacy_sign_mappings m ON m.business_idx = b.idx AND m.source_table = 'gg5_write_sign'
SET b.service_regions = JSON_ARRAY('광주')
WHERE m.source_record_id IN ('172', '173', '174', '175', '176', '177', '178', '179', '180', '181', '182', '183', '184', '185', '186', '187', '188', '189', '190', '191', '192', '193', '194', '195')
  AND (b.service_regions IS NULL OR JSON_LENGTH(b.service_regions) = 0);

UPDATE businesses b
JOIN legacy_sign_mappings m ON m.business_idx = b.idx AND m.source_table = 'gg5_write_sign'
SET b.service_regions = JSON_ARRAY('대구')
WHERE m.source_record_id IN ('33', '40', '51', '152', '153', '154', '155', '156', '157', '158', '159', '160', '161', '162', '163', '164', '165', '166', '167', '168', '169', '170', '171')
  AND (b.service_regions IS NULL OR JSON_LENGTH(b.service_regions) = 0);

UPDATE businesses b
JOIN legacy_sign_mappings m ON m.business_idx = b.idx AND m.source_table = 'gg5_write_sign'
SET b.service_regions = JSON_ARRAY('대전')
WHERE m.source_record_id IN ('37', '44', '141', '142', '143', '144', '145', '146', '147', '148', '149', '150', '151')
  AND (b.service_regions IS NULL OR JSON_LENGTH(b.service_regions) = 0);

UPDATE businesses b
JOIN legacy_sign_mappings m ON m.business_idx = b.idx AND m.source_table = 'gg5_write_sign'
SET b.service_regions = JSON_ARRAY('부산')
WHERE m.source_record_id IN ('15', '38', '41', '120', '121', '122', '123', '124', '125', '126', '127', '128', '129', '130', '131', '132', '133', '134', '135', '136', '137', '138', '139', '140')
  AND (b.service_regions IS NULL OR JSON_LENGTH(b.service_regions) = 0);

UPDATE businesses b
JOIN legacy_sign_mappings m ON m.business_idx = b.idx AND m.source_table = 'gg5_write_sign'
SET b.service_regions = JSON_ARRAY('서울', '경기', '인천')
WHERE m.source_record_id IN ('2')
  AND (b.service_regions IS NULL OR JSON_LENGTH(b.service_regions) = 0);

UPDATE businesses b
JOIN legacy_sign_mappings m ON m.business_idx = b.idx AND m.source_table = 'gg5_write_sign'
SET b.service_regions = JSON_ARRAY('서울', '경기')
WHERE m.source_record_id IN ('1', '6', '8')
  AND (b.service_regions IS NULL OR JSON_LENGTH(b.service_regions) = 0);

UPDATE businesses b
JOIN legacy_sign_mappings m ON m.business_idx = b.idx AND m.source_table = 'gg5_write_sign'
SET b.service_regions = JSON_ARRAY('서울')
WHERE m.source_record_id IN ('4', '5', '7', '9', '14', '57', '58', '59', '60', '61', '62', '63', '64', '65', '66', '67', '68', '69', '70', '71', '72', '73', '74', '75', '76', '77', '78', '79', '80', '81', '82', '83', '84', '85', '86', '87', '88', '89', '90', '91', '92', '93', '94', '95', '96', '97', '98')
  AND (b.service_regions IS NULL OR JSON_LENGTH(b.service_regions) = 0);

UPDATE businesses b
JOIN legacy_sign_mappings m ON m.business_idx = b.idx AND m.source_table = 'gg5_write_sign'
SET b.service_regions = JSON_ARRAY('세종')
WHERE m.source_record_id IN ('30', '228', '229', '230', '231', '232', '233', '234', '235', '236', '237', '238', '239', '240', '241', '242', '243', '244', '245', '246', '247', '248', '249', '250', '251', '252', '253')
  AND (b.service_regions IS NULL OR JSON_LENGTH(b.service_regions) = 0);

UPDATE businesses b
JOIN legacy_sign_mappings m ON m.business_idx = b.idx AND m.source_table = 'gg5_write_sign'
SET b.service_regions = JSON_ARRAY('울산')
WHERE m.source_record_id IN ('196', '197', '198', '199', '200', '201', '202', '203', '204', '205', '206', '207', '208', '209', '210', '211', '212', '213', '214', '215', '216', '217', '218', '219', '220', '221', '222', '223', '224', '225', '226', '227')
  AND (b.service_regions IS NULL OR JSON_LENGTH(b.service_regions) = 0);

UPDATE businesses b
JOIN legacy_sign_mappings m ON m.business_idx = b.idx AND m.source_table = 'gg5_write_sign'
SET b.service_regions = JSON_ARRAY('인천')
WHERE m.source_record_id IN ('10', '24', '26', '46', '48', '99', '100', '101', '102', '103', '104', '105', '106', '107', '108', '109', '110', '111', '112', '113', '114', '115', '116', '117', '118', '119')
  AND (b.service_regions IS NULL OR JSON_LENGTH(b.service_regions) = 0);

UPDATE businesses b
JOIN legacy_sign_mappings m ON m.business_idx = b.idx AND m.source_table = 'gg5_write_sign'
SET b.service_regions = JSON_ARRAY('전남')
WHERE m.source_record_id IN ('17', '19', '34', '42', '52', '53')
  AND (b.service_regions IS NULL OR JSON_LENGTH(b.service_regions) = 0);

UPDATE businesses b
JOIN legacy_sign_mappings m ON m.business_idx = b.idx AND m.source_table = 'gg5_write_sign'
SET b.service_regions = JSON_ARRAY('전북')
WHERE m.source_record_id IN ('16', '27', '29', '56', '343', '344', '345', '346', '347')
  AND (b.service_regions IS NULL OR JSON_LENGTH(b.service_regions) = 0);

UPDATE businesses b
JOIN legacy_sign_mappings m ON m.business_idx = b.idx AND m.source_table = 'gg5_write_sign'
SET b.service_regions = JSON_ARRAY('제주')
WHERE m.source_record_id IN ('50')
  AND (b.service_regions IS NULL OR JSON_LENGTH(b.service_regions) = 0);

UPDATE businesses b
JOIN legacy_sign_mappings m ON m.business_idx = b.idx AND m.source_table = 'gg5_write_sign'
SET b.service_regions = JSON_ARRAY('충남')
WHERE m.source_record_id IN ('31', '314', '315', '316', '317', '318', '319', '320', '321', '322', '323', '324', '325', '326', '327', '328', '329', '330', '331', '332', '333', '334', '335', '336', '337', '338', '339', '340', '341', '342')
  AND (b.service_regions IS NULL OR JSON_LENGTH(b.service_regions) = 0);

UPDATE businesses b
JOIN legacy_sign_mappings m ON m.business_idx = b.idx AND m.source_table = 'gg5_write_sign'
SET b.service_regions = JSON_ARRAY('충북')
WHERE m.source_record_id IN ('13', '18', '28', '286', '287', '288', '289', '290', '291', '292', '293', '294', '295', '296', '297', '298', '299', '300', '301', '302', '303', '304', '305', '306', '307', '308', '309', '310', '311', '312', '313')
  AND (b.service_regions IS NULL OR JSON_LENGTH(b.service_regions) = 0);
COMMIT;
