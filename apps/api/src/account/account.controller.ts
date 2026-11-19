import { Body, Controller, Get, Header, Post, Put, Query, Req, Res, UseGuards } from '@nestjs/common';
import { assertTrustedOrigin } from '../admin/auth/admin.guard';
import { AccountGuard, accountToken, type AccountRequest } from './account.guard';
import { ACCOUNT_COOKIE, ACCOUNT_SESSION_AGE_MS, AccountService } from './account.service';
import { LEGACY_ADMIN_COOKIE, sessionCookieOptions } from './session';
import { emailProofToken } from './email-verification.service';

type ResponseShape = { cookie: (name: string, value: string, options: object) => void; clearCookie: (name: string, options: object) => void };

@Controller('account/auth')
export class AccountController {
  constructor(private readonly accounts: AccountService) {}

  @Get('signup-status') @Header('Cache-Control', 'no-store') signupStatus() { return this.accounts.signupStatus(); }

  @Get('login-id-availability') loginIdAvailability(@Query('loginId') loginId: string) { return this.accounts.loginIdAvailability(loginId); }

  @Post('register') register(@Req() request: AccountRequest, @Body() body: Record<string, unknown>) { assertTrustedOrigin(request); return this.accounts.register(body ?? {}, emailProofToken(request.headers.cookie, 'general')); }

  @Post('login')
  async login(@Req() request: AccountRequest, @Body() body: { loginId?: unknown; password?: unknown; memberType?: unknown }, @Res({ passthrough: true }) response: ResponseShape) {
    assertTrustedOrigin(request);
    const { token, account } = await this.accounts.login(typeof body?.loginId === 'string' ? body.loginId : '', typeof body?.password === 'string' ? body.password : '', body?.memberType);
    response.cookie(ACCOUNT_COOKIE, token, sessionCookieOptions());
    response.clearCookie(LEGACY_ADMIN_COOKIE, { path: '/' });
    response.clearCookie(LEGACY_ADMIN_COOKIE, { path: '/admin' });
    return account;
  }

  @UseGuards(AccountGuard) @Get('me') me(@Req() request: AccountRequest) { const { userCode, loginId, displayName, memberType, roleCode } = request.account!; return { userCode, loginId, displayName, memberType, roleCode }; }
  @UseGuards(AccountGuard) @Get('profile') @Header('Cache-Control', 'no-store') profile(@Req() request: AccountRequest) { return this.accounts.memberProfile(request.account!.userIdx); }
  @UseGuards(AccountGuard) @Put('profile') updateProfile(@Req() request: AccountRequest, @Body() body: Record<string, unknown>) { return this.accounts.updateMemberProfile(request.account!.userIdx, body ?? {}, emailProofToken(request.headers.cookie, 'general')); }
  @UseGuards(AccountGuard) @Put('marketing-consent') marketingConsent(@Req() request: AccountRequest, @Body() body: Record<string, unknown>) { assertTrustedOrigin(request); return this.accounts.updateMarketingConsent(request.account!.userIdx, body ?? {}); }
  @UseGuards(AccountGuard) @Post('password') changePassword(@Req() request: AccountRequest, @Body() body: Record<string, unknown>) { return this.accounts.changeMemberPassword(request.account!.userIdx, body ?? {}); }
  @UseGuards(AccountGuard) @Get('social-connections') @Header('Cache-Control', 'no-store') socialConnections(@Req() request: AccountRequest) { return this.accounts.memberSocialProviders(request.account!.userIdx); }
  @UseGuards(AccountGuard) @Get('businesses') @Header('Cache-Control', 'no-store') businesses(@Req() request: AccountRequest) { return this.accounts.memberBusinesses(request.account!.userIdx); }
  @UseGuards(AccountGuard) @Get('applications') @Header('Cache-Control', 'no-store') applications(@Req() request: AccountRequest) { return this.accounts.memberApplications(request.account!.userIdx); }
  @UseGuards(AccountGuard) @Post('logout') async logout(@Req() request: AccountRequest, @Res({ passthrough: true }) response: ResponseShape) {
    await this.accounts.logout(accountToken(request.headers.cookie));
    response.clearCookie(ACCOUNT_COOKIE, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict', path: '/' });
    response.clearCookie(LEGACY_ADMIN_COOKIE, { path: '/' });
    response.clearCookie(LEGACY_ADMIN_COOKIE, { path: '/admin' });
    return { status: 'ok' };
  }
}
