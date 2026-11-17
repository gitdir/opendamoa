import { Body, Controller, Get, Post, Req, Res, UseGuards } from '@nestjs/common';
import { AdminGuard, assertTrustedOrigin, cookieToken } from './admin.guard';
import { AuthService, SESSION_AGE_MS, SESSION_COOKIE } from './auth.service';
import { LEGACY_ADMIN_COOKIE, sessionCookieOptions } from '../../account/session';

type RequestShape = { method: string; headers: { cookie?: string; origin?: string } };
type ResponseShape = { cookie: (name: string, value: string, options: object) => void; clearCookie: (name: string, options: object) => void };

@Controller('admin/auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('login')
  async login(@Req() request: RequestShape, @Body() body: { loginId?: unknown; password?: unknown }, @Res({ passthrough: true }) response: ResponseShape) {
    assertTrustedOrigin(request);
    const { token, admin } = await this.auth.login(typeof body?.loginId === 'string' ? body.loginId : '', typeof body?.password === 'string' ? body.password : '');
    response.cookie(SESSION_COOKIE, token, sessionCookieOptions());
    response.clearCookie(LEGACY_ADMIN_COOKIE, { path: '/' });
    response.clearCookie(LEGACY_ADMIN_COOKIE, { path: '/admin' });
    return admin;
  }

  @UseGuards(AdminGuard)
  @Get('me')
  me(@Req() request: RequestShape & { admin: { userCode: string; loginId: string; displayName: string; email: string } }) { return request.admin; }

  @UseGuards(AdminGuard)
  @Post('logout')
  async logout(@Req() request: RequestShape, @Res({ passthrough: true }) response: ResponseShape) {
    await this.auth.logout(cookieToken(request.headers.cookie));
    response.clearCookie(SESSION_COOKIE, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict', path: '/' });
    response.clearCookie(LEGACY_ADMIN_COOKIE, { path: '/' });
    response.clearCookie(LEGACY_ADMIN_COOKIE, { path: '/admin' });
    return { status: 'ok' };
  }
}
