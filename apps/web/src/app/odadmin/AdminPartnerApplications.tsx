'use client';
import { useAdminListState } from './useAdminListState';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pagination } from '../../components/Pagination';

const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
type Application = { idx: number; displayName: string; loginId: string; email: string; businessName: string; registrationNumber: string; hasCertificate?: boolean; assignedBusinesses?: Business[]; contactName: string; contactPhone: string; address: string | null; postcode: string | null; addressDetail: string | null; notes: string | null; statusCode: string; rejectionReason: string | null; createdAt: string };
type Editable = Pick<Application, 'displayName' | 'loginId' | 'email' | 'businessName' | 'registrationNumber' | 'contactName' | 'contactPhone' | 'address' | 'postcode' | 'addressDetail' | 'notes'>;
type Business = { idx: number; name: string };
type Category = { idx: number; name: string; statusCode: string };
type List = { items: Application[]; total: number; page: number; pageSize: number };
const statusLabel: Record<string, string> = { pending: '승인 대기', approved: '승인', rejected: '반려' };
const editable = (item: Application): Editable => ({ displayName: item.displayName, loginId: item.loginId, email: item.email, businessName: item.businessName, registrationNumber: item.registrationNumber, contactName: item.contactName, contactPhone: item.contactPhone, address: item.address, postcode: item.postcode, addressDetail: item.addressDetail, notes: item.notes });
async function responseError(response: Response) { const body = await response.json().catch(() => null); return new Error(typeof body?.message === 'string' ? body.message : Array.isArray(body?.message) ? body.message.join(', ') : '요청에 실패했습니다.'); }
async function request<T>(path: string, method = 'GET', body?: object): Promise<T> {
  const response = await fetch(`${api}${path}`, { method, credentials: 'include', cache: 'no-store', headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined });
  if (!response.ok) throw await responseError(response);
  return response.json();
}

async function certificateBlob(idx: number, signal: AbortSignal): Promise<Blob> {
  const response = await fetch(`${api}/admin/partner-applications/${idx}/certificate`, { credentials: 'include', cache: 'no-store', signal });
  if (response.status === 404) throw new Error('등록된 사업자등록증이 없습니다.');
  if (!response.ok) throw await responseError(response);
  const blob = await response.blob();
  if (!['image/jpeg', 'image/png', 'application/pdf'].includes(blob.type) || !blob.size) throw new Error('미리볼 수 없는 등록증 형식입니다.');
  const header = new Uint8Array(await blob.slice(0, 8).arrayBuffer());
  const valid = blob.type === 'application/pdf' ? String.fromCharCode(...header.slice(0, 5)) === '%PDF-' : blob.type === 'image/jpeg' ? header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff : [137, 80, 78, 71, 13, 10, 26, 10].every((value, index) => header[index] === value);
  if (!valid) throw new Error('등록증 파일 형식이 올바르지 않습니다.');
  return blob;
}

