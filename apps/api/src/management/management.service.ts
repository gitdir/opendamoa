import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { ManagementRepository, type ApplicationInput } from './management.repository';
import { parseBusinessProfile } from './business-profile';
import { discardBusinessImage, imageKey, readBusinessImage, readLegacySignImage, saveBusinessImage, type BusinessImageFile } from './business-image-storage';
import { AdminBusinessService } from '../admin/businesses/admin-business.service';
import { RegionRepository } from '../regions/region.repository';

const optional = (value: unknown, max: number) => value == null || value === '' ? null : typeof value === 'string' && value.trim().length <= max ? value.trim() : undefined;

@Injectable()
export class ManagementService {
  constructor(private readonly repository: ManagementRepository, private readonly adminBusinesses: AdminBusinessService, @Optional() private readonly regions?: RegionRepository) {}

  async apply(userIdx: number, body: Record<string, unknown>) {
    const categoryIdx = Number(body.categoryIdx);
    const businessName = typeof body.businessName === 'string' ? body.businessName.trim() : '';
    const description = optional(body.description, 10000);
    const phone = optional(body.phone, 30);
    const address = optional(body.address, 255);
    if (!Number.isSafeInteger(categoryIdx) || categoryIdx < 1 || !businessName || businessName.length > 150 || description === undefined || phone === undefined || address === undefined) throw new BadRequestException('신청 정보를 확인하세요.');
    if (!await this.repository.categoryActive(categoryIdx)) throw new BadRequestException('활성 카테고리를 선택하세요.');
    if (await this.repository.activeAdmin(userIdx)) {
      const business = await this.adminBusinesses.create({ name: businessName, description, phone, address, categoryIds: [categoryIdx], services: [], images: [], approvalStatus: 'approved', publicationStatus: 'hidden' });
      return { idx: business.idx, businessCode: business.businessCode, statusCode: 'approved' };
    }
    const input: ApplicationInput = { categoryIdx, businessName, description, phone, address };
    const idx = await this.repository.createApplication(userIdx, input);
    if (!idx) throw new ForbiddenException('승인된 사업자회원만 업체를 신청할 수 있습니다.');
    return { idx, statusCode: 'pending' };
  }

