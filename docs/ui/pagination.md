# 전역 페이지네이션 UI 지침 (필수)

공개 `/signs` 업체 목록의 페이지네이션이 OpenDamoa의 유일한 시각 기준이다. 공개 화면과 `/odadmin` 화면 모두 [공유 컴포넌트](../../apps/web/src/components/Pagination.tsx)와 [공통 CSS](../../apps/web/src/app/pagination.css)를 사용한다.

## 디자인

- 원형 페이지 번호, 빨간색 활성 번호와 흰 글자, 흰색 비활성 번호와 옅은 테두리
- 왼쪽 화살표는 첫 페이지, 오른쪽 화살표는 마지막 페이지로 이동한다. 가운데 정렬과 좁은 간격을 유지한다.
- 모바일에서는 보이는 번호 수와 버튼 크기를 줄인다. 관리자 버튼의 총 높이는 최대 40px이다.
- 현재 페이지에는 `aria-current="page"`를 붙이고, 이동할 수 없는 화살표에는 `aria-disabled="true"`를 붙인다.

## 사용

서버에서 URL로 이동하는 목록은 `pathname`, 기존 필터·정렬을 담은 `query`, `page`, `totalPages`를 전달한다. 컴포넌트가 `page` 쿼리만 갱신한다.

```tsx
<Pagination pathname="/signs" query={{ q, region }} page={page} totalPages={totalPages} />
```

클라이언트 상태로 이동하는 관리자 목록은 기존 조회 상태를 보존하는 `onPageChange`를 전달한다.

```tsx
<Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
```

페이지 크기나 서버 조회 방식은 목록이 결정한다. 공유 컴포넌트는 실제 전체 페이지 수에 맞춰 슬라이딩 번호 범위를 만든다. 한 페이지 이하이면 UI를 표시하지 않는다. 별도 번호 생성·스타일 또는 `이전 | 1 / 18 | 다음` 텍스트형 UI를 추가하지 않는다. 의도적인 예외에는 사용자 승인이 필요하다.

새 페이지를 만든 뒤 `node scripts/check-pagination.cjs`와 웹 타입 검사를 실행한다.
