import { BadRequestException, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { BusinessEventRepository } from './business-event.repository';

const botPattern = /bot|crawler|spider|slurp|headless|monitor|uptime|curl|wget|python-requests/i;
const ipSalt = randomBytes(16);
const recent = new Map<string, { count: number; resetAt: number }>();

@Injectable()
export class BusinessEventService {
  constructor(private readonly repository: BusinessEventRepository) {}

  async record(code: string, eventType: unknown, eventId: unknown, userAgent: string | undefined, ip: string | undefined) {
    if (!/^[A-Za-z0-9]{12}$/.test(code) || !['detail_view', 'phone_click'].includes(String(eventType)) || typeof eventId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(eventId)) {
      throw new BadRequestException('업체 통계 입력값이 올바르지 않습니다.');
    }
    if (!userAgent || botPattern.test(userAgent)) return { recorded: false };
    // 원시 IP는 보관하지 않고 프로세스별 해시로 단순 요청 폭주만 제한한다.
    const bucket = createHash('sha256').update(ipSalt).update(ip ?? 'unknown').digest('hex');
    const now = Date.now();
    const state = recent.get(bucket);
    const count = state && state.resetAt > now ? state.count : 0;
    if (count >= 120) throw new HttpException('요청이 너무 많습니다.', HttpStatus.TOO_MANY_REQUESTS);
    recent.set(bucket, { count: count + 1, resetAt: state && state.resetAt > now ? state.resetAt : now + 60_000 });
    if (recent.size > 10000) for (const [key, item] of recent) if (item.resetAt <= now) recent.delete(key);
    return { recorded: await this.repository.record(code, eventType as 'detail_view' | 'phone_click', eventId) };
  }
}
