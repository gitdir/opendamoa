'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
export function BoardPostActions({code,postId}:{code:string;postId:number}){const router=useRouter();async function remove(){if(!window.confirm('게시글을 삭제할까요?'))return;const response=await fetch(`${process.env.NEXT_PUBLIC_API_URL??'http://localhost:3001'}/boards/${code}/${postId}`,{method:'DELETE',credentials:'include'});if(response.ok)router.push(`/boards/${code}`);else alert('게시글을 삭제하지 못했습니다.');}return <div className="board-actions"><Link href={`/boards/${code}/${postId}/edit`}>수정</Link><button type="button" onClick={remove}>삭제</button></div>;}
