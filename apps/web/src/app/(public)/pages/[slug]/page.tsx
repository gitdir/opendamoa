import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getPublicApi } from '../../../../lib/businessApi';

type Page = { slug: string; title: string; showTitle: number; content: string; contentMode: 'editor' | 'html_file'; safeHtml?: string; safeCss?: string; cssScope?: string; imageUrl: string | null; seoTitle: string | null; seoDescription: string | null; statusCode: string };
function safeInline(line: string) { return line.split(/(\*\*[^*]+\*\*)/g).map((part, idx) => part.startsWith('**') && part.endsWith('**') ? <strong key={idx}>{part.slice(2,-2)}</strong> : part); }
async function load(slug: string) { if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(slug)) notFound(); return getPublicApi<Page>(`/navigation/pages/${slug}`).catch(() => notFound()); }
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params; const page = await load(slug);
  return { title: page.seoTitle || page.title, description: page.seoDescription || `${page.title}의 자세한 내용을 오픈다모아에서 확인하세요.`, alternates: { canonical: `/pages/${slug}` }, robots: { index: true, follow: true } };
}
export default async function CmsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params; const page = await load(slug);
  return <main className="signs-page">{page.showTitle !== 0 && <h1 className="signs-page-title">{page.title}</h1>}{page.imageUrl && <img src={page.imageUrl} alt="" />}
    {page.contentMode === 'html_file' ? <div className="cms-page-content" data-cms-scope={page.cssScope}>{page.safeCss && <style dangerouslySetInnerHTML={{ __html: page.safeCss }} />}<div dangerouslySetInnerHTML={{ __html: page.safeHtml ?? '' }} /></div> : <div className="cms-page-content">{page.content.split('\n').map((line, idx) => <p key={idx}>{safeInline(line)}</p>)}</div>}</main>;
}
