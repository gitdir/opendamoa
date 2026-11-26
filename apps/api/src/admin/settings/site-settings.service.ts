import { BadRequestException, Injectable } from '@nestjs/common';
import { SiteSettingsRepository, type SiteSettingsInput, type SiteSettingsRow } from './site-settings.repository';
import { parseExtraMeta, parseSnippets } from './site-settings-validation';
import { discardSiteAsset, saveSiteAsset, type SiteAssetFile } from './site-asset-storage';
import { sanitizeLegalHtml } from './legal-html';
import { configuredLegalVersion, legalDocumentVersion } from '../../account/legal-consent';

export const defaultSiteSettings: SiteSettingsRow = {
  siteName: '오픈다모아', defaultTitle: '오픈다모아', titleSuffix: ' | 오픈다모아',
  description: '매장 오픈에 필요한 업체를 한곳에서', keywords: null, canonicalUrl: null,
  allowIndexing: 1, ogSiteName: null, ogTitle: null, ogDescription: null, ogImageUrl: null,
  faviconUrl: null, appleTouchIconUrl: null, androidIcon192Url: null, androidIcon512Url: null, maskableIconUrl: null,
  extraMeta: null, headCode: null, bodyStartCode: null, bodyEndCode: null, updatedAt: null,
  businessCompanyName: null, businessRepresentativeName: null, businessRegistrationNumber: null,
  mailOrderBusinessNumber: null,
  businessAddress: null, businessContact: null, businessEmail: null,
  tossPosLeadNotificationEmails: null,
  privacyPolicy: null, termsOfService: null,
  privacyPolicyFormat: 'text', termsOfServiceFormat: 'text',
  marketingConsent: null, marketingConsentFormat: 'html', marketingConsentPublished: 0,
};

const fields = new Set(['siteName','defaultTitle','titleSuffix','description','keywords','canonicalUrl','allowIndexing',
  'ogSiteName','ogTitle','ogDescription','extraMeta','headCode','bodyStartCode','bodyEndCode','removeOgImage','removeFavicon',
  'removeAppleIcon','removeAndroidIcon192','removeAndroidIcon512','removeMaskableIcon',
  'businessCompanyName','businessRepresentativeName','businessRegistrationNumber','mailOrderBusinessNumber','businessAddress','businessContact','businessEmail',
  'tossPosLeadNotificationEmails']);
function inputString(value: unknown, label: string, max: number, required = false): string | null {
  if (typeof value !== 'string' || value.length > max || required && !value.trim()) throw new BadRequestException(`${label} 값을 확인해 주세요.`);
  return value.trim() || null;
}
function canonicalUrl(value: unknown) {
  const url = inputString(value, '사이트 대표 URL', 255);
  if (!url) return null;
  try { const parsed = new URL(url); if (!['https:', 'http:'].includes(parsed.protocol) || parsed.username || parsed.password || parsed.pathname !== '/' || parsed.search || parsed.hash) throw new Error(); return parsed.origin; }
  catch { throw new BadRequestException('사이트 대표 URL은 경로가 없는 http/https 주소로 입력해 주세요.'); }
}
function titleSuffix(value: unknown): string {
  if (typeof value !== 'string' || value.length > 100) throw new BadRequestException('제목 접미사 값을 확인해 주세요.');
  return value;
}
function businessText(value: unknown, label: string, max: number): string | null {
  const text = inputString(value, label, max);
  if (text === '정보 준비 중' || text && /[<>\x00-\x1f\x7f]/.test(text)) throw new BadRequestException(`${label} 값을 확인해 주세요.`);
  return text;
}
function notificationEmails(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 2000) throw new BadRequestException('BD 등록 알림 이메일을 확인해 주세요.');
  if (!value.trim()) return null;
  const emails = value.split(',').map(item => item.trim().toLowerCase());
  if (emails.length > 20 || emails.some(email => email.length > 255 || !/^[^\s@,<>\x00-\x1f\x7f]+@[^\s@,<>\x00-\x1f\x7f]+\.[^\s@,<>\x00-\x1f\x7f]+$/.test(email))) {
    throw new BadRequestException('BD 등록 알림 이메일을 쉼표로 구분해 정확히 입력해 주세요.');
  }
  return [...new Set(emails)].join(',');
}

@Injectable()
export class SiteSettingsService {
  constructor(private readonly repository: SiteSettingsRepository) {}

  async adminGet() { return await this.repository.get() ?? defaultSiteSettings; }

