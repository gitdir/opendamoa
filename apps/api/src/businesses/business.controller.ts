import { Body, Controller, Get, Param, Post, Query, Req } from '@nestjs/common';
import { assertTrustedOrigin, cookieToken } from '../admin/auth/admin.guard';
import { BusinessEventService } from './business-event.service';
import { BusinessService } from './business.service';

@Controller('businesses')
export class BusinessController {
  constructor(private readonly service: BusinessService, private readonly events: BusinessEventService) {}

  @Get()
  list(@Query() query: Record<string, unknown>) { return this.service.list(query); }

  @Get('search')
  search(@Query() query: Record<string, unknown>) { return this.service.list(query, true); }

  @Get('sign-filters')
  signFilters() { return this.service.signFilters(); }

  @Get('regions')
  regions() { return this.service.regions(); }

  @Get('mini-homes/:code')
  miniHome(@Param('code') code: string) { return this.service.miniHome(code); }

  @Get(':business_code/portfolios')
  portfolios(@Param('business_code') code: string) { return this.service.portfolios(code); }

  @Get(':business_code')
  detail(@Param('business_code') code: string) { return this.service.detail(code); }

  @Post(':business_code/events')
  recordEvent(@Param('business_code') code: string, @Body() body: { eventType?: unknown; eventId?: unknown; source?: unknown }, @Req() request: { method: string; headers: { origin?: string; 'user-agent'?: string; cookie?: string }; ip?: string }) {
    assertTrustedOrigin(request);
    return this.events.record(code, body?.eventType, body?.eventId, body?.source, request.headers['user-agent'], request.ip, cookieToken(request.headers.cookie));
  }
}
