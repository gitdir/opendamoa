import { Body, Controller, Get, Param, ParseIntPipe, Post, Put, UseGuards } from '@nestjs/common';
import { AdminGuard } from '../auth/admin.guard';
import { AdminCategoryService } from './admin-category.service';

@UseGuards(AdminGuard)
@Controller('admin/categories')
export class AdminCategoryController {
  constructor(private readonly service: AdminCategoryService) {}
  @Get()
  list() { return this.service.list(); }
  @Post()
  create(@Body() body: Record<string, unknown>) { return this.service.create(body ?? {}); }
  @Put(':idx')
  update(@Param('idx', ParseIntPipe) idx: number, @Body() body: Record<string, unknown>) { return this.service.update(idx, body ?? {}); }
}
