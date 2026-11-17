# 토스 POS 상담 전화번호 암호화

API 서버 환경 변수 `TOSS_POS_PHONE_ENCRYPTION_KEY`에 32바이트 난수의 **64자리 16진수** 표현을 설정한다. 예: `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`로 생성하고, 출력값은 비밀 저장소에만 보관한다. `NEXT_PUBLIC_` 변수나 Git, MySQL에 넣지 않는다.

같은 키를 재시작·배포 후에도 유지해야 기존 상담 번호를 복호화할 수 있다. 키가 없거나 형식이 잘못되면 새 상담 저장은 실패하며 평문으로 저장하지 않는다. 키 교체는 별도 데이터 재암호화 절차가 필요하다.

배포 순서:

1. API를 중지하거나 상담 접수를 잠시 차단하고, 안전한 DB 백업을 확보한다.
2. `038_toss_pos_phone_encryption.sql`을 적용한다. 이 단계에서는 기존 평문 열을 삭제하지 않는다.
3. API 서버에 지속적으로 보관할 암호화 키를 설정한다.
4. `node scripts/backfill-toss-pos-phones.cjs`를 실행한다. 스크립트는 기존 번호를 암호화하고 복호화·끝 네 자리 일치를 확인한 뒤, 검증이 끝난 경우에만 이전 평문 열을 제거한다. 실패 시 평문 열을 유지하고 오류 건수를 출력한다.
5. API를 배포한다. 재실행은 이미 암호화한 행을 다시 암호화하지 않는다.

암호문 형식은 `v1:IV:ciphertext:tag`이며 각 부분은 Base64url이다. IV는 행마다 새로 생성한 12바이트 난수이고 AES-256-GCM 인증 태그는 16바이트다.
