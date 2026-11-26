import type { Business } from '../data/businesses';

const api = process.env.API_URL ?? 'http://localhost:3001';
export class PublicApiError extends Error { constructor(public readonly status: number) { super(`공개 API 응답 오류: ${status}`); } }

export type ApiCategory = { idx: number; parentIdx: number | null; code: string; name: string; displayOrder: number };
export type ApiImage = { url: string; altText: string; role?: string; displayOrder: number };
export type ApiBusiness = { isPaid?: boolean; businessCode: string; miniHomeCode?: string | null; legacySign: boolean; name: string; description: string | null; serviceRegions: string[]; location: { address: string | null; postcode: string | null; addressDetail?: string | null; latitude?: string | null; longitude?: string | null; kakaoPlaceId?: string | null }; representativeImage: ApiImage | null; images?: ApiImage[]; services: string[]; categories: ApiCategory[]; contact?: { phone: string | null; email: string | null; websiteUrl: string | null; links?: string[] } };
export type ApiPortfolio = { title: string; description: string | null; customerName?:string|null;customerIndustry?:string|null;quoteAmount?:number|null;customerAddress?:string|null;customerAddressDetail?:string|null;styleTags?:string[]; images: ApiImage[] };
export type BusinessPage = { items: ApiBusiness[]; pagination: { page: number; pageSize: number; total: number; totalPages: number } };
export const businessHref = (businessCode: string) => `/business/${encodeURIComponent(businessCode)}`;

export async function getPublicApi<T>(path: string): Promise<T> {
  const response = await fetch(`${api}${path}`, { cache: 'no-store', signal: AbortSignal.timeout(5000) });
  if (!response.ok) throw new PublicApiError(response.status);
  return response.json() as Promise<T>;
}

export function safeImageUrl(url: string | null | undefined): string | null {
  return url && (/^\/uploads\/legacy\/signshops\/(?:sign|sign_portfolio)\/[a-f0-9]{64}\.[a-z0-9]+$/i.test(url) || /^\/business-images\/[a-f0-9]{64}\.(?:jpg|png|webp)$/.test(url)) ? url : null;
}

export function phoneHref(phone: string | null | undefined): string | null {
  const normalized = phone?.trim();
  return normalized && /^[+\d][\d\s().-]{5,29}$/.test(normalized) ? `tel:${normalized.replace(/[\s().-]/g, '')}` : null;
}

export function websiteHref(website: string | null | undefined): string | null {
  if (!website) return null;
  try {
    const url = new URL(website);
    return ['http:', 'https:'].includes(url.protocol) ? url.href : null;
  } catch { return null; }
}

export function categoryKind(categories: ApiCategory[], allCategories: ApiCategory[] = categories): Business['category'] {
  const byId = new Map(allCategories.map(item => [item.idx, item]));
  const labels = categories.flatMap(item => {
    const result = [item];
    const visited = new Set([item.idx]);
    let parent = item.parentIdx == null ? undefined : byId.get(item.parentIdx);
    while (parent && !visited.has(parent.idx)) { result.push(parent); visited.add(parent.idx); parent = parent.parentIdx == null ? undefined : byId.get(parent.parentIdx); }
    return result.map(category => `${category.code} ${category.name}`);
  });
  if (labels.some(label => /간판|sign/i.test(label))) return 'signs';
  if (labels.some(label => /pos|키오스크|포스/i.test(label))) return 'pos';
  return 'other';
}

export function toBusiness(item: ApiBusiness, allCategories?: ApiCategory[]): Business {
  return { isPaid: item.isPaid, id: item.businessCode, businessCode: item.businessCode, name: item.name, location: item.location.address ?? '위치 정보 준비 중', serviceRegions: item.serviceRegions, tags: item.services, description: item.description ?? '', category: item.legacySign ? 'signs' : categoryKind(item.categories, allCategories), imageUrl: safeImageUrl(item.representativeImage?.url), imageAlt: item.representativeImage?.altText ?? item.name, phone: phoneHref(item.contact?.phone) ? item.contact?.phone : null };
}
