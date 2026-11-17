import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { sql } from 'kysely';
import { DatabaseService } from '../database/database.service';
import { paidEndDate, seoulDate, servicePeriod } from './paid-period';

type Plan = { periodMonths: number; originalPrice: number; discountAmount: number };
type Settings = { bankName: string; accountNumber: string; accountHolder: string; instructions: string | null };
type Application = { idx: number; businessIdx: number; requestType: string; periodMonths: number; originalPrice: number; discountAmount: number; finalAmount: number; bankName: string; accountNumber: string; accountHolder: string; statusCode: string; businessName: string };
const periods = [3, 6, 12];
const dbDate = (value: Date) => value.toISOString().slice(0, 23).replace('T', ' ');

@Injectable()
export class PaidService {
  constructor(private readonly database: DatabaseService) {}
  private get db() { return this.database.db; }

  async settings() {
    const settings = (await sql<Settings>`SELECT bank_name AS bankName, account_number AS accountNumber, account_holder AS accountHolder, instructions FROM paid_business_settings WHERE idx=1`.execute(this.db)).rows[0];
    const plans = (await sql<Plan>`SELECT period_months AS periodMonths, original_price AS originalPrice, discount_amount AS discountAmount FROM paid_business_plans ORDER BY period_months`.execute(this.db)).rows;
    return { ...settings, plans: plans.map(plan => ({ periodMonths: Number(plan.periodMonths), originalPrice: Number(plan.originalPrice), discountAmount: Number(plan.discountAmount), finalAmount: Number(plan.originalPrice) - Number(plan.discountAmount) })) };
  }

  async updateSettings(input: Record<string, unknown>, actorCode: string) {
    const text = (key: string, max: number, required = true) => {
      const value = input[key];
      if (typeof value !== 'string' || value.trim().length > max || (required && !value.trim())) throw new BadRequestException(`${key} 값을 확인해 주세요.`);
      return value.trim();
    };
    const plans = input.plans;
    if (!Array.isArray(plans) || plans.length !== 3 || !periods.every(period => plans.some((row: Record<string, unknown>) => row?.periodMonths === period))) throw new BadRequestException('3개월, 6개월, 12개월 요금제를 모두 입력해 주세요.');
    for (const plan of plans as Plan[]) if (!Number.isSafeInteger(plan.originalPrice) || plan.originalPrice <= 0 || !Number.isSafeInteger(plan.discountAmount) || plan.discountAmount < 0 || plan.discountAmount >= plan.originalPrice) throw new BadRequestException('요금과 할인 금액을 확인해 주세요.');
    const bankName = text('bankName', 100), accountNumber = text('accountNumber', 100), accountHolder = text('accountHolder', 100), instructions = text('instructions', 2000, false);
    await this.db.transaction().execute(async trx => {
      await sql`UPDATE paid_business_settings SET bank_name=${bankName},account_number=${accountNumber},account_holder=${accountHolder},instructions=${instructions || null},updated_by_user_idx=(SELECT idx FROM users WHERE user_code=${actorCode} AND role_code='admin') WHERE idx=1`.execute(trx);
      for (const plan of plans as Plan[]) await sql`UPDATE paid_business_plans SET original_price=${plan.originalPrice},discount_amount=${plan.discountAmount} WHERE period_months=${plan.periodMonths}`.execute(trx);
    });
    return this.settings();
  }

