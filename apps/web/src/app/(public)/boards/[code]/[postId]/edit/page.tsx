import { notFound } from 'next/navigation';
import { boardFetch,safeCode,safeId,type Board,type Post,type Attachment } from '../../../board-data';
import { BoardEditor } from '../../../board-editor';
import '../../../boards.css';
export default async function Edit({params}:{params:Promise<{code:string;postId:string}>}){const {code,postId}=await params;if(!safeCode(code)||!safeId(postId))notFound();const data=await boardFetch<{board:Board;post:Post;attachments:Attachment[];thumbnailFile:Attachment|null;canEdit:boolean;isAdmin:boolean}>(`/boards/${code}/${postId}?count=0`);if(!data.canEdit)notFound();return <main className="board-page"><div className="container"><BoardEditor board={data.board} post={data.post} attachments={data.attachments} thumbnailFile={data.thumbnailFile} isAdmin={data.isAdmin}/></div></main>;}
