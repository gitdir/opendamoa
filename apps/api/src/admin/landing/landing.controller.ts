import { Body, Controller, Get, Header, Param, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { AdminGuard } from '../auth/admin.guard';
import { LandingService } from './landing.service';

@UseGuards(AdminGuard)
@Controller('admin/landing-customers')
export class LandingController {
  constructor(private readonly service: LandingService) {}
  @Get('summary') @Header('Cache-Control','private, no-store') summary() { return this.service.summary(); }
  @Get('key-availability') @Header('Cache-Control','private, no-store') availability(@Query('key') key: string, @Query('excludeIdx') excludeIdx?: string) { return this.service.availability(key,excludeIdx); }
  @Get() @Header('Cache-Control','private, no-store') list(@Query() query: Record<string,unknown>) { return this.service.list(query); }
  @Get(':idx') @Header('Cache-Control','private, no-store') one(@Param('idx') idx: string) { return this.service.get(idx); }
  @Post() create(@Body() body: Record<string,unknown>) { return this.service.create(body); }
  @Put(':idx') update(@Param('idx') idx: string,@Body() body: Record<string,unknown>) { return this.service.update(idx,body); }
  @Get(':idx/payments') @Header('Cache-Control','private, no-store') payments(@Param('idx') idx: string) { return this.service.payments(idx); }
  @Post(':idx/payments') addPayment(@Param('idx') idx: string,@Body() body: Record<string,unknown>,@Req() req: {admin:{userCode:string}}) { return this.service.addPayment(idx,body,req.admin.userCode); }
  @Put(':idx/payments/:paymentIdx') correctPayment(@Param('idx') idx: string,@Param('paymentIdx') paymentIdx: string,@Body() body: Record<string,unknown>,@Req() req: {admin:{userCode:string}}) { return this.service.correctPayment(idx,paymentIdx,body,req.admin.userCode); }
}
