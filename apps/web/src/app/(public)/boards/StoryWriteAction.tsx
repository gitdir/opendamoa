'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';

const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

export function StoryWriteAction({ initialCanWrite }: { initialCanWrite: boolean }) {
  const [canWrite, setCanWrite] = useState(initialCanWrite);

  useEffect(() => {
    let controller: AbortController | null = null;
    async function refresh() {
      controller?.abort();
      controller = new AbortController();
      const signal = controller.signal;
      try {
        // 운영의 분리된 API 호스트 쿠키는 Next 서버에 없으므로 브라우저에서 실제 작성 권한을 확인한다.
        const response = await fetch(`${api}/boards/story?page=1`, { credentials: 'include', cache: 'no-store', signal });
        const data = response.ok ? await response.json() as { canWrite?: boolean } : null;
        if (!signal.aborted) setCanWrite(data?.canWrite === true);
      } catch { if (!signal.aborted) setCanWrite(false); }
    }
    void refresh();
    window.addEventListener('focus', refresh);
    window.addEventListener('opendamoa:login-succeeded', refresh);
    return () => { controller?.abort(); window.removeEventListener('focus', refresh); window.removeEventListener('opendamoa:login-succeeded', refresh); };
  }, []);

  return canWrite ? <Link className="board-primary" href="/boards/story/write">글쓰기</Link> : null;
}
