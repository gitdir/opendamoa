import Link from 'next/link';
import { notFound } from 'next/navigation';
import { businessHref, getPublicApi, PublicApiError } from '../../../../lib/businessApi';

export default async function MiniHomePage({ params }: { params: Promise<{ public_code: string }> }) {
  const { public_code: code } = await params;
  if (!/^[A-Za-z0-9_-]{1,40}$/.test(code)) notFound();

  const miniHome = await getPublicApi<{ businessCode: string; name: string; introduction: string | null }>(
    `/businesses/mini-homes/${encodeURIComponent(code)}`,
  ).catch((error: unknown) => {
    if (error instanceof PublicApiError && error.status === 404) notFound();
    throw error;
  });

  return <main className="business-detail">
    <header className="business-detail-heading business-detail-heading-actions">
      <h1>{miniHome.name}</h1>
      <div className="business-detail-utility"><Link href={businessHref(miniHome.businessCode)}>업체 정보</Link></div>
    </header>
    {miniHome.introduction && <article className="business-detail-card"><p>{miniHome.introduction}</p></article>}
  </main>;
}
