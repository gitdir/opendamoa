const siteName = '오픈다모아';
const logoPath = '/opendamoa-logo.png';
const navy = '#0c1c4d';
const red = '#f20b35';

function publicSiteUrl() {
  const url = new URL(process.env.PUBLIC_SITE_URL || process.env.WEB_ORIGIN || 'http://localhost:81');
  if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error('Invalid public site URL');
  return url.origin;
}

export function signupVerificationEmail(code: string) {
  const siteUrl = publicSiteUrl();
  // 이메일 전용 이미지로, 홈페이지 텍스트 로고의 시각 요소가 바뀌면 이 파일도 갱신한다.
  const logoUrl = new URL(logoPath, siteUrl).href;
  const subject = `[${siteName}] 회원가입 이메일 인증번호 안내`;
  const text = `${siteName} 이메일 인증번호 안내\n\n회원가입을 위해 아래 인증번호를 입력해 주세요.\n\n${code}\n\n인증번호는 5분 이내에 입력해 주세요.\n요청하지 않으셨다면 이 메일을 무시해 주세요.\n\n${siteName} · ${siteUrl}\n이 메일은 자동으로 발송되었습니다.`;
  const html = `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f5f7fb;font-family:Arial,'Malgun Gothic',sans-serif;color:${navy};">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background:#f5f7fb;"><tr><td align="center" style="padding:32px 16px;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:560px;background:#ffffff;border:1px solid #e0e7f0;border-radius:14px;">
<tr><td style="padding:36px 36px 0;"><a href="${siteUrl}" style="text-decoration:none;"><img src="${logoUrl}" width="160" height="42" alt="${siteName}" style="display:block;width:160px;height:42px;border:0;"></a></td></tr>
<tr><td style="padding:28px 36px 0;font-size:26px;line-height:1.4;font-weight:700;color:${navy};">이메일 인증번호 안내</td></tr>
<tr><td style="padding:14px 36px 0;font-size:15px;line-height:1.8;color:#475569;">회원가입을 위해 아래 인증번호를 입력해 주세요.</td></tr>
<tr><td style="padding:28px 36px 0;"><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"><tr><td align="center" style="padding:22px 12px;background:#fff2f4;border:1px solid #ffd1da;border-radius:10px;color:${red};font-size:34px;line-height:1.2;font-weight:700;letter-spacing:6px;">${code}</td></tr></table></td></tr>
<tr><td style="padding:24px 36px 0;font-size:14px;line-height:1.8;color:${navy};">인증번호는 <strong>5분 이내</strong>에 입력해 주세요.</td></tr>
<tr><td style="padding:10px 36px 36px;font-size:13px;line-height:1.8;color:#64748b;">요청하지 않으셨다면 이 메일을 무시해 주세요.</td></tr>
<tr><td style="padding:22px 36px;border-top:1px solid #e9eef5;font-size:12px;line-height:1.8;color:#64748b;">${siteName} · <a href="${siteUrl}" style="color:${navy};text-decoration:none;">${siteUrl}</a><br>이 메일은 자동으로 발송되었습니다.</td></tr>
</table></td></tr></table></body></html>`;
  return { subject, text, html, logoUrl };
}

export function businessApprovalEmail() {
  const siteUrl = publicSiteUrl();
  const loginUrl = new URL('/login?type=business', siteUrl).href;
  const logoUrl = new URL(logoPath, siteUrl).href;
  const subject = '[오픈다모아] 사업자회원 승인이 완료되었습니다';
  const text = `사업자회원 승인이 완료되었습니다\n\n사업자회원 가입 신청이 승인되었습니다. 이제 사업자회원으로 로그인할 수 있습니다.\n\n사업자회원 로그인: ${loginUrl}\n\n${siteName} · 이 메일은 자동으로 발송되었습니다.`;
  const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body style="margin:0;background:#f5f7fb;font-family:Arial,'Malgun Gothic',sans-serif;color:${navy};"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f7fb;"><tr><td align="center" style="padding:24px 12px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border:1px solid #e0e7f0;border-radius:14px;"><tr><td style="padding:32px 32px 0;"><a href="${siteUrl}"><img src="${logoUrl}" width="160" height="42" alt="${siteName}" style="display:block;border:0;"></a></td></tr><tr><td style="padding:28px 32px 0;font-size:24px;line-height:1.4;font-weight:700;color:${navy};">사업자회원 승인이 완료되었습니다</td></tr><tr><td style="padding:14px 32px 0;font-size:15px;line-height:1.8;color:#475569;">사업자회원 가입 신청이 승인되었습니다.<br>이제 사업자회원으로 로그인할 수 있습니다.</td></tr><tr><td style="padding:28px 32px 36px;"><a href="${loginUrl}" style="display:inline-block;padding:13px 24px;border-radius:8px;background:${red};color:#fff;font-size:15px;font-weight:700;text-decoration:none;">사업자회원 로그인</a></td></tr><tr><td style="padding:20px 32px;border-top:1px solid #e9eef5;font-size:12px;color:#64748b;">${siteName} · 이 메일은 자동으로 발송되었습니다.</td></tr></table></td></tr></table></body></html>`;
  return { subject, text, html, logoUrl, loginUrl };
}
