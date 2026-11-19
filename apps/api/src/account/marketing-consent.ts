import { BadRequestException } from '@nestjs/common';
import { sql, type Kysely, type Transaction } from 'kysely';
import { legalDocumentVersion } from './legal-consent';

type Db = Kysely<Record<string, never>> | Transaction<Record<string, never>>;

export async function publishedMarketingVersion(db: Db): Promise<string | null> {
  const row = (await sql<{ content: string | null }>`SELECT marketing_consent AS content FROM site_settings WHERE idx=1 AND marketing_consent_published=1 LIMIT 1`.execute(db)).rows[0];
  if (!row?.content?.replace(/<[^>]*>/g, '').trim()) return null;
  return legalDocumentVersion(row.content);
}

// 가입 때 공개된 문서가 없으면 선택 동의를 기록하지 않으며 가입 자체는 계속 허용한다.
export async function recordInitialMarketingConsent(db: Db, userIdx: number, requested: boolean, acceptedVersion: string | null): Promise<void> {
  if (!requested) return;
  const version = await publishedMarketingVersion(db);
  if (!version) return;
  if (acceptedVersion !== version) throw new Error('LEGAL_DOCUMENTS_CHANGED');
  await sql`UPDATE users SET marketing_accepted_at=NOW(6), marketing_withdrawn_at=NULL, marketing_document_version=${version} WHERE idx=${userIdx}`.execute(db);
  await sql`INSERT INTO user_marketing_consent_events (user_idx,action_code,document_version) VALUES (${userIdx},'opt_in',${version})`.execute(db);
}

export async function changeMarketingConsent(db: Kysely<Record<string, never>>, userIdx: number, accepted: boolean) {
  return db.transaction().execute(async trx => {
    const user = (await sql<{ acceptedAt: Date | null; withdrawnAt: Date | null; version: string | null }>`SELECT marketing_accepted_at AS acceptedAt, marketing_withdrawn_at AS withdrawnAt, marketing_document_version AS version FROM users WHERE idx=${userIdx} AND role_code IN ('user','partner') AND status_code='active' FOR UPDATE`.execute(trx)).rows[0];
    if (!user) throw new BadRequestException('활성 회원 계정을 확인해 주세요.');
    if (accepted === Boolean(user.acceptedAt)) return { accepted: Boolean(user.acceptedAt), acceptedAt: user.acceptedAt, withdrawnAt: user.withdrawnAt, documentVersion: user.version };
    if (accepted) {
      const version = await publishedMarketingVersion(trx);
      if (!version) throw new BadRequestException('마케팅 정보 수신 동의 문서가 게시된 후 동의할 수 있습니다.');
      await sql`UPDATE users SET marketing_accepted_at=NOW(6),marketing_withdrawn_at=NULL,marketing_document_version=${version} WHERE idx=${userIdx}`.execute(trx);
      await sql`INSERT INTO user_marketing_consent_events (user_idx,action_code,document_version) VALUES (${userIdx},'opt_in',${version})`.execute(trx);
    } else {
      await sql`UPDATE users SET marketing_accepted_at=NULL,marketing_withdrawn_at=NOW(6),marketing_document_version=NULL WHERE idx=${userIdx}`.execute(trx);
      await sql`INSERT INTO user_marketing_consent_events (user_idx,action_code,document_version) VALUES (${userIdx},'withdraw',${user.version})`.execute(trx);
    }
    const state = (await sql<{ acceptedAt: Date | null; withdrawnAt: Date | null; version: string | null }>`SELECT marketing_accepted_at AS acceptedAt,marketing_withdrawn_at AS withdrawnAt,marketing_document_version AS version FROM users WHERE idx=${userIdx}`.execute(trx)).rows[0]!;
    return { accepted, acceptedAt: state.acceptedAt, withdrawnAt: state.withdrawnAt, documentVersion: state.version };
  });
}
