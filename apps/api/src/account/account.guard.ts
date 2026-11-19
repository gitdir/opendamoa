import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { assertTrustedOrigin } from '../admin/auth/admin.guard';
import { ACCOUNT_COOKIE, AccountService } from './account.service';

export type AccountRequest = { method: string; headers: { cookie?: string; origin?: string }; account?: { userIdx: number; userCode: string; loginId: string | null; displayName: string; memberType: 'general' | 'business' | null; roleCode: string } };
export const accountToken = (cookie: string | undefined) => cookie?.split(';').map(part => part.trim()).find(part => part.startsWith(`${ACCOUNT_COOKIE}=`))?.slice(ACCOUNT_COOKIE.length + 1);

@Injectable()
export class AccountGuard implements CanActivate {
  constructor(private readonly accounts: AccountService) {}
  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<AccountRequest>();
    assertTrustedOrigin(request);
    request.account = await this.accounts.current(accountToken(request.headers.cookie));
    return true;
  }
}
