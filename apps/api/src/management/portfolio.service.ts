import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ManagementRepository } from './management.repository';
import { PortfolioRepository, type PortfolioInput } from './portfolio.repository';

export function parsePortfolio(body: Record<string, unknown>): PortfolioInput {
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const description = body.description == null || body.description === '' ? null : typeof body.description === 'string' ? body.description : undefined;
  const visibilityStatus = body.visibilityStatus ?? 'hidden';
  const displayOrder = Number(body.displayOrder ?? 0);
  if (!title || title.length > 200 || description === undefined || (description !== null && description.length > 65000) || !['hidden', 'published'].includes(String(visibilityStatus)) || !Number.isSafeInteger(displayOrder) || displayOrder < 0 || !Array.isArray(body.images) || body.images.length > 30) throw new BadRequestException('시공 사례 입력값을 확인하세요.');
  const images = body.images.map((raw, index) => {
    if (!raw || typeof raw !== 'object') throw new BadRequestException('이미지 정보를 확인하세요.');
    const image = raw as Record<string, unknown>;
    const url = typeof image.url === 'string' ? image.url.trim() : '';
    const altText = typeof image.altText === 'string' ? image.altText.trim() : '';
    if (!/^(https:\/\/|\/(?!\/))/.test(url) || url.length > 500 || !altText || altText.length > 255) throw new BadRequestException('이미지 정보를 확인하세요.');
    return { url, altText, displayOrder: index };
  });
  return { title, description, visibilityStatus: visibilityStatus as PortfolioInput['visibilityStatus'], displayOrder, images };
}

@Injectable()
export class PortfolioService {
  constructor(private readonly repository: PortfolioRepository, private readonly management: ManagementRepository) {}
  async list(businessIdx: number) { if (!await this.management.businessExists(businessIdx)) throw new NotFoundException(); return this.repository.list(businessIdx); }
  async create(businessIdx: number, body: Record<string, unknown>) { if (!await this.management.businessExists(businessIdx)) throw new NotFoundException(); return { idx: await this.repository.create(businessIdx, parsePortfolio(body)) }; }
  async update(idx: number, body: Record<string, unknown>, userIdx?: number) { await this.requirePortfolio(idx, userIdx); await this.repository.update(idx, parsePortfolio(body), userIdx); return { status: 'updated' }; }
  async visibility(idx: number, status: string, userIdx?: number) { await this.requirePortfolio(idx, userIdx); if (!['hidden', 'published'].includes(status)) throw new BadRequestException(); await this.repository.setVisibility(idx, status as 'hidden' | 'published', userIdx); return { status }; }
  async remove(idx: number, userIdx?: number) { await this.requirePortfolio(idx, userIdx); await this.repository.remove(idx, userIdx); return { status: 'deleted' }; }
  async listPartner(userIdx: number, businessIdx: number) { if (!await this.management.managesIdx(userIdx, businessIdx)) throw new NotFoundException(); return this.repository.list(businessIdx); }
  async createPartner(userIdx: number, businessIdx: number, body: Record<string, unknown>) { if (!await this.management.managesIdx(userIdx, businessIdx)) throw new NotFoundException(); return { idx: await this.repository.create(businessIdx, parsePortfolio(body), userIdx) }; }
  private async requirePortfolio(idx: number, userIdx?: number) {
    const businessIdx = await this.repository.businessIdx(idx);
    if (!businessIdx || (userIdx !== undefined && !await this.management.managesIdx(userIdx, businessIdx))) throw new NotFoundException('시공 사례를 찾을 수 없습니다.');
  }
}
