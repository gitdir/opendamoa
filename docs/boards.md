# 게시판

- 관리자: `/odadmin/boards`에서 게시판을 만들고 유형, 권한, 상태, 한 페이지 글 수, 순서를 관리한다.
- 메뉴: `/odadmin/categories`의 맞춤 페이지 메뉴에서 `게시판 연결`을 선택한다. 링크는 `/boards/{code}`로 자동 생성된다.
- 공개 경로: `/boards/{code}`, `/boards/{code}/{postId}`, `/boards/{code}/write`, `/boards/{code}/{postId}/edit`.
- 일반 게시판 본문은 일반 텍스트로 저장하고 줄바꿈을 유지한다. `story` 게시판의 새 본문은 SunEditor HTML을 서버에서 제한적으로 정리해 저장한다. 기존 텍스트 글은 그대로 읽을 수 있다.
- Story 본문 이미지는 같은 `BOARD_UPLOAD_DIR`에 저장하며 `board_inline_images`에서 작성자·게시글 연결을 확인한다. 연결되지 않은 이미지는 24시간 후 새 업로드 시 정리한다.
- 기본 첨부파일 저장소는 로컬 `apps/api/private/boards`다. Git에서 제외된다. 한 번에 5개, 글당 10개, 파일당 5MB까지 JPG, PNG, GIF, WebP, PDF를 받는다.
- 운영 배포에서는 `BOARD_UPLOAD_DIR`을 검증된 영구 저장소의 절대 경로로 설정한다. Hostinger 배포 디렉터리의 지속성은 확인되지 않았으므로 그 안의 경로를 임의로 사용하지 않는다.
- DB는 `database/migrations/017_boards.sql`, `021_story_rich_content.sql`을 번호순으로 적용한다. 기존 글의 본문 형식 기본값은 `text`다.
