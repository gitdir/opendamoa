import { BadRequestException, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { VisitRepository } from './visit.repository';
import { AuthService } from '../admin/auth/auth.service';

export const VISITOR_COOKIE = 'opendamoa_visitor';
const publicPaths = new Set(['/', '/match', '/search', '/signs', '/signs/portfolio', '/pos', '/privacy', '/terms', '/websites', '/stories']);
const businessDetailPath = /^\/business\/[A-Za-z0-9]{12}$/;
const publicContentPath = /^\/(?:pages|boards|categories)\/[a-z0-9][a-z0-9-]{0,79}(?:\/[a-z0-9][a-z0-9-]{0,79})?$/;
const botPattern = /bot|crawler|spider|slurp|headless|monitor|uptime|curl|wget|python-requests/i;

export function seoulDate(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}

export function visitDays(now: Date): { yesterday: string; today: string } {
  return { yesterday: seoulDate(new Date(now.getTime() - 24 * 60 * 60 * 1000)), today: seoulDate(now) };
}

@Injectable()
export class VisitService {
  constructor(private readonly repository: VisitRepository, private readonly auth: AuthService) {}

  async record(path: unknown, navigationId: unknown, userAgent: string | undefined, visitorCookie: string | undefined, now = new Date(), sessionToken?: string, referrerDomain?: unknown) {
    if (typeof path === 'string' && (path === '/odadmin' || path.startsWith('/odadmin/'))) return { ignored: true, visitorId: null };
    if (typeof path !== 'string' || !(publicPaths.has(path) || businessDetailPath.test(path) || publicContentPath.test(path)) || typeof navigationId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(navigationId)) throw new BadRequestException('방문 기록 입력값을 확인하세요.');
    if (!userAgent || botPattern.test(userAgent)) return { ignored: true, visitorId: null };
    // 공개 페이지에서도 활성 관리자 세션의 조회는 통계에 남기지 않는다.
    if (sessionToken && await this.auth.isAdminSession(sessionToken)) return { ignored: true, visitorId: null };
    const visitorId = visitorCookie && /^[0-9a-f]{32}$/.test(visitorCookie) ? visitorCookie : randomBytes(16).toString('hex');
    const visitorHash = createHash('sha256').update(visitorId).digest('hex');
    if (await this.repository.recentCount(visitorHash) >= 60) throw new HttpException('방문 기록 요청이 너무 많습니다.', HttpStatus.TOO_MANY_REQUESTS);
    const domain = typeof referrerDomain === 'string' && /^[a-z0-9.-]{0,253}$/i.test(referrerDomain) ? referrerDomain.toLowerCase() : '';
    const matches = (name: string) => domain === name || domain.endsWith(`.${name}`);
    const siteDomain = new URL(process.env.WEB_ORIGIN ?? 'http://localhost:81').hostname.toLowerCase();
    const source = !domain || domain === siteDomain || matches('localhost') || domain === '127.0.0.1' ? 'direct' : matches('naver.com') ? 'naver' : matches('google.com') || matches('google.co.kr') ? 'google' : matches('daum.net') || matches('kakao.com') ? 'daum_kakao' : 'other';
    await this.repository.record(seoulDate(now), visitorHash, navigationId, path, source);
    return { ignored: false, visitorId: visitorCookie === visitorId ? null : visitorId };
  }

  async summary(now = new Date()) {
    const { yesterday, today } = visitDays(now);
    const rows = await this.repository.totals([yesterday, today]);
    const byDate = new Map(rows.map(row => [row.visitDate, row]));
    return { yesterday: { uv: byDate.get(yesterday)?.uv ?? 0, pv: byDate.get(yesterday)?.pv ?? 0 }, today: { uv: byDate.get(today)?.uv ?? 0, pv: byDate.get(today)?.pv ?? 0 } };
  }
  async dashboardVisits(now = new Date()) {
    const today = seoulDate(now);
    const todayMillis = Date.parse(`${today}T00:00:00Z`);
    const dates = Array.from({ length: 7 }, (_, index) => new Date(todayMillis - (6 - index) * 86400000).toISOString().slice(0, 10));
    const endDate = new Date(todayMillis + 86400000).toISOString().slice(0, 10);
    const [rows, weeklyUv] = await Promise.all([this.repository.totals(dates), this.repository.uniqueVisitors(dates[0], endDate)]);
    const byDate = new Map(rows.map(row => [row.visitDate, row]));
    const daily = dates.map(date => ({ date, uv: Number(byDate.get(date)?.uv ?? 0), pv: Number(byDate.get(date)?.pv ?? 0) }));
    return { today: daily[6], last7Days: { uv: weeklyUv, pv: daily.reduce((sum, row) => sum + row.pv, 0) }, daily };
  }

  async report(now = new Date(), start?: string, end?: string) {
    const today = seoulDate(now);
    const dayMs = 86400000;
    const dateText = (value: number) => new Date(value).toISOString().slice(0, 10);
    const todayMs = Date.parse(`${today}T00:00:00Z`);
    const startMs = start === undefined ? todayMs - 29 * dayMs : Date.parse(`${start}T00:00:00Z`);
    const endMs = end === undefined ? todayMs : Date.parse(`${end}T00:00:00Z`);
    const days = (endMs - startMs) / dayMs + 1;
    if ((start === undefined) !== (end === undefined)
      || !Number.isFinite(days) || days < 1 || days > 366 || endMs > todayMs
      || (start !== undefined && dateText(startMs) !== start)
      || (end !== undefined && dateText(endMs) !== end)) {
      throw new BadRequestException('조회 기간은 오늘까지의 날짜로 최대 366일을 선택해 주세요.');
    }
    const dates = Array.from({ length: days }, (_, index) => dateText(startMs + index * dayMs));
    const endExclusive = endMs + dayMs;
    // 선택한 종료일 전체를 포함하도록 한국 시간 기준 다음 날 자정을 상한으로 사용한다.
    const mysqlUtc = (value: number) => new Date(value - 9 * 3600000).toISOString().slice(0, 19).replace('T', ' ');
    const raw = await this.repository.report(dates[0], dateText(endExclusive), mysqlUtc(startMs), mysqlUtc(endExclusive));
    const byDate = new Map(raw.daily.map(row => [row.date, row]));
    const daily = dates.map(date => ({ date, uv: Number(byDate.get(date)?.uv ?? 0), pv: Number(byDate.get(date)?.pv ?? 0) }));
    const pv = daily.reduce((sum, row) => sum + row.pv, 0);
    const eventCount = (type: string) => Number(raw.events.find(row => row.type === type)?.count ?? 0);
    const general = Number(raw.members.find(row => row.type === 'general')?.count ?? 0);
    const business = Number(raw.members.find(row => row.type === 'business')?.count ?? 0);
    return { period: { start: dates[0], end: dates[days - 1], days }, summary: { uv: raw.uv, pv, detailViews: eventCount('detail_view'), phoneClicks: eventCount('phone_click'), minihomeViews: eventCount('minihome_view'), averageDailyVisitors: daily.reduce((sum, row) => sum + row.uv, 0) / days, pagesPerVisitor: raw.uv ? pv / raw.uv : 0, newMembers: general + business, generalMembers: general, businessMembers: business }, daily, pages: raw.pages.map(row => ({ path: row.path, pv: Number(row.pv), share: pv ? Number(row.pv) / pv : 0 })), sources: raw.sources.map(row => ({ source: row.source ?? 'uncollected', count: Number(row.count) })), topViews: raw.topViews.map(row => ({ ...row, count: Number(row.count) })), topCalls: raw.topCalls.map(row => ({ ...row, count: Number(row.count) })), operations: Object.fromEntries(Object.entries(raw.operations ?? {}).map(([key, value]) => [key, Number(value)])) };
  }
}
