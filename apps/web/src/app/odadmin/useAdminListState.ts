'use client';

import { useEffect, useState } from 'react';

const prefix = 'odadmin:list:v1:';

// 관리자 목록은 인증 확인 뒤에 마운트된다. 검색어는 같은 탭에서만 복원한다.
export function useAdminListState<T>(key: string, initial: T) {
  const storageKey = prefix + key;
  const [value, setValue] = useState<T>(() => {
    try {
      const saved = sessionStorage.getItem(storageKey);
      if (saved !== null) return JSON.parse(saved) as T;
    } catch { /* 저장소를 사용할 수 없으면 기본값으로 조회한다. */ }
    return initial;
  });

  useEffect(() => {
    try { sessionStorage.setItem(storageKey, JSON.stringify(value)); }
    catch { /* 저장소 접근 실패와 무관하게 현재 화면의 검색은 동작한다. */ }
  }, [storageKey, value]);

  return [value, setValue] as const;
}

export function clearAdminListState() {
  try {
    for (let index = sessionStorage.length - 1; index >= 0; index--) {
      const key = sessionStorage.key(index);
      if (key?.startsWith(prefix)) sessionStorage.removeItem(key);
    }
  } catch { /* 브라우저 저장소가 차단돼도 로그아웃은 진행한다. */ }
}
