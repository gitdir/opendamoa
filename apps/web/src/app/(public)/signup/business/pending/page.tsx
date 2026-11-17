'use client';
import { useEffect, useState } from 'react';
import '../../../login/login.css';
import '../../signup.css';
const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
type Application = { businessName: string; statusCode: string; rejectionReason: string | null } | null;
export default function BusinessSignupStatusPage() {
  const [application, setApplication] = useState<Application>(null);
  const [loaded, setLoaded] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  useEffect(() => { setSubmitted(new URLSearchParams(window.location.search).get('submitted') === '1'); void fetch(`${api}/account/business-application`, { credentials:'include', cache:'no-store' }).then(r => r.ok ? r.json() : null).then(v => setApplication(v)).catch(() => undefined).finally(() => setLoaded(true)); }, []);
  return <main className="member-login-page signup-page"><section className="member-login-card signup-card"><h1>사업자회원 신청 상태</h1>{!loaded ? <p className="member-login-welcome">신청 상태를 확인하는 중입니다.</p> : application ? <><p className="member-login-welcome">{application.businessName}</p><p className="member-login-notice">{application.statusCode === 'pending' ? '관리자 검토 중입니다. 승인 및 업체 연결 전에는 관리 권한이 없습니다.' : application.statusCode === 'approved' ? '승인되었습니다. 연결된 업체를 확인해 주세요.' : '신청이 반려되었습니다.'}</p>{application.rejectionReason && <p role="status">반려 사유: {application.rejectionReason}</p>}</> : <p className="member-login-welcome">{submitted ? '사업자회원 가입 신청이 접수되었습니다. 관리자 승인 완료 후 로그인할 수 있습니다.' : '사업자회원 가입 신청 상태는 관리자 승인 후 로그인하여 확인할 수 있습니다.'}</p>}<a className="member-login-signup" href={application?.statusCode === 'approved' ? '/partner' : '/'}>{application?.statusCode === 'approved' ? '업체 관리로 이동' : '홈으로 돌아가기'}</a></section></main>;
}
