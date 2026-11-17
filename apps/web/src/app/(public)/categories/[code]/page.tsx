import { notFound } from 'next/navigation';
import { CategoryBusinessList } from '../../../../components/CategoryBusinessList';
import { getPublicApi, type ApiCategory } from '../../../../lib/businessApi';

export default async function CategoryPage({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<{ page?: string }> }) {
  const { code } = await params;
  if (!/^[a-z0-9_-]{1,60}$/.test(code) || code === 'signs' || code === 'pos') notFound();
  const categories = await getPublicApi<ApiCategory[]>('/categories').catch(() => []);
  const category = categories.find(item => item.code === code && item.parentIdx === null);
  if (!category) notFound();
  const { page } = await searchParams;
  const number = page && /^[1-9]\d*$/.test(page) ? Math.min(Number(page), 100000) : 1;
  return <CategoryBusinessList code={code} name={category.name} pathname={`/categories/${code}`} page={number} />;
}
