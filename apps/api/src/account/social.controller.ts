import { BadRequestException, Body, Controller, Get, Header, NotFoundException, Param, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { assertTrustedOrigin } from '../admin/auth/admin.guard';
import { AccountGuard, accountToken, type AccountRequest } from './account.guard';
import { ACCOUNT_COOKIE } from './account.service';
import { sessionCookieOptions } from './session';
import { PENDING_SOCIAL_AGE_MS, PENDING_SOCIAL_COOKIE, SocialService } from './social.service';
import type { SocialProvider } from './social-oauth.service';
import { emailProofToken } from './email-verification.service';
import { signupPolicyStatus } from './signup-policy';

type SocialRequest = AccountRequest & { headers: AccountRequest['headers'] & { host?: string } };
type SocialResponse = { cookie: (name: string, value: string, options: object) => void; clearCookie: (name: string, options: object) => void; redirect: (status: number, url: string) => void };
const secureCookie = () => ({ httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax' as const, path: '/' });
const cookieValue = (cookie: string | undefined, name: string) => cookie?.split(';').map(part => part.trim()).find(part => part.startsWith(`${name}=`))?.slice(name.length + 1);

function providerName(value: string): SocialProvider {
  if (value !== 'kakao' && value !== 'naver') throw new NotFoundException();
  return value;
}

@Controller('account/social')
export class SocialController {
  constructor(private readonly social: SocialService) {}

  @Get('signup-status') @Header('Cache-Control', 'no-store') signupStatus() { return signupPolicyStatus('social'); }

  @Get('providers') @Header('Cache-Control', 'no-store') providers() { return { kakao: this.social.configured('kakao'), naver: this.social.configured('naver') }; }

  @Get('pending') @Header('Cache-Control', 'no-store') pending(@Req() request: SocialRequest) { return this.social.pending(cookieValue(request.headers.cookie, PENDING_SOCIAL_COOKIE)); }

  @Get(':provider/start') @Header('Cache-Control', 'no-store') start(@Param('provider') providerValue: string, @Res() response: SocialResponse) {
    const provider = providerName(providerValue);
    const state = randomBytes(32).toString('base64url');
    const url = this.social.authorizationUrl(provider, state);
    response.clearCookie(PENDING_SOCIAL_COOKIE, secureCookie());
    response.cookie(`opendamoa_oauth_${provider}`, state, { ...secureCookie(), maxAge: 5 * 60 * 1000 });
    response.redirect(302, url);
  }

  @Get(':provider/callback') @Header('Cache-Control', 'no-store')
  async callback(@Param('provider') providerValue: string, @Query('code') code: string | undefined, @Query('state') state: string | undefined, @Query('error') error: string | undefined, @Req() request: SocialRequest, @Res() response: SocialResponse) {
    const provider = providerName(providerValue);
    const stateCookie = `opendamoa_oauth_${provider}`;
    const expected = cookieValue(request.headers.cookie, stateCookie);
    response.clearCookie(stateCookie, secureCookie());
    const webOrigin = process.env.WEB_ORIGIN ?? 'http://localhost:81';
    // 콜백의 state를 단기 HttpOnly 쿠키와 비교해 인증 요청 위조를 차단한다.
    if (error || typeof code !== 'string' || typeof state !== 'string' || !code || !expected || !/^[A-Za-z0-9_-]{43}$/.test(expected) || !/^[A-Za-z0-9_-]{43}$/.test(state) || !timingSafeEqual(Buffer.from(state), Buffer.from(expected))) {
      response.clearCookie(PENDING_SOCIAL_COOKIE, secureCookie());
      response.redirect(302, `${webOrigin}/login?social=failed`);
      return;
    }
    try {
      const result = await this.social.finishOAuth(provider, code, state);
      if (result.kind === 'linked') {
        response.cookie(ACCOUNT_COOKIE, result.token, sessionCookieOptions());
        response.clearCookie(PENDING_SOCIAL_COOKIE, secureCookie());
        response.redirect(302, `${webOrigin}/partner`);
      } else {
        response.cookie(PENDING_SOCIAL_COOKIE, result.token, { ...secureCookie(), sameSite: 'strict', maxAge: PENDING_SOCIAL_AGE_MS });
        response.redirect(302, `${webOrigin}/signup/social`);
      }
    } catch { response.clearCookie(PENDING_SOCIAL_COOKIE, secureCookie()); response.redirect(302, `${webOrigin}/login?social=failed`); }
  }

  @Post('register')
  async register(@Req() request: SocialRequest, @Body() body: Record<string, unknown>, @Res({ passthrough: true }) response: SocialResponse) {
    assertTrustedOrigin(request);
    const result = await this.social.register(cookieValue(request.headers.cookie, PENDING_SOCIAL_COOKIE), body ?? {}, emailProofToken(request.headers.cookie, 'social'));
    response.cookie(ACCOUNT_COOKIE, result.token, sessionCookieOptions());
    response.clearCookie(PENDING_SOCIAL_COOKIE, secureCookie());
    return result.account;
  }

  @UseGuards(AccountGuard) @Post('link')
  async link(@Req() request: SocialRequest, @Body() body: { confirm?: unknown }, @Res({ passthrough: true }) response: SocialResponse) {
    if (!request.account) throw new BadRequestException();
    const result = await this.social.link(cookieValue(request.headers.cookie, PENDING_SOCIAL_COOKIE), request.account.userIdx, body?.confirm);
    response.clearCookie(PENDING_SOCIAL_COOKIE, secureCookie());
    return result;
  }
}
