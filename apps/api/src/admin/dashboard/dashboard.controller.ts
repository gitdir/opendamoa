import { Controller, Get, UseGuards } from '@nestjs/common';
import { AdminGuard } from '../auth/admin.guard';
import { DashboardService } from './dashboard.service';

@UseGuards(AdminGuard)
@Controller('admin/dashboard')
export class DashboardController {
  constructor(private readonly service: DashboardService) {}
  @Get() get() { return this.service.get(); }
}
