import { Controller, Get, Module, Query, BadRequestException } from '@nestjs/common';
import { SitemapRepository, type SitemapKind } from './sitemap.repository';

@Controller('sitemap-data')
class SitemapController {
  constructor(private readonly repository: SitemapRepository) {}

  @Get('summary')
  summary() { return this.repository.summary(); }

  @Get('entries')
  entries(@Query('kind') kind: string, @Query('offset') offsetText: string, @Query('limit') limitText: string) {
    const offset = Number(offsetText), limit = Number(limitText);
    if (!['business', 'portfolio', 'post', 'page'].includes(kind) || !Number.isSafeInteger(offset) || offset < 0 || !Number.isSafeInteger(limit) || limit < 1 || limit > 10000) throw new BadRequestException('사이트맵 조회 범위를 확인해 주세요.');
    return this.repository.entries(kind as SitemapKind, offset, limit);
  }
}

@Module({ controllers: [SitemapController], providers: [SitemapRepository] })
export class SitemapModule {}
