'use client';

import { useEffect, useState } from 'react';

const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
type Province = { code:string; name:string; sortOrder:number };

export function AdminRegionOrder() {
  const [regions,setRegions]=useState<Province[]|null>(null);
  const [saved,setSaved]=useState('');
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState('');
  const [message,setMessage]=useState('');
  useEffect(() => {
    const controller=new AbortController();
    fetch(`${api}/admin/regions`,{credentials:'include',cache:'no-store',signal:controller.signal})
      .then(response => { if(!response.ok) throw new Error('지역 목록을 불러오지 못했습니다.'); return response.json() as Promise<Province[]>; })
      .then(items => { setRegions(items); setSaved(items.map(item=>item.code).join(',')); }).catch(cause => { if(cause.name!=='AbortError') setError(cause.message); });
    return () => controller.abort();
  },[]);
  function move(index:number,delta:number) {
    setRegions(current => { if(!current || index+delta<0 || index+delta>=current.length) return current; const next=[...current]; [next[index],next[index+delta]]=[next[index+delta],next[index]]; return next; });
    setMessage('');
  }
  async function save() {
    if(!regions || saving) return;
    setSaving(true); setError(''); setMessage('');
    try {
      const response=await fetch(`${api}/admin/regions/order`,{method:'PUT',credentials:'include',headers:{'Content-Type':'application/json'},body:JSON.stringify({codes:regions.map(item=>item.code)})});
      const result=await response.json().catch(()=>null);
      if(!response.ok) throw new Error(typeof result?.message==='string' ? result.message : '순서를 저장하지 못했습니다.');
      setRegions(result as Province[]); setSaved((result as Province[]).map(item=>item.code).join(',')); setMessage('지역 표시 순서를 저장했습니다.');
    } catch(cause) { setError(cause instanceof Error ? cause.message : '순서를 저장하지 못했습니다.'); }
    finally { setSaving(false); }
  }
  return <fieldset className="admin-region-order"><legend>지역 표시 순서 관리</legend><p className="admin-settings-hint">시/도 선택과 시공가능지역 칩에 같은 순서가 적용됩니다.</p>{!regions ? <p>{error || '지역 목록을 불러오는 중입니다.'}</p> : <><ol>{regions.map((item,index)=><li key={item.code}><span>{item.name}</span><div><button type="button" aria-label={`${item.name} 위로 이동`} disabled={index===0 || saving} onClick={()=>move(index,-1)}>↑</button><button type="button" aria-label={`${item.name} 아래로 이동`} disabled={index===regions.length-1 || saving} onClick={()=>move(index,1)}>↓</button></div></li>)}</ol><button type="button" className="admin-primary" disabled={saving || regions.map(item=>item.code).join(',')===saved} onClick={()=>void save()}>{saving ? '저장 중…' : '순서 저장'}</button></>}{message&&<p role="status" className="admin-settings-success">{message}</p>}{error&&regions&&<p role="alert" className="admin-settings-error">{error}</p>}</fieldset>;
}
