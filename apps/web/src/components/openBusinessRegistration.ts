import type { MouseEvent, MutableRefObject } from 'react';

export async function openBusinessRegistration(event: MouseEvent<HTMLAnchorElement>, checking: MutableRefObject<boolean>) {
  event.preventDefault();
  if (checking.current) return;
  checking.current = true;
  try {
    const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001'}/account/auth/me`, { credentials: 'include', cache: 'no-store' });
    const destination = '/mypage?tab=business&action=create';
    if (response.ok) {
      const account = await response.json() as { roleCode?: string };
      window.location.assign(account.roleCode === 'admin' ? '/odadmin/businesses' : destination);
    }
    else if (response.status === 401) window.location.assign(`/login?type=business&returnTo=${encodeURIComponent(destination)}`);
    else window.alert('로그인 상태를 확인할 수 없습니다. 잠시 후 다시 시도해 주세요.');
  } catch {
    window.alert('로그인 상태를 확인할 수 없습니다. 잠시 후 다시 시도해 주세요.');
  } finally { checking.current = false; }
}
