import mysql from 'mysql2/promise';
import { createHash } from 'node:crypto';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { mapBusiness, mapPortfolio, mapServices, portfolioBusinessId } from './signshop-rules.mjs';

process.loadEnvFile(new URL('../apps/api/.env', import.meta.url));
if (process.env.DB_HOST !== '127.0.0.1' || process.env.DB_PORT !== '3306' || process.env.DB_NAME !== 'opendamoa' || process.env.OLD_DB_NAME === process.env.DB_NAME) throw new Error('대상 DB 안전 조건 불일치');
const connect = prefix => mysql.createConnection({ host: process.env[`${prefix}HOST`], port: Number(process.env[`${prefix}PORT`]), user: process.env[`${prefix}USER`], password: process.env[`${prefix}PASSWORD`], database: process.env[`${prefix}NAME`], multipleStatements: false });
const source = await connect('OLD_DB_').catch(() => { throw new Error('원본 DB 연결 실패'); });
const target = await connect('DB_').catch(() => { throw new Error('대상 DB 연결 실패'); });
const errors = [];
const check = (condition, message) => { if (!condition) errors.push(message); };
const imageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../apps/web/public');

try {
  await source.query('SET SESSION TRANSACTION READ ONLY');
  await source.query('START TRANSACTION READ ONLY');
  await target.query('SET SESSION TRANSACTION READ ONLY');
  await target.query('START TRANSACTION READ ONLY');
  const [[businesses], [portfolios], [attachments]] = await Promise.all([
    source.query('SELECT wr_id, wr_subject, wr_content, wr_1, wr_2, wr_3, wr_4, wr_5, wr_link1 FROM gg5_write_sign'),
    source.query('SELECT wr_id, wr_subject, wr_content, wr_18, wr_19 FROM gg5_write_sign_portfolio'),
    source.query("SELECT bo_table, wr_id, bf_no, bf_file, bf_filesize FROM gg5_board_file WHERE bo_table IN ('sign', 'sign_portfolio')"),
  ]);
  const [[mappedBusinesses], [mappedPortfolios], [images], [portfolioImages], [services], [accountCounts], [codeCounts]] = await Promise.all([
    target.query("SELECT m.source_record_id, b.idx, b.business_code, b.name, b.description, b.phone, b.website_url, b.postcode, b.address, b.address_detail, b.latitude, b.longitude, b.kakao_place_id, b.approval_status, b.publication_status, b.operational_status FROM legacy_sign_mappings m JOIN businesses b ON b.idx = m.business_idx WHERE m.source_table = 'gg5_write_sign'"),
    target.query("SELECT m.source_record_id, p.idx, p.business_idx, p.title, p.description, p.visibility_status FROM legacy_sign_mappings m JOIN business_portfolios p ON p.idx = m.portfolio_idx WHERE m.source_table = 'gg5_write_sign_portfolio'"),
    target.query('SELECT business_idx, image_url, image_role, display_order FROM business_images'),
    target.query('SELECT portfolio_idx, image_url, display_order FROM business_portfolio_images'),
    target.query('SELECT business_idx, name, display_order FROM business_services'),
    target.query('SELECT (SELECT COUNT(*) FROM users) AS users, (SELECT COUNT(*) FROM business_managers) AS managers'),
    target.query('SELECT COUNT(*) AS total, COUNT(DISTINCT business_code) AS unique_codes FROM businesses'),
  ]);
  const byBusinessSource = new Map(mappedBusinesses.map(row => [String(row.source_record_id), row]));
  const byPortfolioSource = new Map(mappedPortfolios.map(row => [String(row.source_record_id), row]));
  check(mappedBusinesses.length === businesses.length, '업체 매핑 건수 불일치');
  check(mappedPortfolios.length === portfolios.length, '사례 매핑 건수 불일치');
  check(Number(codeCounts[0].total) === Number(codeCounts[0].unique_codes), '업체 코드 중복');
  check(Number(accountCounts[0].users) === 1 && Number(accountCounts[0].managers) === 0, '사용자 또는 업체 관리자 수 변경');
  for (const original of businesses) {
    const actual = byBusinessSource.get(String(original.wr_id));
    if (!actual) { errors.push(`업체 매핑 누락: ${original.wr_id}`); continue; }
    const expected = mapBusiness(original);
    for (const key of ['name', 'description', 'phone', 'website_url', 'postcode', 'address', 'address_detail', 'latitude', 'longitude', 'kakao_place_id', 'approval_status', 'publication_status', 'operational_status']) {
      check(actual[key] === expected[key], `업체 ${original.wr_id} 필드 불일치: ${key}`);
    }
    check(/^[A-Za-z0-9]{12}$/.test(actual.business_code), `업체 ${original.wr_id} 공개 코드 형식 오류`);
    const expectedServices = mapServices(original.wr_5);
    const actualServices = services.filter(row => String(row.business_idx) === String(actual.idx)).sort((a, b) => a.display_order - b.display_order).map(row => row.name);
    check(JSON.stringify(actualServices) === JSON.stringify(expectedServices), `업체 ${original.wr_id} 제작 종류 불일치`);
  }
  for (const original of portfolios) {
    const actual = byPortfolioSource.get(String(original.wr_id));
    const parent = byBusinessSource.get(String(portfolioBusinessId(original)));
    if (!actual || !parent) { errors.push(`사례 매핑 누락: ${original.wr_id}`); continue; }
    const expected = mapPortfolio(original);
    check(String(actual.business_idx) === String(parent.idx), `사례 ${original.wr_id} 업체 연결 오류`);
    for (const key of ['title', 'description', 'visibility_status']) check(actual[key] === expected[key], `사례 ${original.wr_id} 필드 불일치: ${key}`);
  }
  let checkedFiles = 0;
  for (const file of attachments) {
    const owner = file.bo_table === 'sign' ? byBusinessSource.get(String(file.wr_id)) : byPortfolioSource.get(String(file.wr_id));
    if (!owner) { errors.push(`첨부 소유자 누락: ${file.bo_table}/${file.wr_id}/${file.bf_no}`); continue; }
    const ext = path.extname(file.bf_file).toLowerCase();
    const key = createHash('sha256').update(`${file.bo_table}:${file.wr_id}:${file.bf_no}:${file.bf_file}`).digest('hex');
    const url = `/uploads/legacy/signshops/${file.bo_table}/${key}${ext}`;
    const associated = (file.bo_table === 'sign' ? images : portfolioImages).some(row => String(row[file.bo_table === 'sign' ? 'business_idx' : 'portfolio_idx']) === String(owner.idx) && row.image_url === url);
    check(associated, `첨부 DB 연결 누락: ${file.bo_table}/${file.wr_id}/${file.bf_no}`);
    try {
      const copied = await stat(path.join(imageRoot, url.slice(1)));
      check(copied.isFile() && (Number(file.bf_filesize) <= 0 || copied.size === Number(file.bf_filesize)), `첨부 크기 불일치: ${file.bo_table}/${file.wr_id}/${file.bf_no}`);
      checkedFiles++;
    } catch { errors.push(`첨부 파일 누락: ${file.bo_table}/${file.wr_id}/${file.bf_no}`); }
  }
  check(images.length === attachments.filter(file => file.bo_table === 'sign').length, '업체 이미지 행 건수 불일치');
  check(portfolioImages.length === attachments.filter(file => file.bo_table === 'sign_portfolio').length, '사례 이미지 행 건수 불일치');
  console.log(JSON.stringify({ sourceBusinesses: businesses.length, sourcePortfolios: portfolios.length, mappedBusinesses: mappedBusinesses.length, mappedPortfolios: mappedPortfolios.length, businessImages: images.length, portfolioImages: portfolioImages.length, filesCheckedByExistenceAndSize: checkedFiles, userCount: accountCounts[0].users, managerCount: accountCounts[0].managers, errors: errors.slice(0, 20), errorCount: errors.length }, null, 2));
  if (errors.length) process.exitCode = 1;
} finally {
  await source.query('ROLLBACK');
  await target.query('ROLLBACK');
  await source.end();
  await target.end();
}
