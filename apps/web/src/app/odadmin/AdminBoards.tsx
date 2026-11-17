'use client';
import { useEffect, useState, type FormEvent } from 'react';
import { Pagination } from '../../components/Pagination';

const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
type Board = {idx:number;code:string;name:string;boardType:'list'|'gallery';statusCode:'active'|'inactive';readPermission:'public'|'member';writePermission:'admin'|'member';postsPerPage:number;displayOrder:number};
type Post = {idx:number;title:string;authorName:string;statusCode:string;isNotice:number};
const blank = {code:'',name:'',boardType:'list' as const,statusCode:'active' as const,readPermission:'public' as const,writePermission:'admin' as const,postsPerPage:20,displayOrder:0};
async function request<T>(path:string,method='GET',body?:unknown):Promise<T> {
  const response=await fetch(`${api}${path}`,{method,credentials:'include',headers:body===undefined?undefined:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});
  const result=await response.json().catch(()=>null);
  if(!response.ok) throw new Error(typeof result?.message==='string'?result.message:'요청을 처리하지 못했습니다.');
  return result as T;
}
export function AdminBoards(){
  const [boards,setBoards]=useState<Board[]>([]),[selected,setSelected]=useState(''),[posts,setPosts]=useState<Post[]>([]),[page,setPage]=useState(1),[totalPages,setTotalPages]=useState(0);
  const [form,setForm]=useState<Board|typeof blank>(blank),[message,setMessage]=useState('');
  const load=async()=>setBoards(await request<Board[]>('/admin/boards'));
  useEffect(()=>{void load().catch(error=>setMessage(error.message));},[]);
  useEffect(()=>{if(!selected){setPosts([]);return;}void request<{items:Post[];totalPages:number}>(`/boards/${selected}?page=${page}`).then(result=>{setPosts(result.items);setTotalPages(result.totalPages);}).catch(error=>setMessage(error.message));},[selected,page]);
  async function save(event:FormEvent){event.preventDefault();setMessage('');try{await request<Board[]>(`/admin/boards${'idx' in form?`/${form.idx}`:''}`,'idx' in form?'PUT':'POST',form);await load();window.alert('게시판을 저장했습니다.');}catch(error){setMessage(error instanceof Error?error.message:'저장에 실패했습니다.');}}
  function reset(){
    const saved='idx' in form?boards.find(board=>board.idx===form.idx):blank;
    const changed=!saved||Object.keys(blank).some(key=>form[key as keyof typeof blank]!==saved[key as keyof typeof blank]);
    if(changed&&!window.confirm('저장하지 않은 변경사항을 버리시겠습니까?'))return;
    setForm({...blank});setSelected('');setPosts([]);setPage(1);setTotalPages(0);setMessage('');
  }
  const value=(key:keyof typeof blank,value:string|number)=>setForm(current=>({...current,[key]:value}) as typeof blank);
  return <div className="admin-columns"><section><h2>게시판 목록</h2><ul className="admin-list">{boards.map(board=><li key={board.idx}><span><strong>{board.name}</strong><br/><small className="admin-menu-url">/boards/{board.code}</small><br/>{board.boardType==='gallery'?'갤러리형':'일반'} · {board.statusCode==='active'?'사용':'중지'}</span><button type="button" onClick={()=>{setForm(board);setSelected(board.code);setPage(1);setMessage('');}}>관리</button></li>)}</ul></section><section><h2>{'idx' in form?'게시판 수정':'게시판 만들기'}</h2>{message&&<p className="admin-message" role="status">{message}</p>}<form className="admin-form" onSubmit={save}><label>게시판 이름<input required maxLength={150} value={form.name} onChange={event=>value('name',event.target.value)}/></label><label>주소 코드<input required readOnly={'idx' in form} pattern="[a-z0-9][a-z0-9-]*" maxLength={80} value={form.code} onChange={event=>value('code',event.target.value)}/></label><label>게시판 유형<select value={form.boardType} onChange={event=>value('boardType',event.target.value)}><option value="list">일반게시판</option><option value="gallery">갤러리형 게시판</option></select></label><div className="admin-field-grid"><label>운영 상태<select value={form.statusCode} onChange={event=>value('statusCode',event.target.value)}><option value="active">사용</option><option value="inactive">중지</option></select></label><label>읽기 권한<select value={form.readPermission} onChange={event=>value('readPermission',event.target.value)}><option value="public">전체 공개</option><option value="member">로그인 회원</option></select></label><label>쓰기 권한<select value={form.writePermission} onChange={event=>value('writePermission',event.target.value)}><option value="admin">관리자 전용</option><option value="member">로그인 회원</option></select></label><label>한 페이지 글 수<input type="number" min="1" max="100" value={form.postsPerPage} onChange={event=>value('postsPerPage',Number(event.target.value))}/></label><label>표시 순서<input type="number" min="0" max="1000000" value={form.displayOrder} onChange={event=>value('displayOrder',Number(event.target.value))}/></label></div><div className="admin-menu-actions"><button type="submit" className="admin-primary">게시판 저장</button><button type="button" className="admin-menu-reset" onClick={reset}>초기화</button></div></form>{selected&&<div className="admin-tools"><h2>게시글 관리</h2><a className="admin-primary" href={`/boards/${selected}/write`}>새 글 작성</a><ul className="admin-list">{posts.map(post=><li key={post.idx}><span>{post.title} · {post.authorName} · {post.statusCode==='published'?'공개':'숨김'} {post.isNotice?'· 공지':''}</span><a href={`/boards/${selected}/${post.idx}/edit`}>수정</a></li>)}</ul>{!posts.length&&<p>게시글이 없습니다.</p>}<Pagination page={page} totalPages={totalPages} onPageChange={setPage} ariaLabel="게시글 관리 페이지" /></div>}</section></div>;
}
