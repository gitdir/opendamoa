import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { AdminMemberRepository } from './admin-member.repository';
import { hashPassword, isValidNewPassword } from '../auth/password';

@Injectable()
export class AdminMemberService {
  constructor(private readonly repository: AdminMemberRepository) {}

  list(query: Record<string, unknown>) {
    const q = typeof query.q === 'string' ? query.q.trim() : '';
    const memberType = typeof query.memberType === 'string' ? query.memberType : '';
    const statusCode = typeof query.statusCode === 'string' ? query.statusCode : '';
    const page = Number(query.page ?? 1);
    if (q.length > 100 || !['', 'admin', 'general', 'business'].includes(memberType) || !['', 'active', 'suspended'].includes(statusCode) || !Number.isSafeInteger(page) || page < 1 || page > 1000000) throw new BadRequestException('검색 조건을 확인해 주세요.');
    return this.repository.list(q, memberType, statusCode, page);
  }

  async detail(idx: number) {
    const member = await this.repository.detail(idx);
    if (!member) throw new NotFoundException('회원을 찾을 수 없습니다.');
    return member;
  }

  async update(idx: number, body: Record<string, unknown>, actorUserCode: string) {
    if (!body || Object.keys(body).some(key => !['displayName', 'statusCode'].includes(key))) throw new BadRequestException('수정할 수 없는 항목이 포함되어 있습니다.');
    const displayName = typeof body.displayName === 'string' ? body.displayName.trim() : '';
    const statusCode = body.statusCode;
    if (!displayName || displayName.length > 100 || !['active', 'suspended'].includes(String(statusCode))) throw new BadRequestException('표시 이름과 회원 상태를 확인해 주세요.');
    const member = await this.detail(idx);
    if (member.userCode === actorUserCode && statusCode !== member.statusCode) throw new BadRequestException('자신의 관리자 계정 상태는 변경할 수 없습니다.');
    try { await this.repository.update(idx, displayName, String(statusCode)); }
    catch (error) {
      const mysql = error as { code?: string; sqlMessage?: string } | null;
      if (mysql?.code === 'ER_DUP_ENTRY' && mysql.sqlMessage?.includes('uq_users_display_name')) throw new ConflictException('이미 사용 중인 닉네임입니다.');
      throw error;
    }
    return this.detail(idx);
  }

  async changePassword(idx: number, body: Record<string, unknown>) {
    if (!body || Object.keys(body).some(key => key !== 'newPassword') || !isValidNewPassword(body.newPassword)) throw new BadRequestException('새 비밀번호는 8~20자로 입력해 주세요.');
    const member = await this.detail(idx);
    if (!member.loginId) throw new BadRequestException('소셜 전용 계정에는 로그인 아이디가 없어 비밀번호를 설정할 수 없습니다.');
    await this.repository.changePassword(idx, await hashPassword(body.newPassword));
    return { status: 'ok' };
  }
}