export function AdminPartnerApplications({ businesses, categories }: { businesses: Business[]; categories: Category[] }) {
  const [list, setList] = useState<List>({ items: [], total: 0, page: 1, pageSize: 20 });
  const [filters, setFilters] = useAdminListState('partner-applications:filters', { q: '', status: '', sort: 'newest', page: 1 });
  const [draftFilters, setDraftFilters] = useState({ q: filters.q, status: filters.status, sort: filters.sort });
  const [selected, setSelected] = useState<Application | null>(null);
  const [form, setForm] = useState<Editable | null>(null);
  const [certificate, setCertificate] = useState<File | null>(null);
  const [removeCertificate, setRemoveCertificate] = useState(false);
  const [businessIdx, setBusinessIdx] = useState('');
  const [businessQuery, setBusinessQuery] = useState('');
  const [businessMatches, setBusinessMatches] = useState<Business[] | null>(null);
  const [reason, setReason] = useState('');
  const [message, setMessage] = useState('');
  const [modalMessage, setModalMessage] = useState('');
  const [working, setWorking] = useState(false);
  const [preview, setPreview] = useState<{ url: string; type: string } | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const previewRequest = useRef<AbortController | null>(null);
  const [savedCertificate, setSavedCertificate] = useState<{ idx: number; blob: Blob; url: string } | null>(null);
  const [savedCertificateLoading, setSavedCertificateLoading] = useState(false);
  const [savedCertificateError, setSavedCertificateError] = useState('');
  const savedRequest = useRef<AbortController | null>(null);
  const [replacementUrl, setReplacementUrl] = useState<string | null>(null);
  const certificateInput = useRef<HTMLInputElement | null>(null);
  const load = useCallback(async () => {
    const params = new URLSearchParams({ q: filters.q, status: filters.status, sort: filters.sort, page: String(filters.page) });
    try { setList(await request<List>(`/admin/partner-applications?${params}`)); setMessage(''); }
    catch (error) { setMessage(error instanceof Error ? error.message : '신청 목록을 불러오지 못했습니다.'); }
  }, [filters]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { if (!selected) return; const old = document.body.style.overflow; document.body.style.overflow = 'hidden'; return () => { document.body.style.overflow = old; }; }, [selected]);
  const dirty = !!selected && !!form && (JSON.stringify(form) !== JSON.stringify(editable(selected)) || !!certificate || removeCertificate || !!businessIdx);
  function close() { if (working) return; if (dirty && !window.confirm('저장하지 않은 변경사항을 버리시겠습니까?')) return; savedRequest.current?.abort(); setSavedCertificate(null); setSelected(null); setForm(null); setCertificate(null); setRemoveCertificate(false); setModalMessage(''); }
  useEffect(() => { if (!selected) return; const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape' && !preview && !previewLoading) close(); }; window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey); });
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview.url); }, [preview]);
  useEffect(() => () => previewRequest.current?.abort(), []);
  useEffect(() => () => { if (savedCertificate) URL.revokeObjectURL(savedCertificate.url); }, [savedCertificate]);
  useEffect(() => () => savedRequest.current?.abort(), []);
  useEffect(() => {
    if (!certificate || !['image/jpeg', 'image/png'].includes(certificate.type)) { setReplacementUrl(null); return; }
    const url = URL.createObjectURL(certificate);
    setReplacementUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [certificate]);
  useEffect(() => { if (!preview && !previewLoading) return; const old = document.body.style.overflow; document.body.style.overflow = 'hidden'; return () => { document.body.style.overflow = old; }; }, [preview, previewLoading]);
  useEffect(() => { if (!preview && !previewLoading) return; const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') { event.stopImmediatePropagation(); closePreview(); } }; window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey); });
  async function open(idx: number) {
    try {
      const item = await request<Application>(`/admin/partner-applications/${idx}`);
      setSelected(item); setForm(editable(item)); setCertificate(null); setRemoveCertificate(false); setBusinessIdx(''); setBusinessQuery(''); setBusinessMatches(null); setReason(''); setModalMessage('');
      void loadSavedCertificate(idx);
    } catch (error) { setMessage(error instanceof Error ? error.message : '신청을 열지 못했습니다.'); }
  }
  function setField<K extends keyof Editable>(key: K, value: Editable[K]) { setForm(current => current ? { ...current, [key]: value } : current); }
  async function loadSavedCertificate(idx: number) {
    savedRequest.current?.abort(); setSavedCertificate(null); setSavedCertificateError(''); setSavedCertificateLoading(true);
    const controller = new AbortController(); savedRequest.current = controller;
    try {
      const blob = await certificateBlob(idx, controller.signal);
      if (controller.signal.aborted || savedRequest.current !== controller) return;
      setSavedCertificate({ idx, blob, url: URL.createObjectURL(blob) });
    } catch (error) {
      if (!controller.signal.aborted) setSavedCertificateError(error instanceof Error ? error.message : '등록증을 불러오지 못했습니다.');
    } finally { if (savedRequest.current === controller) { savedRequest.current = null; setSavedCertificateLoading(false); } }
  }
  async function chooseCertificate(file?: File) {
    if (!file) return;
    if (certificateInput.current) certificateInput.current.value = '';
    const extension = file.name.split('.').pop()?.toLowerCase();
    if (!file.size || file.size > 5 * 1024 * 1024 || !(['pdf', 'jpg', 'jpeg', 'png'].includes(extension ?? ''))) { setModalMessage('등록증 파일은 5MB 이하 PDF, JPG 또는 PNG여야 합니다.'); return; }
    const typeMatches = extension === 'pdf' ? file.type === 'application/pdf' : extension === 'png' ? file.type === 'image/png' : file.type === 'image/jpeg';
    if (!typeMatches) { setModalMessage('등록증 파일 형식이 올바르지 않습니다.'); return; }
    const header = new Uint8Array(await file.slice(0, 8).arrayBuffer());
    const valid = file.type === 'application/pdf' ? String.fromCharCode(...header.slice(0, 5)) === '%PDF-' : file.type === 'image/jpeg' ? header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff : [137, 80, 78, 71, 13, 10, 26, 10].every((value, index) => header[index] === value);
    if (!valid) { setModalMessage('등록증 파일 형식이 올바르지 않습니다.'); return; }
    setModalMessage(''); setRemoveCertificate(false); setCertificate(file);
  }
  function closePreview() { previewRequest.current?.abort(); previewRequest.current = null; setPreview(null); setPreviewLoading(false); }
  async function viewCertificate(idx: number) {
    previewRequest.current?.abort();
    setPreview(null); setPreviewLoading(true);
    const controller = new AbortController();
    previewRequest.current = controller;
    try {
      const blob = savedCertificate?.idx === idx ? savedCertificate.blob : await certificateBlob(idx, controller.signal);
      if (controller.signal.aborted || previewRequest.current !== controller) return;
      const url = URL.createObjectURL(blob);
      setPreview({ url, type: blob.type });
    } catch (error) { if (!controller.signal.aborted) (selected ? setModalMessage : setMessage)(error instanceof Error ? error.message : '등록증을 열 수 없습니다.'); }
    finally { if (previewRequest.current === controller) { previewRequest.current = null; setPreviewLoading(false); } }
  }
  async function save() {
    if (!selected || !form || working) return;
    const body = new FormData();
    Object.entries(form).forEach(([key, value]) => body.set(key, value ?? ''));
    if (certificate) body.set('certificate', certificate);
    if (removeCertificate) body.set('removeCertificate', 'true');
    if (businessIdx) body.set('businessIdx', businessIdx);
    setWorking(true); setModalMessage('');
    try {
      const response = await fetch(`${api}/admin/partner-applications/${selected.idx}`, { method: 'PUT', credentials: 'include', body });
      if (!response.ok) throw await responseError(response);
      const updated = await response.json() as Application;
      setSelected(updated); setForm(editable(updated)); setBusinessIdx(''); if (certificate || removeCertificate) void loadSavedCertificate(updated.idx); setCertificate(null); setRemoveCertificate(false); await load(); window.alert('신청 정보를 저장했습니다.');
    } catch (error) { setModalMessage(error instanceof Error ? error.message : '저장에 실패했습니다.'); }
    finally { setWorking(false); }
  }
  async function review(decision: 'approve' | 'reject') {
    if (!selected || working) return;
    if (dirty) { setModalMessage('먼저 변경한 신청 정보를 저장해 주세요.'); return; }
    if (decision === 'reject' && !reason.trim()) { setModalMessage('반려 사유를 입력하세요.'); return; }
    if (!window.confirm(decision === 'approve' ? '이 신청을 승인하시겠습니까?' : '이 신청을 반려하시겠습니까?')) return;
    setWorking(true); setModalMessage('');
    try {
      const result = await request<{ statusCode: string; emailNotification?: string; message?: string }>(`/admin/partner-applications/${selected.idx}/review`, 'POST', decision === 'approve' ? { decision } : { decision, reason });
      setSelected(null); setForm(null); await load();
      if (result.emailNotification === 'failed') { const notice = result.message || '승인은 완료되었지만 알림 이메일을 보내지 못했습니다.'; setMessage(notice); window.alert(notice); }
      else window.alert('심사 결과를 저장했습니다.');
    } catch (error) { setModalMessage(error instanceof Error ? error.message : '심사에 실패했습니다.'); }
    finally { setWorking(false); }
  }
  async function searchBusinesses() {
    try { setBusinessMatches(await request<Business[]>(`/admin/businesses/search?q=${encodeURIComponent(businessQuery.trim())}`)); }
    catch (error) { setModalMessage(error instanceof Error ? error.message : '업체 검색에 실패했습니다.'); }
  }
  const totalPages = Math.max(1, Math.ceil(list.total / list.pageSize));
  return <section className="admin-application-board">
    <h2>사업자회원 신청 관리</h2>
    <form className="admin-application-filters" onSubmit={event => { event.preventDefault(); setFilters({ ...draftFilters, page: 1 }); }}>
      <input aria-label="신청 검색" placeholder="닉네임, 아이디, 이메일, 업체명, 사업자등록번호, 담당자" value={draftFilters.q} onChange={event => setDraftFilters({ ...draftFilters, q: event.target.value })} />
      <select aria-label="심사 상태" value={draftFilters.status} onChange={event => setDraftFilters({ ...draftFilters, status: event.target.value })}><option value="">전체 상태</option><option value="pending">승인 대기</option><option value="approved">승인</option><option value="rejected">반려</option></select>
      <select aria-label="신청일 정렬" value={draftFilters.sort} onChange={event => setDraftFilters({ ...draftFilters, sort: event.target.value })}><option value="newest">최신순</option><option value="oldest">오래된순</option></select>
      <button className="admin-primary" type="submit">검색</button><button type="button" onClick={() => { const reset = { q: '', status: '', sort: 'newest' }; setDraftFilters(reset); setFilters({ ...reset, page: 1 }); }}>초기화</button>
    </form>
    {message && <p className="admin-message" role="status">{message}</p>}
    <p className="admin-application-count">총 {list.total.toLocaleString()}건</p>
    <div className="admin-application-scroll"><table className="admin-application-table"><thead><tr>{['닉네임','아이디','이메일','업체명','사업자등록번호','사업자등록증','담당자 이름','담당자 연락처','추가 요청사항','심사 상태','신청일'].map(name => <th key={name}>{name}</th>)}</tr></thead><tbody>
      {list.items.map(row => <tr key={row.idx}><td><button className="admin-application-link" type="button" onClick={() => open(row.idx)}>{row.displayName}</button></td><td><button className="admin-application-link" type="button" onClick={() => open(row.idx)}>{row.loginId}</button></td><td>{row.email}</td><td>{row.businessName}</td><td>{row.registrationNumber}</td><td>{row.hasCertificate ? <button className="admin-application-link" type="button" onClick={() => viewCertificate(row.idx)}>원본보기</button> : '없음'}</td><td>{row.contactName}</td><td>{row.contactPhone}</td><td className="admin-application-notes" title={row.notes ?? ''}>{row.notes || '—'}</td><td>{statusLabel[row.statusCode] ?? row.statusCode}</td><td>{new Date(row.createdAt).toLocaleDateString('ko-KR')}</td></tr>)}
      {!list.items.length && <tr><td colSpan={11} className="admin-application-empty">신청 내역이 없습니다.</td></tr>}
    </tbody></table></div>
    <Pagination page={filters.page} totalPages={totalPages} onPageChange={page => setFilters(current => ({ ...current, page }))} ariaLabel="사업자회원 신청 페이지" />
    {selected && form && <div className="admin-business-modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) close(); }}><section className="admin-business-modal" role="dialog" aria-modal="true" aria-labelledby="application-modal-title"><header className="admin-business-modal-head"><h2 id="application-modal-title">사업자회원 신청 수정 · 심사</h2><button type="button" aria-label="닫기" onClick={close}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M5 5l14 14M19 5L5 19" /></svg></button></header><div className="admin-business-modal-content"><div className="admin-form admin-application-form">
      <label>닉네임<input maxLength={100} value={form.displayName} onChange={e => setField('displayName', e.target.value)} /></label><label>로그인 아이디<input maxLength={40} value={form.loginId} onChange={e => setField('loginId', e.target.value)} /></label>
      <label>이메일<input type="email" maxLength={255} value={form.email} onChange={e => setField('email', e.target.value)} /></label><label>업체명<input maxLength={150} value={form.businessName} onChange={e => setField('businessName', e.target.value)} /></label>
      <label>사업자등록번호<input maxLength={12} value={form.registrationNumber} onChange={e => setField('registrationNumber', e.target.value)} /></label><label>담당자 이름<input maxLength={100} value={form.contactName} onChange={e => setField('contactName', e.target.value)} /></label>
      <label>담당자 연락처<input maxLength={30} value={form.contactPhone} onChange={e => setField('contactPhone', e.target.value)} /></label><label>우편번호<input maxLength={5} value={form.postcode ?? ''} onChange={e => setField('postcode', e.target.value)} /></label>
      <label className="admin-application-wide">업체 주소<input maxLength={255} value={form.address ?? ''} onChange={e => setField('address', e.target.value)} /></label><label className="admin-application-wide">상세주소<input maxLength={255} value={form.addressDetail ?? ''} onChange={e => setField('addressDetail', e.target.value)} /></label>
      <label className="admin-application-wide">추가 요청사항<textarea maxLength={10000} value={form.notes ?? ''} onChange={e => setField('notes', e.target.value)} /></label>
      <div className="admin-application-wide admin-application-certificate"><strong>사업자등록증</strong><div className="admin-certificate-fields"><div className="admin-certificate-saved">{savedCertificateLoading ? <p>불러오는 중입니다.</p> : savedCertificate?.idx === selected.idx ? <><button type="button" className={savedCertificate.blob.type === 'application/pdf' ? 'admin-certificate-saved-card' : 'admin-certificate-image-button'} onClick={() => viewCertificate(selected.idx)}>{savedCertificate.blob.type === 'application/pdf' ? <><span className="admin-certificate-pdf-icon" aria-hidden="true">PDF</span><span>사업자등록증.pdf</span></> : <img src={savedCertificate.url} alt="등록된 사업자등록증 미리보기" />}</button><button type="button" className="admin-certificate-delete" onClick={() => { if (removeCertificate) { setRemoveCertificate(false); return; } if (window.confirm('등록증을 삭제하시겠습니까? 저장을 누르면 삭제됩니다.')) { setRemoveCertificate(true); setCertificate(null); } }}>{removeCertificate ? '삭제 취소' : '삭제'}</button>{removeCertificate && <small>저장하면 등록증이 삭제됩니다.</small>}</> : <p>{savedCertificateError || '등록된 사업자등록증이 없습니다.'}</p>}</div><div className="admin-certificate-replacement"><div className="admin-certificate-upload"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M12 16V3" /><path d="m7 8 5-5 5 5" /><path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" /></svg><div className="admin-certificate-upload-copy"><strong title={certificate?.name}>{certificate ? certificate.name : '등록증 파일 교체'}</strong><small>PDF, JPG, PNG · 최대 5MB</small></div><button type="button" onClick={() => certificateInput.current?.click()}>파일 선택</button><input ref={certificateInput} className="admin-certificate-file-input" type="file" tabIndex={-1} aria-label="사업자등록증 교체 파일" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" onChange={event => void chooseCertificate(event.target.files?.[0])} /></div>{certificate && <div className="admin-certificate-new-preview">{replacementUrl ? <img src={replacementUrl} alt="새 등록증 미리보기" /> : <span className="admin-certificate-pdf-icon" aria-hidden="true">PDF</span>}<span>저장 후 교체 · {certificate.name}</span><button type="button" onClick={() => setCertificate(null)} aria-label="선택한 교체 파일 제거">×</button></div>}</div></div></div>
      <div className="admin-application-wide admin-application-review"><h3>심사</h3><p>현재 상태: {statusLabel[selected.statusCode] ?? selected.statusCode}</p>{selected.rejectionReason && <p>반려 사유: {selected.rejectionReason}</p>}<p>연결된 업체: {selected.assignedBusinesses?.length ? selected.assignedBusinesses.map(item => item.name).join(', ') : '없음'}</p><div className="admin-application-search"><label>기존 업체 검색<input value={businessQuery} onChange={e => setBusinessQuery(e.target.value)} placeholder="업체명" /></label><button type="button" disabled={!businessQuery.trim()} onClick={searchBusinesses}>검색</button></div><label>업체 연결<select value={businessIdx} onChange={e => { setBusinessIdx(e.target.value); setModalMessage(''); }}><option value="">업체 연결 안 함</option>{(businessMatches ?? businesses).map(item => <option key={item.idx} value={item.idx}>{item.name}</option>)}</select></label>{selected.statusCode === 'pending' && <label>반려 사유<textarea maxLength={1000} value={reason} onChange={e => setReason(e.target.value)} /></label>}</div>
      {modalMessage && <p className="admin-message admin-application-wide" role="status">{modalMessage}</p>}
      <div className="admin-form-actions admin-application-actions admin-application-wide"><button className="admin-primary" type="button" disabled={working} onClick={save}>저장</button>{selected.statusCode === 'pending' && <><button type="button" disabled={working} onClick={() => review('approve')}>승인</button><button type="button" disabled={working} onClick={() => review('reject')}>반려</button></>}<button type="button" disabled={working} onClick={close}>취소</button></div>
    </div></div></section></div>}
    {(preview || previewLoading) && <div className="admin-business-modal-backdrop admin-certificate-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) closePreview(); }}><section className="admin-business-modal admin-certificate-modal" role="dialog" aria-modal="true" aria-labelledby="certificate-preview-title"><header className="admin-business-modal-head"><h2 id="certificate-preview-title">사업자등록증</h2><button type="button" aria-label="닫기" onClick={closePreview}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19" /></svg></button></header><div className="admin-certificate-content">{previewLoading ? <p role="status">등록증을 불러오는 중입니다.</p> : preview?.type === 'application/pdf' ? <iframe src={preview.url} title="사업자등록증 PDF" className="admin-certificate-pdf" /> : preview && <img src={preview.url} alt="사업자등록증 원본" className="admin-certificate-image" />}</div></section></div>}
  </section>;
}
