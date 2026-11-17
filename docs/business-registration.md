# 업체 등록·수정

- /register-business: 승인된 사업자회원의 새 업체 등록 신청. 신청은 관리자 /odadmin/applications 심사 전까지 업체 또는 관리 권한을 만들지 않는다.
- /partner: 본인에게 명시적으로 연결된 업체 목록과 상세 수정 링크. 상세 수정 URL은 /manage-business/{business_code}이다.
- 기존 /odadmin/businesses는 관리자 업체 생성·수정·공개 상태 관리 화면이다. 신규 신청 승인 시 업체·카테고리·관리자 관계를 하나의 트랜잭션으로 생성하고 공개 상태는 비공개로 둔다.
- 기존 업체의 business_code, 업체 데이터, 포트폴리오를 변경하지 않는다.

## 지도

브라우저 지도 키는 기존 apps/web/.env.local의 NEXT_PUBLIC_KAKAO_MAP_JAVASCRIPT_KEY에 설정한다. 카카오 개발자 콘솔에서 http://localhost:81과 실제 운영 도메인을 JavaScript SDK 허용 도메인으로 등록해야 한다. 우편번호 검색은 카카오의 t1.kakaocdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js를 사용한다. 지도 키가 없거나 주소 좌표 변환에 실패하면 입력 주소를 유지하고 좌표는 만들지 않는다.
공식 가이드: https://apis.map.kakao.com/web/guide/ 및 https://postcode.map.kakao.com/guide

## 이미지 저장

API의 BUSINESS_IMAGE_STORAGE_ROOT는 선택적인 **절대 경로**이다. 로컬 기본값은 프로젝트 루트의 uploads/business-images이며 Git에서 제외한다. 운영 환경에서는 Hostinger 배포 디렉터리와 별도의 **검증된 영구 저장소**를 이 변수에 지정하고, API 프로세스의 읽기·쓰기 권한과 백업을 확보해야 한다. 실제 Hostinger 영구 경로는 확인 전까지 지정하지 않는다. 파일은 API를 통해 제공하며 승인·공개된 업체에 연결된 이미지에만 공개 접근을 허용한다.
Hostinger의 Node.js 배포 문서는 hbuilds와 public_html의 파일이 재배포 때 덮어써질 수 있다고 설명하므로 이 경로들을 업로드 저장소로 사용하면 안 된다. 운영 환경의 독립된 영구 저장소 경로는 호스팅 계정의 실제 배포 방식과 권한을 확인한 뒤 설정한다.
배포 문서: https://www.hostinger.com/support/how-to-deploy-a-nodejs-website-in-hostinger/

## DB

database/migrations/016_business_profile_fields.sql은 기존 행을 수정하지 않고 신규 프로필 필드를 추가한다. 운영 DB에서는 적용 전 스키마와 백업을 확인하고 번호 순서대로 적용한다.
