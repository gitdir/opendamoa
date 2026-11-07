import { Body, Controller, Delete, ForbiddenException, Get, Param, ParseIntPipe, Post, Put, Req, UseGuards } from '@nestjs/common';
import { AdminGuard } from '../admin/auth/admin.guard';
import { AccountGuard, type AccountRequest } from '../account/account.guard';
import { ManagementService } from './management.service';

@UseGuards(AccountGuard)
@Controller('business-applications')
export class BusinessApplicationController {
  constructor(private readonly management: ManagementService) {}
  @Post() apply(@Req() request: AccountRequest, @Body() body: Record<string, unknown>) { if (request.account!.memberType !== 'business') throw new ForbiddenException('사업자회원만 업체를 신청할 수 있습니다.'); return this.management.apply(request.account!.userIdx, body ?? {}); }
}

@UseGuards(AdminGuard)
@Controller('admin/business-applications')
export class AdminApplicationController {
  constructor(private readonly management: ManagementService) {}
  @Get() list() { return this.management.listApplications(); }
  @Post(':idx/approve') approve(@Param('idx', ParseIntPipe) idx: number, @Req() request: { admin: { userCode: string } }) { return this.management.review(idx, request.admin.userCode, 'approved'); }
  @Post(':idx/reject') reject(@Param('idx', ParseIntPipe) idx: number, @Req() request: { admin: { userCode: string } }) { return this.management.review(idx, request.admin.userCode, 'rejected'); }
}

@UseGuards(AdminGuard)
@Controller('admin/businesses/:idx')
export class AdminManagementController {
  constructor(private readonly management: ManagementService) {}
  @Get('managers') managers(@Param('idx', ParseIntPipe) idx: number) { return this.management.listManagers(idx); }
  @Post('managers') link(@Param('idx', ParseIntPipe) idx: number, @Body() body: { userCode?: string }) { return this.management.linkManager(idx, body?.userCode ?? ''); }
  @Delete('managers/:userCode') unlink(@Param('idx', ParseIntPipe) idx: number, @Param('userCode') userCode: string) { return this.management.unlinkManager(idx, userCode); }
  @Post('suspend') suspend(@Param('idx', ParseIntPipe) idx: number) { return this.management.setOperation(idx, 'suspended'); }
  @Post('reactivate') reactivate(@Param('idx', ParseIntPipe) idx: number) { return this.management.setOperation(idx, 'active'); }
  @Delete() remove(@Param('idx', ParseIntPipe) idx: number) { return this.management.setOperation(idx, 'deleted'); }
}

@UseGuards(AccountGuard)
@Controller('partner/businesses')
export class PartnerBusinessController {
  constructor(private readonly management: ManagementService) {}
  @Get() list(@Req() request: AccountRequest) { return this.management.listManaged(request.account!.userIdx); }
  @Put(':businessCode') update(@Req() request: AccountRequest, @Param('businessCode') code: string, @Body() body: Record<string, unknown>) { return this.management.editManaged(request.account!.userIdx, code, body ?? {}); }
}
