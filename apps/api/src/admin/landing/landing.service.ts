import { BadRequestException, ConflictException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { decryptMobilePhone, encryptMobilePhone, formatKoreanMobilePhone, getMobilePhoneLast4, normalizeKoreanMobilePhone } from '../../toss-pos/mobile-phone';
import { LandingRepository, type LandingInput, type PaymentInput } from './landing.repository';

const cycles = ['monthly','quarterly','annual'];
const sources = ['toss_pos','direct','referral','other'];
const statuses = ['active','ended'];
const reserved = new Set(['www','admin','api','mail','smtp','ftp','dns','ns','ns1','ns2','app','static','assets','cdn','auth','login','support','help','blog','dashboard','staging','dev','test','sandbox','m','mobile','web','files','status','billing','account','root','localhost','ourplace']);
const todayKst = () => new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const plusDays = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days*86400000).toISOString().slice(0,10);
const date = (value: unknown, label: string, optional = false) => {
  if (optional && (value === '' || value == null)) return null;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(`${value}T00:00:00Z`)) || new Date(`${value}T00:00:00Z`).toISOString().slice(0,10) !== value) throw new BadRequestException(`${label}을 확인해 주세요.`);
  return value;
};
const text = (value: unknown, label: string, min: number, max: number) => {
  if (typeof value !== 'string') throw new BadRequestException(`${label}을 확인해 주세요.`);
  const trimmed = value.trim();
  if (trimmed.length < min || trimmed.length > max || /[\u0000-\u001f\u007f<>]/.test(trimmed)) throw new BadRequestException(`${label}을 확인해 주세요.`);
  return trimmed;
};
const optionalText = (value: unknown, label: string, max: number) => value == null || value === '' ? null : text(value,label,0,max);
const choice = (value: unknown, options: string[], label: string, nullable = false) => {
  if (nullable && (value === '' || value == null)) return null;
  if (typeof value !== 'string' || !options.includes(value)) throw new BadRequestException(`${label}을 확인해 주세요.`);
  return value;
};
const idx = (raw: unknown) => { const value=Number(raw); if (!Number.isSafeInteger(value) || value < 1) throw new BadRequestException('번호가 올바르지 않습니다.'); return value; };

@Injectable()
export class LandingService {
  constructor(private readonly repository: LandingRepository) {}