  async publicLegalDocument(kind: 'privacy' | 'terms' | 'marketing') {
    const document = await this.repository.legalDocument(kind);
    if (kind === 'marketing' && !document.published) return { content: null, format: 'html' as const, published: false, version: null };
    const revision = document.published && document.content ? legalDocumentVersion(document.content) : null;
    const version = revision && kind !== 'marketing' ? configuredLegalVersion(kind) ?? revision : revision;
    return { ...document, content: document.format === 'html' && document.content ? sanitizeLegalHtml(document.content) : document.content,
      version, ...(kind !== 'marketing' && { revision }) };
  }

  async saveLegalDocument(kind: 'privacy' | 'terms' | 'marketing', content: unknown, actorCode: string, published?: unknown) {
    if (typeof content !== 'string' || content.length > 200000 || content.includes('\0')) throw new BadRequestException('약관 내용을 20만 자 이내로 입력해 주세요.');
    // 다른 환경설정 저장 요청과 분리해 문서 한 개만 변경하며 줄바꿈과 공백을 그대로 보존한다.
    if (kind === 'marketing' && typeof published !== 'boolean') throw new BadRequestException('게시 여부를 확인해 주세요.');
    const clean = sanitizeLegalHtml(content);
    const saved = clean.replace(/<[^>]*>/g, '').trim() ? clean : null;
    if (kind === 'marketing' && published && !saved) throw new BadRequestException('게시할 동의 문서를 입력해 주세요.');
    await this.repository.saveLegalDocument(kind, saved, actorCode, published as boolean | undefined);
    return this.repository.legalDocument(kind);
  }

  async publicGet() {
    let row: SiteSettingsRow;
    try { row = await this.adminGet(); }
    catch { row = defaultSiteSettings; }
    return {
      siteName: row.siteName, defaultTitle: row.defaultTitle, titleSuffix: row.titleSuffix,
      description: row.description, keywords: row.keywords, canonicalUrl: row.canonicalUrl,
      allowIndexing: Boolean(row.allowIndexing), ogSiteName: row.ogSiteName, ogTitle: row.ogTitle,
      ogDescription: row.ogDescription, ogImageUrl: row.ogImageUrl, faviconUrl: row.faviconUrl,
      appleTouchIconUrl: row.appleTouchIconUrl, androidIcon192Url: row.androidIcon192Url,
      androidIcon512Url: row.androidIcon512Url, maskableIconUrl: row.maskableIconUrl,
      businessCompanyName: row.businessCompanyName, businessRepresentativeName: row.businessRepresentativeName,
      businessRegistrationNumber: row.businessRegistrationNumber, mailOrderBusinessNumber: row.mailOrderBusinessNumber, businessAddress: row.businessAddress,
      businessContact: row.businessContact, businessEmail: row.businessEmail,
      extraMeta: parseExtraMeta(row.extraMeta ?? ''),
      head: parseSnippets(row.headCode ?? ''), bodyStart: parseSnippets(row.bodyStartCode ?? ''), bodyEnd: parseSnippets(row.bodyEndCode ?? ''),
      updatedAt: row.updatedAt,
    };
  }

