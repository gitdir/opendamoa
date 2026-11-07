import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { AuthService, SESSION_COOKIE } from './auth.service';

type RequestShape = { method: string; headers: { cookie?: string; origin?: string; host?: string }; admin?: { userCode: string; loginId: string; displayName: string; email: string } };
export function cookieToken(cookie: string | undefined): string | undefined {
  return cookie?.split(';').map(part => part.trim()).find(part => part.startsWith(`${SESSION_COOKIE}=`))?.slice(SESSION_COOKIE.length + 1);
}

export function assertTrustedOrigin(request: RequestShape): void {
  if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) return;
  const allowed = process.env.WEB_ORIGIN ?? 'http://localhost:81';
  if (request.headers.origin !== allowed) throw new ForbiddenException('요청 출처가 올바르지 않습니다.');
}

@Injectable()
export class AdminGuard implements CanActivate {
  constructor(private readonly auth: AuthService) {}
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestShape>();
    assertTrustedOrigin(request);
    request.admin = await this.auth.current(cookieToken(request.headers.cookie));
    return true;
  }
}
