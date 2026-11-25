'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import { categoryHref } from '../config/publicNavigation';
import { businessListContext } from './businessListContext';

export function useBusinessNavigationPath() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  if (!/^\/business\/[A-Za-z0-9]{12}$/.test(pathname)) return pathname;

  // 상세 URL은 공통 경로이므로 목록에서 전달한 분류로 메뉴를 선택한다.
  const values = searchParams.getAll('list');
  const { list } = businessListContext({ list: values.length === 1 ? values[0] : undefined });
  if (list === 'signs') return '/signs';
  return list.startsWith('category:') ? categoryHref(list.slice('category:'.length)) : pathname;
}
