# 파일 업로드 UI 지침 (필수)

모든 파일 업로드 UI는 공유된 디자인 업로드 컴포넌트 또는 적절한 썸네일 기반 이미지 업로더를 사용한다. **NEVER expose a native file input styled as a text box or the browser's default file selection text control.**

- 실제 `<input type="file">`은 시각적으로 숨기고, 레이블 또는 명확한 버튼으로 파일 선택기를 연다. 키보드 사용자가 같은 동작을 수행할 수 있어야 한다.
- 허용 형식과 크기를 업로드 영역에 표시하고, 선택한 파일명과 가능한 미리보기를 보여준다.
- 기존 저장 파일과 새 교체 파일을 구분한다. 저장 성공 전에는 기존 파일을 덮어쓰거나 삭제하지 않는다.
- MIME·확장자·실제 파일 내용을 서버에서도 검사한다. 비공개 파일은 인증된 API를 통해서만 제공한다.
- 등록증 업로드 카드의 기존 예시는 `apps/web/src/app/(public)/signup/business/page.tsx`와 `business.css`에 있다.