  async status(userIdx: number, code: string) {
    const business = (await sql<{ idx: number; name: string; paidUntil: string | null; approvalStatus: string; publicationStatus: string }>`SELECT b.idx,b.name,DATE_FORMAT(b.paid_until,'%Y-%m-%dT%H:%i:%s.%fZ') AS paidUntil,b.approval_status AS approvalStatus,b.publication_status AS publicationStatus FROM businesses b JOIN users u ON u.idx=${userIdx} WHERE b.business_code=${code} AND b.operational_status='active' AND u.status_code='active' AND (u.role_code='admin' OR EXISTS (SELECT 1 FROM business_managers bm WHERE bm.business_idx=b.idx AND bm.user_idx=u.idx AND (u.member_type='general' OR (u.member_type='business' AND EXISTS (SELECT 1 FROM partner_applications pa WHERE pa.user_idx=u.idx AND pa.status_code='approved'))))) LIMIT 1`.execute(this.db)).rows[0];
    if (!business) throw new ForbiddenException('이 업체의 유료 신청 권한이 없습니다.');
    const pending = (await sql`SELECT idx,request_type AS requestType,period_months AS periodMonths,original_price AS originalPrice,discount_amount AS discountAmount,final_amount AS finalAmount,depositor_name AS depositorName,bank_name AS bankName,account_number AS accountNumber,account_holder AS accountHolder,instructions,created_at AS createdAt FROM paid_business_applications WHERE business_idx=${business.idx} AND status_code='pending' LIMIT 1`.execute(this.db)).rows[0] ?? null;
    const history=(await sql<{statusCode:string}>`SELECT request_type AS requestType,period_months AS periodMonths,final_amount AS finalAmount,status_code AS statusCode,DATE_FORMAT(service_start_date,'%Y-%m-%d') AS serviceStartDate,DATE_FORMAT(service_end_date,'%Y-%m-%d') AS serviceEndDate,DATE_FORMAT(approved_at,'%Y-%m-%dT%H:%i:%s.%fZ') AS approvedAt,DATE_FORMAT(created_at,'%Y-%m-%dT%H:%i:%s.%fZ') AS createdAt FROM paid_business_applications WHERE business_idx=${business.idx} AND status_code<>'pending' ORDER BY created_at DESC,idx DESC`.execute(this.db)).rows;
    const endDate=paidEndDate(business.paidUntil);
    const today=seoulDate(new Date());
    const daysRemaining=endDate?Math.round((Date.parse(`${endDate}T00:00:00Z`)-Date.parse(`${today}T00:00:00Z`))/86400000)+1:null;
    const previewByMonths=Object.fromEntries(periods.map(months=>{const period=servicePeriod(new Date(),business.paidUntil,months);return [months,{startDate:period.startDate,endDate:period.endDate}];}));
    return { businessCode: code, businessName: business.name, paidUntil: business.paidUntil, paidEndDate:endDate, daysRemaining, hasPaidHistory:Boolean(business.paidUntil)||history.some(item=>item.statusCode==='approved'), pending, history, previewByMonths, eligible: business.approvalStatus === 'approved' && business.publicationStatus === 'published' };
  }

  async apply(userIdx: number, code: string, input: Record<string, unknown>) {
    const status = await this.status(userIdx, code);
    if (!status.eligible) throw new ForbiddenException('승인되고 공개 중인 업체만 유료 등록을 신청할 수 있습니다.');
    const period = Number(input.periodMonths);
    if (!periods.includes(period)) throw new BadRequestException('신청 기간을 선택해 주세요.');
    const depositor = typeof input.depositorName === 'string' ? input.depositorName.trim() : '';
    if (!depositor || depositor.length > 100) throw new BadRequestException('입금자 이름을 입력해 주세요.');
    try {
      await this.db.transaction().execute(async trx => {
        const business = (await sql<{ idx: number; paidUntil:string|null }>`SELECT idx,DATE_FORMAT(paid_until,'%Y-%m-%dT%H:%i:%s.%fZ') AS paidUntil FROM businesses WHERE business_code=${code} AND approval_status='approved' AND publication_status='published' AND operational_status='active' FOR UPDATE`.execute(trx)).rows[0];
        if (!business) throw new ForbiddenException('신청 가능한 업체가 아닙니다.');
        const plan = (await sql<Plan>`SELECT period_months AS periodMonths,original_price AS originalPrice,discount_amount AS discountAmount FROM paid_business_plans WHERE period_months=${period}`.execute(trx)).rows[0];
        const bank = (await sql<Settings>`SELECT bank_name AS bankName,account_number AS accountNumber,account_holder AS accountHolder,instructions FROM paid_business_settings WHERE idx=1`.execute(trx)).rows[0];
        const amount = Number(plan?.originalPrice) - Number(plan?.discountAmount);
        if (!plan || !bank?.bankName || !bank.accountNumber || !bank.accountHolder || amount <= 0) throw new BadRequestException('유료업체 요금 또는 입금 계좌가 아직 설정되지 않았습니다.');
        const previous=(await sql<{idx:number}>`SELECT idx FROM paid_business_applications WHERE business_idx=${business.idx} AND status_code='approved' LIMIT 1`.execute(trx)).rows[0];
        const requestType=business.paidUntil||previous?'renewal':'initial';
        await sql`INSERT INTO paid_business_applications (business_idx,applicant_user_idx,request_type,period_months,original_price,discount_amount,final_amount,depositor_name,bank_name,account_number,account_holder,instructions,created_at,updated_at) VALUES (${business.idx},${userIdx},${requestType},${period},${plan.originalPrice},${plan.discountAmount},${amount},${depositor},${bank.bankName},${bank.accountNumber},${bank.accountHolder},${bank.instructions},UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))`.execute(trx);
      });
    } catch (error) {
      if ((error as { code?: string }).code === 'ER_DUP_ENTRY') throw new ConflictException('이 업체는 이미 입금 대기 중인 신청이 있습니다.');
      throw error;
    }
    return this.status(userIdx, code);
  }

