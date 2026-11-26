import { BoardGallery } from '../BoardGallery';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Pagination } from '../../../../components/Pagination';
import { StoryWriteAction } from '../StoryWriteAction';
import { notFound } from 'next/navigation';
import { boardFetch, safeCode, type Board, type Post } from '../board-data';
import '../boards.css';

type Data={board:Board;items:Post[];page:number;total:number;totalPages:number;canWrite:boolean};
type Props={params:Promise<{code:string}>;searchParams:Promise<{page?:string;q?:string}>};
async function load(props:Props){const {code}=await props.params;if(!safeCode(code))notFound();const {page,q}=await props.searchParams;return boardFetch<Data>(`/boards/${code}?page=${encodeURIComponent(page??'1')}&q=${encodeURIComponent(q??'')}`);}
export async function generateMetadata(props:Props):Promise<Metadata>{const {board}=await load(props);const {page:input,q}=await props.searchParams;const page=input&&/^[1-9]\d*$/.test(input)?Math.min(Number(input),100000):1;const query=new URLSearchParams();if(q?.trim())query.set('q',q.trim().slice(0,100));if(page>1)query.set('page',String(page));return {title:`${board.name}${page>1?` ${page}페이지`:''}`,description:`${board.name}의 공개 게시글과 이야기를 확인하세요.${page>1?` ${page}페이지 목록입니다.`:''}`,alternates:{canonical:`/boards/${board.code}${query.size?`?${query}`:''}`},robots:{index:board.readPermission==='public',follow:true}};}
export default async function BoardList(props:Props){const data=await load(props),{board}=data;const {q}=await props.searchParams;const search=q??'';
  return <main className="board-page"><div className={board.code === 'story' ? 'container board-story-list' : 'container'}><div className="board-head"><div><h1>{board.name}</h1><p>{data.total}개의 게시글</p></div>{board.code === 'story' ? <StoryWriteAction initialCanWrite={data.canWrite} /> : data.canWrite && <Link className="board-primary" href={`/boards/${board.code}/write`}>글쓰기</Link>}</div><form className="board-search" action={`/boards/${board.code}`}><input name="q" defaultValue={search} maxLength={100} placeholder="제목, 내용, 작성자 검색" aria-label="게시글 검색"/><button type="submit">검색</button></form>{board.boardType==='gallery'?<BoardGallery code={board.code} posts={data.items} />:<div className="board-table"><div className="board-table-head"><span>번호</span><span>제목</span><span>작성자</span><span>작성일</span><span>조회</span></div>{data.items.map(post=><Link className="board-table-row" key={post.idx} href={`/boards/${board.code}/${post.idx}`}><span>{post.isNotice?'공지':post.idx}</span><strong>{post.title}</strong><span>{post.authorName}</span><span>{new Date(post.createdAt).toLocaleDateString('ko-KR')}</span><span>{post.views}</span></Link>)}</div>}{!data.items.length&&<p className="board-empty">게시글이 없습니다.</p>}<Pagination pathname={`/boards/${board.code}`} query={{ q: search }} page={data.page} totalPages={data.totalPages} ariaLabel="게시판 페이지" /></div></main>;
}