  listApplications(query: Record<string, unknown>) {
    const page = Number(query.page ?? 1);
    const keyword = typeof query.q === 'string' ? query.q.trim() : '';
    const status = typeof query.status === 'string' ? query.status : '';
    if (!Number.isSafeInteger(page) || page < 1 || page > 1_000_000 || keyword.length > 100 || !['','pending','rejected'].includes(status)) throw new BadRequestException('신청 검색 조건을 확인해 주세요.');
    return this.repository.applicationCards({ page, keyword, status });
  }
  async applicationDetails(idx: number) {
    const result = await this.repository.applicationDetail(idx);
    if (!result) throw new NotFoundException('업체 등록 신청을 찾을 수 없습니다.');
    return result;
  }
  async updateApplication(idx: number, body: Record<string, unknown>, files: BusinessImageFile[] = []) {
    const profile = parseBusinessProfile(body, (await this.regions?.serviceRegionNames()));
    if (!Array.isArray(body.images) || body.images.length > 5 || files.length > 5) throw new BadRequestException('이미지는 최대 5장까지 등록할 수 있습니다.');
    const images = body.images.map(value => {
      if (!value || typeof value !== 'object' || Array.isArray(value)) throw new BadRequestException('업체 이미지 목록을 확인해 주세요.');
      const image = value as Record<string,unknown>;
      if (typeof image.representative !== 'boolean' || ((image.idx === undefined) === (image.newIndex === undefined))) throw new BadRequestException('업체 이미지 목록을 확인해 주세요.');
      const key = image.idx === undefined ? 'newIndex' : 'idx';
      if (!Number.isSafeInteger(image[key]) || Number(image[key]) < 0) throw new BadRequestException('업체 이미지 목록을 확인해 주세요.');
      return { [key]:Number(image[key]), representative:image.representative } as { idx?:number; newIndex?:number; representative:boolean };
    });
    const usedNew = images.filter(image => image.newIndex !== undefined).map(image => image.newIndex);
    if (usedNew.length !== files.length || new Set(usedNew).size !== files.length || usedNew.some(value => value! >= files.length)) throw new BadRequestException('업체 이미지 목록을 확인해 주세요.');
    const saved: string[] = [];
    try {
      for (const file of files) saved.push((await saveBusinessImage(file))!);
      const result = await this.repository.updateApplication(idx, profile, images, saved);
      if (result === 'missing') throw new NotFoundException('업체 등록 신청을 찾을 수 없습니다.');
      if (result === 'reviewed') throw new ConflictException('승인 완료된 신청은 수정할 수 없습니다.');
      if (result === 'category_inactive') throw new BadRequestException('활성 카테고리를 선택해 주세요.');
      if (result === 'invalid_images') throw new BadRequestException('업체 이미지 목록을 확인해 주세요.');
      // DB 저장 뒤의 파일 정리 오류가 이미 완료된 신청 수정을 실패로 보이게 하지 않는다.
      for (const url of result.removed) {
        try { if (!await this.repository.imageReferenceCount(url)) await discardBusinessImage(url); }
        catch { /* 참조가 제거된 파일은 운영 정리 대상이며 저장 결과는 유지한다. */ }
      }
      return this.applicationDetails(idx);
    } catch (error) { for (const url of saved) if (!await this.repository.imageReferenceCount(url)) await discardBusinessImage(url); throw error; }
  }
  myApplications(userIdx: number) { return this.repository.myApplications(userIdx); }
  async ownApplicationImage(userIdx: number, idx: number) {
    if (!Number.isSafeInteger(idx) || idx < 1 || !await this.repository.applicationOwnedBy(idx,userIdx)) throw new NotFoundException('업체 신청 이미지를 찾을 수 없습니다.');
    return this.applicationImage(idx);
  }
  async registrationEligibility(userIdx: number) { return { approved: await this.repository.activeAdmin(userIdx) || await this.repository.approvedBusinessMember(userIdx) }; }
  async registerProfile(userIdx: number, body: Record<string, unknown>, files: BusinessImageFile[] = []) {
    const profile = parseBusinessProfile(body, (await this.regions?.serviceRegionNames()));
    if (files.length > 5) throw new BadRequestException('이미지는 최대 5장까지 등록할 수 있습니다.');
    if (await this.repository.activeAdmin(userIdx)) {
      const business = await this.adminBusinesses.createFromProfile(profile, files);
      return { idx: business.idx, businessCode: business.businessCode, statusCode: 'approved' };
    }
    if (!await this.repository.approvedBusinessMember(userIdx)) throw new ForbiddenException('승인된 사업자회원만 업체를 신청할 수 있습니다.');
    const imageUrls: string[] = [];
    try {
      for (const file of files) imageUrls.push((await saveBusinessImage(file))!);
      const idx = await this.repository.createProfileApplication(userIdx, profile, imageUrls[0] ?? null, imageUrls.slice(1));
      if (idx === null) throw new ForbiddenException('승인된 사업자회원만 업체를 신청할 수 있습니다.');
      if (idx === 'category_inactive') throw new BadRequestException('활성 카테고리를 선택해 주세요.');
      return { idx, statusCode: 'pending' };
    } catch (error) { for (const url of imageUrls) await discardBusinessImage(url); throw error; }
  }
  async managedProfile(userIdx: number, code: string) {
    const idx = await this.managedIdx(userIdx, code);
    return this.repository.managedBusinessProfile(idx);
  }
  async saveManagedProfile(userIdx: number, code: string, body: Record<string, unknown>, file?: BusinessImageFile) {
    const idx = await this.managedIdx(userIdx, code);
    const profile = parseBusinessProfile(body, (await this.regions?.serviceRegionNames()));
    const previous = file ? await this.repository.managedBusinessProfile(idx) : null;
    const imageUrl = await saveBusinessImage(file);
    try {
      const result = await this.repository.updateManagedProfile(userIdx, idx, profile, imageUrl ?? undefined);
      if (result === 'category_inactive') throw new BadRequestException('활성 카테고리를 선택해 주세요.');
      if (!result) throw new ForbiddenException('이 업체를 수정할 권한이 없습니다.');
    } catch (error) { await discardBusinessImage(imageUrl); throw error; }
    const oldUrl = previous?.representativeImageUrl;
    if (imageUrl && oldUrl && !await this.repository.imageReferenceCount(oldUrl)) await discardBusinessImage(oldUrl);
    return this.managedProfile(userIdx, code);
  }
  async publicImage(key: string) {
    const url = `/business-images/${key}`;
    if (!await this.repository.publicImageVisible(url)) throw new NotFoundException();
    const file = await readBusinessImage(key);
    if (!file) throw new NotFoundException();
    return file;
  }
  async publicLegacySignImage(kind: string, key: string) {
    if (!['sign', 'sign_portfolio'].includes(kind) || !/^[a-f0-9]{64}\.(?:jpg|png)$/.test(key)) throw new NotFoundException();
    const url = `/uploads/legacy/signshops/${kind}/${key}`;
    if (!await this.repository.publicImageVisible(url)) throw new NotFoundException();
    const file = await readLegacySignImage(kind, key);
    if (!file) throw new NotFoundException();
    return file;
  }
  async managedImage(userIdx: number, code: string) {
    const profile = await this.managedProfile(userIdx, code);
    const key = profile?.representativeImageUrl && imageKey(profile.representativeImageUrl);
    if (!key) throw new NotFoundException();
    const file = await readBusinessImage(key);
    if (!file) throw new NotFoundException();
    return file;
  }
  async managedImagePreview(userIdx: number, code: string, url: string) {
    const profile = await this.managedProfile(userIdx, code);
    if (!profile?.images.some(image => image.url === url)) throw new NotFoundException();
    const key = imageKey(url);
    if (!key) throw new NotFoundException();
    const file = await readBusinessImage(key);
    if (!file) throw new NotFoundException();
    return file;
  }
  async saveManagedImages(userIdx: number, code: string, body: Record<string, unknown>, files: BusinessImageFile[]) {
    const idx = await this.managedIdx(userIdx, code);
    await this.adminBusinesses.saveImages(idx, body, files);
    return this.managedProfile(userIdx, code);
  }
  async applicationImage(idx: number) {
    const url = await this.repository.applicationImage(idx);
    const key = url && imageKey(url);
    if (!key) throw new NotFoundException();
    const file = await readBusinessImage(key);
    if (!file) throw new NotFoundException();
    return file;
  }
  async applicationExtraImage(applicationIdx: number, imageIdx: number) {
    const url = await this.repository.applicationExtraImage(applicationIdx, imageIdx);
    const key = url && imageKey(url);
    if (!key) throw new NotFoundException();
    const file = await readBusinessImage(key);
    if (!file) throw new NotFoundException();
    return file;
  }
  async review(idx: number, reviewerCode: string, decision: 'approved' | 'rejected', reason?: unknown) {
    const rejectionReason = typeof reason === 'string' ? reason.trim() : '';
    if (decision === 'rejected' && (!rejectionReason || rejectionReason.length > 1000)) throw new BadRequestException('반려 사유를 1000자 이내로 입력해 주세요.');
    const result = await this.repository.reviewApplication(idx, reviewerCode, decision, rejectionReason);
    if (result === 'missing') throw new NotFoundException('신청을 찾을 수 없습니다.');
    if (result === 'reviewed') throw new ConflictException('이미 심사한 신청입니다.');
    if (result === 'category_inactive') throw new BadRequestException('신청 카테고리가 비활성 상태입니다.');
    if (result === 'reviewer_missing') throw new NotFoundException('관리자를 찾을 수 없습니다.');
    if (result === 'member_type_invalid') throw new BadRequestException('사업자회원 신청만 승인할 수 있습니다.');
    return { statusCode: result };
  }

