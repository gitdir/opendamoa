import { BadRequestException, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { VisitRepository } from './visit.repository';

export const VISITOR_COOKIE = 'opendamoa_visitor';
const publicPaths = new Set(['/', '/match', '/search', '/signs', '/privacy', '/terms']);
const businessDetailPath = /^\/business\/[A-Za-z0-9]{12}$/;
const botPattern = /bot|crawler|spider|slurp|headless|monitor|uptime|curl|wget|python-requests/i;

export function seoulDate(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}

export function visitDays(now: Date): { yesterday: string; today: string } {
  return { yesterday: seoulDate(new Date(now.getTime() - 24 * 60 * 60 * 1000)), today: seoulDate(now) };
}

@Injectable()
export class VisitService {
  constructor(private readonly repository: VisitRepository) {}

  async record(path: unknown, navigationId: unknown, userAgent: string | undefined, visitorCookie: string | undefined, now = new Date()) {
    if (typeof path !== 'string' || !(publicPaths.has(path) || businessDetailPath.test(path)) || typeof navigationId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(navigationId)) throw new BadRequestException('방문 기록 입력값을 확인하세요.');
    if (!userAgent || botPattern.test(userAgent)) return { ignored: true, visitorId: null };
    const visitorId = visitorCookie && /^[0-9a-f]{32}$/.test(visitorCookie) ? visitorCookie : randomBytes(16).toString('hex');
    const visitorHash = createHash('sha256').update(visitorId).digest('hex');
    if (await this.repository.recentCount(visitorHash) >= 60) throw new HttpException('방문 기록 요청이 너무 많습니다.', HttpStatus.TOO_MANY_REQUESTS);
    await this.repository.record(seoulDate(now), visitorHash, navigationId, path);
    return { ignored: false, visitorId: visitorCookie === visitorId ? null : visitorId };
  }

  async summary(now = new Date()) {
    const { yesterday, today } = visitDays(now);
    const rows = await this.repository.totals([yesterday, today]);
    const byDate = new Map(rows.map(row => [row.visitDate, row]));
    return { yesterday: { uv: byDate.get(yesterday)?.uv ?? 0, pv: byDate.get(yesterday)?.pv ?? 0 }, today: { uv: byDate.get(today)?.uv ?? 0, pv: byDate.get(today)?.pv ?? 0 } };
  }
}
