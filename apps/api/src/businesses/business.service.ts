import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { BusinessRepository } from './business.repository';
import type { ListFilters, PaginatedBusinesses, PublicBusiness, PublicPortfolio } from './business.types';
import { SIGN_PRODUCTION_TYPES } from './sign-filters';

type Query = Record<string, unknown>;

function positiveInteger(value: unknown, fallback: number, maximum: number, label: string): number {
  if (value === undefined) return fallback;
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) throw new BadRequestException(`${label} 값이 올바르지 않습니다.`);
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number > maximum) throw new BadRequestException(`${label} 범위를 초과했습니다.`);
  return number;
}

function optionalText(value: unknown, maximum: number, label: string): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'string') throw new BadRequestException(`${label} 값이 올바르지 않습니다.`);
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > maximum) throw new BadRequestException(`${label} 값이 올바르지 않습니다.`);
  return trimmed;
}

@Injectable()
export class BusinessService {
  constructor(private readonly repository: BusinessRepository) {}

  async list(query: Query, search = false): Promise<PaginatedBusinesses> {
    const page = positiveInteger(query.page, 1, 100000, 'page');
    const pageSize = positiveInteger(query.pageSize, 12, 50, 'pageSize');
    const categoryValues = query.category === undefined ? [] : Array.isArray(query.category) ? query.category : [query.category];
    if (categoryValues.length > 20) throw new BadRequestException('업체 종류는 20개 이하로 선택해 주세요.');
    const categories = [...new Set(categoryValues.map(value => optionalText(value, 60, 'category')!))];
    const requestedRegion = optionalText(query.region, 100, 'region');
    const region = requestedRegion ? await this.repository.resolveSearchRegion?.(requestedRegion) ?? requestedRegion : undefined;
    const district = optionalText(query.district, 100, 'district');
    if (query.legacySign !== undefined && query.legacySign !== 'true') throw new BadRequestException('legacySign 값이 올바르지 않습니다.');
    const legacySign = query.legacySign === 'true';
    const requestedTypes = query.type === undefined ? [] : Array.isArray(query.type) ? query.type : [query.type];
    if (requestedTypes.length > SIGN_PRODUCTION_TYPES.length || requestedTypes.some(type => typeof type !== 'string' || !SIGN_PRODUCTION_TYPES.includes(type as typeof SIGN_PRODUCTION_TYPES[number]))) throw new BadRequestException('제작종류 값이 올바르지 않습니다.');
    const productionTypes = [...new Set(requestedTypes as string[])];
    if (productionTypes.length && !legacySign && !categories.includes('signs')) throw new BadRequestException('제작종류 필터에는 간판업체 범위가 필요합니다.');
    if (district && !region) throw new BadRequestException('district에는 region이 필요합니다.');
    const keyword = query.q === undefined || query.q === '' ? undefined : optionalText(query.q, 100, 'q');
    if (search && !keyword) throw new BadRequestException('검색어를 입력해 주세요.');
    const filters: ListFilters = { categories, region, district, keyword, legacySign, productionTypes, page, pageSize };
    const { rows, total } = await this.repository.list(filters);
    return { items: await this.repository.enrich(rows), pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } };
  }

  signFilters() { return this.repository.signFilters(); }
  regions() { return this.repository.regions(); }

  async detail(code: string): Promise<PublicBusiness> {
    if (!/^[A-Za-z0-9]{12}$/.test(code)) throw new NotFoundException('업체를 찾을 수 없습니다.');
    const row = await this.repository.findByCode(code);
    if (!row) throw new NotFoundException('업체를 찾을 수 없습니다.');
    const [business] = await this.repository.enrich([row], true);
    return { ...business, miniHomeCode: this.isMiniHomeCode(row.miniHomeCode) ? row.miniHomeCode : null };
  }

  private isMiniHomeCode(code: string | null | undefined): code is string {
    return !!code && /^[A-Za-z0-9_-]{1,40}$/.test(code);
  }

  async miniHome(code: string) {
    const miniHome = this.isMiniHomeCode(code) ? await this.repository.findPublicMiniHome(code) : null;
    if (!miniHome) throw new NotFoundException('미니홈을 찾을 수 없습니다.');
    const [{ name, description: introduction, serviceRegions, services, location, representativeImage, contact }] =
      await this.repository.enrich([miniHome], true);
    return { publicCode: miniHome.publicCode, businessCode: miniHome.businessCode, name, introduction, serviceRegions, services, location, representativeImage, phone: contact?.phone ?? null, links: contact?.links ?? [] };
  }

  async portfolios(code: string): Promise<PublicPortfolio[]> {
    if (!/^[A-Za-z0-9]{12}$/.test(code)) throw new NotFoundException('업체를 찾을 수 없습니다.');
    const business = await this.repository.findByCode(code);
    if (!business) throw new NotFoundException('업체를 찾을 수 없습니다.');
    return this.repository.listPublicPortfolios(business.idx);
  }
}
