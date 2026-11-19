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
import { RecoveryController } from '../account/recovery.controller';
import { RecoveryRepository } from '../account/recovery.repository';
import { RecoveryService } from '../account/recovery.service';
import { AdminApplicationController, AdminManagementController, BusinessApplicationController, BusinessImageController, LegacySignImageController, PartnerBusinessController, PartnerRegistrationController } from './management.controller';
import { ManagementRepository } from './management.repository';
import { ManagementService } from './management.service';
import { AdminPartnerApplicationController, BusinessSignupController, MemberBusinessApplicationController } from './business-membership.controller';
import { BusinessMembershipRepository } from './business-membership.repository';
import { BusinessMembershipService } from './business-membership.service';
import { AdminBusinessPortfolioController, AdminPortfolioController, PartnerBusinessPortfolioController, PartnerPortfolioController, PartnerPortfolioOptionsController } from './portfolio.controller';
import { PortfolioRepository } from './portfolio.repository';
import { PortfolioService } from './portfolio.service';
import { PartnerPaidController, AdminPaidController } from '../paid/paid.controller';
import { PaidService } from '../paid/paid.service';

@Module({
  imports: [AdminModule],
  controllers: [RecoveryController, PartnerPaidController, AdminPaidController, AccountController, EmailVerificationController, SocialController, BusinessSignupController, MemberBusinessApplicationController, AdminPartnerApplicationController, BusinessApplicationController, BusinessImageController, LegacySignImageController, PartnerRegistrationController, AdminBusinessPortfolioController, AdminPortfolioController, PartnerBusinessPortfolioController, PartnerPortfolioController, PartnerPortfolioOptionsController, AdminApplicationController, AdminManagementController, PartnerBusinessController],
  providers: [RecoveryRepository, RecoveryService, PaidService, AccountRepository, AccountService, EmailVerificationRepository, EmailVerificationService, AccountGuard, SocialOAuthService, SocialRepository, SocialService, BusinessMembershipRepository, BusinessMembershipService, ManagementRepository, ManagementService, PortfolioRepository, PortfolioService],
  exports: [AccountService],
})
export class ManagementModule {}
