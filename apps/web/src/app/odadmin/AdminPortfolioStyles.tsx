'use client';
import { useCallback,useEffect,useState,type FormEvent } from 'react';
import { Pagination } from '../../components/Pagination';

const api=process.env.NEXT_PUBLIC_API_URL??'http://localhost:3001';
type Option={idx:number;groupIdx:number;value:string;label:string;displayOrder:number;isEnabled:number};
type Group={idx:number;name:string;displayOrder:number;isEnabled:number;options:Option[]};
async function request(path:string,method='GET',body?:unknown):Promise<Group[]>{const response=await fetch(`${api}${path}`,{method,credentials:'include',cache:'no-store',headers:body===undefined?undefined:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});if(!response.ok){const result=await response.json().catch(()=>null);throw Error(typeof result?.message==='string'?result.message:'요청을 처리하지 못했습니다.');}return response.json() as Promise<Group[]>;}
export function AdminPortfolioStyles(){
  const [groups,setGroups]=useState<Group[]>([]),[selected,setSelected]=useState<number|null>(null);
  const [newName,setNewName]=useState(''),[newOption,setNewOption]=useState('');
  const [message,setMessage]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[page,setPage]=useState(1);
  const load=useCallback(async()=>{const data=await request('/admin/portfolio-styles');setGroups(data);setSelected(current=>current??data[0]?.idx??null);},[]);
  useEffect(()=>{void load().catch(cause=>setError(cause instanceof Error?cause.message:'목록을 불러오지 못했습니다.'));},[load]);
  const current=groups.find(group=>group.idx===selected)??null;
  const totalPages=Math.max(1,Math.ceil(groups.length/20));
  async function mutate(path:string,method:string,body?:unknown):Promise<Group[]|null>{if(busy)return null;setBusy(true);setError('');setMessage('');try{const next=await request(path,method,body);setGroups(next);setMessage('저장했습니다.');return next;}catch(cause){setError(cause instanceof Error?cause.message:'저장하지 못했습니다.');return null;}finally{setBusy(false);}}
  async function addGroup(event:FormEvent){event.preventDefault();const name=newName.trim();if(!name)return;const next=await mutate('/admin/portfolio-styles','POST',{name});if(next){setNewName('');setSelected(next.find(group=>group.name===name)?.idx??null);}}
  async function addOption(event:FormEvent){event.preventDefault();if(!current||!newOption.trim())return;if(await mutate(`/admin/portfolio-styles/${current.idx}/options`,'POST',{label:newOption.trim()}))setNewOption('');}
  function updateGroup(field:keyof Group,value:string|number){setGroups(items=>items.map(group=>group.idx===selected?{...group,[field]:value}:group));}
  function updateOption(idx:number,field:keyof Option,value:string|number){setGroups(items=>items.map(group=>group.idx===selected?{...group,options:group.options.map(option=>option.idx===idx?{...option,[field]:value}:option)}:group));}
  async function moveOption(option:Option,direction:-1|1){await mutate(`/admin/portfolio-styles/options/${option.idx}/move`,'POST',{direction});}
  return <section className="admin-portfolio-styles">
    <div className="admin-style-toolbar">
      <div><h2>포트폴리오 스타일 관리</h2><p>메뉴별 포트폴리오에 사용할 스타일 그룹과 선택 옵션을 관리합니다.</p></div>
      <form onSubmit={addGroup} className="admin-style-add"><input aria-label="새 스타일 그룹 이름" maxLength={100} placeholder="새 그룹 이름" value={newName} onChange={event=>setNewName(event.target.value)}/><button type="submit" className="admin-primary" disabled={busy||!newName.trim()}>+ 그룹 추가</button></form>
    </div>
    {error&&<p role="alert" className="admin-style-feedback is-error">{error}</p>}{message&&<p role="status" className="admin-style-feedback">{message}</p>}
    <div className="admin-style-layout">
      <div className="admin-style-groups">
        <div className="admin-style-panel-heading"><h3>스타일 그룹</h3><span>{groups.length}개</span></div>
        {groups.slice((page-1)*20,page*20).map(group=><button type="button" key={group.idx} className={selected===group.idx?'is-active':''} aria-current={selected===group.idx?'true':undefined} onClick={()=>{setSelected(group.idx);setMessage('');setError('');}}><span>{group.name}</span><small>{group.options.length}개{!group.isEnabled?' · 사용 안 함':''}</small></button>)}
        {!groups.length&&<p className="admin-style-empty">등록된 스타일 그룹이 없습니다.</p>}
        <Pagination page={page} totalPages={totalPages} onPageChange={setPage}/>
      </div>
      {current?<div className="admin-style-editor">
        <div className="admin-style-editor-header"><div><h3>{current.name}</h3><p>이 그룹을 선택한 업체 메뉴의 포트폴리오에 적용됩니다.</p></div><span className="admin-style-group-badge">옵션 {current.options.length}개</span></div>
        <div className="admin-style-fields">
          <label>그룹 이름<input maxLength={100} value={current.name} onChange={event=>updateGroup('name',event.target.value)}/></label>
          <label>표시 순서<input type="number" min="0" max="1000000" value={current.displayOrder} onChange={event=>updateGroup('displayOrder',Number(event.target.value))}/></label>
          <label>사용 여부<select value={current.isEnabled} onChange={event=>updateGroup('isEnabled',Number(event.target.value))}><option value={1}>사용</option><option value={0}>사용 안 함</option></select></label>
          <button type="button" className="admin-primary" disabled={busy} onClick={()=>void mutate(`/admin/portfolio-styles/${current.idx}`,'PUT',{name:current.name,isEnabled:!!current.isEnabled,displayOrder:current.displayOrder})}>그룹 저장</button>
          <button type="button" disabled={busy} onClick={()=>{if(window.confirm('옵션과 메뉴 연결이 없는 그룹만 삭제할 수 있습니다. 삭제하시겠습니까?'))void mutate(`/admin/portfolio-styles/${current.idx}`,'DELETE').then(next=>{if(next)setSelected(next[0]?.idx??null);});}}>그룹 삭제</button>
        </div>
        <div className="admin-style-option-section"><h3>체크박스 옵션 <span>{current.options.length}</span></h3><p>표시명을 수정해도 기존 포트폴리오의 저장값은 유지됩니다.</p>
          <form className="admin-style-add" onSubmit={addOption}><input aria-label="새 옵션 이름" maxLength={100} placeholder="추가할 옵션 이름" value={newOption} onChange={event=>setNewOption(event.target.value)}/><button type="submit" disabled={busy||!newOption.trim()}>+ 옵션 추가</button></form>
          <div className="admin-style-option-table">
            <div className="admin-style-option-columns" aria-hidden="true"><span>순서</span><span>옵션 이름</span><span>사용</span><span>관리</span></div>
            <ul className="admin-style-options">{[...current.options].sort((a,b)=>a.displayOrder-b.displayOrder||a.idx-b.idx).map((option,index,items)=><li key={option.idx}>
              <div className="admin-style-order"><span>{index+1}</span><div><button type="button" aria-label={`${option.label} 위로`} disabled={busy||index===0} onClick={()=>void moveOption(option,-1)}>↑</button><button type="button" aria-label={`${option.label} 아래로`} disabled={busy||index===items.length-1} onClick={()=>void moveOption(option,1)}>↓</button></div></div>
              <input aria-label={`${option.label} 표시명`} maxLength={100} value={option.label} onChange={event=>updateOption(option.idx,'label',event.target.value)}/>
              <label><input type="checkbox" checked={!!option.isEnabled} onChange={event=>updateOption(option.idx,'isEnabled',event.target.checked?1:0)}/>사용</label>
              <div className="admin-style-row-actions"><button type="button" disabled={busy||!option.label.trim()} onClick={()=>void mutate(`/admin/portfolio-styles/options/${option.idx}`,'PUT',{label:option.label,isEnabled:!!option.isEnabled,displayOrder:option.displayOrder})}>저장</button><button type="button" className="is-delete" disabled={busy} onClick={()=>{if(window.confirm('사용 중인 옵션은 삭제할 수 없습니다. 삭제하시겠습니까?'))void mutate(`/admin/portfolio-styles/options/${option.idx}`,'DELETE');}}>삭제</button></div>
            </li>)}</ul>
            {!current.options.length&&<p className="admin-style-empty">옵션을 추가하면 포트폴리오 등록·검색 화면에 표시됩니다.</p>}
          </div>
        </div>
      </div>:<div className="admin-style-editor admin-style-empty">왼쪽에서 스타일 그룹을 선택하거나 새 그룹을 추가해 주세요.</div>}
    </div>
  </section>;
}
