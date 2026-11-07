import { randomInt } from 'node:crypto';

const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

export function generateBusinessCode() {
  return Array.from({ length: 12 }, () => alphabet[randomInt(alphabet.length)]).join('');
}

const clean = value => String(value ?? '').trim() || null;
const originalText = value => value == null || value === '' ? null : String(value);

export function mapBusiness(row, onInvalidWebsite = () => {}) {
  const name = clean(row.wr_subject);
  if (!name || name.length > 150) throw new Error('업체명 누락 또는 길이 초과');
  const fields = {
    name,
    description: originalText(row.wr_content),
    phone: clean(row.wr_1),
    website_url: clean(row.wr_link1),
    postcode: clean(row.wr_2),
    address: clean(row.wr_3),
    address_detail: clean(row.wr_4),
    latitude: null,
    longitude: null,
    kakao_place_id: null,
    approval_status: 'pending',
    publication_status: 'hidden',
    operational_status: 'active',
  };
  for (const [key, limit] of Object.entries({ phone: 30, postcode: 10, address: 255, address_detail: 255 })) {
    if (fields[key]?.length > limit) throw new Error(`${key} 길이 초과`);
  }
  if (fields.website_url) {
    try {
      const url = new URL(fields.website_url);
      if (!['http:', 'https:'].includes(url.protocol) || !url.hostname || fields.website_url.length > 500) throw new Error();
    } catch {
      fields.website_url = null;
      onInvalidWebsite({ id: row.wr_id, reason: '유효하지 않은 HTTP(S) 웹사이트 URL' });
    }
  }
  if (fields.description && Buffer.byteLength(fields.description, 'utf8') > 65535) throw new Error('소개 TEXT 용량 초과');
  return fields;
}

export function mapServices(value) {
  // 레거시 입력 화면은 wr_5를 쉼표 구분 제작 종류로 사용한다.
  const seen = new Set();
  const names = String(value ?? '').split(',').map(name => name.trim()).filter(name => {
    const key = name.toLocaleLowerCase('ko-KR');
    if (!name || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  if (names.some(name => name.length > 100)) throw new Error('제작 종류 이름 길이 초과');
  return names;
}

export function portfolioBusinessId(row) {
  // GnuBoard의 wr_parent는 게시물 자체의 부모이므로 업체 참조로 사용하지 않는다.
  if (row.wr_18 !== 'sign' || !/^[1-9]\d*$/.test(String(row.wr_19 ?? ''))) return null;
  return String(row.wr_19);
}

export function mapPortfolio(row) {
  const title = clean(row.wr_subject);
  if (!title || title.length > 200) throw new Error('시공사례 제목 누락 또는 길이 초과');
  const description = originalText(row.wr_content);
  if (description && Buffer.byteLength(description, 'utf8') > 65535) throw new Error('시공사례 TEXT 용량 초과');
  return { title, description, visibility_status: 'hidden', display_order: 0 };
}

export function imageFileName(value) {
  const name = clean(value);
  // 원본 파일명은 URL 경로가 아니라 파일 한 개의 이름이어야 한다.
  if (!name || name === '.' || name === '..' || /[\\/\0\r\n]/.test(name)) return null;
  return name;
}

export function inspectReferences(businesses, portfolios, attachments, files) {
  const businessIds = new Set(businesses.map(row => String(row.wr_id)));
  const portfolioIds = new Set(portfolios.map(row => String(row.wr_id)));
  const result = { orphanPortfolios: [], orphanAttachments: [], missingImages: [], invalidImages: [] };
  for (const row of portfolios) {
    const parent = portfolioBusinessId(row);
    if (!parent || !businessIds.has(parent)) result.orphanPortfolios.push(row.wr_id);
  }
  for (const file of attachments) {
    if (!(file.bo_table === 'sign' ? businessIds : portfolioIds).has(String(file.wr_id))) result.orphanAttachments.push(file);
    const name = imageFileName(file.bf_file);
    if (!name) result.invalidImages.push(file);
    else if (!files.get(file.bo_table)?.has(name)) result.missingImages.push(file);
  }
  return result;
}

export function validExistingMapping(row, businessIds, portfolioIds) {
  if (row.source_table === 'gg5_write_sign') {
    return businessIds.has(String(row.source_record_id)) && Boolean(row.business_idx && row.existing_business_idx && !row.portfolio_idx);
  }
  if (row.source_table === 'gg5_write_sign_portfolio') {
    return portfolioIds.has(String(row.source_record_id)) && Boolean(row.portfolio_idx && row.existing_portfolio_idx && !row.business_idx);
  }
  return false;
}
