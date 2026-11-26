import { createHash } from 'node:crypto';
import { sql, type Kysely, type Transaction } from 'kysely';

type Db = Kysely<Record<string, never>> | Transaction<Record<string, never>>;
export type ConsentVersions = {
  terms: string | null; privacy: string | null; marketing: string | null;
  termsRevision?: string | null; privacyRevision?: string | null;
};
type RequiredVersions = { terms: string; privacy: string; termsRevision?: string; privacyRevision?: string };

export const legalDocumentVersion = (content: string) => createHash('sha256').update(content).digest('hex');
const validVersion = (value: unknown): value is string => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(value);
const validRevision = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);

export function configuredLegalVersion(kind: 'terms' | 'privacy'): string | null {
  const value = process.env[kind === 'terms' ? 'TERMS_POLICY_VERSION' : 'PRIVACY_POLICY_VERSION']?.trim();
  return validVersion(value) ? value : null;
}

export async function requiredLegalDocumentVersions(db: Db): Promise<RequiredVersions | null> {
  const row = (await sql<{ terms: string | null; privacy: string | null }>`SELECT terms_of_service AS terms, privacy_policy AS privacy FROM site_settings WHERE idx=1 LIMIT 1`.execute(db)).rows[0];
  if (!row?.terms?.replace(/<[^>]*>/g, '').trim() || !row.privacy?.replace(/<[^>]*>/g, '').trim()) return null;
  const terms = configuredLegalVersion('terms'), privacy = configuredLegalVersion('privacy');
  if (!terms || !privacy) return null;
  return { terms, privacy, termsRevision: legalDocumentVersion(row.terms), privacyRevision: legalDocumentVersion(row.privacy) };
}

// 가입 중 문서가 교체됐다면 새 내용을 확인한 후 다시 동의하도록 거래를 취소한다.
export async function recordRequiredLegalConsents(db: Db, userIdx: number, accepted: ConsentVersions): Promise<void> {
  const versions = await requiredLegalDocumentVersions(db);
  if (!versions) throw new Error('REQUIRED_LEGAL_DOCUMENTS_UNPUBLISHED');
  assertRequiredConsentVersions(versions, accepted);
  await sql`UPDATE users SET terms_document_version=${versions.terms}, privacy_document_version=${versions.privacy} WHERE idx=${userIdx}`.execute(db);
}

export function assertRequiredConsentVersions(current: RequiredVersions, accepted: ConsentVersions): void {
  // 사람이 관리하는 버전이 같아도 가입 도중 실제 문서가 바뀌면 다시 확인한다.
  const revisionMatches = (version: string, currentRevision?: string, acceptedRevision?: string | null) =>
    !currentRevision || (acceptedRevision == null ? version === currentRevision : currentRevision === acceptedRevision);
  if (current.terms !== accepted.terms || current.privacy !== accepted.privacy
    || !revisionMatches(current.terms, current.termsRevision, accepted.termsRevision)
    || !revisionMatches(current.privacy, current.privacyRevision, accepted.privacyRevision)) throw new Error('LEGAL_DOCUMENTS_CHANGED');
}

export function consentVersions(value: unknown): ConsentVersions {
  if (typeof value === 'string') { try { value = value.length <= 1000 ? JSON.parse(value) : null; } catch { value = null; } }
  const input = value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
  return {
    terms: validVersion(input.terms) ? input.terms : null,
    privacy: validVersion(input.privacy) ? input.privacy : null,
    marketing: validRevision(input.marketing) ? input.marketing : null,
    ...(validRevision(input.termsRevision) && { termsRevision: input.termsRevision }),
    ...(validRevision(input.privacyRevision) && { privacyRevision: input.privacyRevision }),
  };
}
