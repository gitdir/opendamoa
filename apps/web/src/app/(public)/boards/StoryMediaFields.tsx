'use client';
import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import type { Attachment } from './board-data';

const api=process.env.NEXT_PUBLIC_API_URL??'http://localhost:3001';
type Props={thumbnail:Attachment|null;thumbnailFile:File|null;setThumbnailFile:(file:File|null)=>void;removeThumbnail:boolean;setRemoveThumbnail:(value:boolean)=>void;rows:(File|null)[];setRows:Dispatch<SetStateAction<(File|null)[]>>;saved:Attachment[];removedIds:number[];setRemovedIds:Dispatch<SetStateAction<number[]>>};
export function StoryMediaFields({thumbnail,thumbnailFile,setThumbnailFile,removeThumbnail,setRemoveThumbnail,rows,setRows,saved,removedIds,setRemovedIds}:Props){
  const [preview,setPreview]=useState('');
  useEffect(()=>{if(!thumbnailFile){setPreview('');return;}const url=URL.createObjectURL(thumbnailFile);setPreview(url);return()=>URL.revokeObjectURL(url)},[thumbnailFile]);
  const current=thumbnailFile?preview:thumbnail&&!removeThumbnail?`${api}${thumbnail.url}`:'';
  const retained=saved.filter(item=>!removedIds.includes(item.idx));
  const used=retained.length+rows.filter(Boolean).length;
  return <>
    <div className="story-media-field"><strong>썸네일 이미지 <small>(선택, 1장)</small></strong><div className="story-thumbnail-row">
      <label className="story-thumbnail-tile">{current?<img src={current} alt="썸네일 미리보기"/>:<><span aria-hidden="true">▧</span><span>+ 이미지 추가</span></>}<input type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" onChange={event=>{const file=event.target.files?.[0]??null;setThumbnailFile(file);if(file)setRemoveThumbnail(false);event.target.value='';}} aria-label="썸네일 이미지 선택"/></label>
      {(current||thumbnail)&&<button type="button" className="story-media-remove" onClick={()=>{setThumbnailFile(null);setRemoveThumbnail(true);}}>삭제</button>}
    </div></div>
    <div className="story-media-field"><strong>첨부파일 <small>(최대 5개, 각 5MB 이하)</small></strong>
      {retained.map(item=><div className="story-upload-row" key={item.idx}><span aria-hidden="true">↥</span><span className="story-upload-name">{item.originalName}</span><button type="button" onClick={()=>setRemovedIds(ids=>[...ids,item.idx])}>삭제</button></div>)}
      {rows.map((file,index)=><div className="story-upload-row" key={index}><span aria-hidden="true">↥</span><span className="story-upload-name">{file?.name??'이미지·문서·압축·미디어 파일 · 최대 5MB'}</span><label className="story-file-choose">파일 선택<input type="file" accept=".jpg,.jpeg,.png,.gif,.webp,.pdf,.txt,.csv,.docx,.xlsx,.pptx,.zip,.mp3,.wav,.mp4" onChange={event=>{const next=event.target.files?.[0]??null;if(next&&used>=5&&!file){alert('첨부파일은 최대 5개입니다.');event.target.value='';return;}setRows(old=>old.map((item,i)=>i===index?next:item));event.target.value='';}} aria-label={`첨부파일 ${index+1} 선택`}/></label>{(file||rows.length>1)&&<button type="button" onClick={()=>setRows(old=>old.length===1?[null]:old.filter((_,i)=>i!==index))}>삭제</button>}</div>)}
      {retained.length+rows.length<5&&<button type="button" className="story-add-file" onClick={()=>setRows(old=>[...old,null])}>+ 파일 추가</button>}
    </div>
  </>;
}