  async listManagers(businessIdx: number) { await this.requireBusiness(businessIdx); return this.repository.managers(businessIdx); }
  async managerOptions(businessIdx: number) { await this.requireBusiness(businessIdx); return this.repository.managerOptions(businessIdx); }
  async replaceBusinessManagers(businessIdx: number, body: Record<string, unknown>) {
    const codes = body?.userCodes;
    if (!Array.isArray(codes) || codes.length > 3 || codes.some(code => typeof code !== 'string' || !/^[A-Za-z0-9]{12}$/.test(code)) || new Set(codes).size !== codes.length) throw new BadRequestException('관리 계정은 중복 없이 최대 3개까지 선택하세요.');
    const result = await this.repository.replaceBusinessManagers(businessIdx, codes as string[]);
    if (result === 'missing') throw new NotFoundException('업체를 찾을 수 없습니다.');
    if (result === 'conflict') throw new ConflictException('기존 사업자회원 관리 계정이 3개를 초과하거나 승인 상태를 확인할 수 없습니다. 기존 연결을 먼저 확인해 주세요.');
    if (result === 'invalid') throw new BadRequestException('승인된 사업자회원 계정만 선택할 수 있습니다.');
    return this.managerOptions(businessIdx);
  }
  async linkManager(businessIdx: number, userCode: string) {
    await this.requireBusiness(businessIdx);
    if (!/^[A-Za-z0-9]{12}$/.test(userCode)) throw new BadRequestException('사용자 코드를 확인하세요.');
    const user = await this.repository.userByCode(userCode);
    if (!user || user.statusCode !== 'active' || user.memberType !== 'business' || !user.approvedApplication) throw new NotFoundException('승인된 사업자회원을 찾을 수 없습니다.');
    try { if (await this.repository.linkManager(businessIdx, user.idx) === 'limit') throw new ConflictException('사업자회원 관리 계정은 최대 3개까지 연결할 수 있습니다.'); }
    catch (error) { if (error && typeof error === 'object' && 'code' in error && error.code === 'ER_DUP_ENTRY') throw new ConflictException('이미 연결된 사용자입니다.'); throw error; }
    return { status: 'linked' };
  }
  async unlinkManager(businessIdx: number, userCode: string) {
    await this.requireBusiness(businessIdx);
    const user = await this.repository.userByCode(userCode);
    if (!user) throw new NotFoundException('사용자를 찾을 수 없습니다.');
    await this.repository.unlinkManager(businessIdx, user.idx);
    return { status: 'unlinked' };
  }
  listManaged(userIdx: number) {
    const nowInSeoul = new Date(Date.now() + 9 * 60 * 60 * 1000);
    const year = nowInSeoul.getUTCFullYear();
    const month = nowInSeoul.getUTCMonth();
    const utcText = (time: number) => new Date(time).toISOString().slice(0, 19).replace('T', ' ');
    const monthStartUtc = utcText(Date.UTC(year, month, 1) - 9 * 60 * 60 * 1000);
    const nextMonthUtc = utcText(Date.UTC(year, month + 1, 1) - 9 * 60 * 60 * 1000);
    return this.repository.managedBusinesses(userIdx, monthStartUtc, nextMonthUtc);
  }
  async setManagedPublication(userIdx: number, code: string, body: Record<string, unknown>) {
    if (!/^[A-Za-z0-9]{12}$/.test(code)) throw new NotFoundException('관리 업체를 찾을 수 없습니다.');
    const status = body.publicationStatus;
    if (status !== 'published' && status !== 'hidden') throw new BadRequestException('공개 상태를 확인해 주세요.');
    const result = await this.repository.setManagedPublication(userIdx, code, status);
    if (result === 'forbidden') throw new ForbiddenException('이 업체의 공개 상태를 변경할 권한이 없습니다.');
    if (result === 'ineligible') throw new BadRequestException('승인되고 운영 중인 업체만 공개 상태를 변경할 수 있습니다.');
    return { publicationStatus: status };
  }
  async managedIdx(userIdx: number, code: string) {
    if (!/^[A-Za-z0-9]{12}$/.test(code)) throw new NotFoundException('관리 업체를 찾을 수 없습니다.');
    const idx = await this.repository.managedBusinessIdx(userIdx, code);
    if (!idx) throw new NotFoundException('관리 업체를 찾을 수 없습니다.');
    return idx;
  }
  async editManaged(userIdx: number, code: string, body: Record<string, unknown>) {
    const idx = await this.managedIdx(userIdx, code);
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const description = optional(body.description, 10000);
    const phone = optional(body.phone, 30);
    const address = optional(body.address, 255);
    if (!name || name.length > 150 || description === undefined || phone === undefined || address === undefined) throw new BadRequestException('업체 정보를 확인하세요.');
    if (await this.repository.activeAdmin(userIdx)) await this.repository.updateAdminManagedBusiness(idx, name, description, phone, address);
    else await this.repository.updateManagedBusiness(userIdx, idx, name, description, phone, address);
    return { status: 'updated' };
  }
  async setOperation(idx: number, status: 'active' | 'suspended' | 'deleted') { await this.requireBusiness(idx); await this.repository.setBusinessOperation(idx, status); return { status }; }
  private async requireBusiness(idx: number) { if (!await this.repository.businessExists(idx)) throw new NotFoundException('업체를 찾을 수 없습니다.'); }
}
