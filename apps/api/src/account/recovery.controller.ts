import { Body, Controller, Header, Post, Req } from '@nestjs/common';
import { assertTrustedOrigin } from '../admin/auth/admin.guard';
import { RecoveryService } from './recovery.service';

type RequestShape = { method: string; headers: { origin?: string; host?: string }; socket?: { remoteAddress?: string } };

@Controller('account/recovery')
export class RecoveryController {
  constructor(private readonly recovery: RecoveryService) {}
  @Post('login-id/request') @Header('Cache-Control', 'no-store') requestId(@Req() request: RequestShape, @Body() body: Record<string, unknown>) { assertTrustedOrigin(request); return this.recovery.requestId(body?.email, request.socket?.remoteAddress); }
  @Post('login-id/verify') @Header('Cache-Control', 'no-store') verifyId(@Req() request: RequestShape, @Body() body: Record<string, unknown>) { assertTrustedOrigin(request); return this.recovery.verifyId(body?.email, body?.code); }
  @Post('password/request') @Header('Cache-Control', 'no-store') requestPassword(@Req() request: RequestShape, @Body() body: Record<string, unknown>) { assertTrustedOrigin(request); return this.recovery.requestPassword(body?.loginId, body?.email, request.socket?.remoteAddress); }
  @Post('password/validate') @Header('Cache-Control', 'no-store') valid(@Req() request: RequestShape, @Body() body: Record<string, unknown>) { assertTrustedOrigin(request); return this.recovery.validToken(body?.token); }
  @Post('password/reset') @Header('Cache-Control', 'no-store') reset(@Req() request: RequestShape, @Body() body: Record<string, unknown>) { assertTrustedOrigin(request); return this.recovery.reset(body?.token, body?.password, body?.confirmation); }
}
