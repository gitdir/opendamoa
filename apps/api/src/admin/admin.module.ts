import { Module } from '@nestjs/common';
import { AuthController } from './auth/auth.controller';
import { AuthRepository } from './auth/auth.repository';
import { AuthService } from './auth/auth.service';
import { AdminGuard } from './auth/admin.guard';
import { AdminCategoryController } from './categories/admin-category.controller';
import { AdminCategoryRepository } from './categories/admin-category.repository';
import { AdminCategoryService } from './categories/admin-category.service';
import { AdminBusinessController } from './businesses/admin-business.controller';
import { AdminBusinessRepository } from './businesses/admin-business.repository';
import { AdminBusinessService } from './businesses/admin-business.service';
import { AdminSiteStatsController, VisitController } from '../visits/visit.controller';
import { VisitRepository } from '../visits/visit.repository';
import { VisitService } from '../visits/visit.service';

@Module({
  controllers: [AuthController, AdminCategoryController, AdminBusinessController, VisitController, AdminSiteStatsController],
  providers: [AuthRepository, AuthService, AdminGuard, AdminCategoryRepository, AdminCategoryService, AdminBusinessRepository, AdminBusinessService, VisitRepository, VisitService],
  exports: [AdminGuard, AuthService],
})
export class AdminModule {}
