import mysql from 'mysql2/promise';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createWriteStream, existsSync } from 'node:fs';
import { mkdir, rename, rm, stat } from 'node:fs/promises';
import { finished } from 'node:stream/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateBusinessCode, imageFileName, inspectReferences, mapBusiness, mapPortfolio, mapServices, portfolioBusinessId, validExistingMapping } from './signshop-rules.mjs';

process.loadEnvFile(new URL('../apps/api/.env', import.meta.url));
const mode = process.argv[2] ?? '--dry-run';
if (!['--dry-run', '--apply'].includes(mode)) throw new Error('사용법: node migration/migrate-signshops.mjs --dry-run|--apply');
const required = ['OLD_DB_HOST', 'OLD_DB_PORT', 'OLD_DB_USER', 'OLD_DB_PASSWORD', 'OLD_DB_NAME', 'DB_HOST', 'DB_PORT', 'DB_USER', 'DB_PASSWORD', 'DB_NAME'];
if (required.some(key => !process.env[key])) throw new Error('원본 또는 로컬 대상 DB 설정이 부족합니다.');
if (process.env.OLD_DB_NAME === process.env.DB_NAME) throw new Error('원본과 대상 DB 이름이 같습니다.');
if (process.env.DB_HOST !== '127.0.0.1' || process.env.DB_PORT !== '3306' || process.env.DB_NAME !== 'opendamoa') throw new Error('대상은 127.0.0.1:3306의 opendamoa만 허용합니다.');
if (mode === '--apply' && (process.argv[3] !== '--confirm-local-opendamoa' || process.env.OPENDAMOA_LEGACY_APPLY_APPROVED !== 'YES')) {
  throw new Error('APPLY는 별도 승인과 로컬 대상 확인이 필요합니다.');
}

const connect = prefix => mysql.createConnection({
  host: process.env[`${prefix}HOST`], port: Number(process.env[`${prefix}PORT`]),
  user: process.env[`${prefix}USER`], password: process.env[`${prefix}PASSWORD`],
  database: process.env[`${prefix}NAME`], multipleStatements: false,
});
const source = await connect('OLD_DB_').catch(() => { throw new Error('원본 DB 연결 실패'); });
let target;
const root = path.dirname(fileURLToPath(import.meta.url));
const imageRoot = path.resolve(root, '../apps/web/public/uploads/legacy/signshops');

function curlQuote(value) { return `"${String(value).replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"`; }
function ftpUrl(board, name = '') {
  const protocol = process.env.OLD_FTP_PROTOCOL;
  if (!['ftp', 'ftps'].includes(protocol) || !['sign', 'sign_portfolio'].includes(board)) throw new Error('FTP 설정 또는 게시판 경로가 유효하지 않습니다.');
  return `${protocol}://${process.env.OLD_FTP_HOST}:${process.env.OLD_FTP_PORT}/data/file/${board}/${name ? encodeURIComponent(name) : ''}`;
}
async function curlRead(url, outputFile) {
  const config = `url = ${curlQuote(url)}\nuser = ${curlQuote(`${process.env.OLD_FTP_USER}:${process.env.OLD_FTP_PASSWORD}`)}\nsilent\nshow-error\nfail\nmax-time = 60\n${outputFile ? '' : 'list-only\n'}`;
  const child = spawn('curl.exe', ['--config', '-'], { stdio: ['pipe', 'pipe', 'ignore'] });
  child.stdin.end(config);
  const chunks = [];
  let output;
  if (outputFile) { output = createWriteStream(outputFile); child.stdout.pipe(output); }
  else child.stdout.on('data', chunk => chunks.push(chunk));
  const code = await new Promise(resolve => child.on('close', resolve));
  if (code !== 0) throw new Error('원본 FTP 읽기 실패');
  if (output) await finished(output);
  return outputFile ? null : Buffer.concat(chunks).toString('utf8').split(/\r?\n/).filter(Boolean);
}

// FTP 원본 파일은 읽기만 하며 해시 기반 대상명으로 충돌을 방지한다.
async function stageImage(attachment) {
  const name = imageFileName(attachment.bf_file);
  if (!name) throw new Error('지원하지 않는 이미지 파일명');
  const ext = path.extname(name).toLowerCase();
  const key = createHash('sha256').update(`${attachment.bo_table}:${attachment.wr_id}:${attachment.bf_no}:${name}`).digest('hex');
  const relative = `/uploads/legacy/signshops/${attachment.bo_table}/${key}${ext}`;
  const destination = path.join(imageRoot, attachment.bo_table, `${key}${ext}`);
  await mkdir(path.dirname(destination), { recursive: true });
  if (!existsSync(destination)) {
    const temporary = `${destination}.part`;
    try {
      await curlRead(ftpUrl(attachment.bo_table, name), temporary);
      const file = await stat(temporary);
      if (Number(attachment.bf_filesize) > 0 && file.size !== Number(attachment.bf_filesize)) throw new Error('이미지 크기 불일치');
      await rename(temporary, destination);
    } finally { await rm(temporary, { force: true }); }
  }
  const copied = await stat(destination);
  if (!copied.isFile()) throw new Error('대상 파일이 생성되지 않았습니다.');
  if (Number(attachment.bf_filesize) > 0 && copied.size !== Number(attachment.bf_filesize)) throw new Error('기존 이미지 크기 불일치');
  return relative;
}

