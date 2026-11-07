import { Body, Controller, Get, Param, ParseIntPipe, Post, Put, Query, UseGuards } from '@nestjs/common';
import { AdminGuard } from '../auth/admin.guard';
import { AdminBusinessService } from './admin-business.service';

@UseGuards(AdminGuard)
@Controller('admin/businesses')
export class AdminBusinessController {
  constructor(private readonly service: AdminBusinessService) {}
  @Get()
  list() { return this.service.list(); }
  @Get('search') search(@Query('q') keyword: string) { return this.service.searchNames(keyword); }
  @Get(':idx')
  detail(@Param('idx', ParseIntPipe) idx: number) { return this.service.detail(idx); }
  @Post()
  create(@Body() body: Record<string, unknown>) { return this.service.create(body ?? {}); }
  @Put(':idx')
  update(@Param('idx', ParseIntPipe) idx: number, @Body() body: Record<string, unknown>) { return this.service.update(idx, body ?? {}); }
}
