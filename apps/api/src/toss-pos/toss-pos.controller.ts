import { Body, Controller, Get, Header, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { AdminGuard, assertTrustedOrigin } from '../admin/auth/admin.guard';
import { TossPosService } from './toss-pos.service';

@Controller('toss-pos/consultations')
export class PublicTossPosController {
  constructor(private readonly service: TossPosService) {}
  @Post()
  submit(@Body() body: Record<string, unknown>, @Req() request: { method: string; headers: { origin?: string; 'user-agent'?: string }; ip?: string }) {
    assertTrustedOrigin(request);
    return this.service.submit(body,request.headers['user-agent'],request.ip);
  }
  @Post('landing')
  submitLanding(@Body() body: Record<string, unknown>, @Req() request: { method: string; headers: { origin?: string; 'user-agent'?: string }; ip?: string }) {
    assertTrustedOrigin(request);
    return this.service.submitLanding(body, request.headers['user-agent'], request.ip);
  }
}

@UseGuards(AdminGuard)
@Controller('admin/toss-pos/consultations')
export class AdminTossPosController {
  constructor(private readonly service: TossPosService) {}
  @Get()
  @Header('Cache-Control', 'private, no-store')
  list(@Query() query: Record<string, unknown>) { return this.service.list(query); }
  @Put('statuses')
  bulk(@Body() body: unknown, @Req() request: { admin: { userCode: string } }) { return this.service.bulk(body,request.admin.userCode); }
}