try {
  await source.query('SET SESSION TRANSACTION READ ONLY');
  await source.query('START TRANSACTION READ ONLY');
  target = await connect('DB_').catch(() => { throw new Error('로컬 대상 DB 연결 실패'); });
  const [businesses] = await source.query('SELECT wr_id, wr_subject, wr_content, wr_1, wr_2, wr_3, wr_4, wr_5, wr_6, wr_8, wr_link1, wr_option, ca_name FROM gg5_write_sign');
  const [portfolios] = await source.query('SELECT wr_id, wr_subject, wr_content, wr_18, wr_19, wr_option, ca_name FROM gg5_write_sign_portfolio');
  const [attachments] = await source.query("SELECT bo_table, wr_id, bf_no, bf_file, bf_filesize FROM gg5_board_file WHERE bo_table IN ('sign', 'sign_portfolio') ORDER BY bo_table, wr_id, bf_no");
  const [mappings] = await target.query("SELECT m.source_table, m.source_record_id, m.business_idx, m.portfolio_idx, b.idx AS existing_business_idx, p.idx AS existing_portfolio_idx FROM legacy_sign_mappings m LEFT JOIN businesses b ON b.idx = m.business_idx LEFT JOIN business_portfolios p ON p.idx = m.portfolio_idx WHERE m.source_table IN ('gg5_write_sign', 'gg5_write_sign_portfolio')");
  const mapping = new Map(mappings.map(row => [`${row.source_table}:${row.source_record_id}`, row]));
  const businessIds = new Set(businesses.map(row => String(row.wr_id)));
  const portfolioIds = new Set(portfolios.map(row => String(row.wr_id)));
  const files = new Map();
  for (const board of ['sign', 'sign_portfolio']) files.set(board, new Set(await curlRead(ftpUrl(board))));
  const references = inspectReferences(businesses, portfolios, attachments, files);
  const issues = [];
  const invalidWebsites = [];
  const count = { businesses: businesses.length, portfolios: portfolios.length, attachments: attachments.length, newBusinesses: 0, newPortfolios: 0, existingMappings: mappings.length, mappingConflicts: 0, missingAddresses: 0, missingPostcodes: 0, htmlDescriptions: 0, secretPosts: 0, missingImages: 0, invalidImages: 0, orphanAttachments: 0, orphanPortfolios: 0, mappingErrors: 0, invalidWebsites: 0 };
  for (const row of mappings) {
    if (!validExistingMapping(row, businessIds, portfolioIds)) {
      count.mappingConflicts++;
      issues.push({ kind: 'mapping', id: row.source_record_id, reason: '원본 또는 대상 매핑 불일치' });
    }
  }
  for (const row of businesses) {
    try { mapBusiness(row, issue => invalidWebsites.push(issue)); mapServices(row.wr_5); } catch (error) { issues.push({ kind: 'business', id: row.wr_id, reason: error.message }); count.mappingErrors++; }
    if (!String(row.wr_3 ?? '').trim()) count.missingAddresses++;
    if (!String(row.wr_2 ?? '').trim()) count.missingPostcodes++;
    if (/<[a-z][\s\S]*>/i.test(String(row.wr_content ?? ''))) count.htmlDescriptions++;
    if (String(row.wr_option ?? '').includes('secret')) count.secretPosts++;
    if (!mapping.has(`gg5_write_sign:${row.wr_id}`)) count.newBusinesses++;
  }
  for (const row of portfolios) {
    try { mapPortfolio(row); } catch (error) { count.mappingErrors++; issues.push({ kind: 'portfolio', id: row.wr_id, reason: error.message }); }
    if (!mapping.has(`gg5_write_sign_portfolio:${row.wr_id}`)) count.newPortfolios++;
  }
  count.orphanPortfolios = references.orphanPortfolios.length;
  count.orphanAttachments = references.orphanAttachments.length;
  count.invalidImages = references.invalidImages.length;
  count.missingImages = references.missingImages.length;
  count.invalidWebsites = invalidWebsites.length;
  for (const id of references.orphanPortfolios) issues.push({ kind: 'portfolio', id, reason: '업체 참조 미확인 또는 원본 업체 없음' });
  for (const file of references.missingImages) issues.push({ kind: 'image', board: file.bo_table, id: file.wr_id, no: file.bf_no, reason: 'FTP 파일명 불일치 또는 누락' });
  if (mode === '--dry-run') {
    console.log(JSON.stringify({ mode: 'dry-run', count, invalidWebsites, issues: issues.slice(0, 30), issueTotal: issues.length, coordinates: 'NULL', publication: 'hidden', approvals: 'pending', targetWrites: 0, filesCopied: 0 }, null, 2));
  } else {
    // 미확인 관계나 원본 누락을 안고 승인 없이 부분 이관되지 않도록 APPLY를 중단한다.
    if (count.mappingErrors || count.mappingConflicts || count.orphanPortfolios || count.orphanAttachments || count.missingImages || count.invalidImages) throw new Error('드라이런 문제가 남아 있어 APPLY를 중단합니다.');
    for (const row of businesses) {
      const key = `gg5_write_sign:${row.wr_id}`;
      if (mapping.has(key)) continue;
      const data = mapBusiness(row);
      const services = mapServices(row.wr_5);
      const related = attachments.filter(file => file.bo_table === 'sign' && file.wr_id === row.wr_id);
      const imageUrls = [];
      for (const file of related) imageUrls.push(await stageImage(file));
      for (let attempt = 0; attempt < 10; attempt++) {
        try {
          await target.beginTransaction();
          const [result] = await target.query('INSERT INTO businesses SET ?', { ...data, business_code: generateBusinessCode() });
          const businessIdx = result.insertId;
          for (let index = 0; index < services.length; index++) {
            await target.query('INSERT INTO business_services (business_idx, name, display_order) VALUES (?, ?, ?)', [businessIdx, services[index], index]);
          }
          for (let index = 0; index < imageUrls.length; index++) {
            await target.query('INSERT INTO business_images (business_idx, image_url, alt_text, image_role, display_order) VALUES (?, ?, ?, ?, ?)', [businessIdx, imageUrls[index], data.name, index === 0 ? 'representative' : 'gallery', index]);
          }
          await target.query('INSERT INTO legacy_sign_mappings (source_table, source_record_id, business_idx) VALUES (?, ?, ?)', ['gg5_write_sign', String(row.wr_id), businessIdx]);
          await target.commit();
          mapping.set(key, { business_idx: businessIdx });
          break;
        } catch (error) {
          await target.rollback();
          if (error.code === 'ER_DUP_ENTRY' && String(error.sqlMessage ?? '').includes('uq_businesses_business_code') && attempt < 9) continue;
          throw error;
        }
      }
    }
    for (const row of portfolios) {
      const key = `gg5_write_sign_portfolio:${row.wr_id}`;
      if (mapping.has(key)) continue;
      const parent = mapping.get(`gg5_write_sign:${portfolioBusinessId(row)}`);
      if (!parent?.business_idx) throw new Error('시공사례 대상 업체 매핑 누락');
      const data = mapPortfolio(row);
      const related = attachments.filter(file => file.bo_table === 'sign_portfolio' && file.wr_id === row.wr_id);
      const imageUrls = [];
      for (const file of related) imageUrls.push(await stageImage(file));
      await target.beginTransaction();
      try {
        const [result] = await target.query('INSERT INTO business_portfolios SET ?', { ...data, business_idx: parent.business_idx });
        for (let index = 0; index < imageUrls.length; index++) {
          await target.query('INSERT INTO business_portfolio_images (portfolio_idx, image_url, alt_text, display_order) VALUES (?, ?, ?, ?)', [result.insertId, imageUrls[index], data.title, index]);
        }
        await target.query('INSERT INTO legacy_sign_mappings (source_table, source_record_id, portfolio_idx) VALUES (?, ?, ?)', ['gg5_write_sign_portfolio', String(row.wr_id), result.insertId]);
        await target.commit();
        mapping.set(key, { portfolio_idx: result.insertId });
      } catch (error) { await target.rollback(); throw error; }
    }
    console.log(JSON.stringify({ mode: 'apply', importedBusinesses: count.newBusinesses, importedPortfolios: count.newPortfolios, invalidWebsites }));
  }
} catch (error) {
  // mysql2 오류에는 SQL과 연결 정보가 포함될 수 있으므로 공개 출력은 일반 메시지로 제한한다.
  if (error.code) console.error('이관 준비 중 DB 또는 FTP 오류가 발생했습니다.');
  else console.error(error.message);
  process.exitCode = 1;
} finally {
  await source.query('ROLLBACK').catch(() => {});
  await source.end();
  if (target) await target.end();
}