  private key(raw: unknown) {
    if (typeof raw !== 'string' || raw !== raw.toLowerCase() || raw.length > 63 || !/^[a-z0-9]+(?:[a-z0-9-]*[a-z0-9])?$/.test(raw) || reserved.has(raw)) throw new BadRequestException('사용할 수 없는 업체 키입니다. 영문 소문자, 숫자, 내부 하이픈만 입력해 주세요.');
    return raw;
  }
  private input(body: Record<string, unknown>, existingKey?: string): LandingInput {
    const businessKey = this.key(body.businessKey);
    if (existingKey && businessKey !== existingKey) throw new BadRequestException('등록된 업체 키는 변경할 수 없습니다.');
    const phone = typeof body.mobilePhone === 'string' ? normalizeKoreanMobilePhone(body.mobilePhone) : null;
    if (!phone) throw new BadRequestException('올바른 휴대전화번호를 입력해 주세요.');
    const start = date(body.serviceStartDate,'서비스 시작일')!;
    const end = date(body.serviceEndDate,'서비스 종료일')!;
    if (end <= start) throw new BadRequestException('서비스 종료일은 시작일 이후여야 합니다.');
    const email = optionalText(body.email,'이메일',255);
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new BadRequestException('올바른 이메일을 입력해 주세요.');
    if (typeof body.tossEvent !== 'boolean') throw new BadRequestException('토스 이벤트 값을 확인해 주세요.');
    return { businessName:text(body.businessName,'상호',1,100), contactName:text(body.contactName,'담당자',1,50), phoneEncrypted:encryptMobilePhone(phone,'landing-customer'), phoneLast4:getMobilePhoneLast4(phone), email, businessKey, tossEvent:body.tossEvent, serviceStartDate:start, serviceEndDate:end, billingCycle:choice(body.billingCycle,cycles,'결제 주기',true), nextPaymentDate:date(body.nextPaymentDate,'다음 결제 예정일',true), acquisitionSource:choice(body.acquisitionSource,sources,'유입 경로')!, statusCode:choice(body.statusCode,statuses,'이용 상태')!, memo:optionalText(body.memo,'메모',2000) };
  }
  private payment(body: Record<string, unknown>): PaymentInput {
    const start=date(body.appliedStartDate,'적용 시작일')!; const end=date(body.appliedEndDate,'적용 종료일')!;
    if (end <= start) throw new BadRequestException('적용 종료일은 시작일 이후여야 합니다.');
    const amount=Number(body.amountKrw);
    if (!Number.isSafeInteger(amount) || amount < 0) throw new BadRequestException('결제 금액은 0원 이상의 정수여야 합니다.');
    return { paymentDate:date(body.paymentDate,'결제일')!, amountKrw:amount, appliedStartDate:start, appliedEndDate:end, billingCycle:choice(body.billingCycle,cycles,'결제 주기')!, memo:optionalText(body.memo,'결제 메모',1000) };
  }
  private expose(row: Record<string, unknown>) {
    const { phoneEncrypted, ...safe } = row;
    let mobilePhone: string | null = null;
    try { mobilePhone=formatKoreanMobilePhone(decryptMobilePhone(String(phoneEncrypted),'landing-customer')); } catch { /* 복호화 불가 기록은 암호문 대신 미표시 */ }
    return { ...safe, mobilePhone, tossEvent: Boolean(row.tossEvent), totalPaid: Number(row.totalPaid ?? 0) };
  }
  private async one(id: number) { const row=await this.repository.one(id); if (!row) throw new NotFoundException('업체를 찾을 수 없습니다.'); return row; }
  async summary() { const today=todayKst(); return this.repository.summary(today,plusDays(today,30)); }
  async availability(raw: unknown, exclude?: unknown) { const key=this.key(raw); return { available:!(await this.repository.keyExists(key,exclude == null ? undefined : idx(exclude))) }; }
  async list(q: Record<string, unknown>) {
    const page=q.page == null ? 1 : idx(q.page); if (page>100000) throw new BadRequestException('페이지 범위가 올바르지 않습니다.');
    const search=typeof q.search==='string' ? q.search.trim() : '';
    if (search.length>100 || (/^\d{1,3}$/.test(search))) throw new BadRequestException('전화번호 검색은 끝 네 자리를 입력해 주세요.');
    const status=q.status == null || q.status==='' ? '' : choice(q.status,statuses,'이용 상태')!;
    const source=q.source == null || q.source==='' ? '' : choice(q.source,sources,'유입 경로')!;
    const tossEvent=q.tossEvent == null || q.tossEvent==='' ? '' : choice(q.tossEvent,['true','false'],'토스 이벤트')!;
    const sort=q.sort == null || q.sort==='' ? 'newest' : choice(q.sort,['newest','expiration_asc','expiration_desc','latest_payment'],'정렬')!;
    const today=todayKst(); const result=await this.repository.list({page,search,status,tossEvent,expiring:q.expiring==='true',source,sort,today,in30:plusDays(today,30)});
    return {...result,items:result.items.map(row=>this.expose(row))};
  }
  async get(raw: unknown) { return this.expose(await this.one(idx(raw))); }
  async create(body: Record<string, unknown>) {
    const v=this.input(body);
    if (await this.repository.keyExists(v.businessKey)) throw new ConflictException('이미 사용 중인 업체 키입니다.');
    try { return {idx:await this.repository.create(v)}; } catch (error) { if ((error as {code?:string}).code==='ER_DUP_ENTRY') throw new ConflictException('이미 사용 중인 업체 키입니다.'); throw error; }
  }
  async update(raw: unknown, body: Record<string, unknown>) {
    const id=idx(raw); const old=await this.one(id);
    // 수정 시 표시된 번호를 그대로 제출해도 새 암호문으로 저장하며, 키와 결제 내역은 독립적으로 유지한다.
    const v=this.input(body,String(old.businessKey)); await this.repository.update(id,v); return {idx:id};
  }
  async payments(raw: unknown) { const id=idx(raw); await this.one(id); return this.repository.payments(id); }
  async addPayment(raw: unknown, body: Record<string, unknown>, userCode: string) {
    const id=idx(raw), v=this.payment(body);
    if (body.confirmed !== true) throw new BadRequestException('실제 확인된 결제만 등록할 수 있습니다.');
    const paymentIdx=await this.repository.addPayment(id,v,userCode);
    if (!paymentIdx) throw new NotFoundException('업체를 찾을 수 없습니다.');
    return {idx:paymentIdx};
  }
  async correctPayment(customer: unknown, payment: unknown, body: Record<string, unknown>, userCode: string) {
    const expectedVersion=Number(body.expectedVersion);
    if (!Number.isSafeInteger(expectedVersion) || expectedVersion<0) throw new BadRequestException('결제 내역을 다시 불러와 주세요.');
    const reason=text(body.correctionReason,'정정 사유',2,500);
    const result=await this.repository.correctPayment(idx(customer),idx(payment),this.payment(body),expectedVersion,reason,userCode);
    if (result==='missing') throw new NotFoundException('결제 내역을 찾을 수 없습니다.');
    if (result==='conflict') throw new ConflictException('다른 관리자가 결제 내역을 수정했습니다. 다시 불러와 주세요.');
    return {ok:true};
  }
}
