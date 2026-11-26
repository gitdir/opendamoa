import { BadRequestException, Body, Controller, Get, Header, NotFoundException, Param, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { assertTrustedOrigin } from '../admin/auth/admin.guard';
import { AccountGuard, accountToken, type AccountRequest } from './account.guard';
import { ACCOUNT_COOKIE } from './account.service';
import { sessionCookieOptions } from './session';
import { PENDING_SOCIAL_AGE_MS, PENDING_SOCIAL_COOKIE, SocialService } from './social.service';
import type { SocialProvider } from './social-oauth.service';
import { emailProofToken } from './email-verification.service';

type SocialRequest = AccountRequest & { headers: AccountRequest['headers'] & { host?: string } };
type SocialResponse = { cookie: (name: string, value: string, options: object) => void; clearCookie: (name: string, options: object) => void; redirect: (status: number, url: string) => void };
const secureCookie = () => ({ httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax' as const, path: '/' });
const cookieValue = (cookie: string | undefined, name: string) => cookie?.split(';').map(part => part.trim()).find(part => part.startsWith(`${name}=`))?.slice(name.length + 1);
const oauthAge = 5 * 60 * 1000;

function safeReturnTo(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 1024 || !value.startsWith('/') || value.startsWith('//') || /[\\\u0000-\u001f]/.test(value)) return null;
  const url = new URL(value, 'https://local.invalid');
  // 일반회원 로그인 복귀 경로만 허용하고 관리자 경로와 외부 사이트는 제외한다.
  return url.origin === 'https://local.invalid' && ['/', '/mypage', '/partner'].includes(url.pathname)
    ? `${url.pathname}${url.search}${url.hash}` : null;
}

function providerName(value: string): SocialProvider {
  if (value !== 'kakao' && value !== 'naver') throw new NotFoundException();
  return value;
}

@Controller('account/social')
export class SocialController {
  constructor(private readonly social: SocialService) {}

  @Get('signup-status') @Header('Cache-Control', 'no-store') signupStatus() { return this.social.signupStatus(); }

  @Get('providers') @Header('Cache-Control', 'no-store') providers() { return { kakao: this.social.configured('kakao'), naver: this.social.configured('naver') }; }

  @Get('pending') @Header('Cache-Control', 'no-store') pending(@Req() request: SocialRequest) { return this.social.pending(cookieValue(request.headers.cookie, PENDING_SOCIAL_COOKIE)); }

  @Get(':provider/start') @Header('Cache-Control', 'no-store') start(@Param('provider') providerValue: string, @Res() response: SocialResponse, @Query('returnTo') returnTo?: string) {
    const provider = providerName(providerValue);
    const state = randomBytes(32).toString('base64url');
    const url = this.social.authorizationUrl(provider, state);
    response.clearCookie(PENDING_SOCIAL_COOKIE, secureCookie());
    response.cookie(`opendamoa_oauth_${provider}`, state, { ...secureCookie(), maxAge: oauthAge });
    const returnCookie = `opendamoa_oauth_${provider}_return`;
    const destination = safeReturnTo(returnTo);
    response.clearCookie(returnCookie, secureCookie());
    if (destination) response.cookie(returnCookie, `${state}.${Buffer.from(destination).toString('base64url')}`, { ...secureCookie(), maxAge: oauthAge });
    response.redirect(302, url);
  }

  @Get(':provider/callback') @Header('Cache-Control', 'no-store')
  async callback(@Param('provider') providerValue: string, @Query('code') code: string | undefined, @Query('state') state: string | undefined, @Query('error') error: string | undefined, @Req() request: SocialRequest, @Res() response: SocialResponse) {
    const provider = providerName(providerValue);
    const stateCookie = `opendamoa_oauth_${provider}`;
    const expected = cookieValue(request.headers.cookie, stateCookie);
    response.clearCookie(stateCookie, secureCookie());
    const returnCookie = `${stateCookie}_return`;
    response.clearCookie(returnCookie, secureCookie());
    const webOrigin = process.env.WEB_ORIGIN ?? 'http://localhost:81';
    // 콜백의 state를 단기 HttpOnly 쿠키와 비교해 인증 요청 위조를 차단한다.
    const stateValid = typeof state === 'string' && expected && /^[A-Za-z0-9_-]{43}$/.test(expected) && /^[A-Za-z0-9_-]{43}$/.test(state)
      && timingSafeEqual(Buffer.from(state), Buffer.from(expected));
    const encodedReturn = cookieValue(request.headers.cookie, returnCookie);
    const returnTo = stateValid && encodedReturn?.startsWith(`${state}.`) && encodedReturn.length <= 5000
      ? safeReturnTo(Buffer.from(encodedReturn.slice(44), 'base64url').toString('utf8')) : null;
    const returnQuery = returnTo ? `&returnTo=${encodeURIComponent(returnTo)}` : '';
    if (!stateValid || error || typeof code !== 'string' || !code) {
      response.clearCookie(PENDING_SOCIAL_COOKIE, secureCookie());
      response.redirect(302, `${webOrigin}/login?social=failed${returnQuery}`);
      return;
    }
    try {
      const result = await this.social.finishOAuth(provider, code, state);
      if (result.kind === 'linked') {
        response.cookie(ACCOUNT_COOKIE, result.token, sessionCookieOptions());
        response.clearCookie(PENDING_SOCIAL_COOKIE, secureCookie());
        response.redirect(302, `${webOrigin}${returnTo ?? '/partner'}`);
      } else {
        response.cookie(PENDING_SOCIAL_COOKIE, result.token, { ...secureCookie(), sameSite: 'strict', maxAge: PENDING_SOCIAL_AGE_MS });
        response.redirect(302, `${webOrigin}/signup/social${returnTo ? `?returnTo=${encodeURIComponent(returnTo)}` : ''}`);
      }
    } catch { response.clearCookie(PENDING_SOCIAL_COOKIE, secureCookie()); response.redirect(302, `${webOrigin}/login?social=failed${returnQuery}`); }
  }

  @Post('register')
  async register(@Req() request: SocialRequest, @Body() body: Record<string, unknown>, @Res({ passthrough: true }) response: SocialResponse) {
    assertTrustedOrigin(request);
    const result = await this.social.register(cookieValue(request.headers.cookie, PENDING_SOCIAL_COOKIE), body ?? {}, emailProofToken(request.headers.cookie, 'social'));
    response.cookie(ACCOUNT_COOKIE, result.token, sessionCookieOptions());
    response.clearCookie(PENDING_SOCIAL_COOKIE, secureCookie());
    const returnTo = safeReturnTo(body?.returnTo);
    return returnTo ? { ...result.account, returnTo } : result.account;
  }

  @UseGuards(AccountGuard) @Post('link')
  async link(@Req() request: SocialRequest, @Body() body: { confirm?: unknown; returnTo?: unknown }, @Res({ passthrough: true }) response: SocialResponse) {
    if (!request.account) throw new BadRequestException();
    const result = await this.social.link(cookieValue(request.headers.cookie, PENDING_SOCIAL_COOKIE), request.account.userIdx, body?.confirm);
    response.clearCookie(PENDING_SOCIAL_COOKIE, secureCookie());
    const returnTo = safeReturnTo(body?.returnTo);
    return returnTo ? { ...result, returnTo } : result;
  }
}
