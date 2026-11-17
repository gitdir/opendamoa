import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';

const api=process.env.API_URL??'http://localhost:3001';
export type Board={code:string;name:string;boardType:'list'|'gallery';postsPerPage:number;readPermission:string;writePermission:string};
export type Post={idx:number;authorUserIdx:number;authorName:string;title:string;body:string;bodyFormat?:'text'|'html';statusCode:string;isNotice:number;views:number;createdAt:string;thumbnail:string|null};
export type Attachment={idx:number;originalName:string;mimeType:string;fileSize:number;url:string;isThumbnail?:number};
export async function boardFetch<T>(path:string):Promise<T>{
  const cookie=(await cookies()).getAll().map(item=>`${item.name}=${item.value}`).join('; ');
  const response=await fetch(`${api}${path}`,{cache:'no-store',headers:{Cookie:cookie},signal:AbortSignal.timeout(5000)});
  if(!response.ok) notFound();
  return response.json() as Promise<T>;
}
export const safeCode=(value:string)=>/^[a-z0-9][a-z0-9-]{0,79}$/.test(value);
export const safeId=(value:string)=>/^[1-9][0-9]{0,14}$/.test(value);
