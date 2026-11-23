'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { FranchiseEditDialog } from './FranchiseEditDialog';

type EditorData = {
  sources: Record<string, { href: string; tables: string[] }>;
  originalUnit: string | null;
  originals: Record<string, string | null>;
};

const EditorContext = createContext<EditorData | null>(null);

export function FranchiseAdminDetails({ code, children }: { code: string; children: ReactNode }) {
  const [editor, setEditor] = useState<EditorData | null>(null);
  useEffect(() => {
    // 운영 세션은 API 호스트에 있으므로 브라우저에서 관리자 전용 API로 확인한다.
    const controller = new AbortController();
    const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
    void fetch(`${api}/admin/franchise/${code}/editor`, {
      credentials: 'include', cache: 'no-store', signal: controller.signal,
    }).then(async res => {
      if (!res.ok) return;
      const data = await res.json() as EditorData;
      if (!controller.signal.aborted) setEditor(data);
    }).catch(() => {});
    return () => controller.abort();
  }, [code]);
  return <EditorContext.Provider value={editor}>{children}</EditorContext.Provider>;
}

export function FranchiseAdminEdit(props: { code: string; homepageUrl: string | null; logoUrl: string | null }) {
  return useContext(EditorContext) ? <FranchiseEditDialog {...props} /> : null;
}

export function FranchiseSourceNote({ label, source }: { label: string; source?: string }) {
  const editor = useContext(EditorContext);
  const info = source ? editor?.sources[source] : undefined;
  return <p className="franchise-source">{info ? <>
    <a href={info.href} target="_blank" rel="noopener noreferrer">{label}</a>
    <span className="franchise-source-tables"> · {info.tables.join(', ')}</span>
  </> : label}</p>;
}

export function FranchiseOriginal({ field }: { field?: string }) {
  const editor = useContext(EditorContext);
  if (!editor) return null;
  if (!field) return editor.originalUnit ? <p className="franchise-source">원문 단위 {editor.originalUnit}</p> : null;
  const value = editor.originals[field];
  return value == null ? null : <small className="franchise-original">원문 {value}</small>;
}
