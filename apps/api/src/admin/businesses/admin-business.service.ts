import { BadRequestException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { createWithPublicCode } from '../../public-code/public-code';
import { AdminBusinessRepository } from './admin-business.repository';
import type { BusinessInput } from './admin-business.types';
import { RegionRepository } from '../../regions/region.repository';
import { validateServiceRegions } from '../../regions/service-regions';
import { discardBusinessImage, imageKey, readBusinessImage, saveBusinessImage, type BusinessImageFile } from '../../management/business-image-storage';
import type { BusinessProfile } from '../../management/business-profile';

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

export function parseBusinessInput(body: Record<string, unknown>, maxImages = 5, allowedRegions?: readonly string[]): BusinessInput {
  const name = text(body.name, 150, true)!;
  const description = text(body.description, 10000);
  const phone = text(body.phone, 30);
  const contactMobile = body.contactMobile === undefined ? undefined : text(body.contactMobile, 30);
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
  if (!Array.isArray(body.images) || body.images.length > maxImages) throw new BadRequestException('이미지는 최대 5장까지 등록할 수 있습니다.');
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
  const list = (value: unknown, max: number, label: string, length = 100) => {
    if (value === undefined) return undefined;
    if (!Array.isArray(value) || value.length > max) throw new BadRequestException(`${label}을(를) 확인해 주세요.`);
    const rows = value.map(item => text(item, length, true)!);
    if (new Set(rows).size !== rows.length) throw new BadRequestException(`${label}에 중복 항목이 있습니다.`);
    return rows;
  };
  const serviceRegions = list(body.serviceRegions, 3, '서비스지역');
  if (serviceRegions) validateServiceRegions(serviceRegions, allowedRegions);
  const keywords = list(body.keywords, 20, '키워드');
  const snsLinks = [...new Set([websiteUrl, ...(list(body.snsLinks, 5, '링크', 500) ?? [])].filter((link): link is string => Boolean(link)))];
  if (snsLinks.length > 5) throw new BadRequestException('링크는 최대 5개까지 등록할 수 있습니다.');
  for (const link of snsLinks) { try { const url = new URL(link); if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw new Error(); } catch { throw new BadRequestException('링크는 http:// 또는 https:// 주소로 입력해 주세요.'); } }
  return { name, description, phone, contactMobile, email, websiteUrl: null, postcode, address, addressDetail, latitude, longitude, kakaoPlaceId, approvalStatus: approvalStatus as BusinessInput['approvalStatus'], publicationStatus: publicationStatus as BusinessInput['publicationStatus'], categoryIds, services, images, serviceRegions, keywords, snsLinks };
}

@Injectable()
export class AdminBusinessService {
  constructor(private readonly repository: AdminBusinessRepository, @Optional() private readonly regions?: RegionRepository) {}
  list() { return this.repository.list(); }
  cards(query: Record<string, unknown>) {
    const page = Number(query.page ?? 1);
    const keyword = typeof query.q === 'string' ? query.q.trim() : '';
    const categoryIdx = query.categoryIdx === undefined || query.categoryIdx === '' ? null : Number(query.categoryIdx);
    const source = query.source ?? '';
    const approval = query.approval ?? '';
    const publication = query.publication ?? '';
    const sort = query.sort ?? 'latest';
    if (!Number.isSafeInteger(page) || page < 1 || page > 1_000_000 || keyword.length > 100 || (categoryIdx !== null && (!Number.isSafeInteger(categoryIdx) || categoryIdx < 1)) || !['','legacy','application','other'].includes(String(source)) || !['','pending','approved','rejected'].includes(String(approval)) || !['','hidden','published'].includes(String(publication)) || !['latest','oldest','name','views','phones'].includes(String(sort))) throw new BadRequestException('업체 검색 조건을 확인하세요.');
    return this.repository.cards({ page, keyword, categoryIdx, source:String(source), approval:String(approval), publication:String(publication), sort:String(sort) });
  }
  searchNames(value: unknown) { const keyword = typeof value === 'string' ? value.trim().replace(/[%_]/g, '') : ''; if (!keyword || keyword.length > 100) throw new BadRequestException('검색어를 확인하세요.'); return this.repository.searchNames(keyword); }
  async detail(idx: number) { const result = await this.repository.detail(idx); if (!result) throw new NotFoundException('업체를 찾을 수 없습니다.'); return result; }
  async setPublication(idx: number, body: Record<string, unknown>) {
    const status = body?.publicationStatus;
    if (status !== 'published' && status !== 'hidden') throw new BadRequestException('공개 상태를 확인하세요.');
    const result = await this.repository.setPublication(idx, status);
    if (result === 'missing') throw new NotFoundException('업체를 찾을 수 없습니다.');
    if (result === 'ineligible') throw new BadRequestException('승인되고 운영 중인 업체만 노출할 수 있습니다.');
    return { publicationStatus:status };
  }

  private async validateCategories(input: BusinessInput, registration = false) {
    if (await this.repository.existingActiveCategories(input.categoryIds, registration) !== input.categoryIds.length) {
      throw new BadRequestException(registration ? '신규 등록을 받는 카테고리를 선택해 주세요.' : '활성 카테고리만 선택할 수 있습니다.');
    }
  }
  async create(body: Record<string, unknown>) {
    const input = parseBusinessInput(body, 5, (await this.regions?.serviceRegionNames()));
    await this.validateCategories(input, true);
    const idx = await createWithPublicCode('uq_businesses_business_code', code => this.repository.create(code, input));
    return this.detail(idx);
  }
  async createFromProfile(profile: BusinessProfile, files: BusinessImageFile[] = []) {
    if (files.length > 5) throw new BadRequestException('이미지는 최대 5장까지 등록할 수 있습니다.');
    const imageUrls: string[] = [];
    try {
      for (const file of files) imageUrls.push((await saveBusinessImage(file))!);
      return await this.create({ ...profile, categoryIds: [profile.categoryIdx], approvalStatus: 'approved', publicationStatus: 'hidden', images: imageUrls.map((url, index) => ({ url, altText: profile.name, role: index === 0 ? 'representative' : 'gallery', displayOrder: index })) });
    } catch (error) { for (const url of imageUrls) await discardBusinessImage(url); throw error; }
  }
  async update(idx: number, body: Record<string, unknown>) {
    const miniHomeEnabled = body.miniHomeEnabled;
    if (miniHomeEnabled !== undefined && typeof miniHomeEnabled !== 'boolean') throw new BadRequestException('미니홈 공개 설정을 확인하세요.');
    const previous = await this.repository.detail(idx);
    if (!previous) throw new NotFoundException('업체를 찾을 수 없습니다.');
    const legacyImages = previous.images.length > 5 && Array.isArray(body.images) && JSON.stringify(previous.images.map(image => [image.url,image.role])) === JSON.stringify(body.images.map((image: { url?: string; role?: string }) => [image.url,image.role]));
    const input = parseBusinessInput(body, legacyImages ? previous.images.length : 5, (await this.regions?.serviceRegionNames()));
    await this.validateCategories(input);
    await this.repository.update(idx, input, miniHomeEnabled);
    return this.detail(idx);
  }
  async uploadImage(idx: number, file?: BusinessImageFile) {
    const business = await this.repository.find(idx);
    if (!business) throw new NotFoundException('업체를 찾을 수 없습니다.');
    if (!file) throw new BadRequestException('대표이미지를 선택하세요.');
    const oldUrl = await this.repository.representativeImage(idx);
    const url = await saveBusinessImage(file);
    try { if (!url || !await this.repository.replaceRepresentativeImage(idx, url, business.name)) throw new NotFoundException('업체를 찾을 수 없습니다.'); }
    catch (error) { await discardBusinessImage(url); throw error; }
    if (oldUrl && !await this.repository.imageReferenceCount(oldUrl)) await discardBusinessImage(oldUrl);
    return this.detail(idx);
  }
  async saveImages(idx: number, body: Record<string, unknown>, files: BusinessImageFile[]) {
    if (!await this.repository.find(idx)) throw new NotFoundException('업체를 찾을 수 없습니다.');
    let existing: unknown;
    try { existing = JSON.parse(String(body.existing ?? '[]')); } catch { throw new BadRequestException('이미지 목록을 확인해 주세요.'); }
    if (!Array.isArray(existing) || existing.some(url => typeof url !== 'string') || typeof body.representative !== 'string' || files.length > 5 || existing.length + files.length > 5) throw new BadRequestException('이미지는 최대 5장까지 등록할 수 있습니다.');
    const saved: string[] = [];
    try {
      for (const file of files) saved.push((await saveBusinessImage(file))!);
      const representative = body.representative.startsWith('new:') ? saved[Number(body.representative.slice(4))] : body.representative;
      if (representative === undefined) throw new BadRequestException('대표이미지를 선택해 주세요.');
      const removed = await this.repository.replaceImageGallery(idx, existing, saved, representative);
      if (!removed) throw new NotFoundException('업체를 찾을 수 없습니다.');
      for (const url of removed) if (!await this.repository.imageReferenceCount(url)) await discardBusinessImage(url);
      return this.detail(idx);
    } catch (error) {
      for (const url of saved) if (!await this.repository.imageReferenceCount(url)) await discardBusinessImage(url);
      throw error;
    }
  }
  async image(idx: number) {
    const url = await this.repository.representativeImage(idx);
    const key = url && imageKey(url);
    if (!key) throw new NotFoundException('이미지를 찾을 수 없습니다.');
    const file = await readBusinessImage(key);
    if (!file) throw new NotFoundException('이미지를 찾을 수 없습니다.');
    return file;
  }
  async imagePreview(idx: number, url: string) {
    const key = imageKey(url);
    if (!key || !await this.repository.hasImage(idx, url)) throw new NotFoundException('이미지를 찾을 수 없습니다.');
    const file = await readBusinessImage(key);
    if (!file) throw new NotFoundException('이미지를 찾을 수 없습니다.');
    return file;
  }
}
