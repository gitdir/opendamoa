import { Body, Controller, Get, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import { AdminGuard, assertTrustedOrigin } from '../admin/auth/admin.guard';
import { cookieToken } from '../admin/auth/admin.guard';
import { VISITOR_COOKIE, VisitService } from './visit.service';

type RequestShape = { method: string; headers: { origin?: string; cookie?: string; 'user-agent'?: string } };
type ResponseShape = { cookie: (name: string, value: string, options: object) => void };

@Controller('visits')
export class VisitController {
  constructor(private readonly visits: VisitService) {}

  @Post()
  async record(@Req() request: RequestShape, @Body() body: { path?: unknown; navigationId?: unknown; referrerDomain?: unknown }, @Res({ passthrough: true }) response: ResponseShape) {
    assertTrustedOrigin(request);
    const visitorCookie = request.headers.cookie?.split(';').map(part => part.trim()).find(part => part.startsWith(`${VISITOR_COOKIE}=`))?.slice(VISITOR_COOKIE.length + 1);
    const result = await this.visits.record(body?.path, body?.navigationId, request.headers['user-agent'], visitorCookie, new Date(), cookieToken(request.headers.cookie), body?.referrerDomain);
    if (result.visitorId) response.cookie(VISITOR_COOKIE, result.visitorId, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/visits', maxAge: 90 * 24 * 60 * 60 * 1000 });
    return { status: result.ignored ? 'ignored' : 'recorded' };
  }
}

@UseGuards(AdminGuard)
@Controller('admin/site-stats')
export class AdminSiteStatsController {
  constructor(private readonly visits: VisitService) {}

  @Get()
  summary() { return this.visits.summary(); }
  @Get('report')
  report(@Query('start') start?: string, @Query('end') end?: string) { return this.visits.report(undefined, start, end); }
}
