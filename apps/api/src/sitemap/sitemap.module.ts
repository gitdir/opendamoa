import { Controller, Get, Header, Module, Query, BadRequestException, NotFoundException } from '@nestjs/common';
import { SitemapRepository, type SitemapKind } from './sitemap.repository';

@Controller('sitemap-data')
class SitemapController {
  constructor(private readonly repository: SitemapRepository) {}

  @Get('summary')
  summary() { return this.repository.summary(); }

  @Get('legacy-redirect')
  @Header('Cache-Control', 'no-store')
  async legacyRedirect(@Query('board') board: string, @Query('recordId') recordId?: string) {
    if (typeof board !== 'string' || (recordId !== undefined && typeof recordId !== 'string')) throw new NotFoundException();
    const path = await this.repository.legacyDestination(board, recordId);
    if (!path) throw new NotFoundException();
    return { path };
  }

  @Get('entries')
  entries(@Query('kind') kind: string, @Query('offset') offsetText: string, @Query('limit') limitText: string) {
    const offset = Number(offsetText), limit = Number(limitText);
    if (!['business', 'portfolio', 'post', 'page'].includes(kind) || !Number.isSafeInteger(offset) || offset < 0 || !Number.isSafeInteger(limit) || limit < 1 || limit > 10000) throw new BadRequestException('사이트맵 조회 범위를 확인해 주세요.');
    return this.repository.entries(kind as SitemapKind, offset, limit);
  }
}

@Module({ controllers: [SitemapController], providers: [SitemapRepository] })
export class SitemapModule {}
