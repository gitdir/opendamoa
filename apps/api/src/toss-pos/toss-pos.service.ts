import { BadRequestException, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { isIP } from 'node:net';
import { TossPosRepository } from './toss-pos.repository';
import { RegionRepository } from '../regions/region.repository';
import { TossPosNotificationService } from './toss-pos-notification.service';
import { SiteSettingsRepository } from '../admin/settings/site-settings.repository';
import { decryptMobilePhone, encryptMobilePhone, formatKoreanMobilePhone, getMobilePhoneLast4, normalizeKoreanMobilePhone } from './mobile-phone';

const statuses = ['received','invalid','transferred','completed'];
const botPattern = /bot|crawler|spider|headless|curl|wget|python-requests/i;
const traffic = new Map<string, { count: number; until: number }>();
const field = (value: unknown, label: string, max: number, optional = false): string => {
  if (typeof value !== 'string') throw new BadRequestException(`${label} 값을 확인해 주세요.`);
  const trimmed = value.trim();
  if (trimmed.length > max || (label === '문의내용' ? /[<>\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/ : /[<>\x00-\x1f\x7f]/).test(trimmed) || !optional && !trimmed) throw new BadRequestException(`${label} 값을 확인해 주세요.`);
  return trimmed;
};
const meaningful = (value: string, min: number) => [...value.matchAll(/[\p{L}\p{N}]/gu)].length >= min;
const dateBoundary = (value: unknown, next = false) => {
  if (value === undefined || value === '') return null;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new BadRequestException('날짜를 확인해 주세요.');
  const timestamp = Date.parse(`${value}T00:00:00Z`);
  if (!Number.isFinite(timestamp) || new Date(timestamp).toISOString().slice(0,10) !== value) throw new BadRequestException('날짜를 확인해 주세요.');
  return new Date(timestamp - 9*3600000 + (next ? 86400000 : 0)).toISOString().slice(0,19).replace('T',' ');
};

@Injectable()
export class TossPosService {
  constructor(private readonly repository: TossPosRepository, private readonly regions: RegionRepository, private readonly notifications: TossPosNotificationService, private readonly settings: SiteSettingsRepository) {}

  private async assertPrivacyPublished() {
    if (process.env.NODE_ENV !== 'production') return;
    // 운영 플래그와 실제 게시 문서를 모두 확인해야 개인정보 접수를 시작할 수 있다.
    if (process.env.LEGAL_DOCUMENTS_PUBLISHED !== 'true' || !(await this.settings.legalDocument('privacy')).content?.trim()) {
      throw new BadRequestException('개인정보처리방침 게시 후 상담 신청을 접수할 수 있습니다.');
    }
  }

  private limitTraffic(ip: string | undefined) {
    const key = ip || 'unknown';
    const current = traffic.get(key);
    if (current && current.until > Date.now() && current.count >= 5) throw new HttpException('잠시 후 다시 신청해 주세요.',HttpStatus.TOO_MANY_REQUESTS);
    traffic.set(key,{ count: current && current.until>Date.now() ? current.count+1 : 1, until: Date.now()+3600000 });
    if (traffic.size>10000) for (const [address,state] of traffic) if (state.until<Date.now()) traffic.delete(address);
  }

  async submitLanding(body: Record<string, unknown>, userAgent: string | undefined, ip: string | undefined) {
    await this.assertPrivacyPublished();
    if (!body || typeof body !== 'object' || Object.keys(body).some(key => !['requestId','stage','history','businessNumber','industry','contact','phone','memo','privacyConsent','thirdPartyConsent'].includes(key))) throw new BadRequestException('신청 항목을 확인해 주세요.');
    if (!userAgent || botPattern.test(userAgent)) throw new BadRequestException('신청을 처리할 수 없습니다.');
    const requestId = field(body.requestId,'요청 코드',36);
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId)) throw new BadRequestException('요청 코드를 확인해 주세요.');
    const stage = field(body.stage,'매장 운영 상황',40);
    const history = field(body.history,'토스 POS 가입 이력',40);
    if (!['창업 준비 중','현재 매장 운영 중','이전·확장 준비 중'].includes(stage) || !['가입·사용 이력 없음','과거 또는 현재 가입 이력 있음','잘 모르겠음'].includes(history)) throw new BadRequestException('선택 항목을 확인해 주세요.');
    if (history === '과거 또는 현재 가입 이력 있음') throw new BadRequestException('현재 이벤트는 토스 POS 이용경험이 없는 매장만 신청이 가능합니다.');
    const businessNumber = field(body.businessNumber,'사업자등록번호',10);
    if (!/^\d{10}$/.test(businessNumber)) throw new BadRequestException('사업자등록번호는 숫자 10자리로 입력해 주세요.');
    const industry = field(body.industry,'업종',50);
    if (!['카페·디저트','음식점','치킨·피자·패스트푸드','주점·호프','베이커리','편의점·슈퍼마켓','소매·도소매업','뷰티·미용','서비스업','학원·교육','프랜차이즈','기타'].includes(industry)) throw new BadRequestException('업종을 확인해 주세요.');
    const contactName = field(body.contact,'담당자 성함',5);
    if ([...contactName].length < 2) throw new BadRequestException('담당자 성함은 2~5자로 입력해 주세요.');
    const phone = normalizeKoreanMobilePhone(field(body.phone,'연락처',11));
    if (!phone) throw new BadRequestException('올바른 휴대전화번호를 입력해 주세요.');
    const memo = field(body.memo ?? '','추가문의',500,true);
    if (body.privacyConsent !== true || body.thirdPartyConsent !== true) throw new BadRequestException('필수 개인정보 동의 항목을 확인해 주세요.');
    const input = { requestId, storeOpenStatus:stage === '창업 준비 중' ? 'planned' : 'open', storeStage:stage, tossPosUsage:history === '잘 모르겠음' ? 'unknown' : 'inexperienced', businessRegistrationNumber:businessNumber, industry, contactName, normalizedPhone:phone, mobilePhoneEncrypted:encryptMobilePhone(phone), mobilePhoneLast4:getMobilePhoneLast4(phone), inquiryContent:memo || null, submittedIp:ip && isIP(ip) ? ip : null };
    this.limitTraffic(ip);
    let createdAt: string | null = null;
    try { createdAt = await this.repository.createLanding(input); }
    catch (error) { if ((error as { code?: string }).code !== 'ER_DUP_ENTRY') throw error; }
    if (createdAt) await this.notifications.notifyNewLead({ contactName, mobilePhone:formatKoreanMobilePhone(phone), storeStage:stage, businessRegistrationNumber:businessNumber, industry, tossPosHistory:history, inquiryContent:memo, privacyConsent:'동의', thirdPartyConsent:'동의', createdAtUtc:createdAt });
    return { message:'상담 신청이 접수되었습니다.' };
  }

  async submit(body: Record<string, unknown>, userAgent: string | undefined, ip: string | undefined) {
    await this.assertPrivacyPublished();
    if (!body || typeof body !== 'object' || Object.keys(body).some(key => !['requestId','storeOpenStatus','tossPosUsage','businessName','openingRegion','contactName','mobilePhone','inquiryContent','privacyConsent','partnerShareConsent'].includes(key))) throw new BadRequestException('신청 항목을 확인해 주세요.');
    if (!userAgent || botPattern.test(userAgent)) throw new BadRequestException('신청을 처리할 수 없습니다.');
    const requestId = field(body.requestId, '요청 코드', 36);
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId)) throw new BadRequestException('요청 코드를 확인해 주세요.');
    if (!['open','planned'].includes(String(body.storeOpenStatus)) || !['experienced','inexperienced'].includes(String(body.tossPosUsage))) throw new BadRequestException('선택 항목을 확인해 주세요.');
    if (body.tossPosUsage === 'experienced') throw new BadRequestException('현재 이벤트는 토스포스 이용경험이 없는 매장만 문의 신청이 가능합니다');
    if (body.privacyConsent !== true) throw new BadRequestException('개인정보 수집 및 이용 동의가 필요합니다.');
    if (body.partnerShareConsent !== true) throw new BadRequestException('제휴 설치 대리점에 대한 개인정보 제공 동의가 필요합니다.');
    const phone = normalizeKoreanMobilePhone(field(body.mobilePhone, '핸드폰번호', 30));
    if (!phone) throw new BadRequestException('올바른 휴대전화번호를 입력해 주세요.');
    const businessName = field(body.businessName,'상호명',100);
    const contactName = field(body.contactName,'담당자명',50);
    if (!meaningful(businessName,2)) throw new BadRequestException('상호명은 2자 이상 입력해 주세요.');
    if ([...contactName].length < 2 || !meaningful(contactName,2)) throw new BadRequestException('담당자명은 2자 이상 입력해 주세요.');
    const input = { requestId, storeOpenStatus: String(body.storeOpenStatus), tossPosUsage: String(body.tossPosUsage), businessName, openingRegion: field(body.openingRegion,'오픈지역',150), contactName, normalizedPhone:phone, mobilePhoneEncrypted: encryptMobilePhone(phone), mobilePhoneLast4: getMobilePhoneLast4(phone), inquiryContent: field(body.inquiryContent ?? '','문의내용',1000,true) || null };
    if (!await this.regions.validOpeningRegion(input.openingRegion)) throw new BadRequestException('오픈지역을 다시 선택해 주세요.');
    this.limitTraffic(ip);
    let createdAt: string | null = null;
    try { createdAt = await this.repository.create(input); }
    catch (error) { if ((error as { code?: string }).code !== 'ER_DUP_ENTRY') throw error; }
    if (createdAt) await this.notifications.notifyNewLead({ contactName, mobilePhone:formatKoreanMobilePhone(phone), storeStage:input.storeOpenStatus==='open'?'오픈':'오픈예정', tossPosHistory:'사용경험 없음', businessName, openingRegion:input.openingRegion, inquiryContent:input.inquiryContent, privacyConsent:'동의', thirdPartyConsent:'동의', createdAtUtc:createdAt });
    return { message: '상담 신청이 접수되었습니다.' };
  }

  async list(query: Record<string, unknown>) {
    const search = query.search === undefined ? '' : field(query.search,'검색어',100,true);
    if (/^\d+$/.test(search) && !/^\d{4}$/.test(search)) throw new BadRequestException('전화번호 검색은 끝 네 자리 숫자를 입력해 주세요.');
    const status = query.status === undefined ? '' : field(query.status,'상태',20,true);
    if (status && !statuses.includes(status)) throw new BadRequestException('상태를 확인해 주세요.');
    const page = Number(query.page ?? 1);
    if (!Number.isSafeInteger(page) || page<1 || page>100000) throw new BadRequestException('페이지 번호를 확인해 주세요.');
    const fromUtc = dateBoundary(query.from);
    const toUtc = dateBoundary(query.to,true);
    if (fromUtc && toUtc && fromUtc>=toUtc) throw new BadRequestException('기간을 확인해 주세요.');
    const filters = { search, status, fromUtc, toUtc, page };
    const [list, counts] = await Promise.all([this.repository.list(filters),this.repository.counts(filters)]);
    const items = list.items.map(({ mobilePhoneEncrypted, mobilePhoneLast4, ...row }) => {
      try {
        if (!mobilePhoneEncrypted) return { ...row, mobilePhone:null };
        const digits = decryptMobilePhone(mobilePhoneEncrypted);
        if (getMobilePhoneLast4(digits) !== mobilePhoneLast4) return { ...row, mobilePhone:null };
        return { ...row, mobilePhone:formatKoreanMobilePhone(digits) };
      } catch { return { ...row, mobilePhone:null }; }
    });
    return { ...list, items, counts: Object.fromEntries(statuses.map(code => [code, counts.find(row => row.status===code)?.count ?? 0])) };
  }

  bulk(body: unknown, actorCode: string) {
    if (!Array.isArray(body) || body.length<1 || body.length>100) throw new BadRequestException('변경 목록은 1~100건이어야 합니다.');
    const seen = new Set<number>();
    const items = body.map(row => {
      if (!row || typeof row !== 'object' || Array.isArray(row) || Object.keys(row).sort().join(',') !== 'expectedVersion,idx,status') throw new BadRequestException('변경 항목을 확인해 주세요.');
      const { idx,status,expectedVersion } = row as Record<string,unknown>;
      if (!Number.isSafeInteger(idx) || Number(idx)<1 || !statuses.includes(String(status)) || !Number.isSafeInteger(expectedVersion) || Number(expectedVersion)<0 || seen.has(Number(idx))) throw new BadRequestException('변경 항목을 확인해 주세요.');
      seen.add(Number(idx));
      return { idx:Number(idx),status:String(status),expectedVersion:Number(expectedVersion) };
    });
    return this.repository.bulk(items,actorCode);
  }
}