  async applications(query: Record<string, unknown>) {
    const page=Number(query.page??1),keyword=typeof query.keyword==='string'?query.keyword.trim():'',status=query.status??'',requestType=query.requestType??'',from=query.from??'',to=query.to??'';
    if(!Number.isSafeInteger(page)||page<1||page>100000||keyword.length>100||typeof query.keyword!=='undefined'&&typeof query.keyword!=='string'||!['','pending','approved','rejected'].includes(String(status))||!['','initial','renewal'].includes(String(requestType))||typeof from!=='string'||typeof to!=='string'||Boolean(from&&!/^\d{4}-\d{2}-\d{2}$/.test(from))||Boolean(to&&!/^\d{4}-\d{2}-\d{2}$/.test(to))||Boolean(from&&to&&from>to))throw new BadRequestException('검색 조건을 확인해 주세요.');
    const term = `%${keyword.replace(/[!%_]/g, value => `!${value}`)}%`;
    const fromDate=from?new Date(`${from}T00:00:00+09:00`):null,toDate=to?new Date(`${to}T00:00:00+09:00`):null;
    if(fromDate&&(Number.isNaN(fromDate.getTime())||seoulDate(fromDate)!==from)||toDate&&(Number.isNaN(toDate.getTime())||seoulDate(toDate)!==to))throw new BadRequestException('날짜를 확인해 주세요.');
    const start=fromDate?dbDate(fromDate):null;
    const end=toDate?dbDate(new Date(toDate.getTime()+86400000)):null;
    const where = sql`(${status}='' OR a.status_code=${status}) AND (${requestType}='' OR a.request_type=${requestType}) AND (${keyword}='' OR b.name LIKE ${term} ESCAPE '!' OR u.display_name LIKE ${term} ESCAPE '!' OR u.login_id LIKE ${term} ESCAPE '!' OR a.depositor_name LIKE ${term} ESCAPE '!') AND (${start} IS NULL OR a.created_at>=${start}) AND (${end} IS NULL OR a.created_at<${end})`;
    const total = (await sql<{ count: number }>`SELECT COUNT(*) AS count FROM paid_business_applications a JOIN businesses b ON b.idx=a.business_idx JOIN users u ON u.idx=a.applicant_user_idx WHERE ${where}`.execute(this.db)).rows[0]?.count ?? 0;
    type Row={periodMonths:number;statusCode:string;serviceEndDate:string|null;paidUntil:string|null;[key:string]:unknown};
    const rows = (await sql<Row>`SELECT a.idx,a.request_type AS requestType,a.period_months AS periodMonths,a.original_price AS originalPrice,a.discount_amount AS discountAmount,a.final_amount AS finalAmount,a.depositor_name AS depositorName,a.bank_name AS bankName,a.account_number AS accountNumber,a.account_holder AS accountHolder,a.instructions,a.status_code AS statusCode,a.rejection_reason AS rejectionReason,a.admin_note AS adminNote,DATE_FORMAT(a.service_start_date,'%Y-%m-%d') AS serviceStartDate,DATE_FORMAT(a.service_end_date,'%Y-%m-%d') AS serviceEndDate,DATE_FORMAT(a.payment_confirmed_at,'%Y-%m-%dT%H:%i:%s.%fZ') AS paymentConfirmedAt,a.confirmed_amount AS confirmedAmount,DATE_FORMAT(a.approved_at,'%Y-%m-%dT%H:%i:%s.%fZ') AS approvedAt,DATE_FORMAT(a.resulting_paid_until,'%Y-%m-%dT%H:%i:%s.%fZ') AS resultingPaidUntil,DATE_FORMAT(a.created_at,'%Y-%m-%dT%H:%i:%s.%fZ') AS createdAt,DATE_FORMAT(b.paid_until,'%Y-%m-%dT%H:%i:%s.%fZ') AS paidUntil,b.name AS businessName,b.business_code AS businessCode,u.display_name AS applicantName,u.login_id AS applicantLoginId FROM paid_business_applications a JOIN businesses b ON b.idx=a.business_idx JOIN users u ON u.idx=a.applicant_user_idx WHERE ${where} ORDER BY CASE WHEN a.status_code='pending' THEN 0 ELSE 1 END,a.created_at DESC,a.idx DESC LIMIT 20 OFFSET ${(page - 1) * 20}`.execute(this.db)).rows;
    const summary=(await sql<{pending:number;initial:number;renewal:number;processed:number}>`SELECT COUNT(CASE WHEN status_code='pending' THEN 1 END) AS pending,COUNT(CASE WHEN status_code='pending' AND request_type='initial' THEN 1 END) AS initial,COUNT(CASE WHEN status_code='pending' AND request_type='renewal' THEN 1 END) AS renewal,COUNT(CASE WHEN status_code<>'pending' THEN 1 END) AS processed FROM paid_business_applications`.execute(this.db)).rows[0];
    const expiry=(await sql<{expiring14:number;expired:number}>`SELECT COUNT(CASE WHEN paid_until>UTC_TIMESTAMP(6) AND paid_until<=DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 14 DAY) THEN 1 END) AS expiring14,COUNT(CASE WHEN paid_until<=UTC_TIMESTAMP(6) THEN 1 END) AS expired FROM businesses WHERE paid_until IS NOT NULL AND operational_status='active'`.execute(this.db)).rows[0];
    return { rows:rows.map(row=>({...row,currentEndDate:paidEndDate(row.paidUntil),expectedEndDate:row.statusCode==='pending'?servicePeriod(new Date(),row.paidUntil,Number(row.periodMonths)).endDate:row.serviceEndDate})), total:Number(total),page,pageSize:20,totalPages:Math.max(1,Math.ceil(Number(total)/20)),summary:{pending:Number(summary?.pending??0),initial:Number(summary?.initial??0),renewal:Number(summary?.renewal??0),processed:Number(summary?.processed??0),expiring14:Number(expiry?.expiring14??0),expired:Number(expiry?.expired??0)} };
  }

