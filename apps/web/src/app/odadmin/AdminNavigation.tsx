'use client';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { categoryHref } from '../../config/publicNavigation';

const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
type Menu = { idx: number; parentIdx: number | null; groupCode: 'business' | 'custom'; label: string; targetType: 'category' | 'internal' | 'page' | 'external' | 'board'; categoryIdx: number | null; pageIdx: number | null; boardIdx: number | null; targetUrl: string | null; displayOrder: number; isVisible: number; isHomeVisible: number; isEvent: number; portfolioStyleGroupIdx:number|null };
type StyleGroup={idx:number;name:string;isEnabled:number};
type Board = { idx: number; code: string; name: string };
type Category = { idx: number; name: string; code: string; parentIdx: number | null; statusCode: string };
type Page = { idx: number; slug: string; title: string; showTitle: number; htmlFilePath: string | null; seoTitle: string | null; seoDescription: string | null; statusCode: string };
type MenuForm = { idx?: number; parentIdx: string; groupCode: 'business' | 'custom'; label: string; targetType: Menu['targetType']; categoryIdx: string; pageIdx: string; boardIdx: string; targetUrl: string; displayOrder: string; isVisible: boolean; isHomeVisible: boolean; isEvent: boolean; portfolioStyleGroupIdx:string };
const emptyMenu: MenuForm = { parentIdx: '', groupCode: 'custom', label: '', targetType: 'internal', categoryIdx: '', pageIdx: '', boardIdx: '', targetUrl: '', displayOrder: '0', isVisible: true, isHomeVisible: false, isEvent: false, portfolioStyleGroupIdx:'' };
const emptyPage = { slug: '', title: '', showTitle: true, htmlFilePath: '', seoTitle: '', seoDescription: '', statusCode: 'draft' };
async function request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await fetch(`${api}${path}`, { method, credentials: 'include', cache:'no-store', headers: body === undefined ? undefined : { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  if (!response.ok) { const result = await response.json().catch(() => null); const details = Array.isArray(result?.message) ? result.message.join(' ') : result?.message; throw new Error(typeof details === 'string' && /[가-힣]/.test(details) ? details : `요청을 처리하지 못했습니다. (${response.status})`); }
  return response.json();
}
export function AdminNavigation() {
  const [menus, setMenus] = useState<Menu[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [pages, setPages] = useState<Page[]>([]);
  const [boards, setBoards] = useState<Board[]>([]);
  const [styleGroups,setStyleGroups]=useState<StyleGroup[]>([]);
  const [storageDirectory, setStorageDirectory] = useState('');
  const [form, setForm] = useState<MenuForm>(emptyMenu);
  const [pageForm, setPageForm] = useState({ ...emptyPage, idx: undefined as number | undefined });
  const [categoryName, setCategoryName] = useState('');
  const [categoryCode, setCategoryCode] = useState('');
  const [categoryFeedback, setCategoryFeedback] = useState<{ text: string; error: boolean } | null>(null);
  const [savingCategory, setSavingCategory] = useState(false);
  const [message, setMessage] = useState('');
  const [pageMessage, setPageMessage] = useState('');
  const [pageError, setPageError] = useState(false);
  const [savingPage, setSavingPage] = useState(false);
  const [deletingMenu, setDeletingMenu] = useState(false);
  const load = useCallback(async () => { const [m,c,p,storage,b,styles] = await Promise.all([request<Menu[]>('/admin/navigation'), request<Category[]>('/admin/categories'), request<Page[]>('/admin/navigation/pages'), request<{ directory: string }>('/admin/navigation/storage'),request<Board[]>('/admin/boards'),request<StyleGroup[]>('/admin/portfolio-styles')]); setMenus(m); setCategories(c); setPages(p); setBoards(b); setStyleGroups(styles); setStorageDirectory(storage.directory); }, []);
  useEffect(() => { void load().catch(error => setMessage(error.message)); }, [load]);
  function hasUnsavedPageChanges() {
    const saved = pages.find(page => page.idx === pageForm.idx);
    const original = saved ? { slug:saved.slug, title:saved.title, showTitle:saved.showTitle !== 0, htmlFilePath:saved.htmlFilePath ?? '', seoTitle:saved.seoTitle ?? '', seoDescription:saved.seoDescription ?? '', statusCode:saved.statusCode } : emptyPage;
    return (Object.keys(emptyPage) as (keyof typeof emptyPage)[]).some(key => pageForm[key] !== original[key]);
  }
  function confirmDiscard() { return !hasUnsavedPageChanges() || window.confirm('저장하지 않은 변경 사항을 버릴까요?'); }
  function selectPage(page: Page, afterSave = false) { if (!afterSave && !confirmDiscard()) return; setPageForm({ idx:page.idx, slug:page.slug, title:page.title, showTitle:page.showTitle !== 0, htmlFilePath:page.htmlFilePath ?? '', seoTitle:page.seoTitle ?? '', seoDescription:page.seoDescription ?? '', statusCode:page.statusCode }); setPageMessage(''); setPageError(false); }
  function newPage() { if (!confirmDiscard()) return; setPageForm({ ...emptyPage, idx:undefined }); setPageMessage(''); setPageError(false); setMessage(''); }
  function edit(item: Menu) { setForm({ idx:item.idx, parentIdx:String(item.parentIdx ?? ''), groupCode:item.groupCode, label:item.label, targetType:item.targetType, categoryIdx:String(item.categoryIdx ?? ''), pageIdx:String(item.pageIdx ?? ''), boardIdx:String(item.boardIdx ?? ''), targetUrl:item.targetUrl ?? '', displayOrder:String(item.displayOrder), isVisible:!!item.isVisible, isHomeVisible:!!item.isHomeVisible, isEvent:!!item.isEvent, portfolioStyleGroupIdx:String(item.portfolioStyleGroupIdx??'') }); setMessage(''); }
  function addChild(parent: Menu) { setForm({ ...emptyMenu, parentIdx:String(parent.idx), groupCode:parent.groupCode, targetType:parent.groupCode === 'business' ? 'internal' : 'internal' }); setMessage(''); }
  async function deleteMenuTree(parent: Menu) {
    const children = menus.filter(item => item.parentIdx === parent.idx);
    const labels = [parent, ...children].map(item => item.label).join('\n');
    if (!window.confirm(`메뉴 ${children.length + 1}개를 삭제할까요?\n\n${labels}\n\n연결된 페이지와 업체 데이터는 유지됩니다.`)) return;
    setDeletingMenu(true);
    setMessage('');
    try {
      const remaining = await request<Menu[]>(`/admin/navigation/${parent.idx}`, 'DELETE', { childIds:children.map(item => item.idx) });
      setMenus(remaining);
      setForm(current => current.idx === parent.idx || current.parentIdx === String(parent.idx) ? emptyMenu : current);
      setMessage('메뉴를 삭제했습니다.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '메뉴를 삭제하지 못했습니다.');
      const latest = await request<Menu[]>('/admin/navigation').catch(() => null);
      if (latest) setMenus(latest);
    } finally {
      setDeletingMenu(false);
    }
  }
  function resetMenu() {
    const saved = menus.find(item => item.idx === form.idx);
    const original: MenuForm = saved ? { idx:saved.idx, parentIdx:String(saved.parentIdx ?? ''), groupCode:saved.groupCode, label:saved.label, targetType:saved.targetType, categoryIdx:String(saved.categoryIdx ?? ''), pageIdx:String(saved.pageIdx ?? ''), boardIdx:String(saved.boardIdx ?? ''), targetUrl:saved.targetUrl ?? '', displayOrder:String(saved.displayOrder), isVisible:!!saved.isVisible, isHomeVisible:!!saved.isHomeVisible, isEvent:!!saved.isEvent,portfolioStyleGroupIdx:String(saved.portfolioStyleGroupIdx??'') } : emptyMenu;
    const changed = (Object.keys(emptyMenu) as (keyof typeof emptyMenu)[]).some(key => form[key] !== original[key]);
    if (changed && !window.confirm('저장하지 않은 메뉴 변경 사항을 버릴까요?')) return;
    setForm({ ...emptyMenu });
    setMessage('');
  }
  async function saveMenu(event: FormEvent) {
    event.preventDefault(); setMessage('');
    const eligibleForHome = form.groupCode==='business'&&!form.parentIdx&&form.targetType==='category';
    const payload = { ...form, parentIdx:form.parentIdx ? Number(form.parentIdx) : null, categoryIdx:form.categoryIdx ? Number(form.categoryIdx) : null, pageIdx:form.pageIdx ? Number(form.pageIdx) : null, boardIdx:form.boardIdx ? Number(form.boardIdx) : null, displayOrder:Number(form.displayOrder),isHomeVisible:eligibleForHome&&form.isHomeVisible,portfolioStyleGroupIdx:eligibleForHome&&form.portfolioStyleGroupIdx?Number(form.portfolioStyleGroupIdx):null };
    try { await request(form.idx ? `/admin/navigation/${form.idx}` : '/admin/navigation', form.idx ? 'PUT' : 'POST', payload); await load(); setForm(emptyMenu); window.alert('메뉴를 저장했습니다.'); }
    catch (error) { setMessage(error instanceof Error ? error.message : '메뉴 저장 실패'); }
  }
  async function saveCategory(event: FormEvent) {
    event.preventDefault();
    if (savingCategory) return;
    const code = categoryCode.trim().replace(/^\//, '').toLowerCase();
    if (!/^[a-z0-9_-]{1,60}$/.test(code)) {
      setCategoryFeedback({ error:true, text:'주소 코드는 영문, 숫자, 하이픈(-), 밑줄(_)만 사용할 수 있습니다. 예: interior' });
      return;
    }
    setSavingCategory(true);
    setCategoryFeedback(null);
    try {
      const category = await request<Category>('/admin/categories', 'POST', { parentIdx:null, code, name:categoryName, displayOrder:0, statusCode:'active' });
      setCategories(current => [...current.filter(item => item.idx !== category.idx), category]);
      setForm({ ...emptyMenu, groupCode:'business', targetType:'category', categoryIdx:String(category.idx), label:category.name });
      setCategoryCode('');
      setCategoryName('');
      setCategoryFeedback({ error:false, text:`카테고리를 만들었습니다. 메뉴 편집에서 저장하면 ${categoryHref(category.code)}에 연결됩니다.` });
    } catch (error) {
      setCategoryFeedback({ error:true, text:error instanceof Error ? error.message : '카테고리를 만들지 못했습니다.' });
    } finally {
      setSavingCategory(false);
    }
  }
  async function savePage(event: FormEvent) {
    event.preventDefault(); if (savingPage) return;
    setPageMessage(''); setPageError(false); setSavingPage(true);
    try {
      const rows = await request<Page[]>(pageForm.idx ? `/admin/navigation/pages/${pageForm.idx}` : '/admin/navigation/pages',pageForm.idx ? 'PUT' : 'POST',{ ...pageForm, contentMode:'html_file' });
      const saved = rows.find(page => pageForm.idx ? page.idx === pageForm.idx : page.slug === pageForm.slug.trim());
      if (!saved) throw new Error('저장 결과를 확인하지 못했습니다. 페이지 목록을 다시 확인해 주세요.');
      setPages(rows); selectPage(saved, true);
      if (!pageForm.idx) setForm(value => ({ ...value, groupCode:'custom', targetType:'page', pageIdx:String(saved.idx), label:value.label || saved.title }));
      window.alert('CMS 페이지를 저장했습니다.');
    } catch (error) { setPageError(true); setPageMessage(error instanceof Error ? error.message : 'CMS 페이지를 저장하지 못했습니다.'); }
    finally { setSavingPage(false); }
  }
  async function copyStorageDirectory() {
    try { await navigator.clipboard.writeText(storageDirectory); setMessage('HTML 저장 폴더 경로를 복사했습니다.'); }
    catch { setMessage('경로를 복사하지 못했습니다. 경로를 직접 선택해 복사하세요.'); }
  }
  const roots = (group: Menu['groupCode']) => menus.filter(item => item.groupCode === group && item.parentIdx === null).sort((a,b) => a.displayOrder-b.displayOrder || a.idx-b.idx);
  const menuUrl = (item: Menu) => {
    if (item.targetType === 'board') { const code = boards.find(board => board.idx === item.boardIdx)?.code; return code ? `/boards/${code}` : null; }
    if (item.targetType === 'page') { const slug = pages.find(page => page.idx === item.pageIdx)?.slug; return slug ? `/pages/${slug}` : null; }
    if (item.targetType === 'category') { const code = categories.find(category => category.idx === item.categoryIdx)?.code; return code ? categoryHref(code) : item.targetUrl; }
    return item.targetUrl;
  };
  return <div className="admin-columns admin-navigation-columns"><section><h2>메뉴 목록</h2>{(['business','custom'] as const).map(group => <div key={group} className="admin-menu-group"><h3>{group === 'business' ? '업체 메뉴' : '맞춤 페이지 메뉴'}</h3><ul className="admin-list">{roots(group).map(parent => <li key={parent.idx} className="admin-menu-tree-item"><div><span className="admin-menu-label"><strong>{parent.label}{!!parent.isEvent && <span className="admin-navigation-event">EVENT</span>}</strong>{menuUrl(parent) && <small className="admin-menu-url">{menuUrl(parent)}</small>}</span> · {parent.isVisible ? '표시' : '숨김'} <button type="button" onClick={() => edit(parent)}>수정</button>{parent.targetType !== 'external' && <button type="button" onClick={() => addChild(parent)}>하위메뉴 추가</button>} <button type="button" disabled={deletingMenu} onClick={() => void deleteMenuTree(parent)}>하위 메뉴 포함 삭제</button></div><ul>{menus.filter(item => item.parentIdx === parent.idx).sort((a,b) => a.displayOrder-b.displayOrder || a.idx-b.idx).map(child => <li key={child.idx}><span className="admin-menu-label">{child.label}{!!child.isEvent && <span className="admin-navigation-event">EVENT</span>}{menuUrl(child) && <small className="admin-menu-url">{menuUrl(child)}</small>}</span> · {child.isVisible ? '표시' : '숨김'} <button type="button" onClick={() => edit(child)}>수정</button></li>)}</ul></li>)}</ul></div>)}<div className="admin-cms-page-list"><h2>CMS 페이지 목록</h2>{pages.length ? <ul className="admin-list">{[...pages].sort((a,b) => b.idx-a.idx).map(page => <li key={page.idx} className={pageForm.idx === page.idx ? 'is-selected' : ''}><button type="button" className="admin-cms-page-link" onClick={() => selectPage(page)} aria-current={pageForm.idx === page.idx ? 'true' : undefined}><strong>{page.title}</strong><small className="admin-menu-url">/pages/{page.slug}</small></button><span>{page.statusCode === 'published' ? '공개' : '비공개'}</span><button type="button" onClick={() => selectPage(page)}>수정</button></li>)}</ul> : <p>등록된 CMS 페이지가 없습니다.</p>}</div></section>
    <section><h2>{form.idx ? '메뉴 수정' : '메뉴 추가'}</h2>{message && <p role="status" className="admin-message">{message}</p>}<form className="admin-form admin-navigation-form admin-menu-form" onSubmit={saveMenu}><label>상위 메뉴<select value={form.parentIdx} onChange={event => { const parent = menus.find(item => item.idx === Number(event.target.value)); setForm({ ...form, parentIdx:event.target.value, groupCode:parent?.groupCode ?? form.groupCode, targetType:parent?.groupCode === 'business' ? 'category' : form.targetType }); }}><option value="">최상위</option>{menus.filter(item => item.parentIdx === null && item.idx !== form.idx).map(item => <option key={item.idx} value={item.idx}>{item.label}</option>)}</select></label><label>메뉴 분류<select value={form.groupCode} disabled={!!form.parentIdx} onChange={event => setForm({ ...form, groupCode:event.target.value as MenuForm['groupCode'], targetType:event.target.value === 'business' ? 'category' : 'internal' })}><option value="business">업체</option><option value="custom">맞춤 페이지</option></select></label><label>표시 이름<input required maxLength={100} value={form.label} onChange={event => setForm({ ...form, label:event.target.value })} /></label><label>연결 유형<select value={form.targetType} onChange={event => setForm({ ...form, targetType:event.target.value as MenuForm['targetType'] })}>{form.groupCode === 'business' && <option value="category">업체 카테고리</option>}{(form.groupCode === 'custom' || !!form.parentIdx) && <><option value="internal">기존 내부 경로</option><option value="page">CMS 페이지</option><option value="board">게시판 연결</option><option value="external">외부 주소</option></>}</select></label>{form.targetType === 'category' && <label>업체 카테고리<select required value={form.categoryIdx} onChange={event => setForm({ ...form, categoryIdx:event.target.value })}><option value="">선택</option>{categories.filter(item => item.statusCode === 'active' && item.parentIdx === null).map(item => <option key={item.idx} value={item.idx}>{item.name} ({item.code})</option>)}</select></label>}{form.targetType === 'page' && <label>CMS 페이지<select required value={form.pageIdx} onChange={event => setForm({ ...form, pageIdx:event.target.value })}><option value="">선택</option>{pages.map(item => <option key={item.idx} value={item.idx}>{item.title} ({item.slug})</option>)}</select></label>}{form.targetType === 'board' && <label>게시판<select required value={form.boardIdx} onChange={event => setForm({ ...form, boardIdx:event.target.value })}><option value="">선택</option>{boards.map(item => <option key={item.idx} value={item.idx}>{item.name} ({item.code})</option>)}</select></label>}{['internal','external'].includes(form.targetType) && <label>연결 주소<input required value={form.targetUrl} onChange={event => setForm({ ...form, targetUrl:event.target.value })} placeholder={form.targetType === 'internal' ? '/경로' : 'https://example.com'} /></label>}{form.groupCode==='business'&&!form.parentIdx&&form.targetType==='category'&&<label>포트폴리오 스타일<select value={form.portfolioStyleGroupIdx} onChange={event=>setForm({...form,portfolioStyleGroupIdx:event.target.value})}><option value="">선택 안 함</option>{styleGroups.filter(group=>group.isEnabled||String(group.idx)===form.portfolioStyleGroupIdx).map(group=><option key={group.idx} value={group.idx}>{group.name}</option>)}</select></label>}{form.groupCode==='business'&&!form.parentIdx&&form.targetType==='category'&&<label>메인 페이지 노출<select value={form.isHomeVisible?'show':'hide'} onChange={event=>setForm({...form,isHomeVisible:event.target.value==='show'})}><option value="show">노출</option><option value="hide">비노출</option></select></label>}<label>표시 순서<input type="number" min="0" max="1000000" required value={form.displayOrder} onChange={event => setForm({ ...form, displayOrder:event.target.value })} /></label><div className="admin-menu-flags"><label>표시 여부<select value={form.isVisible ? 'show' : 'hide'} onChange={event => setForm({ ...form, isVisible:event.target.value === 'show' })}><option value="show">표시</option><option value="hide">숨김</option></select></label><label>EVENT 표시<span className="admin-menu-event-control"><input type="checkbox" checked={form.isEvent} onChange={event => setForm({ ...form, isEvent:event.target.checked })} />EVENT 표시</span></label></div><div className="admin-menu-actions"><button type="submit" className="admin-primary">메뉴 저장</button><button type="button" className="admin-menu-reset" onClick={resetMenu}>초기화</button></div></form>
      <form className="admin-form admin-tools admin-navigation-form" onSubmit={saveCategory}><h2>업체 카테고리 추가</h2><label>주소 코드<input required maxLength={61} placeholder="예: interior" value={categoryCode} onChange={event => setCategoryCode(event.target.value)} /></label><label>이름<input required maxLength={100} value={categoryName} onChange={event => setCategoryName(event.target.value)} /></label><button type="submit" className="admin-primary admin-category-submit" disabled={savingCategory}>{savingCategory ? "만드는 중…" : "카테고리 만들기"}</button>{categoryFeedback && <p role={categoryFeedback.error ? "alert" : "status"} className={categoryFeedback.error ? "admin-settings-error" : "admin-settings-success"}>{categoryFeedback.text}</p>}</form>
      <form className="admin-form admin-tools admin-navigation-form admin-cms-form" onSubmit={savePage} noValidate><h2>{pageForm.idx ? 'CMS 페이지 수정' : 'CMS 페이지 만들기'}</h2><label>기존 페이지<select value={pageForm.idx ?? ''} onChange={event => { const page = pages.find(item => item.idx === Number(event.target.value)); if (page) selectPage(page); else newPage(); }}><option value="">새 페이지</option>{pages.map(page => <option key={page.idx} value={page.idx}>{page.title}</option>)}</select></label><label>게시 상태<select value={pageForm.statusCode} onChange={event => setPageForm({ ...pageForm, statusCode:event.target.value })}><option value="draft">비공개</option><option value="published">게시</option></select></label><label className="admin-cms-slug">주소 코드<input required readOnly={!!pageForm.idx} value={pageForm.slug} onChange={event => setPageForm({ ...pageForm, slug:event.target.value })} /><small className="admin-slug-help">페이지 URL에 사용되는 고유 주소입니다. 영문 소문자, 숫자, 하이픈(-)을 사용하세요.</small><small className="admin-menu-url">생성 주소: /pages/{pageForm.slug || '...'}</small></label><div className="admin-cms-html-group"><label>HTML 파일 경로<input required value={pageForm.htmlFilePath} onChange={event => setPageForm({ ...pageForm, htmlFilePath:event.target.value })} placeholder="guides/pos-guide.html" /><small>CMS HTML 저장소 안의 상대 경로 (예: pos-guide.html)</small></label>{storageDirectory && <div className="admin-cms-storage"><span>HTML 저장 폴더</span><code>{storageDirectory}</code><button type="button" onClick={copyStorageDirectory} aria-label="HTML 저장 폴더 경로 복사">복사</button></div>}</div><label className="admin-cms-title">제목<div className="admin-page-title-row"><input required value={pageForm.title} onChange={event => setPageForm({ ...pageForm, title:event.target.value })} /><select aria-label="페이지 제목 표시" value={pageForm.showTitle ? 'show' : 'hide'} onChange={event => setPageForm({ ...pageForm, showTitle:event.target.value === 'show' })}><option value="show">사용</option><option value="hide">미사용</option></select></div></label><label>검색 제목<input value={pageForm.seoTitle} onChange={event => setPageForm({ ...pageForm, seoTitle:event.target.value })} /></label><label>검색 설명<input value={pageForm.seoDescription} onChange={event => setPageForm({ ...pageForm, seoDescription:event.target.value })} /></label><div className="admin-cms-actions"><button type="submit" className="admin-primary" disabled={savingPage}>{savingPage ? '저장 중…' : '페이지 저장'}</button><button type="button" className="admin-cms-reset" disabled={savingPage} onClick={newPage}>초기화</button></div>{pageMessage && <p className={`admin-cms-feedback ${pageError ? 'is-error' : ''}`} role={pageError ? 'alert' : 'status'}>{pageMessage}</p>}</form></section></div>;
}

