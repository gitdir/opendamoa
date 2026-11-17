import { BadRequestException } from '@nestjs/common';

export type BusinessProfile = {
  name: string; phone: string; email: string | null; contactMobile: string | null; postcode: string; address: string;
  addressDetail: string | null; description: string | null; categoryIdx: number;
  services: string[]; serviceRegions: string[]; keywords: string[]; snsLinks: string[];
  latitude: number | null; longitude: number | null;
};

function required(value: unknown, max: number, label: string) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max) throw new BadRequestException(`${label}을(를) 확인해 주세요.`);
  return value.trim();
}
function optional(value: unknown, max: number, label: string) {
  if (value == null || value === '') return null;
  return required(value, max, label);
}
function words(value: unknown, maxItems: number, label: string, maxLength = 100) {
  if (!Array.isArray(value) || value.length > maxItems) throw new BadRequestException(`${label}을(를) 확인해 주세요.`);
  const entries = value.map(item => required(item, maxLength, label));
  if (new Set(entries).size !== entries.length) throw new BadRequestException(`${label}에 중복 항목이 있습니다.`);
  return entries;
}
function coordinate(value: unknown, min: number, max: number) {
  if (value === null || value === undefined || value === '') return null;
  const number = Number(value);
  if (!Number.isFinite(number) || number < min || number > max) throw new BadRequestException('지도 좌표를 확인해 주세요.');
  return number;
}

export function parseBusinessProfile(body: Record<string, unknown>, allowedRegions?: readonly string[]): BusinessProfile {
  const name = required(body.name, 150, '업체명');
  const phone = required(body.phone, 30, '대표전화');
  const postcode = required(body.postcode, 10, '우편번호');
  const address = required(body.address, 255, '주소');
  const description = optional(body.description, 200, '업체소개');
  const categoryIdx = Number(body.categoryIdx);
  if (!Number.isSafeInteger(categoryIdx) || categoryIdx < 1) throw new BadRequestException('업체 카테고리를 선택해 주세요.');
  if (!/^\+?[0-9 ()-]{8,30}$/.test(phone)) throw new BadRequestException('대표전화 형식을 확인해 주세요.');
  if (!/^\d{5}$/.test(postcode)) throw new BadRequestException('우편번호는 5자리 숫자여야 합니다.');
  const contactMobile = optional(body.contactMobile, 30, '담당자 휴대전화');
  const email = optional(body.email, 255, '이메일');
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new BadRequestException('이메일 형식을 확인해 주세요.');
  if (contactMobile && !/^\+?[0-9 ()-]{8,30}$/.test(contactMobile)) throw new BadRequestException('담당자 휴대전화 형식을 확인해 주세요.');
  const services = words(body.services ?? [], 30, '제작종류');
  const serviceRegions = words(body.serviceRegions ?? [], 3, '시공가능지역');
  if (allowedRegions && serviceRegions.some(region => !allowedRegions.includes(region))) throw new BadRequestException('시공가능지역을 확인해 주세요.');
  const keywords = words(body.keywords ?? [], 20, '키워드');
  const snsLinks = words(body.snsLinks ?? [], 5, '링크', 500);
  for (const link of snsLinks) {
    try { const url = new URL(link); if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) throw new Error(); }
    catch { throw new BadRequestException('링크는 http 또는 https 주소여야 합니다.'); }
  }
  const latitude = coordinate(body.latitude, -90, 90);
  const longitude = coordinate(body.longitude, -180, 180);
  if ((latitude === null) !== (longitude === null)) throw new BadRequestException('위도와 경도를 함께 입력해 주세요.');
  return { name, phone, email, contactMobile, postcode, address, addressDetail: optional(body.addressDetail, 255, '상세주소'), description, categoryIdx, services, serviceRegions, keywords, snsLinks, latitude, longitude };
}
