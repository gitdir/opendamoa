import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Put, Req, UseGuards } from '@nestjs/common';
import { AdminGuard } from '../admin/auth/admin.guard';
import { AccountGuard, type AccountRequest } from '../account/account.guard';
import { ManagementService } from './management.service';
import { PortfolioService } from './portfolio.service';

@UseGuards(AdminGuard)
@Controller('admin/businesses/:businessIdx/portfolios')
export class AdminBusinessPortfolioController {
  constructor(private readonly portfolios: PortfolioService) {}
  @Get() list(@Param('businessIdx', ParseIntPipe) idx: number) { return this.portfolios.list(idx); }
  @Post() create(@Param('businessIdx', ParseIntPipe) idx: number, @Body() body: Record<string, unknown>) { return this.portfolios.create(idx, body ?? {}); }
}

@UseGuards(AdminGuard)
@Controller('admin/portfolios')
export class AdminPortfolioController {
  constructor(private readonly portfolios: PortfolioService) {}
  @Put(':idx') update(@Param('idx', ParseIntPipe) idx: number, @Body() body: Record<string, unknown>) { return this.portfolios.update(idx, body ?? {}); }
  @Post(':idx/visibility') visibility(@Param('idx', ParseIntPipe) idx: number, @Body() body: { status?: string }) { return this.portfolios.visibility(idx, body?.status ?? ''); }
  @Delete(':idx') remove(@Param('idx', ParseIntPipe) idx: number) { return this.portfolios.remove(idx); }
}

@UseGuards(AccountGuard)
@Controller('partner/businesses/:businessCode/portfolios')
export class PartnerBusinessPortfolioController {
  constructor(private readonly portfolios: PortfolioService, private readonly management: ManagementService) {}
  @Get() async list(@Req() request: AccountRequest, @Param('businessCode') code: string) { const idx = await this.management.managedIdx(request.account!.userIdx, code); return this.portfolios.listPartner(request.account!.userIdx, idx); }
  @Post() async create(@Req() request: AccountRequest, @Param('businessCode') code: string, @Body() body: Record<string, unknown>) { const idx = await this.management.managedIdx(request.account!.userIdx, code); return this.portfolios.createPartner(request.account!.userIdx, idx, body ?? {}); }
}

@UseGuards(AccountGuard)
@Controller('partner/portfolios')
export class PartnerPortfolioController {
  constructor(private readonly portfolios: PortfolioService) {}
  @Put(':idx') update(@Req() request: AccountRequest, @Param('idx', ParseIntPipe) idx: number, @Body() body: Record<string, unknown>) { return this.portfolios.update(idx, body ?? {}, request.account!.userIdx); }
  @Post(':idx/visibility') visibility(@Req() request: AccountRequest, @Param('idx', ParseIntPipe) idx: number, @Body() body: { status?: string }) { return this.portfolios.visibility(idx, body?.status ?? '', request.account!.userIdx); }
  @Delete(':idx') remove(@Req() request: AccountRequest, @Param('idx', ParseIntPipe) idx: number) { return this.portfolios.remove(idx, request.account!.userIdx); }
}
