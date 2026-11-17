export type TossPosEmailLead = {
  contactName: string;
  mobilePhone: string;
  storeStage: string;
  businessRegistrationNumber?: string | null;
  industry?: string | null;
  tossPosHistory: string;
  businessName?: string | null;
  openingRegion?: string | null;
  inquiryContent?: string | null;
  privacyConsent: string;
  thirdPartyConsent: string;
  createdAtUtc: string;
};

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]!);
const cellValue = (value?: string | null) => escapeHtml(value?.trim() || '-').replace(/\r\n|\r|\n/g, '<br>');

export function tossPosNotificationHtml(lead: TossPosEmailLead, adminUrl: string): string {
  const submittedAt = new Date(`${lead.createdAtUtc.replace(' ', 'T')}Z`).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
  const fields: Array<[string, string | null | undefined]> = [
    ['담당자명', lead.contactName],
    ['핸드폰번호', lead.mobilePhone],
    ['매장운영상황', lead.storeStage],
    ['사업자등록번호', lead.businessRegistrationNumber],
    ['업종', lead.industry],
    ['토스포스 가입이력', lead.tossPosHistory],
    ...(lead.businessName ? [['상호명', lead.businessName] as [string, string]] : []),
    ...(lead.openingRegion ? [['오픈지역', lead.openingRegion] as [string, string]] : []),
    ['추가문의', lead.inquiryContent],
    ['개인정보동의', lead.privacyConsent],
    ['제3자 제공동의', lead.thirdPartyConsent],
    ['신청일자', submittedAt],
  ];
  const rows = fields.map(([label, value]) => `<tr><td width="36%" valign="top" style="padding:13px 14px;border-bottom:1px solid #e8edf4;background:#f8fafc;color:#52627a;font-size:13px;line-height:1.6;font-weight:700;">${escapeHtml(label)}</td><td width="64%" valign="top" style="padding:13px 14px;border-bottom:1px solid #e8edf4;color:#172b4d;font-size:14px;line-height:1.7;word-break:break-word;">${cellValue(value)}</td></tr>`).join('');
  const safeUrl = escapeHtml(adminUrl);
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body style="margin:0;padding:0;background:#f3f6fa;font-family:Arial,'Malgun Gothic',sans-serif;color:#172b4d;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f3f6fa;"><tr><td align="center" style="padding:24px 12px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;border:1px solid #dfe6ef;background:#ffffff;"><tr><td style="padding:27px 26px;background:#172b4d;color:#ffffff;"><div style="font-size:13px;line-height:1.4;font-weight:800;letter-spacing:1.6px;">OPENDAMOA</div><div style="padding-top:10px;font-size:22px;line-height:1.4;font-weight:700;">토스 POS 신규 상담 신청</div></td></tr><tr><td style="padding:24px 20px 12px;color:#52627a;font-size:14px;line-height:1.7;">새로운 상담 신청이 접수되었습니다. 아래 내용을 확인해 주세요.</td></tr><tr><td style="padding:0 20px 25px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid #dfe6ef;border-left:1px solid #dfe6ef;border-right:1px solid #dfe6ef;border-collapse:collapse;">${rows}</table></td></tr><tr><td style="padding:0 20px 26px;"><a href="${safeUrl}" style="display:inline-block;padding:11px 18px;background:#ed174c;color:#ffffff;font-size:13px;line-height:1.5;font-weight:700;text-decoration:none;">관리자 상담관리에서 확인</a></td></tr><tr><td style="padding:18px 20px;border-top:1px solid #e8edf4;color:#79879a;font-size:12px;line-height:1.6;">오픈다모아 · 이 메일은 상담 신청 접수 후 자동으로 발송되었습니다.</td></tr></table></td></tr></table></body></html>`;
}
