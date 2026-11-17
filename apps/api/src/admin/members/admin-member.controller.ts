import { Body, Controller, Get, Param, ParseIntPipe, Put, Query, Req, UseGuards } from '@nestjs/common';
import { AdminGuard } from '../auth/admin.guard';
import { AdminMemberService } from './admin-member.service';

@UseGuards(AdminGuard)
@Controller('admin/members')
export class AdminMemberController {
  constructor(private readonly service: AdminMemberService) {}
  @Get() list(@Query() query: Record<string, unknown>) { return this.service.list(query); }
  @Get(':idx') detail(@Param('idx', ParseIntPipe) idx: number) { return this.service.detail(idx); }
  @Put(':idx') update(@Param('idx', ParseIntPipe) idx: number, @Body() body: Record<string, unknown>, @Req() request: { admin: { userCode: string } }) { return this.service.update(idx, body, request.admin.userCode); }
  @Put(':idx/password') changePassword(@Param('idx', ParseIntPipe) idx: number, @Body() body: Record<string, unknown>) { return this.service.changePassword(idx, body); }
}
