import { CategoryBusinessList } from '../../../components/CategoryBusinessList';

export default async function PosPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const { page } = await searchParams;
  const number = page && /^[1-9]\d*$/.test(page) ? Math.min(Number(page), 100000) : 1;
  return <CategoryBusinessList code="pos" name="POS · 키오스크" pathname="/pos" page={number} />;
}
