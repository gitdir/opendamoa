export type TossPosLeadValues = {
  stage: string; history: string; businessNumber: string; industry: string;
  contact: string; phone: string; memo: string;
  privacyConsent: boolean; thirdPartyConsent: boolean;
};

export type TossPosLeadField = keyof TossPosLeadValues;
export type TossPosLeadErrors = Partial<Record<TossPosLeadField, string>>;

export function validateTossPosLead(value: TossPosLeadValues): TossPosLeadErrors {
  const errors: TossPosLeadErrors = {};
  if (!value.stage) errors.stage = '매장 운영 상황을 선택해 주세요.';
  if (!value.history) errors.history = '토스 POS 가입 이력을 선택해 주세요.';
  else if (value.history === '과거 또는 현재 가입 이력 있음') errors.history = '토스 POS 이용경험이 있는 매장은 신청할 수 없습니다.';
  if (!/^\d{10}$/.test(value.businessNumber)) errors.businessNumber = '사업자등록번호는 숫자 10자리로 입력해 주세요.';
  if (!value.industry) errors.industry = '업종을 선택해 주세요.';
  if ([...value.contact.trim()].length < 2 || [...value.contact.trim()].length > 5) errors.contact = '담당자 성함은 2~5자로 입력해 주세요.';
  if (!/^01[016789]\d{7,8}$/.test(value.phone)) errors.phone = '휴대전화번호는 010 등으로 시작하는 숫자 10~11자리로 입력해 주세요.';
  if (value.memo.trim().length > 500) errors.memo = '추가문의는 500자 이내로 입력해 주세요.';
  if (!value.privacyConsent) errors.privacyConsent = '개인정보 수집·이용에 동의해 주세요.';
  if (!value.thirdPartyConsent) errors.thirdPartyConsent = '개인정보 제3자 제공에 동의해 주세요.';
  return errors;
}

export async function submitTossPosLead(
  fetcher: typeof fetch, url: string, values: TossPosLeadValues, requestId: string,
): Promise<void> {
  let response: Response;
  try {
    response = await fetcher(url, {
      method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requestId, ...values }),
    });
  } catch {
    throw new Error('서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.');
  }
  const result: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message = result && typeof result === 'object' && 'message' in result ? result.message : null;
    if (response.status < 500 && typeof message === 'string' && /^[^<>\r\n]{1,150}$/.test(message) && /[가-힣]/.test(message)) throw new Error(message);
    throw new Error('상담 신청을 접수하지 못했습니다. 잠시 후 다시 시도해 주세요.');
  }
  // 기존 API는 DB INSERT 또는 동일 요청 코드의 기접수 확인 후 이 문구를 반환한다.
  if (!result || typeof result !== 'object' || !('message' in result) || result.message !== '상담 신청이 접수되었습니다.') {
    throw new Error('접수 결과를 확인하지 못했습니다. 잠시 후 다시 확인해 주세요.');
  }
}
