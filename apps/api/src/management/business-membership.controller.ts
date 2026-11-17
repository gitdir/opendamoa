import { Body, Controller, Get, Header, Param, ParseIntPipe, Post, Put, Query, Req, Res, StreamableFile, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { AccountGuard, type AccountRequest } from '../account/account.guard';
import { AdminGuard, assertTrustedOrigin } from '../admin/auth/admin.guard';
import { BusinessMembershipService } from './business-membership.service';
import { emailProofToken } from '../account/email-verification.service';

type FileShape = { buffer: Buffer; originalname: string; mimetype: string; size: number };
type DownloadResponse = { setHeader: (name: string, value: string) => void };

@Controller('account/business-signup')
export class BusinessSignupController {
  constructor(private readonly service: BusinessMembershipService) {}
  @Get('status') @Header('Cache-Control', 'no-store') status() { return this.service.signupStatus(); }
  @Post()
  @UseInterceptors(FileInterceptor('certificate', { limits: { fileSize: 5 * 1024 * 1024, files: 1 } }))
  async register(@Req() request: AccountRequest, @Body() body: Record<string, unknown>, @UploadedFile() file: FileShape) {
    assertTrustedOrigin(request);
    return this.service.register(body ?? {}, file, emailProofToken(request.headers.cookie, 'business'));
  }
}

@UseGuards(AccountGuard)
@Controller('account/business-application')
export class MemberBusinessApplicationController {
  constructor(private readonly service: BusinessMembershipService) {}
  @Get() @Header('Cache-Control', 'no-store') mine(@Req() request: AccountRequest) { return this.service.mine(request.account!.userIdx); }
  @Get(':idx/certificate') @Header('Cache-Control', 'no-store') async certificate(@Req() request: AccountRequest, @Param('idx', ParseIntPipe) idx: number, @Res({ passthrough: true }) response: DownloadResponse) {
    const file = await this.service.certificate(idx, request.account!.userIdx);
    response.setHeader('Content-Disposition', 'attachment; filename="business-certificate"');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    return new StreamableFile(file.bytes, { type: file.type });
  }
}

@UseGuards(AdminGuard)
@Controller('admin/partner-applications')
export class AdminPartnerApplicationController {
  constructor(private readonly service: BusinessMembershipService) {}
  @Get() list(@Query() query: Record<string, unknown>) { return this.service.list(query); }
  @Get(':idx') detail(@Param('idx', ParseIntPipe) idx: number) { return this.service.detail(idx); }
  @Put(':idx') @UseInterceptors(FileInterceptor('certificate', { limits: { fileSize: 5 * 1024 * 1024, files: 1 } }))
  update(@Param('idx', ParseIntPipe) idx: number, @Req() request: { admin: { userCode: string } }, @Body() body: Record<string, unknown>, @UploadedFile() file?: FileShape) { return this.service.update(idx, request.admin.userCode, body ?? {}, file); }
  @Get(':idx/certificate') async certificate(@Param('idx', ParseIntPipe) idx: number, @Res({ passthrough: true }) response: DownloadResponse) {
    const file = await this.service.certificate(idx);
    response.setHeader('Content-Disposition', 'attachment; filename="business-certificate"');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    return new StreamableFile(file.bytes, { type: file.type });
  }
  @Post(':idx/review') review(@Param('idx', ParseIntPipe) idx: number, @Req() request: { admin: { userCode: string } }, @Body() body: Record<string, unknown>) { return this.service.review(idx, request.admin.userCode, body ?? {}); }
}
