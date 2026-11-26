import { configuredLegalVersion } from './legal-consent';

export type SignupKind = 'general' | 'business' | 'social';

export function signupPolicyStatus(kind: SignupKind) {
  const commonPublished = process.env.LEGAL_DOCUMENTS_PUBLISHED === 'true'
    && !!configuredLegalVersion('terms') && !!configuredLegalVersion('privacy');
  const businessPublished = commonPublished && process.env.BUSINESS_PRIVACY_DOCUMENT_PUBLISHED === 'true'
    && !!process.env.BUSINESS_PRIVACY_POLICY_VERSION;
  const enabled = process.env[`${kind.toUpperCase()}_SIGNUP_ENABLED`] === 'true';
  // 실제 약관이 없는 로컬 테스트는 명시적 설정과 로컬 DB 주소가 모두 맞을 때만 허용한다.
  const localDraft = kind !== 'social' && process.env.NODE_ENV !== 'production'
    && process.env.LOCAL_DRAFT_SIGNUP_ENABLED === 'true'
    && ['127.0.0.1', 'localhost'].includes(process.env.DB_HOST ?? '')
    && process.env.DB_NAME === 'opendamoa';
  return { available: (enabled && (kind === 'business' ? businessPublished : commonPublished)) || localDraft, draftMode: localDraft };
}
