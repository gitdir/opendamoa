import { BadRequestException, Body, Controller, Delete, Get, Header, Param, ParseIntPipe, Post, Put, Query, Req, Res, StreamableFile, UploadedFile, UploadedFiles, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileFieldsInterceptor, FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import { AdminGuard } from '../admin/auth/admin.guard';
import { AccountGuard, type AccountRequest } from '../account/account.guard';
import { ManagementService } from './management.service';
import type { BusinessImageFile } from './business-image-storage';

function profileBody(body: Record<string, unknown>) {
  if (typeof body.profile !== 'string') return body;
  try { const parsed: unknown = JSON.parse(body.profile); if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed as Record<string, unknown>; }
  catch { /* Invalid JSON is reported below. */ }
  throw new BadRequestException('업체 입력 정보를 확인해 주세요.');
}

@Controller('business-images')
export class BusinessImageController {
  constructor(private readonly management: ManagementService) {}
  @Get(':key') @Header('Cache-Control', 'no-store')
  async read(@Param('key') key: string, @Res({ passthrough: true }) response: { setHeader: (name: string, value: string) => void }) {
    const file = await this.management.publicImage(key);
    response.setHeader('X-Content-Type-Options', 'nosniff');
    return new StreamableFile(file.buffer, { type: file.mime });
  }
}

@Controller('uploads/legacy/signshops')
export class LegacySignImageController {
  constructor(private readonly management: ManagementService) {}
  @Get(':kind/:key') @Header('Cache-Control', 'no-store')
  async read(@Param('kind') kind: string, @Param('key') key: string, @Res({ passthrough: true }) response: { setHeader: (name: string, value: string) => void }) {
    const file = await this.management.publicLegacySignImage(kind, key);
    response.setHeader('X-Content-Type-Options', 'nosniff');
    return new StreamableFile(file.buffer, { type: file.mime });
  }
}

@UseGuards(AccountGuard)
@Controller('business-applications')
export class BusinessApplicationController {
  constructor(private readonly management: ManagementService) {}
  @Post() apply(@Req() request: AccountRequest, @Body() body: Record<string, unknown>) { return this.management.apply(request.account!.userIdx, body ?? {}); }
}

@UseGuards(AccountGuard)
@Controller('partner/registrations')
export class PartnerRegistrationController {
  constructor(private readonly management: ManagementService) {}
  @Get('eligibility') eligibility(@Req() request: AccountRequest) { return this.management.registrationEligibility(request.account!.userIdx); }
  @Get() list(@Req() request: AccountRequest) { return this.management.myApplications(request.account!.userIdx); }
  @Get(':idx/image') async image(@Req() request: AccountRequest, @Param('idx', ParseIntPipe) idx: number, @Res({ passthrough:true }) response: { setHeader:(name:string,value:string)=>void }) {
    const file = await this.management.ownApplicationImage(request.account!.userIdx, idx);
    response.setHeader('X-Content-Type-Options','nosniff'); response.setHeader('Cache-Control','private, no-store');
    return new StreamableFile(file.buffer,{ type:file.mime });
  }
  @Post() @UseInterceptors(FileFieldsInterceptor([{ name:'image', maxCount:1 },{ name:'images', maxCount:5 }], { limits: { fileSize: 5 * 1024 * 1024, files: 5 } }))
  create(@Req() request: AccountRequest, @Body() body: Record<string, unknown>, @UploadedFiles() files?: { image?: BusinessImageFile[]; images?: BusinessImageFile[] }) { return this.management.registerProfile(request.account!.userIdx, profileBody(body ?? {}), [...(files?.image ?? []), ...(files?.images ?? [])]); }
}

@UseGuards(AdminGuard)
@Controller('admin/business-applications')
export class AdminApplicationController {
  constructor(private readonly management: ManagementService) {}
  @Get() list(@Query() query: Record<string, unknown>) { return this.management.listApplications(query); }
  @Get(':idx') detail(@Param('idx', ParseIntPipe) idx: number) { return this.management.applicationDetails(idx); }
  @Put(':idx') @UseInterceptors(FilesInterceptor('images', 5, { limits:{ fileSize:5 * 1024 * 1024, files:5 } }))
  update(@Param('idx', ParseIntPipe) idx: number, @Body() body: Record<string,unknown>, @UploadedFiles() files: BusinessImageFile[] = []) { return this.management.updateApplication(idx, profileBody(body ?? {}), files); }
  @Get(':idx/image') async image(@Param('idx', ParseIntPipe) idx: number, @Res({ passthrough: true }) response: { setHeader: (name: string, value: string) => void }) {
    const file = await this.management.applicationImage(idx);
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Cache-Control', 'private, no-store');
    return new StreamableFile(file.buffer, { type: file.mime });
  }
  @Get(':idx/images/:imageIdx') async extraImage(@Param('idx', ParseIntPipe) idx: number, @Param('imageIdx', ParseIntPipe) imageIdx: number, @Res({ passthrough:true }) response: { setHeader: (name: string, value: string) => void }) {
    const file = await this.management.applicationExtraImage(idx, imageIdx);
    response.setHeader('X-Content-Type-Options', 'nosniff'); response.setHeader('Cache-Control', 'private, no-store');
    return new StreamableFile(file.buffer, { type:file.mime });
  }
  @Post(':idx/approve') approve(@Param('idx', ParseIntPipe) idx: number, @Req() request: { admin: { userCode: string } }) { return this.management.review(idx, request.admin.userCode, 'approved'); }
  @Post(':idx/reject') reject(@Param('idx', ParseIntPipe) idx: number, @Req() request: { admin: { userCode: string } }, @Body() body: Record<string, unknown>) { return this.management.review(idx, request.admin.userCode, 'rejected', body?.reason); }
}

@UseGuards(AdminGuard)
@Controller('admin/businesses/:idx')
export class AdminManagementController {
  constructor(private readonly management: ManagementService) {}
  @Get('managers') managers(@Param('idx', ParseIntPipe) idx: number) { return this.management.listManagers(idx); }
  @Get('manager-options') managerOptions(@Param('idx', ParseIntPipe) idx: number) { return this.management.managerOptions(idx); }
  @Put('manager-accounts') replaceManagers(@Param('idx', ParseIntPipe) idx: number, @Body() body: Record<string, unknown>) { return this.management.replaceBusinessManagers(idx, body ?? {}); }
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
  @Put(':businessCode/publication') publication(@Req() request: AccountRequest, @Param('businessCode') code: string, @Body() body: Record<string, unknown>) { return this.management.setManagedPublication(request.account!.userIdx, code, body ?? {}); }
  @Get(':businessCode/image') async image(@Req() request: AccountRequest, @Param('businessCode') code: string, @Res({ passthrough: true }) response: { setHeader: (name: string, value: string) => void }) {
    const file = await this.management.managedImage(request.account!.userIdx, code);
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Cache-Control', 'private, no-store');
    return new StreamableFile(file.buffer, { type: file.mime });
  }
  @Get(':businessCode/profile') profile(@Req() request: AccountRequest, @Param('businessCode') code: string) { return this.management.managedProfile(request.account!.userIdx, code); }
  @Get(':businessCode/images/preview') async imagePreview(@Req() request: AccountRequest, @Param('businessCode') code: string, @Query('url') url: string, @Res({ passthrough:true }) response: { setHeader: (name: string, value: string) => void }) {
    const file = await this.management.managedImagePreview(request.account!.userIdx, code, url);
    response.setHeader('X-Content-Type-Options', 'nosniff'); response.setHeader('Cache-Control', 'private, no-store');
    return new StreamableFile(file.buffer, { type:file.mime });
  }
  @Put(':businessCode/images') @UseInterceptors(FilesInterceptor('images', 5, { limits:{ fileSize:5 * 1024 * 1024, files:5 } }))
  saveImages(@Req() request: AccountRequest, @Param('businessCode') code: string, @Body() body: Record<string, unknown>, @UploadedFiles() files: BusinessImageFile[] = []) { return this.management.saveManagedImages(request.account!.userIdx, code, body, files); }
  @Put(':businessCode/profile') @UseInterceptors(FileInterceptor('image', { limits: { fileSize: 5 * 1024 * 1024, files: 1 } }))
  saveProfile(@Req() request: AccountRequest, @Param('businessCode') code: string, @Body() body: Record<string, unknown>, @UploadedFile() file?: BusinessImageFile) { return this.management.saveManagedProfile(request.account!.userIdx, code, profileBody(body ?? {}), file); }
  @Put(':businessCode') update(@Req() request: AccountRequest, @Param('businessCode') code: string, @Body() body: Record<string, unknown>) { return this.management.editManaged(request.account!.userIdx, code, body ?? {}); }
}
