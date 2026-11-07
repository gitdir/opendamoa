import { Module } from '@nestjs/common';
import { AdminModule } from '../admin/admin.module';
import { AccountController } from '../account/account.controller';
import { AccountGuard } from '../account/account.guard';
import { AccountRepository } from '../account/account.repository';
import { AccountService } from '../account/account.service';
import { EmailVerificationController } from '../account/email-verification.controller';
import { EmailVerificationRepository } from '../account/email-verification.repository';
import { EmailVerificationService } from '../account/email-verification.service';
import { SocialController } from '../account/social.controller';
import { SocialOAuthService } from '../account/social-oauth.service';
import { SocialRepository } from '../account/social.repository';
import { SocialService } from '../account/social.service';
import { AdminApplicationController, AdminManagementController, BusinessApplicationController, PartnerBusinessController } from './management.controller';
import { ManagementRepository } from './management.repository';
import { ManagementService } from './management.service';
import { AdminPartnerApplicationController, BusinessSignupController, MemberBusinessApplicationController } from './business-membership.controller';
import { BusinessMembershipRepository } from './business-membership.repository';
import { BusinessMembershipService } from './business-membership.service';
import { AdminBusinessPortfolioController, AdminPortfolioController, PartnerBusinessPortfolioController, PartnerPortfolioController } from './portfolio.controller';
import { PortfolioRepository } from './portfolio.repository';
import { PortfolioService } from './portfolio.service';

@Module({
  imports: [AdminModule],
  controllers: [AccountController, EmailVerificationController, SocialController, BusinessSignupController, MemberBusinessApplicationController, AdminPartnerApplicationController, BusinessApplicationController, AdminApplicationController, AdminManagementController, PartnerBusinessController, AdminBusinessPortfolioController, AdminPortfolioController, PartnerBusinessPortfolioController, PartnerPortfolioController],
  providers: [AccountRepository, AccountService, EmailVerificationRepository, EmailVerificationService, AccountGuard, SocialOAuthService, SocialRepository, SocialService, BusinessMembershipRepository, BusinessMembershipService, ManagementRepository, ManagementService, PortfolioRepository, PortfolioService],
})
export class ManagementModule {}
