import type { Metadata } from 'next';
import { getLegalDocument } from '../../../lib/legalDocument';
import 'suneditor/css/contents';

export const metadata: Metadata = { title: '이용약관', alternates: { canonical: '/terms' } };

export default async function TermsPage() {
  const document = await getLegalDocument('terms');
  return <main className="site-notice">{document.content && document.format === 'html' ? <div className="site-notice-content is-html sun-editor-editable" dangerouslySetInnerHTML={{ __html: document.content }} /> : <div className="site-notice-content">{document.content ?? '내용을 준비 중입니다.'}</div>}</main>;
}
