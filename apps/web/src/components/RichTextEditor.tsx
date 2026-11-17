'use client';

import SunEditor from '@suneditor/suneditor-react';
import type { SunEditorInstance } from '@suneditor/suneditor-react';
import type { RefObject } from 'react';
import ko from 'suneditor/langs/ko';
import 'suneditor/css/editor';
import 'suneditor/css/contents';

const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

export function RichTextEditor({ value, onChange, boardCode, editorRef }: { value: string; onChange: (html: string) => void; boardCode?: string; editorRef: RefObject<SunEditorInstance | null> }) {
  return <SunEditor ref={editorRef} value={value} onChange={onChange} className="story-rich-editor" options={se => ({
    lang: ko,
    height: '320px',
    fontSize: { sizeUnit: 'px', unitMap: { px: { default: 13, inc: 1, min: 8, max: 72, list: [8, 10, 12, 13, 14, 16, 18, 20, 22, 26, 28, 36, 48, 72] } } },
    plugins: [se.plugins.fontSize, se.plugins.fontColor, se.plugins.blockStyle, se.plugins.align, se.plugins.list, se.plugins.link, se.plugins.table, ...(boardCode ? [se.plugins.image] : [])],
    buttonList: [['undo','redo'],['fontSize','fontColor'],['bold','italic','underline','strike'],['blockStyle'],['align','list'],boardCode ? ['link','table','image'] : ['link','table']],
    blockStyle: { items: ['p','h1','h2','h3','h4'] },
    ...(boardCode ? { image: { canResize: true, showHeightInput: true, acceptedFormats: 'image/jpeg,image/png,image/webp', uploadSingleSizeLimit: 5 * 1024 * 1024, allowMultiple: false, createUrlInput: false } } : {}),
    events: {
      onImageUploadBefore: async ({ $, info }) => {
        if (!boardCode) return false;
        const submittedUrl = (info as typeof info & { url?: string }).url;
        if (submittedUrl) return /^\/boards\/inline\/[1-9]\d*$/.test(submittedUrl);
        const files = Array.from(info.files ?? []);
        for (const file of files) {
          const data = new FormData();
          data.set('file', file);
          const response = await fetch(`${api}/boards/${boardCode}/inline-images`, { method: 'POST', credentials: 'include', body: data });
          if (!response.ok) { window.alert('이미지를 업로드하지 못했습니다. JPG, PNG, WEBP 파일과 로그인 상태를 확인해 주세요.'); return false; }
          const result = await response.json() as { result?: { url: string }[] };
          const url = result.result?.[0]?.url;
          if (!url) return false;
          await $.plugins.image.submitURL(url);
        }
        return false;
      },
    },
  })} />;
}
