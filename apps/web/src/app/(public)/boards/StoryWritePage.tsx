'use client';

import { useEffect, useState } from 'react';
import { BoardEditor } from './board-editor';
import type { Board } from './board-data';

const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
type Access = { board: Board; canWrite: boolean; isAdmin: boolean };

export function StoryWritePage() {
  const [access, setAccess] = useState<Access | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    void fetch(`${api}/boards/story?page=1`, { credentials: 'include', cache: 'no-store', signal: controller.signal })
      .then(async response => response.ok ? await response.json() as Access : null)
      .then(data => { if (!controller.signal.aborted) setAccess(data?.canWrite ? data : null); })
      .catch(() => { if (!controller.signal.aborted) setAccess(null); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, []);

  return <main className="board-page"><div className="container">
    {loading ? <p role="status">글쓰기 권한을 확인하는 중입니다.</p> : access ? <BoardEditor board={access.board} isAdmin={access.isAdmin} /> : <p role="alert">글쓰기 권한이 없습니다.</p>}
  </div></main>;
}
