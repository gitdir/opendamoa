import { CategoryBusinessList } from '../../../components/CategoryBusinessList';
import type { Metadata } from 'next';

export async function generateMetadata({ searchParams }: { searchParams: Promise<{ page?: string }> }): Promise<Metadata> {
  const { page: input } = await searchParams;
  const page = input && /^[1-9]\d*$/.test(input) ? Math.min(Number(input), 100000) : 1;
  return { title: `POS · 키오스크 업체${page > 1 ? ` ${page}페이지` : ''}`, description: `POS · 키오스크 업체를 찾아보세요.${page > 1 ? ` ${page}페이지 목록입니다.` : ''}`, alternates: { canonical: `/pos${page > 1 ? `?page=${page}` : ''}` } };
}

export default async function PosPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const { page } = await searchParams;
  const number = page && /^[1-9]\d*$/.test(page) ? Math.min(Number(page), 100000) : 1;
  return <CategoryBusinessList code="pos" name="POS · 키오스크" pathname="/pos" page={number} />;
}
