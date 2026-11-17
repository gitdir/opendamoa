import { Body, Controller, Get, Param, ParseIntPipe, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { AccountGuard, type AccountRequest } from '../account/account.guard';
import { AdminGuard } from '../admin/auth/admin.guard';
import { PaidService } from './paid.service';

@UseGuards(AccountGuard)
@Controller('partner/paid-businesses')
export class PartnerPaidController {
  constructor(private readonly service: PaidService) {}
  @Get(':businessCode/settings') async settings(@Req() request: AccountRequest, @Param('businessCode') code: string) { await this.service.status(request.account!.userIdx, code); return this.service.settings(); }
  @Get(':businessCode') status(@Req() request: AccountRequest, @Param('businessCode') code: string) { return this.service.status(request.account!.userIdx, code); }
  @Post(':businessCode/applications') apply(@Req() request: AccountRequest, @Param('businessCode') code: string, @Body() body: Record<string, unknown>) { return this.service.apply(request.account!.userIdx, code, body ?? {}); }
}

@UseGuards(AdminGuard)
@Controller('admin/paid-businesses')
export class AdminPaidController {
  constructor(private readonly service: PaidService) {}
  @Get('settings') settings() { return this.service.settings(); }
  @Put('settings') saveSettings(@Req() request: { admin: { userCode: string } }, @Body() body: Record<string, unknown>) { return this.service.updateSettings(body ?? {}, request.admin.userCode); }
  @Get('applications') applications(@Query() query: Record<string, unknown>) { return this.service.applications(query); }
  @Get('applications/:idx/history') history(@Param('idx', ParseIntPipe) idx:number) { return this.service.applicationHistory(idx); }
  @Post('applications/:idx/approve') approve(@Req() request: { admin: { userCode: string } }, @Param('idx', ParseIntPipe) idx: number, @Body() body: Record<string, unknown>) { return this.service.review(idx, request.admin.userCode, 'approve', body ?? {}); }
  @Post('applications/:idx/reject') reject(@Req() request: { admin: { userCode: string } }, @Param('idx', ParseIntPipe) idx: number, @Body() body: Record<string, unknown>) { return this.service.review(idx, request.admin.userCode, 'reject', body ?? {}); }
}
