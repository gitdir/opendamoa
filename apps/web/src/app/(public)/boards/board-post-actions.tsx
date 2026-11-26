'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

function DeletePostButton({ code, postId }: { code: string; postId: number }) {
  const router = useRouter();
  const [deleting, setDeleting] = useState(false);
  async function remove() {
    if (deleting || !window.confirm('게시글을 삭제할까요?')) return;
    setDeleting(true);
    try {
      const response = await fetch(`${api}/boards/${code}/${postId}`, { method: 'DELETE', credentials: 'include' });
      if (!response.ok) throw new Error();
      router.push(`/boards/${code}`);
    } catch {
      window.alert('게시글을 삭제하지 못했습니다.');
      setDeleting(false);
    }
  }
  return <button type="button" disabled={deleting} onClick={remove}>{deleting ? '삭제 중…' : '삭제'}</button>;
}

export function StoryDeleteAction({ postId, initialIsAdmin }: { postId: number; initialIsAdmin: boolean }) {
  const [isAdmin, setIsAdmin] = useState(initialIsAdmin);
  useEffect(() => {
    // API 호스트에만 있는 관리자 쿠키도 브라우저 요청에서 확인한다.
    const controller = new AbortController();
    fetch(`${api}/admin/auth/me`, { credentials: 'include', cache: 'no-store', signal: controller.signal })
      .then(response => { if (!controller.signal.aborted) setIsAdmin(response.ok); })
      .catch(() => { if (!controller.signal.aborted) setIsAdmin(false); });
    return () => controller.abort();
  }, [postId]);
  return isAdmin ? <DeletePostButton code="story" postId={postId} /> : null;
}

export function BoardPostActions({ code, postId }: { code: string; postId: number }) {
  return <div className="board-actions">
    <Link href={`/boards/${code}/${postId}/edit`}>수정</Link>
    {code !== 'story' && <DeletePostButton code={code} postId={postId} />}
  </div>;
}
