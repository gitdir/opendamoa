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
import { AdminNavigationController, PublicNavigationController } from './navigation/navigation.controller';
import { NavigationRepository } from './navigation/navigation.repository';
import { NavigationService } from './navigation/navigation.service';
import { AdminMemberController } from './members/admin-member.controller';
import { AdminMemberRepository } from './members/admin-member.repository';
import { AdminMemberService } from './members/admin-member.service';
import { AdminSiteSettingsController, PublicLegalDocumentController, PublicSiteAssetController, PublicSiteSettingsController } from './settings/site-settings.controller';
import { SiteSettingsRepository } from './settings/site-settings.repository';
import { SiteSettingsService } from './settings/site-settings.service';
import { AdminTossPosController, PublicTossPosController } from '../toss-pos/toss-pos.controller';
import { TossPosRepository } from '../toss-pos/toss-pos.repository';
import { TossPosService } from '../toss-pos/toss-pos.service';
import { TossPosNotificationService } from '../toss-pos/toss-pos-notification.service';
import { DashboardController } from './dashboard/dashboard.controller';
import { DashboardRepository } from './dashboard/dashboard.repository';
import { DashboardService } from './dashboard/dashboard.service';
import { RegionRepository } from '../regions/region.repository';
import { AdminRegionController } from '../regions/admin-region.controller';
import { LandingController } from './landing/landing.controller';
import { LandingRepository } from './landing/landing.repository';
import { LandingService } from './landing/landing.service';
import { PortfolioStyleRepository } from '../portfolio-styles/portfolio-style.repository';
import { AdminPortfolioStyleController } from '../portfolio-styles/portfolio-style.controller';

@Module({
  controllers: [AuthController, AdminCategoryController, AdminBusinessController, AdminMemberController, AdminSiteSettingsController, PublicSiteSettingsController, PublicLegalDocumentController, PublicSiteAssetController, VisitController, AdminSiteStatsController, AdminNavigationController, PublicNavigationController, PublicTossPosController, AdminTossPosController, DashboardController, AdminRegionController, LandingController, AdminPortfolioStyleController],
  providers: [AuthRepository, AuthService, AdminGuard, AdminCategoryRepository, AdminCategoryService, AdminBusinessRepository, AdminBusinessService, AdminMemberRepository, AdminMemberService, SiteSettingsRepository, SiteSettingsService, VisitRepository, VisitService, NavigationRepository, NavigationService, TossPosRepository, TossPosService, TossPosNotificationService, DashboardRepository, DashboardService, RegionRepository, LandingRepository, LandingService, PortfolioStyleRepository],
  exports: [AdminGuard, AuthService, AdminBusinessService, RegionRepository, PortfolioStyleRepository],
})
export class AdminModule {}
