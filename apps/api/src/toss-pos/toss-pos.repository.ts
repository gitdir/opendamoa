import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { sql, type Transaction } from 'kysely';
import { DatabaseService } from '../database/database.service';
import { decryptMobilePhone, getMobilePhoneLast4 } from './mobile-phone';

export type LeadInput = { requestId: string; storeOpenStatus: string; tossPosUsage: string; businessName: string; openingRegion: string; contactName: string; normalizedPhone: string; mobilePhoneEncrypted: string; mobilePhoneLast4: string; inquiryContent: string | null };
export type LandingLeadInput = { requestId: string; storeOpenStatus: string; storeStage: string; tossPosUsage: string; businessRegistrationNumber: string; industry: string; contactName: string; normalizedPhone: string; mobilePhoneEncrypted: string; mobilePhoneLast4: string; inquiryContent: string | null; submittedIp: string | null };
export type LeadFilters = { search: string; status: string; fromUtc: string | null; toUtc: string | null; page: number };
type LeadRow = { idx:number; storeOpenStatus:string; storeStage:string|null; tossPosUsage:string; businessName:string|null; businessRegistrationNumber:string|null; industry:string|null; openingRegion:string|null; contactName:string; mobilePhoneEncrypted:string|null; mobilePhoneLast4:string|null; inquiryContent:string|null; submittedIp:string|null; privacyConsentAt:string|null; partnerShareConsentAt:string|null; duplicateDaysAgo:number|null; statusCode:string; version:number; createdAt:string };

@Injectable()
export class TossPosRepository {
  constructor(private readonly database: DatabaseService) {}

  private async duplicateSnapshot(trx: Transaction<Record<string, never>>, phone: string, last4: string) {
    const now = (await sql<{ createdAt: string }>`SELECT DATE_FORMAT(UTC_TIMESTAMP(6),'%Y-%m-%d %H:%i:%s.%f') AS createdAt`.execute(trx)).rows[0].createdAt;
    // 끝 네 자리 색인으로 후보만 잠그고, 저장 시점의 직전 동일 전체 번호와 날짜 차이를 확정한다.
    const candidates = (await sql<{ encrypted: string; last4: string; createdAt: string }>`SELECT mobile_phone_encrypted AS encrypted,mobile_phone_last4 AS last4,DATE_FORMAT(created_at,'%Y-%m-%d %H:%i:%s.%f') AS createdAt FROM toss_pos_leads WHERE mobile_phone_last4=${last4} ORDER BY created_at DESC,idx DESC FOR UPDATE`.execute(trx)).rows;
    const day = (value: string) => Date.parse(new Date(Date.parse(`${value.replace(' ', 'T')}Z`) + 9 * 3600000).toISOString().slice(0, 10));
    let days: number | null = null;
    for (const candidate of candidates) {
      try {
        const digits = decryptMobilePhone(candidate.encrypted);
        if (getMobilePhoneLast4(digits) !== candidate.last4 || digits !== phone) continue;
        days = Math.max(0, Math.round((day(now) - day(candidate.createdAt)) / 86400000));
        break;
      } catch { /* 손상된 기존 암호문은 동일 번호로 단정하지 않는다. */ }
    }
    return { now, days };
  }

  async create(input: LeadInput): Promise<string> {
    return this.database.db.transaction().execute(async trx => {
      const { now, days } = await this.duplicateSnapshot(trx, input.normalizedPhone, input.mobilePhoneLast4);
      await sql`INSERT INTO toss_pos_leads (request_id,store_open_status,toss_pos_usage,business_name,opening_region,contact_name,mobile_phone_encrypted,mobile_phone_last4,inquiry_content,privacy_consent_at,duplicate_phone_days_ago,created_at,updated_at) VALUES (${input.requestId},${input.storeOpenStatus},${input.tossPosUsage},${input.businessName},${input.openingRegion},${input.contactName},${input.mobilePhoneEncrypted},${input.mobilePhoneLast4},${input.inquiryContent},${now},${days},${now},${now})`.execute(trx);
      return now;
    });
  }

  async createLanding(input: LandingLeadInput): Promise<string> {
    // 중복 표시는 신청을 막지 않고, 같은 사업자등록번호의 직전 28일 접수만 확인합니다.
    return this.database.db.transaction().execute(async trx => {
      const { now, days } = await this.duplicateSnapshot(trx, input.normalizedPhone, input.mobilePhoneLast4);
      const previous = await sql<{ found: number }>`SELECT EXISTS(SELECT 1 FROM toss_pos_leads WHERE business_registration_number=${input.businessRegistrationNumber} AND created_at>=${now}-INTERVAL 28 DAY LIMIT 1) AS found`.execute(trx);
      const duplicate = Number(previous.rows[0]?.found ?? 0);
      await sql`INSERT INTO toss_pos_leads (request_id,store_open_status,store_stage,toss_pos_usage,business_registration_number,industry,business_name,opening_region,contact_name,mobile_phone_encrypted,mobile_phone_last4,inquiry_content,submitted_ip,privacy_consent_at,partner_share_consent_at,duplicate_28d,duplicate_phone_days_ago,created_at,updated_at) VALUES (${input.requestId},${input.storeOpenStatus},${input.storeStage},${input.tossPosUsage},${input.businessRegistrationNumber},${input.industry},NULL,NULL,${input.contactName},${input.mobilePhoneEncrypted},${input.mobilePhoneLast4},${input.inquiryContent},${input.submittedIp},${now},${now},${duplicate},${days},${now},${now})`.execute(trx);
      return now;
    });
  }