  async applicationHistory(idx:number) {
    const application=(await sql<{businessIdx:number}>`SELECT business_idx AS businessIdx FROM paid_business_applications WHERE idx=${idx} LIMIT 1`.execute(this.db)).rows[0];
    if(!application)throw new NotFoundException('신청 내역이 없습니다.');
    return (await sql`SELECT idx,request_type AS requestType,period_months AS periodMonths,final_amount AS finalAmount,status_code AS statusCode,DATE_FORMAT(service_start_date,'%Y-%m-%d') AS serviceStartDate,DATE_FORMAT(service_end_date,'%Y-%m-%d') AS serviceEndDate,DATE_FORMAT(created_at,'%Y-%m-%dT%H:%i:%s.%fZ') AS createdAt FROM paid_business_applications WHERE business_idx=${application.businessIdx} ORDER BY created_at DESC,idx DESC`.execute(this.db)).rows;
  }

  async review(idx: number, actorCode: string, action: 'approve' | 'reject', body: Record<string, unknown>) {
    if (action === 'approve' && (body.paymentConfirmed !== true || !Number.isSafeInteger(body.confirmedAmount) || Number(body.confirmedAmount) <= 0)) throw new BadRequestException('실제 입금 확인과 확인 금액을 입력해 주세요.');
    const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
    if (action === 'reject' && (!reason || reason.length > 2000)) throw new BadRequestException('반려 사유를 입력해 주세요.');
    const note=typeof body.adminNote==='string'?body.adminNote.trim():'';
    if(note.length>2000||body.adminNote!==undefined&&typeof body.adminNote!=='string')throw new BadRequestException('관리자 메모를 확인해 주세요.');
    return this.db.transaction().execute(async trx => {
      const actor = (await sql<{ idx: number }>`SELECT idx FROM users WHERE user_code=${actorCode} AND role_code='admin' AND status_code='active'`.execute(trx)).rows[0];
      if (!actor) throw new ForbiddenException('관리자 권한이 없습니다.');
      const application = (await sql<Application>`SELECT a.idx,a.business_idx AS businessIdx,a.request_type AS requestType,a.period_months AS periodMonths,a.original_price AS originalPrice,a.discount_amount AS discountAmount,a.final_amount AS finalAmount,a.bank_name AS bankName,a.account_number AS accountNumber,a.account_holder AS accountHolder,a.status_code AS statusCode,b.name AS businessName FROM paid_business_applications a JOIN businesses b ON b.idx=a.business_idx WHERE a.idx=${idx} FOR UPDATE`.execute(trx)).rows[0];
      if (!application) throw new NotFoundException('신청 내역이 없습니다.');
      if (application.statusCode !== 'pending') throw new ConflictException('이미 처리된 신청입니다.');
      if (action === 'reject') {
        await sql`UPDATE paid_business_applications SET status_code='rejected',rejection_reason=${reason},admin_note=${note||null},reviewed_by_user_idx=${actor.idx},updated_at=UTC_TIMESTAMP(6) WHERE idx=${idx}`.execute(trx);
        return { status: 'rejected' };
      }
      if(!periods.includes(Number(application.periodMonths))||!['initial','renewal'].includes(application.requestType)||Number(application.originalPrice)<=0||Number(application.discountAmount)<0||Number(application.finalAmount)!==Number(application.originalPrice)-Number(application.discountAmount)||!application.bankName||!application.accountNumber||!application.accountHolder)throw new ConflictException('신청 당시 요금 또는 입금 정보가 올바르지 않습니다.');
      if (Number(body.confirmedAmount) !== Number(application.finalAmount)) throw new BadRequestException('확인된 입금액이 신청 금액과 다릅니다. 입금 내역을 확인해 주세요.');
      const business = (await sql<{ paidUntil: string | null; approvalStatus: string; publicationStatus: string; operationalStatus: string }>`SELECT DATE_FORMAT(paid_until,'%Y-%m-%dT%H:%i:%s.%fZ') AS paidUntil,approval_status AS approvalStatus,publication_status AS publicationStatus,operational_status AS operationalStatus FROM businesses WHERE idx=${application.businessIdx} FOR UPDATE`.execute(trx)).rows[0];
      if (!business || business.approvalStatus !== 'approved' || business.publicationStatus !== 'published' || business.operationalStatus !== 'active') throw new ForbiddenException('현재 승인 가능한 업체 상태가 아닙니다.');
      const now = new Date();
      const period=servicePeriod(now,business.paidUntil,Number(application.periodMonths));
      await sql`UPDATE businesses SET paid_until=${dbDate(period.exclusiveUntil)} WHERE idx=${application.businessIdx}`.execute(trx);
      await sql`UPDATE paid_business_applications SET status_code='approved',payment_confirmed_at=${dbDate(now)},confirmed_amount=${body.confirmedAmount as number},reviewed_by_user_idx=${actor.idx},approved_at=${dbDate(now)},service_start_date=${period.startDate},service_end_date=${period.endDate},resulting_paid_until=${dbDate(period.exclusiveUntil)},admin_note=${note||null},updated_at=UTC_TIMESTAMP(6) WHERE idx=${idx}`.execute(trx);
      return { status: 'approved', paidUntil:period.exclusiveUntil,serviceStartDate:period.startDate,serviceEndDate:period.endDate };
    });
  }
}
