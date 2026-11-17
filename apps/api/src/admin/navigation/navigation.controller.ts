import { Body, Controller, Get, Param, ParseIntPipe, Post, Put, UseGuards } from '@nestjs/common';
import { AdminGuard } from '../auth/admin.guard';
import { NavigationService } from './navigation.service';
import { cmsHtmlDirectory } from '../../config/cms-html-storage';

@Controller('navigation')
export class PublicNavigationController {
  constructor(private readonly service: NavigationService) {}
  @Get() list() { return this.service.publicList(); }
  @Get('home-sections') homeSections() { return this.service.homeSections(); }
  @Get('pages/:slug') page(@Param('slug') slug: string) { return this.service.publicPage(slug); }
}

@UseGuards(AdminGuard)
@Controller('admin/navigation')
export class AdminNavigationController {
  constructor(private readonly service: NavigationService) {}
  @Get('storage')
  storage() { return { directory: cmsHtmlDirectory() }; }
  @Get() list() { return this.service.list(); }
  @Post() create(@Body() body: Record<string, unknown>) { return this.service.saveMenu(body ?? {}); }
  @Put(':idx') update(@Param('idx', ParseIntPipe) idx: number, @Body() body: Record<string, unknown>) { return this.service.saveMenu(body ?? {}, idx); }
  @Get('pages') pages() { return this.service.pages(); }
  @Post('pages') createPage(@Body() body: Record<string, unknown>) { return this.service.savePage(body ?? {}); }
  @Put('pages/:idx') updatePage(@Param('idx', ParseIntPipe) idx: number, @Body() body: Record<string, unknown>) { return this.service.savePage(body ?? {}, idx); }
}
