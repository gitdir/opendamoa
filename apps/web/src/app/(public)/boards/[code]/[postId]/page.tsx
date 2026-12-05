import { Suspense } from 'react';
import { BoardGallery } from '../../BoardGallery';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { boardFetch,safeCode,safeId,type Board,type Post,type Attachment } from '../../board-data';
import { BoardPostActions, StoryDeleteAction } from '../../board-post-actions';
import '../../boards.css';
import 'suneditor/css/contents';

type Data={board:Board;post:Post;attachments:Attachment[];canEdit:boolean;isAdmin:boolean;previous:{idx:number;title:string}|null;next:{idx:number;title:string}|null};
type Props={params:Promise<{code:string;postId:string}>};
async function load(props:Props,countView=true){const {code,postId}=await props.params;if(!safeCode(code)||!safeId(postId))notFound();return boardFetch<Data>(`/boards/${code}/${postId}${countView?'':'?count=0'}`);}
export async function generateMetadata(props:Props):Promise<Metadata>{const {board,post}=await load(props,false);const summary=post.body.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim().slice(0,155);return {title:`${post.title} | ${board.name}`,description:summary||`${board.name}의 ${post.title} 게시글입니다.`,alternates:{canonical:`/boards/${board.code}/${post.idx}`},robots:{index:board.readPermission==='public'&&post.statusCode==='published',follow:true}};}
// 에디터에서 대표 이미지 아래에 삽입한 빈 줄만 제거해 공통 간격을 적용한다.
function storyBody(html:string, title:string) {
  const body = html.replace(/^(\s*(?:<div\b[^>]*>\s*)?<figure\b[^>]*>\s*<img\b[^>]*>\s*<\/figure>(?:\s*<\/div>)?)(?:\s*<(h[1-4]|p)>\s*(?:<br\s*\/?\s*>|&nbsp;|\s)*<\/\2>)+/i, '$1');
  let imageNumber = 0;
  // 기존 게시글의 빈 대체 텍스트에도 게시글 맥락을 제공한다.
  return body.replace(/<img\b[^>]*>/gi, tag => {
    imageNumber += 1;
    const alt = `${title} 이미지 ${imageNumber}`.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);
    return /\balt\s*=\s*(["'])[^"']*\1/i.test(tag)
      ? tag.replace(/\balt\s*=\s*(["'])\s*\1/i, `alt="${alt}"`)
      : tag.replace(/\s*\/>$/, ` alt="${alt}" />`).replace(/(?<!\/)\>$/, ` alt="${alt}">`);
  });
}

export default async function BoardPost(props:Props){const {board,post,attachments,canEdit,isAdmin,previous,next}=await load(props);return <main className="board-page"><div className={`container${board.code==='story'?' board-story-page':''}`}>{board.code !== 'story' && <Link className="board-back" href={`/boards/${board.code}`}>← {board.name}</Link>}{board.code === 'story' && <div className="business-detail-utility board-story-list-actions board-story-top-actions"><StoryDeleteAction postId={post.idx} initialIsAdmin={isAdmin} /><Link href="/boards/story">목록</Link></div>}<article className={`board-detail${board.code==='story'?' board-story-width':''}`}><header><h1>{post.isNotice?'[공지] ':''}{post.title}</h1>{board.code !== 'story' && <p>{post.authorName} · {new Date(post.createdAt).toLocaleDateString('ko-KR')} · 조회 {post.views}</p>}</header>{board.code==='story'&&post.bodyFormat==='html'?<div className="board-body board-story-body sun-editor-editable" dangerouslySetInnerHTML={{__html:storyBody(post.body, post.title)}}/>:<div className="board-body">{post.body}</div>}{attachments.length>0&&<div className="board-files"><h2>첨부파일</h2>{attachments.map(item=><a key={item.idx} href={`${process.env.NEXT_PUBLIC_API_URL??'http://localhost:3001'}${item.url}`} download={item.originalName}>{item.originalName}</a>)}</div>}</article>{canEdit&&<BoardPostActions code={board.code} postId={post.idx}/>}<nav className="board-adjacent">{previous&&<Link href={`/boards/${board.code}/${previous.idx}`}>이전 글 · {previous.title}</Link>}{next&&<Link href={`/boards/${board.code}/${next.idx}`}>다음 글 · {next.title}</Link>}</nav>{board.code === 'story' && <><div className="business-detail-utility board-story-list-actions"><Link href="/boards/story">목록</Link></div><Suspense fallback={null}><StoryList currentPostId={post.idx} /></Suspense></>}</div></main>;}

async function StoryList({ currentPostId }: { currentPostId: number }) {
  const data = await boardFetch<{ items: Post[] }>('/boards/story?page=1').catch(() => null);
  return <section className="board-story-related" aria-labelledby="story-list-heading">
    <h2 className="business-section-title" id="story-list-heading">스토리 목록</h2>
    {data ? <BoardGallery code="story" posts={data.items} currentPostId={currentPostId} /> : <p role="status">스토리 목록을 불러오지 못했습니다.</p>}
  </section>;
}
