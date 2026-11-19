import { Injectable } from '@nestjs/common';
import { sql } from 'kysely';
import { DatabaseService } from '../../database/database.service';

export type SiteSettingsRow = {
  siteName: string; defaultTitle: string; titleSuffix: string; description: string; keywords: string | null;
  canonicalUrl: string | null; allowIndexing: number; ogSiteName: string | null; ogTitle: string | null;
  ogDescription: string | null; ogImageUrl: string | null; faviconUrl: string | null;
  appleTouchIconUrl: string | null; androidIcon192Url: string | null; androidIcon512Url: string | null; maskableIconUrl: string | null;
  extraMeta: string | null;
  headCode: string | null; bodyStartCode: string | null; bodyEndCode: string | null; updatedAt: Date | null;
  businessCompanyName: string | null; businessRepresentativeName: string | null; businessRegistrationNumber: string | null;
  mailOrderBusinessNumber: string | null;
  businessAddress: string | null; businessContact: string | null; businessEmail: string | null;
  tossPosLeadNotificationEmails: string | null;
  privacyPolicy: string | null; termsOfService: string | null;
  privacyPolicyFormat: 'text' | 'html'; termsOfServiceFormat: 'text' | 'html';
  marketingConsent: string | null; marketingConsentFormat: 'text' | 'html'; marketingConsentPublished: number;
};
export type SiteSettingsInput = Omit<SiteSettingsRow, 'updatedAt' | 'privacyPolicy' | 'termsOfService' | 'privacyPolicyFormat' | 'termsOfServiceFormat' | 'marketingConsent' | 'marketingConsentFormat' | 'marketingConsentPublished'>;

@Injectable()
export class SiteSettingsRepository {
  constructor(private readonly database: DatabaseService) {}

  async get(): Promise<SiteSettingsRow | null> {
    const result = await sql<SiteSettingsRow>`SELECT site_name AS siteName, default_title AS defaultTitle,
      title_suffix AS titleSuffix, description, keywords, canonical_url AS canonicalUrl,
      allow_indexing AS allowIndexing, og_site_name AS ogSiteName, og_title AS ogTitle,
      og_description AS ogDescription, og_image_url AS ogImageUrl, favicon_url AS faviconUrl,
      apple_touch_icon_url AS appleTouchIconUrl, android_icon_192_url AS androidIcon192Url,
      android_icon_512_url AS androidIcon512Url, maskable_icon_url AS maskableIconUrl,
      extra_meta AS extraMeta, head_code AS headCode, body_start_code AS bodyStartCode,
      body_end_code AS bodyEndCode, business_company_name AS businessCompanyName,
      business_representative_name AS businessRepresentativeName, business_registration_number AS businessRegistrationNumber,
      mail_order_business_number AS mailOrderBusinessNumber,
      business_address AS businessAddress, business_contact AS businessContact, business_email AS businessEmail,
      toss_pos_lead_notification_emails AS tossPosLeadNotificationEmails,
      privacy_policy AS privacyPolicy, terms_of_service AS termsOfService,
      privacy_policy_format AS privacyPolicyFormat, terms_of_service_format AS termsOfServiceFormat,
      marketing_consent AS marketingConsent, marketing_consent_format AS marketingConsentFormat, marketing_consent_published AS marketingConsentPublished,
      updated_at AS updatedAt FROM site_settings WHERE idx=1 LIMIT 1`.execute(this.database.db);
    return result.rows[0] ?? null;
  }

  async tossPosLeadNotificationRecipients(): Promise<string[]> {
    const result = await sql<{ emails: string | null }>`SELECT toss_pos_lead_notification_emails AS emails FROM site_settings WHERE idx=1 LIMIT 1`.execute(this.database.db);
    return result.rows[0]?.emails?.split(',').map(email => email.trim()).filter(Boolean) ?? [];
  }

  async legalDocument(kind: 'privacy' | 'terms' | 'marketing'): Promise<{ content: string | null; format: 'text' | 'html'; published: boolean }> {
    const column = sql.ref(kind === 'privacy' ? 'privacy_policy' : kind === 'terms' ? 'terms_of_service' : 'marketing_consent');
    const formatColumn = sql.ref(kind === 'privacy' ? 'privacy_policy_format' : kind === 'terms' ? 'terms_of_service_format' : 'marketing_consent_format');
    const publishedColumn = kind === 'marketing' ? sql.ref('marketing_consent_published') : sql`1`;
    const result = await sql<{ content: string | null; format: 'text' | 'html'; published: number }>`SELECT ${column} AS content, ${formatColumn} AS format, ${publishedColumn} AS published FROM site_settings WHERE idx=1 LIMIT 1`.execute(this.database.db);
    const row = result.rows[0];
    return row ? { content: row.content, format: row.format, published: Boolean(row.published && row.content) } : { content: null, format: 'text', published: false };
  }

  async saveLegalDocument(kind: 'privacy' | 'terms' | 'marketing', content: string | null, actorCode: string, published?: boolean): Promise<void> {
    const column = sql.ref(kind === 'privacy' ? 'privacy_policy' : kind === 'terms' ? 'terms_of_service' : 'marketing_consent');
    const formatColumn = sql.ref(kind === 'privacy' ? 'privacy_policy_format' : kind === 'terms' ? 'terms_of_service_format' : 'marketing_consent_format');
    const publication = kind === 'marketing' ? sql`, marketing_consent_published=${content && published ? 1 : 0}` : sql``;
    await sql`UPDATE site_settings SET ${column}=${content}, ${formatColumn}='html' ${publication}, updated_by_user_idx=(SELECT idx FROM users WHERE user_code=${actorCode} AND role_code='admin' LIMIT 1) WHERE idx=1`.execute(this.database.db);
  }

  async save(value: SiteSettingsInput, actorCode: string): Promise<void> {
    await sql`UPDATE site_settings SET site_name=${value.siteName}, default_title=${value.defaultTitle},
      title_suffix=${value.titleSuffix}, description=${value.description}, keywords=${value.keywords},
      canonical_url=${value.canonicalUrl}, allow_indexing=${value.allowIndexing}, og_site_name=${value.ogSiteName},
      og_title=${value.ogTitle}, og_description=${value.ogDescription}, og_image_url=${value.ogImageUrl},
      favicon_url=${value.faviconUrl}, apple_touch_icon_url=${value.appleTouchIconUrl},
      android_icon_192_url=${value.androidIcon192Url}, android_icon_512_url=${value.androidIcon512Url},
      maskable_icon_url=${value.maskableIconUrl}, extra_meta=${value.extraMeta}, head_code=${value.headCode},
      body_start_code=${value.bodyStartCode}, body_end_code=${value.bodyEndCode},
      business_company_name=${value.businessCompanyName}, business_representative_name=${value.businessRepresentativeName},
      business_registration_number=${value.businessRegistrationNumber}, business_address=${value.businessAddress},
      mail_order_business_number=${value.mailOrderBusinessNumber},
      business_contact=${value.businessContact}, business_email=${value.businessEmail},
      toss_pos_lead_notification_emails=${value.tossPosLeadNotificationEmails},
      updated_by_user_idx=(SELECT idx FROM users WHERE user_code=${actorCode} AND role_code='admin' LIMIT 1)
      WHERE idx=1`.execute(this.database.db);
  }
}