  async list(filters: LeadFilters) {
    const term = filters.search ? `%${filters.search.replace(/[\\%_]/g, '\\$&')}%` : '';
    const phoneSearch = /^\d{4}$/.test(filters.search);
    const where = sql`WHERE (${filters.search}='' OR ${phoneSearch ? sql`mobile_phone_last4=${filters.search}` : sql`business_name LIKE ${term} OR contact_name LIKE ${term} OR opening_region LIKE ${term}`}) AND (${filters.status}='' OR status_code=${filters.status}) AND (${filters.fromUtc} IS NULL OR created_at>=${filters.fromUtc}) AND (${filters.toUtc} IS NULL OR created_at<${filters.toUtc})`;
    const [count, rows] = await Promise.all([
      sql<{ total: number }>`SELECT COUNT(*) AS total FROM toss_pos_leads ${where}`.execute(this.database.db),
      sql<LeadRow>`SELECT idx,store_open_status AS storeOpenStatus,store_stage AS storeStage,toss_pos_usage AS tossPosUsage,business_name AS businessName,business_registration_number AS businessRegistrationNumber,industry,opening_region AS openingRegion,contact_name AS contactName,mobile_phone_encrypted AS mobilePhoneEncrypted,mobile_phone_last4 AS mobilePhoneLast4,inquiry_content AS inquiryContent,submitted_ip AS submittedIp,DATE_FORMAT(privacy_consent_at,'%Y-%m-%dT%H:%i:%sZ') AS privacyConsentAt,DATE_FORMAT(partner_share_consent_at,'%Y-%m-%dT%H:%i:%sZ') AS partnerShareConsentAt,duplicate_phone_days_ago AS duplicateDaysAgo,status_code AS statusCode,version,DATE_FORMAT(created_at,'%Y-%m-%dT%H:%i:%sZ') AS createdAt FROM toss_pos_leads ${where} ORDER BY created_at DESC,idx DESC LIMIT 20 OFFSET ${(filters.page-1)*20}`.execute(this.database.db),
    ]);
    return { items: rows.rows, total: Number(count.rows[0]?.total ?? 0), page: filters.page, pageSize: 20 };
  }

  async counts(filters: Omit<LeadFilters, 'status' | 'page'>) {
    const term = filters.search ? `%${filters.search.replace(/[\\%_]/g, '\\$&')}%` : '';
    const phoneSearch = /^\d{4}$/.test(filters.search);
    const result = await sql<{ statusCode: string; count: number }>`SELECT status_code AS statusCode,COUNT(*) AS count FROM toss_pos_leads WHERE (${filters.search}='' OR ${phoneSearch ? sql`mobile_phone_last4=${filters.search}` : sql`business_name LIKE ${term} OR contact_name LIKE ${term} OR opening_region LIKE ${term}`}) AND (${filters.fromUtc} IS NULL OR created_at>=${filters.fromUtc}) AND (${filters.toUtc} IS NULL OR created_at<${filters.toUtc}) GROUP BY status_code`.execute(this.database.db);
    return result.rows.map(row => ({ status: row.statusCode, count: Number(row.count) }));
  }

  async bulk(items: Array<{ idx: number; status: string; expectedVersion: number }>, actorCode: string) {
    return this.database.db.transaction().execute(async transaction => {
      const actor = (await sql<{ idx: number }>`SELECT idx FROM users WHERE user_code=${actorCode} AND role_code='admin' AND status_code='active' LIMIT 1`.execute(transaction)).rows[0];
      if (!actor) throw new NotFoundException('관리자 계정을 확인할 수 없습니다.');
      let changed = 0;
      for (const item of [...items].sort((a, b) => a.idx - b.idx)) {
        const row = (await sql<{ statusCode: string; version: number }>`SELECT status_code AS statusCode,version FROM toss_pos_leads WHERE idx=${item.idx} FOR UPDATE`.execute(transaction)).rows[0];
        if (!row) throw new NotFoundException('상담 신청을 찾을 수 없습니다.');
        if (row.version !== item.expectedVersion) throw new ConflictException('다른 관리자가 변경했습니다. 목록을 새로고침해 주세요.');
        if (row.statusCode === item.status) continue;
        await sql`UPDATE toss_pos_leads SET status_code=${item.status},version=version+1,updated_at=UTC_TIMESTAMP(6),status_updated_at=UTC_TIMESTAMP(6),status_updated_by_user_idx=${actor.idx} WHERE idx=${item.idx}`.execute(transaction);
        changed++;
      }
      return { changed };
    });
  }
}
