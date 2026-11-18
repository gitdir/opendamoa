import { notFound } from 'next/navigation';
import { boardFetch,safeCode,type Board } from '../../board-data';
import { BoardEditor } from '../../board-editor';
import { StoryWritePage } from '../../StoryWritePage';
import '../../boards.css';
export default async function Write({params}:{params:Promise<{code:string}>}){const {code}=await params;if(!safeCode(code))notFound();if(code==='story')return <StoryWritePage/>;const data=await boardFetch<{board:Board;canWrite:boolean;isAdmin:boolean}>(`/boards/${code}?page=1`);if(!data.canWrite)notFound();return <main className="board-page"><div className="container"><BoardEditor board={data.board} isAdmin={data.isAdmin}/></div></main>;}