  async save(rawJson: unknown, files: { ogImage?: SiteAssetFile[]; favicon?: SiteAssetFile[]; appleIcon?: SiteAssetFile[]; androidIcon192?: SiteAssetFile[]; androidIcon512?: SiteAssetFile[]; maskableIcon?: SiteAssetFile[] }, actorCode: string) {
    if (typeof rawJson !== 'string' || rawJson.length > 80000) throw new BadRequestException('설정 데이터 크기를 확인해 주세요.');
    let body: Record<string, unknown>;
    try { body = JSON.parse(rawJson) as Record<string, unknown>; }
    catch { throw new BadRequestException('설정 데이터 형식이 올바르지 않습니다.'); }
    if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some(key => !fields.has(key))) throw new BadRequestException('수정할 수 없는 설정 항목이 포함되어 있습니다.');
    if (typeof body.allowIndexing !== 'boolean' || ['removeOgImage','removeFavicon','removeAppleIcon','removeAndroidIcon192','removeAndroidIcon512','removeMaskableIcon'].some(key => typeof body[key] !== 'boolean')) throw new BadRequestException('설정 선택 값을 확인해 주세요.');
    if (['ogImage','favicon','appleIcon','androidIcon192','androidIcon512','maskableIcon'].some(key => (files[key as keyof typeof files]?.length ?? 0) > 1)) throw new BadRequestException('이미지는 각 한 장만 선택해 주세요.');
    const old = await this.repository.get();
    if (!old) throw new BadRequestException('사이트 설정 테이블을 먼저 생성해 주세요.');
    const value: SiteSettingsInput = {
      siteName: inputString(body.siteName, '사이트명', 150, true)!,
      defaultTitle: inputString(body.defaultTitle, '기본 페이지 제목', 200, true)!,
      titleSuffix: titleSuffix(body.titleSuffix),
      description: inputString(body.description, '메타 설명', 500, true)!,
      keywords: inputString(body.keywords, '기본 키워드', 500),
      canonicalUrl: canonicalUrl(body.canonicalUrl), allowIndexing: body.allowIndexing ? 1 : 0,
      ogSiteName: inputString(body.ogSiteName, 'OG 사이트명', 150),
      ogTitle: inputString(body.ogTitle, 'OG 제목', 200),
      ogDescription: inputString(body.ogDescription, 'OG 설명', 500),
      ogImageUrl: body.removeOgImage ? null : old.ogImageUrl,
      faviconUrl: body.removeFavicon ? null : old.faviconUrl,
      appleTouchIconUrl: body.removeAppleIcon ? null : old.appleTouchIconUrl,
      androidIcon192Url: body.removeAndroidIcon192 ? null : old.androidIcon192Url,
      androidIcon512Url: body.removeAndroidIcon512 ? null : old.androidIcon512Url,
      maskableIconUrl: body.removeMaskableIcon ? null : old.maskableIconUrl,
      extraMeta: inputString(body.extraMeta, '추가 메타태그', 10000),
      headCode: inputString(body.headCode, 'HEAD 코드', 30000),
      bodyStartCode: inputString(body.bodyStartCode, 'BODY 시작 코드', 30000),
      bodyEndCode: inputString(body.bodyEndCode, 'BODY 종료 코드', 30000),
      businessCompanyName: businessText(body.businessCompanyName ?? '', '상호', 150),
      businessRepresentativeName: businessText(body.businessRepresentativeName ?? '', '대표자', 100),
      businessRegistrationNumber: businessText(body.businessRegistrationNumber ?? '', '사업자등록번호', 30),
      mailOrderBusinessNumber: businessText(body.mailOrderBusinessNumber ?? '', '통신판매업 신고번호', 100),
      businessAddress: businessText(body.businessAddress ?? '', '주소', 500),
      businessContact: businessText(body.businessContact ?? '', '연락처', 100),
      businessEmail: businessText(body.businessEmail ?? '', '이메일', 255),
      tossPosLeadNotificationEmails: notificationEmails(body.tossPosLeadNotificationEmails ?? ''),
    };
    if (value.businessEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.businessEmail)) throw new BadRequestException('이메일 형식을 확인해 주세요.');
    parseExtraMeta(value.extraMeta ?? '');
    for (const code of [value.headCode, value.bodyStartCode, value.bodyEndCode]) parseSnippets(code ?? '');
    const created: string[] = [];
    try {
      if (files.ogImage?.[0]) { value.ogImageUrl = await saveSiteAsset(files.ogImage[0], 'og'); created.push(value.ogImageUrl); }
      if (files.favicon?.[0]) { value.faviconUrl = await saveSiteAsset(files.favicon[0], 'favicon'); created.push(value.faviconUrl); }
      if (files.appleIcon?.[0]) { value.appleTouchIconUrl = await saveSiteAsset(files.appleIcon[0], 'apple'); created.push(value.appleTouchIconUrl); }
      if (files.androidIcon192?.[0]) { value.androidIcon192Url = await saveSiteAsset(files.androidIcon192[0], 'android192'); created.push(value.androidIcon192Url); }
      if (files.androidIcon512?.[0]) { value.androidIcon512Url = await saveSiteAsset(files.androidIcon512[0], 'android512'); created.push(value.androidIcon512Url); }
      if (files.maskableIcon?.[0]) { value.maskableIconUrl = await saveSiteAsset(files.maskableIcon[0], 'maskable'); created.push(value.maskableIconUrl); }
      await this.repository.save(value, actorCode);
    } catch (error) {
      await Promise.all(created.map(url => discardSiteAsset(url)));
      throw error;
    }
    // 다른 화면·문서가 이전 URL을 참조할 수 있으므로 교체된 원본은 자동 삭제하지 않는다.
    return this.adminGet();
  }
}
