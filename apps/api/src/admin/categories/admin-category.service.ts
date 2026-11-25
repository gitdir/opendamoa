import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { AdminCategoryRepository, type CategoryInput } from './admin-category.repository';
import { reservedCategoryPaths } from '../../categories/category-path';

function categoryInput(body: Record<string, unknown>): CategoryInput {
  const code = typeof body.code === 'string' ? body.code.trim() : '';
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const parentIdx = body.parentIdx === null || body.parentIdx === undefined || body.parentIdx === '' ? null : Number(body.parentIdx);
  const displayOrder = Number(body.displayOrder ?? 0);
  const statusCode = body.statusCode ?? 'active';
  if (!/^[a-z0-9_-]{1,60}$/.test(code) || !name || name.length > 100 ||
    (parentIdx !== null && (!Number.isSafeInteger(parentIdx) || parentIdx < 1)) ||
    !Number.isSafeInteger(displayOrder) || displayOrder < 0 || displayOrder > 1_000_000 ||
    !['active', 'inactive'].includes(String(statusCode))) throw new BadRequestException('카테고리 입력값을 확인하세요.');
  return { code, name, parentIdx, displayOrder, statusCode: String(statusCode) };
}

@Injectable()
export class AdminCategoryService {
  constructor(private readonly repository: AdminCategoryRepository) {}
  list() { return this.repository.list(); }

  private async validateParent(parentIdx: number | null, selfIdx?: number) {
    const visited = new Set<number>();
    let current = parentIdx;
    // 상위 연결을 따라가며 자기 참조와 기존 순환을 모두 차단한다.
    while (current !== null) {
      if (current === selfIdx || visited.has(current)) throw new BadRequestException('카테고리 순환 관계는 허용되지 않습니다.');
      visited.add(current);
      const parent = await this.repository.find(current);
      if (!parent) throw new BadRequestException('상위 카테고리를 찾을 수 없습니다.');
      current = parent.parentIdx;
    }
  }

  async create(body: Record<string, unknown>) {
    const input = categoryInput(body);
    if (input.parentIdx === null && reservedCategoryPaths.has(input.code)) throw new BadRequestException('이미 사이트에서 사용하는 주소 코드입니다.');
    await this.validateParent(input.parentIdx);
    try { const idx = await this.repository.create(input); return this.repository.find(idx); }
    catch (error) { if (isDuplicate(error)) throw new ConflictException('카테고리 코드가 이미 존재합니다.'); throw error; }
  }
  async update(idx: number, body: Record<string, unknown>) {
    const current = await this.repository.find(idx);
    if (!current) throw new NotFoundException('카테고리를 찾을 수 없습니다.');
    const input = categoryInput(body);
    if (input.parentIdx === null && reservedCategoryPaths.has(input.code) && (current.code !== input.code || current.parentIdx !== null)) throw new BadRequestException('이미 사이트에서 사용하는 주소 코드입니다.');
    await this.validateParent(input.parentIdx, idx);
    try { await this.repository.update(idx, input); return this.repository.find(idx); }
    catch (error) { if (isDuplicate(error)) throw new ConflictException('카테고리 코드가 이미 존재합니다.'); throw error; }
  }
}

function isDuplicate(error: unknown): boolean { return !!error && typeof error === 'object' && 'code' in error && error.code === 'ER_DUP_ENTRY'; }
