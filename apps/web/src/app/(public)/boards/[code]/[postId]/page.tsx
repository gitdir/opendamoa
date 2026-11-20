import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { boardFetch,safeCode,safeId,type Board,type Post,type Attachment } from '../../board-data';
import { BoardPostActions } from '../../board-post-actions';
import '../../boards.css';
import 'suneditor/css/contents';

type Data={board:Board;post:Post;attachments:Attachment[];canEdit:boolean;previous:{idx:number;title:string}|null;next:{idx:number;title:string}|null};
type Props={params:Promise<{code:string;postId:string}>};
async function load(props:Props,countView=true){const {code,postId}=await props.params;if(!safeCode(code)||!safeId(postId))notFound();return boardFetch<Data>(`/boards/${code}/${postId}${countView?'':'?count=0'}`);}
export async function generateMetadata(props:Props):Promise<Metadata>{const {board,post}=await load(props,false);const summary=post.body.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim().slice(0,155);return {title:`${post.title} | ${board.name}`,description:summary||`${board.name}의 ${post.title} 게시글입니다.`,alternates:{canonical:`/boards/${board.code}/${post.idx}`},robots:{index:board.readPermission==='public'&&post.statusCode==='published',follow:true}};}
export default async function BoardPost(props:Props){const {board,post,attachments,canEdit,previous,next}=await load(props);return <main className="board-page"><div className={`container${board.code==='story'?' board-story-page':''}`}><Link className="board-back" href={`/boards/${board.code}`}>← {board.name}</Link><article className={`board-detail${board.code==='story'?' board-story-width':''}`}><header><h1>{post.isNotice?'[공지] ':''}{post.title}</h1><p>{post.authorName} · {new Date(post.createdAt).toLocaleDateString('ko-KR')} · 조회 {post.views}</p></header>{board.code==='story'&&post.bodyFormat==='html'?<div className="board-body board-story-body sun-editor-editable" dangerouslySetInnerHTML={{__html:post.body}}/>:<div className="board-body">{post.body}</div>}{attachments.length>0&&<div className="board-files"><h2>첨부파일</h2>{attachments.map(item=><a key={item.idx} href={`${process.env.NEXT_PUBLIC_API_URL??'http://localhost:3001'}${item.url}`} download={item.originalName}>{item.originalName}</a>)}</div>}</article>{canEdit&&<BoardPostActions code={board.code} postId={post.idx}/>}<nav className="board-adjacent">{previous&&<Link href={`/boards/${board.code}/${previous.idx}`}>이전 글 · {previous.title}</Link>}{next&&<Link href={`/boards/${board.code}/${next.idx}`}>다음 글 · {next.title}</Link>}</nav></div></main>;}
