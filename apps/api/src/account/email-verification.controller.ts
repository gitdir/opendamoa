import { BadRequestException, Body, Controller, Param, Post, Req, Res } from '@nestjs/common';
import { assertTrustedOrigin } from '../admin/auth/admin.guard';
import { emailProofCookieName, emailProofToken, EmailVerificationService } from './email-verification.service';
import type { SignupPurpose } from './email-verification.repository';

type RequestShape = { method: string; headers: { cookie?: string; origin?: string; host?: string }; socket?: { remoteAddress?: string } };
type ResponseShape = { cookie: (name: string, value: string, options: object) => void };
const purposeValue = (value: string): SignupPurpose => {
  if (value !== 'general' && value !== 'business' && value !== 'social') throw new BadRequestException('가입 유형을 확인해 주세요.');
  return value;
};

@Controller('account/email-verification')
export class EmailVerificationController {
  constructor(private readonly service: EmailVerificationService) {}

  @Post(':purpose/send')
  async send(@Param('purpose') rawPurpose: string, @Req() request: RequestShape, @Body() body: { email?: unknown }, @Res({ passthrough: true }) response: ResponseShape) {
    assertTrustedOrigin(request);
    const purpose = purposeValue(rawPurpose);
    const result = await this.service.send(body?.email, purpose, request.socket?.remoteAddress);
    response.cookie(emailProofCookieName(purpose), result.token, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict', path: '/', maxAge: 5 * 60 * 1000 });
    return { expiresInSeconds: result.expiresInSeconds, resendAfterSeconds: result.resendAfterSeconds };
  }

  @Post(':purpose/verify')
  verify(@Param('purpose') rawPurpose: string, @Req() request: RequestShape, @Body() body: { code?: unknown }) {
    assertTrustedOrigin(request);
    const purpose = purposeValue(rawPurpose);
    return this.service.verify(emailProofToken(request.headers.cookie, purpose), body?.code);
  }
}
