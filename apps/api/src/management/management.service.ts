import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { ManagementRepository, type ApplicationInput } from './management.repository';

const optional = (value: unknown, max: number) => value == null || value === '' ? null : typeof value === 'string' && value.trim().length <= max ? value.trim() : undefined;

@Injectable()
export class ManagementService {
  constructor(private readonly repository: ManagementRepository) {}

  async apply(userIdx: number, body: Record<string, unknown>) {
    const categoryIdx = Number(body.categoryIdx);
    const businessName = typeof body.businessName === 'string' ? body.businessName.trim() : '';
    const description = optional(body.description, 10000);
    const phone = optional(body.phone, 30);
    const address = optional(body.address, 255);
    if (!Number.isSafeInteger(categoryIdx) || categoryIdx < 1 || !businessName || businessName.length > 150 || description === undefined || phone === undefined || address === undefined) throw new BadRequestException('신청 정보를 확인하세요.');
    if (!await this.repository.categoryActive(categoryIdx)) throw new BadRequestException('활성 카테고리를 선택하세요.');
    const input: ApplicationInput = { categoryIdx, businessName, description, phone, address };
    return { idx: await this.repository.createApplication(userIdx, input), statusCode: 'pending' };
  }

  listApplications() { return this.repository.applications(); }
  async review(idx: number, reviewerCode: string, decision: 'approved' | 'rejected') {
    const result = await this.repository.reviewApplication(idx, reviewerCode, decision);
    if (result === 'missing') throw new NotFoundException('신청을 찾을 수 없습니다.');
    if (result === 'reviewed') throw new ConflictException('이미 심사한 신청입니다.');
    if (result === 'category_inactive') throw new BadRequestException('신청 카테고리가 비활성 상태입니다.');
    if (result === 'reviewer_missing') throw new NotFoundException('관리자를 찾을 수 없습니다.');
    if (result === 'member_type_invalid') throw new BadRequestException('사업자회원 신청만 승인할 수 있습니다.');
    return { statusCode: result };
  }

  async listManagers(businessIdx: number) { await this.requireBusiness(businessIdx); return this.repository.managers(businessIdx); }
  async linkManager(businessIdx: number, userCode: string) {
    await this.requireBusiness(businessIdx);
    if (!/^[A-Za-z0-9]{12}$/.test(userCode)) throw new BadRequestException('사용자 코드를 확인하세요.');
    const user = await this.repository.userByCode(userCode);
    if (!user || user.statusCode !== 'active' || user.memberType !== 'business' || !user.approvedApplication) throw new NotFoundException('승인된 사업자회원을 찾을 수 없습니다.');
    try { await this.repository.linkManager(businessIdx, user.idx); }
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
  listManaged(userIdx: number) { return this.repository.managedBusinesses(userIdx); }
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
    await this.repository.updateManagedBusiness(userIdx, idx, name, description, phone, address);
    return { status: 'updated' };
  }
  async setOperation(idx: number, status: 'active' | 'suspended' | 'deleted') { await this.requireBusiness(idx); await this.repository.setBusinessOperation(idx, status); return { status }; }
  private async requireBusiness(idx: number) { if (!await this.repository.businessExists(idx)) throw new NotFoundException('업체를 찾을 수 없습니다.'); }
}
