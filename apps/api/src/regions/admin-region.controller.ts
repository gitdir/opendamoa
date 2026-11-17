import { Body, Controller, Get, Put, UseGuards } from '@nestjs/common';
import { AdminGuard } from '../admin/auth/admin.guard';
import { RegionRepository } from './region.repository';

@UseGuards(AdminGuard)
@Controller('admin/regions')
export class AdminRegionController {
  constructor(private readonly regions: RegionRepository) {}
  @Get() list() { return this.regions.provinces(); }
  @Put('order') save(@Body() body: { codes?: unknown }) { return this.regions.saveOrder(body?.codes); }
}
