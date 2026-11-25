import { notFound } from 'next/navigation';
import { categoryHref } from '../../../config/publicNavigation';
import { CategoryBusinessList } from '../../../components/CategoryBusinessList';
import { BreadcrumbStructuredData } from '../../../components/PublicStructuredData';
import { getPublicApi, type ApiCategory } from '../../../lib/businessApi';

export async function generateMetadata({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<{ page?: string }> }) {
  const { code } = await params;
  if (!/^[a-z0-9_-]{1,60}$/.test(code) || code === 'signs' || code === 'pos') return { robots: { index: false } };
  const categories = await getPublicApi<ApiCategory[]>('/categories').catch(() => []);
  const category = categories.find(item => item.code === code && item.parentIdx === null);
  if (!category) return { robots: { index: false } };
  const input = (await searchParams).page;
  const page = input && /^[1-9]\d*$/.test(input) ? Math.min(Number(input), 100000) : 1;
  return { title: `${category.name} 업체${page > 1 ? ` ${page}페이지` : ''}`, description: `${category.name} 분야의 업체와 서비스를 찾아보세요.${page > 1 ? ` ${page}페이지 목록입니다.` : ''}`, alternates: { canonical: `${categoryHref(code)}${page > 1 ? `?page=${page}` : ''}` } };
}

export default async function CategoryPage({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { code } = await params;
  if (!/^[a-z0-9_-]{1,60}$/.test(code) || code === 'signs' || code === 'pos') notFound();
  const categories = await getPublicApi<ApiCategory[]>('/categories').catch(() => []);
  const category = categories.find(item => item.code === code && item.parentIdx === null);
  if (!category) notFound();
  const query = await searchParams;
  const { page } = query;
  const number = typeof page === 'string' && /^[1-9]\d*$/.test(page) ? Math.min(Number(page), 100000) : 1;
  const pathname = categoryHref(code);
  return <><BreadcrumbStructuredData items={[{ name: '홈', path: '/' }, { name: category.name, path: pathname }]} /><CategoryBusinessList code={code} name={category.name} pathname={pathname} page={number} filters={code === 'interior' ? query : undefined} /></>;
}
