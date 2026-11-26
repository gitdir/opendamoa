import { Injectable, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';

export type SocialProvider = 'kakao' | 'naver';
export type VerifiedSocialIdentity = { provider: SocialProvider; providerUserId: string; suggestedName: string | null; suggestedEmail: string | null };

function providerConfig(provider: SocialProvider) {
  const webOrigin = process.env.WEB_ORIGIN ?? 'http://localhost:81';
  const apiOrigin = process.env.SOCIAL_API_ORIGIN ?? 'http://localhost:3001';
  const expectedCallback = `${apiOrigin}/account/social/${provider}/callback`;
  const callback = provider === 'kakao' ? process.env.KAKAO_REDIRECT_URI : process.env.NAVER_REDIRECT_URI;
  const clientId = provider === 'kakao' ? process.env.KAKAO_REST_API_KEY : process.env.NAVER_CLIENT_ID;
  const clientSecret = provider === 'kakao' ? process.env.KAKAO_CLIENT_SECRET : process.env.NAVER_CLIENT_SECRET;
  // 콜백은 등록된 API 경로와 정확히 일치해야 외부 주소로 인증 코드가 전달되지 않는다.
  if (!clientId || !clientSecret || callback !== expectedCallback || !/^https?:\/\/[^/]+$/.test(apiOrigin) || !/^https?:\/\/[^/]+$/.test(webOrigin)) throw new ServiceUnavailableException('소셜 로그인을 준비 중입니다.');
  if (process.env.NODE_ENV === 'production' && (!apiOrigin.startsWith('https://') || !webOrigin.startsWith('https://'))) throw new ServiceUnavailableException('소셜 로그인을 준비 중입니다.');
  return { clientId, clientSecret, callback };
}

function shortText(value: unknown, limit: number): string | null {
  return typeof value === 'string' && value.trim() ? value.trim().slice(0, limit) : null;
}

@Injectable()
export class SocialOAuthService {
  configured(provider: SocialProvider): boolean {
    try { providerConfig(provider); return true; } catch { return false; }
  }

  authorizationUrl(provider: SocialProvider, state: string): string {
    const config = providerConfig(provider);
    const base = provider === 'kakao' ? 'https://kauth.kakao.com/oauth/authorize' : 'https://nid.naver.com/oauth2.0/authorize';
    const url = new URL(base);
    url.search = new URLSearchParams({ response_type: 'code', client_id: config.clientId, redirect_uri: config.callback, state }).toString();
    return url.toString();
  }

  // 제공자 토큰은 검증 요청에만 사용하고 로그·DB·브라우저에 보관하지 않는다.
  async verifyCode(provider: SocialProvider, code: string, state: string): Promise<VerifiedSocialIdentity> {
    const config = providerConfig(provider);
    if (!code || code.length > 2048) throw new UnauthorizedException('소셜 인증에 실패했습니다.');
    const tokenUrl = provider === 'kakao' ? 'https://kauth.kakao.com/oauth/token' : 'https://nid.naver.com/oauth2.0/token';
    const form = new URLSearchParams({ grant_type: 'authorization_code', client_id: config.clientId, client_secret: config.clientSecret, redirect_uri: config.callback, code });
    if (provider === 'naver') form.set('state', state);
    try {
      const tokenResponse = await fetch(tokenUrl, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: form, signal: AbortSignal.timeout(8000), cache: 'no-store', redirect: 'error' });
      if (!tokenResponse.ok) throw new Error('token');
      const token = await tokenResponse.json() as { access_token?: unknown; error?: unknown };
      if (token.error || typeof token.access_token !== 'string' || !token.access_token) throw new Error('token');
      const profileUrl = provider === 'kakao' ? 'https://kapi.kakao.com/v2/user/me' : 'https://openapi.naver.com/v1/nid/me';
      const profileResponse = await fetch(profileUrl, { headers: { Authorization: `Bearer ${token.access_token}` }, signal: AbortSignal.timeout(8000), cache: 'no-store', redirect: 'error' });
      if (!profileResponse.ok) throw new Error('profile');
      // Kakao의 숫자형 Long ID를 부동소수점으로 반올림하지 않도록 JSON 원문 숫자를 사용한다.
      const parseWithSource = JSON.parse as (text: string, reviver: (key: string, value: unknown, context: { source: string }) => unknown) => unknown;
      const profile = parseWithSource(await profileResponse.text(), (key, value, context) => key === 'id' && typeof value === 'number' ? context.source : value) as Record<string, unknown>;
      if (provider === 'naver' && profile.resultcode !== '00') throw new Error('profile');
      const fields = provider === 'kakao' ? profile : profile.response as Record<string, unknown> | undefined;
      const rawId = fields?.id;
      const providerUserId = typeof rawId === 'string' || typeof rawId === 'number' ? String(rawId) : '';
      if (!providerUserId || providerUserId.length > 128) throw new Error('identity');
      const kakaoAccount = provider === 'kakao' ? profile.kakao_account as Record<string, unknown> | undefined : undefined;
      const kakaoProfile = kakaoAccount?.profile as Record<string, unknown> | undefined;
      const naverEmail = typeof fields?.email === 'string' ? fields.email.trim().toLowerCase() : '';
      return { provider, providerUserId, suggestedName: shortText(provider === 'kakao' ? kakaoProfile?.nickname : fields?.nickname, 100),
        suggestedEmail: provider === 'kakao' ? shortText(kakaoAccount?.email, 255)
          : naverEmail.length <= 255 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(naverEmail) ? naverEmail : null };
    } catch { throw new UnauthorizedException('소셜 인증에 실패했습니다. 다시 시도해 주세요.'); }
  }
}
