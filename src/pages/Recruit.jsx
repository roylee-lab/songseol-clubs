import { Link } from 'react-router-dom';
import { useApp } from '../store.jsx';
import { Banner } from './Home.jsx';
import { daysLeft, recruitPeriod } from '../lib/format.js';

export default function Recruit() {
  const { settings: s, clubs, me } = useApp();
  const left = daysLeft(s.today, s.recruit_end);
  const recruiting = clubs.filter((c) => c.recruiting);
  const before = s.recruit_open && s.recruit_start && s.today < s.recruit_start;
  const state = s.recruit_active ? '모집 중' : before ? '모집 예정' : '모집 기간 아님';

  return (
    <>
      <Banner slim title={`${s.cohort_label} 동아리 모집 안내`} lead={state} />
      <div className="wrap" style={{ marginTop: 20 }}>
        <div className="layout">
          <div>
            <div className="panel">
              <div className="panel-head"><h2>지원 방법</h2></div>
              <ol className="steps">
                <li><h3>회원가입</h3><p>학번, 이름, 비밀번호로 가입합니다.{s.signup_code_required ? ' 가입 코드는 반 공지를 확인하세요.' : ''}</p></li>
                <li><h3>동아리 확인</h3><p>동아리 소개와 홍보물을 확인합니다.</p></li>
                <li><h3>지원서 제출</h3><p>1인당 최대 {s.max_applications}개. 마감 전까지 수정·취소 가능합니다.</p></li>
                <li><h3>결과 확인</h3><p>결과가 공개되면 내 정보에서 확인합니다.</p></li>
              </ol>
            </div>
            {s.notice && (
              <div className="panel">
                <div className="panel-head"><h2>총무부 안내</h2></div>
                <div className="panel-body"><p className="pre" style={{ lineHeight: 1.85 }}>{s.notice}</p></div>
              </div>
            )}
            <div className="panel">
              <div className="panel-head"><h2>모집 동아리</h2><span className="small muted">{recruiting.length}개</span></div>
              {recruiting.length === 0 ? <p className="empty">모집 중인 동아리가 없습니다.</p> : (
                <div className="table-wrap">
                  <table className="table">
                    <thead><tr><th>동아리</th><th>분야</th><th>소개</th><th className="num">모집 인원</th></tr></thead>
                    <tbody>
                      {recruiting.map((c) => (
                        <tr key={c.id}>
                          <td className="nowrap"><Link to={`/club/${c.id}`} className="strong">{c.name}</Link></td>
                          <td className="small nowrap">{c.category}</td>
                          <td className="small sub">{c.summary}</td>
                          <td className="num">{c.capacity ? `${c.capacity}명` : ''}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
          <aside>
            <div className="panel">
              <div className="panel-head"><h3>모집 정보</h3></div>
              <div className="panel-body stack">
                <dl className="info">
                  <div><dt>상태</dt><dd>{state}</dd></div>
                  <div><dt>기간</dt><dd>{recruitPeriod(s) || '미정'}</dd></div>
                  {s.recruit_active && left != null && <div><dt>마감</dt><dd>{left === 0 ? '오늘' : `${left}일 남음`}</dd></div>}
                  <div><dt>지원 가능 수</dt><dd>{s.max_applications}개</dd></div>
                  <div><dt>결과 발표</dt><dd>{s.results_public ? '공개됨' : '발표 전'}</dd></div>
                </dl>
                {!me && <Link to="/signup" className="btn primary block">회원가입</Link>}
                {me?.role === 'student' && <Link to="/me" className="btn block">내 지원 현황</Link>}
              </div>
            </div>
          </aside>
        </div>
      </div>
    </>
  );
}
