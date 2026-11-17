import { Injectable } from '@nestjs/common';
import { sql, type Kysely } from 'kysely';
import { DatabaseService } from '../../database/database.service';

export type LandingInput = { businessName: string; contactName: string; phoneEncrypted: string; phoneLast4: string; email: string | null; businessKey: string; tossEvent: boolean; serviceStartDate: string; serviceEndDate: string; billingCycle: string | null; nextPaymentDate: string | null; acquisitionSource: string; statusCode: string; memo: string | null };
export type PaymentInput = { paymentDate: string; amountKrw: number; appliedStartDate: string; appliedEndDate: string; billingCycle: string; memo: string | null };
type Executor = Kysely<Record<string, never>>;

@Injectable()
export class LandingRepository {
  constructor(private readonly database: DatabaseService) {}
  private get db() { return this.database.db; }

  async summary(today: string, in30: string) {
    const result = await sql<{ total: number; active: number; ended: number; expiring: number }>`SELECT COUNT(*) total, COALESCE(SUM(status_code='active' AND service_end_date >= ${today}),0) active, COALESCE(SUM(status_code='ended' OR service_end_date < ${today}),0) ended, COALESCE(SUM(status_code='active' AND service_end_date BETWEEN ${today} AND ${in30}),0) expiring FROM landing_customers`.execute(this.db);
    const row = result.rows[0];
    return { total: Number(row?.total ?? 0), active: Number(row?.active ?? 0), ended: Number(row?.ended ?? 0), expiring: Number(row?.expiring ?? 0) };
  }

  async keyExists(key: string, excludeIdx?: number) {
    const result = await sql<{ idx: number }>`SELECT idx FROM landing_customers WHERE business_key=${key} ${excludeIdx ? sql`AND idx<>${excludeIdx}` : sql``} LIMIT 1`.execute(this.db);
    return result.rows.length > 0;
  }

  async list(input: { page: number; search: string; status: string; tossEvent: string; expiring: boolean; source: string; sort: string; today: string; in30: string }) {
    const { page, search, status, tossEvent, expiring, source, sort, today, in30 } = input;
    const needle = `%${search.replace(/[\\%_]/g, '\\$&')}%`;
    const searchClause = !search ? sql`` : /^\d{4}$/.test(search) ? sql`AND c.mobile_phone_last4=${search}` : sql`AND (c.business_name LIKE ${needle} OR c.business_key LIKE ${needle} OR c.contact_name LIKE ${needle})`;
    const statusClause = status === 'active' ? sql`AND c.status_code='active' AND c.service_end_date >= ${today}` : status === 'ended' ? sql`AND (c.status_code='ended' OR c.service_end_date < ${today})` : sql``;
    const eventClause = tossEvent === 'true' ? sql`AND c.toss_event=1` : tossEvent === 'false' ? sql`AND c.toss_event=0` : sql``;
    const expiryClause = expiring ? sql`AND c.status_code='active' AND c.service_end_date BETWEEN ${today} AND ${in30}` : sql``;
    const sourceClause = source ? sql`AND c.acquisition_source=${source}` : sql``;
    const where = sql`${searchClause} ${statusClause} ${eventClause} ${expiryClause} ${sourceClause}`;
    const count = await sql<{ total: number }>`SELECT COUNT(*) total FROM landing_customers c WHERE 1=1 ${where}`.execute(this.db);
    const order = sort === 'expiration_asc' ? sql`c.service_end_date ASC, c.idx DESC` : sort === 'expiration_desc' ? sql`c.service_end_date DESC, c.idx DESC` : sort === 'latest_payment' ? sql`p.latest_payment_date DESC, c.idx DESC` : sql`c.idx DESC`;
    const rows = await sql<Record<string, unknown>>`SELECT c.idx, c.business_name businessName, c.contact_name contactName, c.mobile_phone_encrypted phoneEncrypted, c.email, c.business_key businessKey, c.toss_event tossEvent, DATE_FORMAT(c.service_start_date,'%Y-%m-%d') serviceStartDate, DATE_FORMAT(c.service_end_date,'%Y-%m-%d') serviceEndDate, c.billing_cycle billingCycle, DATE_FORMAT(c.next_payment_date,'%Y-%m-%d') nextPaymentDate, c.acquisition_source acquisitionSource, c.status_code statusCode, c.memo, DATE_FORMAT(p.latest_payment_date,'%Y-%m-%d') latestPaymentDate, COALESCE(p.total_paid,0) totalPaid FROM landing_customers c LEFT JOIN (SELECT landing_customer_idx, MAX(payment_date) latest_payment_date, SUM(amount_krw) total_paid FROM landing_customer_payments GROUP BY landing_customer_idx) p ON p.landing_customer_idx=c.idx WHERE 1=1 ${where} ORDER BY ${order} LIMIT 20 OFFSET ${(page-1)*20}`.execute(this.db);
    return { items: rows.rows, total: Number(count.rows[0]?.total ?? 0), page, pageSize: 20 };
  }

