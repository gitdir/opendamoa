import type { Metadata } from 'next';
import { getLegalDocument } from '../../../lib/legalDocument';
import 'suneditor/css/contents';

export const metadata: Metadata = { title: '마케팅 정보 수신 동의', alternates: { canonical: '/marketing-consent' } };

export default async function MarketingConsentPage() {
  const document = await getLegalDocument('marketing');
  return <main className="site-notice">{document.content && document.format === 'html' ? <div className="site-notice-content is-html sun-editor-editable" dangerouslySetInnerHTML={{ __html: document.content }} /> : <div className="site-notice-content">{document.content ?? '내용을 준비 중입니다.'}</div>}</main>;
}
