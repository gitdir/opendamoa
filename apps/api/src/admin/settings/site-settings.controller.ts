import { BadRequestException, Controller, Get, Header, NotFoundException, Param, Put, Body, Req, Res, StreamableFile, UploadedFiles, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import { AdminGuard } from '../auth/admin.guard';
import { SiteSettingsService } from './site-settings.service';
import { readSiteAsset, type SiteAssetFile } from './site-asset-storage';

@Controller('site-settings')
export class PublicSiteSettingsController {
  constructor(private readonly service: SiteSettingsService) {}
  @Get() get() { return this.service.publicGet(); }
}

function legalKind(value: string): 'privacy' | 'terms' | 'marketing' {
  if (value !== 'privacy' && value !== 'terms' && value !== 'marketing') throw new BadRequestException('약관 종류를 확인해 주세요.');
  return value;
}

@Controller('legal-documents')
export class PublicLegalDocumentController {
  constructor(private readonly service: SiteSettingsService) {}
  @Get(':kind') @Header('Cache-Control', 'no-store') get(@Param('kind') kind: string) { return this.service.publicLegalDocument(legalKind(kind)); }
}

@Controller('site-assets')
export class PublicSiteAssetController {
  @Get(':key')
  async file(@Req() request: { params: { key: string } }, @Res({ passthrough: true }) response: { setHeader: (key: string, value: string) => void }) {
    const asset = await readSiteAsset(request.params.key);
    if (!asset) throw new NotFoundException('사이트 이미지를 찾을 수 없습니다.');
    response.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    return new StreamableFile(asset.buffer, { type: asset.mime });
  }
}

@UseGuards(AdminGuard)
@Controller('admin/settings')
export class AdminSiteSettingsController {
  constructor(private readonly service: SiteSettingsService) {}
  @Get() get() { return this.service.adminGet(); }
  @Put('legal/:kind') saveLegal(@Param('kind') kind: string, @Body('content') content: unknown, @Body('published') published: unknown, @Req() request: { admin: { userCode: string } }) {
    return this.service.saveLegalDocument(legalKind(kind), content, request.admin.userCode, published);
  }
  @Put() @UseInterceptors(FileFieldsInterceptor([{ name: 'ogImage', maxCount: 1 }, { name: 'favicon', maxCount: 1 }, { name: 'appleIcon', maxCount: 1 }, { name: 'androidIcon192', maxCount: 1 }, { name: 'androidIcon512', maxCount: 1 }, { name: 'maskableIcon', maxCount: 1 }], { limits: { fileSize: 5 * 1024 * 1024, files: 6 } }))
  save(@Body('settings') settings: string, @UploadedFiles() files: { ogImage?: SiteAssetFile[]; favicon?: SiteAssetFile[]; appleIcon?: SiteAssetFile[]; androidIcon192?: SiteAssetFile[]; androidIcon512?: SiteAssetFile[]; maskableIcon?: SiteAssetFile[] }, @Req() request: { admin: { userCode: string } }) {
    return this.service.save(settings, files ?? {}, request.admin.userCode);
  }
}