  async one(idx: number) {
    const result = await sql<Record<string, unknown>>`SELECT c.idx, c.business_name businessName, c.contact_name contactName, c.mobile_phone_encrypted phoneEncrypted, c.email, c.business_key businessKey, c.toss_event tossEvent, DATE_FORMAT(c.service_start_date,'%Y-%m-%d') serviceStartDate, DATE_FORMAT(c.service_end_date,'%Y-%m-%d') serviceEndDate, c.billing_cycle billingCycle, DATE_FORMAT(c.next_payment_date,'%Y-%m-%d') nextPaymentDate, c.acquisition_source acquisitionSource, c.status_code statusCode, c.memo, DATE_FORMAT(p.latest_payment_date,'%Y-%m-%d') latestPaymentDate, COALESCE(p.total_paid,0) totalPaid FROM landing_customers c LEFT JOIN (SELECT landing_customer_idx, MAX(payment_date) latest_payment_date, SUM(amount_krw) total_paid FROM landing_customer_payments GROUP BY landing_customer_idx) p ON p.landing_customer_idx=c.idx WHERE c.idx=${idx}`.execute(this.db);
    return result.rows[0] ?? null;
  }

  async create(v: LandingInput) {
    const result = await sql<{ insertId: bigint }>`INSERT INTO landing_customers (business_name,contact_name,mobile_phone_encrypted,mobile_phone_last4,email,business_key,toss_event,service_start_date,service_end_date,billing_cycle,next_payment_date,acquisition_source,status_code,memo) VALUES (${v.businessName},${v.contactName},${v.phoneEncrypted},${v.phoneLast4},${v.email},${v.businessKey},${v.tossEvent ? 1 : 0},${v.serviceStartDate},${v.serviceEndDate},${v.billingCycle},${v.nextPaymentDate},${v.acquisitionSource},${v.statusCode},${v.memo})`.execute(this.db);
    return Number(result.insertId);
  }

  async update(idx: number, v: LandingInput) {
    await sql`UPDATE landing_customers SET business_name=${v.businessName},contact_name=${v.contactName},mobile_phone_encrypted=${v.phoneEncrypted},mobile_phone_last4=${v.phoneLast4},email=${v.email},toss_event=${v.tossEvent ? 1 : 0},service_start_date=${v.serviceStartDate},service_end_date=${v.serviceEndDate},billing_cycle=${v.billingCycle},next_payment_date=${v.nextPaymentDate},acquisition_source=${v.acquisitionSource},status_code=${v.statusCode},memo=${v.memo} WHERE idx=${idx}`.execute(this.db);
  }

  async payments(idx: number) {
    const result = await sql<Record<string, unknown>>`SELECT idx, DATE_FORMAT(payment_date,'%Y-%m-%d') paymentDate, amount_krw amountKrw, DATE_FORMAT(applied_start_date,'%Y-%m-%d') appliedStartDate, DATE_FORMAT(applied_end_date,'%Y-%m-%d') appliedEndDate, billing_cycle billingCycle, memo, correction_reason correctionReason, version FROM landing_customer_payments WHERE landing_customer_idx=${idx} ORDER BY payment_date DESC, idx DESC`.execute(this.db);
    return result.rows;
  }

  async addPayment(idx: number, v: PaymentInput, userCode: string) {
    return this.db.transaction().execute(async trx => {
      const user = await this.adminIdx(trx, userCode);
      const exists = await sql`SELECT idx FROM landing_customers WHERE idx=${idx} FOR UPDATE`.execute(trx);
      if (!exists.rows.length) return null;
      const result = await sql<{ insertId: bigint }>`INSERT INTO landing_customer_payments (landing_customer_idx,payment_date,amount_krw,applied_start_date,applied_end_date,billing_cycle,memo,created_by_user_idx,updated_by_user_idx) VALUES (${idx},${v.paymentDate},${v.amountKrw},${v.appliedStartDate},${v.appliedEndDate},${v.billingCycle},${v.memo},${user},${user})`.execute(trx);
      return Number(result.insertId);
    });
  }

  async correctPayment(customerIdx: number, paymentIdx: number, v: PaymentInput, expectedVersion: number, reason: string, userCode: string) {
    return this.db.transaction().execute(async trx => {
      const user = await this.adminIdx(trx, userCode);
      const old = await sql<{ version: number }>`SELECT version FROM landing_customer_payments WHERE idx=${paymentIdx} AND landing_customer_idx=${customerIdx} FOR UPDATE`.execute(trx);
      if (!old.rows.length) return 'missing';
      if (Number(old.rows[0].version) !== expectedVersion) return 'conflict';
      await sql`UPDATE landing_customer_payments SET payment_date=${v.paymentDate},amount_krw=${v.amountKrw},applied_start_date=${v.appliedStartDate},applied_end_date=${v.appliedEndDate},billing_cycle=${v.billingCycle},memo=${v.memo},correction_reason=${reason},version=version+1,updated_by_user_idx=${user} WHERE idx=${paymentIdx}`.execute(trx);
      return 'ok';
    });
  }

  private async adminIdx(db: Executor, userCode: string) {
    const result = await sql<{ idx: number }>`SELECT idx FROM users WHERE user_code=${userCode} AND role_code='admin' AND status_code='active' LIMIT 1`.execute(db);
    if (!result.rows.length) throw new Error('Administrator session is unavailable');
    return Number(result.rows[0].idx);
  }
}
