import Link from 'next/link';
import type { Post } from './board-data';

const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

export function BoardGallery({ code, posts, currentPostId }: { code: string; posts: Post[]; currentPostId?: number }) {
  return <div className={`board-gallery${code === 'story' ? ' board-gallery-story' : ''}`}>
    {posts.map(post => <Link className={`board-card${post.idx === currentPostId ? ' board-card-current' : ''}`} aria-current={post.idx === currentPostId ? 'page' : undefined} key={post.idx} href={`/boards/${code}/${post.idx}`}>
      <div className="board-thumb">{post.thumbnail
        ? <img src={`${api}${post.thumbnail}`} alt="" />
        : <img src="/images/board-placeholder.svg" alt="기본 이미지" />}</div>
      <div className="board-card-body">{post.isNotice ? '[공지] ' : ''}{post.title}</div>
      {post.idx === currentPostId && <span className="board-current-badge">현재 게시글</span>}
    </Link>)}
  </div>;
}
