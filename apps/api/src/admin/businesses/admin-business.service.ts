import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { createWithPublicCode } from '../../public-code/public-code';
import { AdminBusinessRepository } from './admin-business.repository';
import type { BusinessInput } from './admin-business.types';

function text(value: unknown, max: number, required = false): string | null {
  if (value === null || value === undefined || value === '') {
    if (required) throw new BadRequestException('필수 업체 정보를 입력하세요.');
    return null;
  }
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max) throw new BadRequestException('업체 입력값을 확인하세요.');
  return value.trim();
}

function coordinate(value: unknown, minimum: number, maximum: number): number | null {
  if (value === null || value === undefined || value === '') return null;
  const number = Number(value);
  if (!Number.isFinite(number) || number < minimum || number > maximum) throw new BadRequestException('좌표 범위를 확인하세요.');
  return number;
}

export function parseBusinessInput(body: Record<string, unknown>): BusinessInput {
  const name = text(body.name, 150, true)!;
  const description = text(body.description, 10000);
  const phone = text(body.phone, 30);
  const email = text(body.email, 255);
  const websiteUrl = text(body.websiteUrl, 500);
  const postcode = text(body.postcode, 10);
  const address = text(body.address, 255);
  const addressDetail = text(body.addressDetail, 255);
  const kakaoPlaceId = text(body.kakaoPlaceId, 30);
  const latitude = coordinate(body.latitude, -90, 90);
  const longitude = coordinate(body.longitude, -180, 180);
  if ((latitude === null) !== (longitude === null)) throw new BadRequestException('위도와 경도를 함께 입력하세요.');
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new BadRequestException('이메일 형식을 확인하세요.');
  if (websiteUrl && !/^https?:\/\//i.test(websiteUrl)) throw new BadRequestException('웹사이트 주소를 확인하세요.');
  const approvalStatus = body.approvalStatus ?? 'pending';
  const publicationStatus = body.publicationStatus ?? 'hidden';
  if (!['pending', 'approved', 'rejected'].includes(String(approvalStatus)) || !['hidden', 'published'].includes(String(publicationStatus))) throw new BadRequestException('업체 상태를 확인하세요.');
  // 승인 전 업체는 실수로 공개되지 않도록 저장 단계에서 차단한다.
  if (publicationStatus === 'published' && approvalStatus !== 'approved') throw new BadRequestException('승인된 업체만 공개할 수 있습니다.');
  if (!Array.isArray(body.categoryIds) || !body.categoryIds.length || body.categoryIds.length > 20) throw new BadRequestException('카테고리를 하나 이상 선택하세요.');
  const categoryIds = body.categoryIds.map(Number);
  if (categoryIds.some(id => !Number.isSafeInteger(id) || id < 1) || new Set(categoryIds).size !== categoryIds.length) throw new BadRequestException('카테고리 선택을 확인하세요.');
  if (!Array.isArray(body.services) || body.services.length > 30) throw new BadRequestException('서비스 목록을 확인하세요.');
  const services = body.services.map(value => text(value, 100, true)!);
  if (new Set(services).size !== services.length) throw new BadRequestException('중복 서비스가 있습니다.');
  if (!Array.isArray(body.images) || body.images.length > 20) throw new BadRequestException('이미지 목록을 확인하세요.');
  const images = body.images.map(value => {
    if (!value || typeof value !== 'object') throw new BadRequestException('이미지 정보를 확인하세요.');
    const image = value as Record<string, unknown>;
    const url = text(image.url, 500, true)!;
    const altText = text(image.altText, 255, true)!;
    const role = image.role ?? 'gallery';
    const displayOrder = Number(image.displayOrder ?? 0);
    if (!(/^(https:\/\/|\/(?!\/))/.test(url)) || !['representative', 'gallery'].includes(String(role)) || !Number.isSafeInteger(displayOrder) || displayOrder < 0 || displayOrder > 1_000_000) throw new BadRequestException('이미지 정보를 확인하세요.');
    return { url, altText, role: role as 'representative' | 'gallery', displayOrder };
  });
  if (images.filter(image => image.role === 'representative').length > 1) throw new BadRequestException('대표 이미지는 하나만 지정하세요.');
  return { name, description, phone, email, websiteUrl, postcode, address, addressDetail, latitude, longitude, kakaoPlaceId, approvalStatus: approvalStatus as BusinessInput['approvalStatus'], publicationStatus: publicationStatus as BusinessInput['publicationStatus'], categoryIds, services, images };
}

@Injectable()
export class AdminBusinessService {
  constructor(private readonly repository: AdminBusinessRepository) {}
  list() { return this.repository.list(); }
  searchNames(value: unknown) { const keyword = typeof value === 'string' ? value.trim().replace(/[%_]/g, '') : ''; if (!keyword || keyword.length > 100) throw new BadRequestException('검색어를 확인하세요.'); return this.repository.searchNames(keyword); }
  async detail(idx: number) { const result = await this.repository.detail(idx); if (!result) throw new NotFoundException('업체를 찾을 수 없습니다.'); return result; }

  private async validateCategories(input: BusinessInput) {
    if (await this.repository.existingActiveCategories(input.categoryIds) !== input.categoryIds.length) throw new BadRequestException('활성 카테고리만 선택할 수 있습니다.');
  }
  async create(body: Record<string, unknown>) {
    const input = parseBusinessInput(body);
    await this.validateCategories(input);
    const idx = await createWithPublicCode('uq_businesses_business_code', code => this.repository.create(code, input));
    return this.detail(idx);
  }
  async update(idx: number, body: Record<string, unknown>) {
    if (!await this.repository.find(idx)) throw new NotFoundException('업체를 찾을 수 없습니다.');
    const input = parseBusinessInput(body);
    await this.validateCategories(input);
    await this.repository.update(idx, input);
    return this.detail(idx);
  }
}
