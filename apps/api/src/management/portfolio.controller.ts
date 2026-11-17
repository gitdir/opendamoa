import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Put, Query, Req, UploadedFiles, UseGuards, UseInterceptors } from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import type { BusinessImageFile } from './business-image-storage';
import { AdminGuard } from '../admin/auth/admin.guard';
import { AccountGuard, type AccountRequest } from '../account/account.guard';
import { ManagementService } from './management.service';
import { PortfolioService } from './portfolio.service';

@UseGuards(AdminGuard)
@Controller('admin/businesses/:businessIdx/portfolios')
export class AdminBusinessPortfolioController {
  constructor(private readonly portfolios: PortfolioService) {}
  @Get() list(@Param('businessIdx', ParseIntPipe) idx: number) { return this.portfolios.list(idx); }
  @Post() @UseInterceptors(FilesInterceptor('images',5,{limits:{fileSize:5*1024*1024,files:5}})) create(@Param('businessIdx', ParseIntPipe) idx: number, @Body() body: Record<string, unknown>, @UploadedFiles() files:BusinessImageFile[] = []) { return this.portfolios.create(idx, body ?? {}, files); }
}

@UseGuards(AdminGuard)
@Controller('admin/portfolios')
export class AdminPortfolioController {
  constructor(private readonly portfolios: PortfolioService) {}
  @Get('options') options(@Query('businessIdx') businessIdx?:string) { return this.portfolios.adminOptions(businessIdx); }
  @Get() list(@Query('page') page?:string,@Query('businessIdx') businessIdx?:string,@Query('q') q?:string,@Query('visibility') visibility?:string,@Query('sort') sort?:string) { return this.portfolios.listAdmin(page,businessIdx,q,visibility,sort); }
  @Put(':idx') @UseInterceptors(FilesInterceptor('images',5,{limits:{fileSize:5*1024*1024,files:5}})) update(@Param('idx', ParseIntPipe) idx: number, @Body() body: Record<string, unknown>, @UploadedFiles() files:BusinessImageFile[] = []) { return this.portfolios.update(idx, body ?? {}, undefined, files); }
  @Post(':idx/visibility') visibility(@Param('idx', ParseIntPipe) idx: number, @Body() body: { status?: string }) { return this.portfolios.visibility(idx, body?.status ?? ''); }
  @Delete(':idx') remove(@Param('idx', ParseIntPipe) idx: number) { return this.portfolios.remove(idx); }
}

@UseGuards(AccountGuard)
@Controller('partner/portfolio-options')
export class PartnerPortfolioOptionsController {
  constructor(private readonly portfolios:PortfolioService,private readonly management:ManagementService){}
  @Get() async options(@Req() request:AccountRequest,@Query('businessCode') code?:string) { const idx=code?await this.management.managedIdx(request.account!.userIdx,code):null;return this.portfolios.optionsForBusiness(idx); }
}

@UseGuards(AccountGuard)
@Controller('partner/businesses/:businessCode/portfolios')
export class PartnerBusinessPortfolioController {
  constructor(private readonly portfolios: PortfolioService, private readonly management: ManagementService) {}
  @Get() async list(@Req() request: AccountRequest, @Param('businessCode') code: string) { const idx = await this.management.managedIdx(request.account!.userIdx, code); return this.portfolios.listPartner(request.account!.userIdx, idx); }
  @Post() @UseInterceptors(FilesInterceptor('images',5,{limits:{fileSize:5*1024*1024,files:5}})) async create(@Req() request: AccountRequest, @Param('businessCode') code: string, @Body() body: Record<string, unknown>, @UploadedFiles() files:BusinessImageFile[] = []) { const idx = await this.management.managedIdx(request.account!.userIdx, code); return this.portfolios.createPartner(request.account!.userIdx, idx, body ?? {}, files); }
}

@UseGuards(AccountGuard)
@Controller('partner/portfolios')
export class PartnerPortfolioController {
  constructor(private readonly portfolios: PortfolioService) {}
  @Put(':idx') @UseInterceptors(FilesInterceptor('images',5,{limits:{fileSize:5*1024*1024,files:5}})) update(@Req() request: AccountRequest, @Param('idx', ParseIntPipe) idx: number, @Body() body: Record<string, unknown>, @UploadedFiles() files:BusinessImageFile[] = []) { return this.portfolios.update(idx, body ?? {}, request.account!.userIdx, files); }
  @Post(':idx/visibility') visibility(@Req() request: AccountRequest, @Param('idx', ParseIntPipe) idx: number, @Body() body: { status?: string }) { return this.portfolios.visibility(idx, body?.status ?? '', request.account!.userIdx); }
  @Delete(':idx') remove(@Req() request: AccountRequest, @Param('idx', ParseIntPipe) idx: number) { return this.portfolios.remove(idx, request.account!.userIdx); }
}
