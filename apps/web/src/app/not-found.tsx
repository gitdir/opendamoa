import Link from 'next/link';
import './not-found.css';

export default function NotFound() {
  return (
    <main className="not-found-page">
      <section className="not-found-panel" aria-labelledby="not-found-title">
        <div className="not-found-mark" aria-hidden="true">
          <span>4</span><span className="not-found-orbit">0</span><span>4</span>
        </div>
        <div className="not-found-rule" aria-hidden="true" />
        <h1 id="not-found-title">페이지를 찾을 수 없습니다.</h1>
        <p>요청하신 페이지가 삭제되었거나 주소가 변경되었습니다.</p>
        <Link className="not-found-home" href="/">메인으로 이동 <span aria-hidden="true">→</span></Link>
      </section>
    </main>
  );
}
