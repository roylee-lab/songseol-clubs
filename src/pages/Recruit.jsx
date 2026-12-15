import { Link } from 'react-router-dom';
import { useApp } from '../store.jsx';
import { daysLeft, recruitPeriod } from '../lib/format.js';

export default function Recruit() {
  const { settings: s, clubs, me } = useApp();
  const left = daysLeft(s.today, s.recruit_end);
  const recruiting = clubs.filter((c) => c.recruiting);
  const period = recruitPeriod(s);
  const before = s.recruit_open && s.recruit_start && s.today < s.recruit_start;

  return (
    <div className="wrap">
      <div className="page-title">
        <h1>{s.cohort_label} 동아리 모집</h1>
        <p>
          {s.recruit_active
            ? `지금 지원할 수 있어요.${left != null ? ` ${left === 0 ? '오늘 마감이에요.' : `마감까지 ${left}일 남았어요.`}` : ''}`
            : before ? '곧 모집을 시작해요.' : '지금은 모집 기간이 아니에요.'}
        </p>
      </div>

      <div className="block" style={{ paddingTop: 0 }}>
        <div className="period">{period || '모집 기간은 정해지면 알려 드릴게요'}</div>
        {s.recruit_active && !me && (
          <div className="row" style={{ marginTop: 18 }}>
            <Link to="/signup" className="btn primary lg">학번으로 가입하기</Link>
            <Link to="/login" className="btn lg">이미 가입했어요</Link>
          </div>
        )}
      </div>

      {s.notice && (
        <div className="block">
          <h2 className="section-title">총무부 안내</h2>
          <p className="pre" style={{ maxWidth: '40em', fontSize: 16, lineHeight: 1.85, color: 'var(--ink)' }}>{s.notice}</p>
        </div>
      )}

      <div className="block">
        <h2 className="section-title">지원 순서</h2>
        <ol className="steps">
          <li><h3>학번으로 가입</h3><p>학번, 이름, 비밀번호로 가입해요.{s.signup_code_required && ' 가입 코드는 반 공지에서 확인하세요.'}</p></li>
          <li><h3>동아리 읽어 보기</h3><p>소개와 홍보물을 보고 마음에 드는 곳은 관심 동아리에 담아 두세요.</p></li>
          <li><h3>지원서 내기</h3><p>한 사람당 {s.max_applications}곳까지. 마감 전에는 고치거나 취소할 수 있어요.</p></li>
          <li><h3>결과 확인</h3><p>총무부가 결과를 공개하면 내 계정에서 합격 여부를 볼 수 있어요.</p></li>
        </ol>
      </div>

      <div className="block">
        <h2 className="section-title">모집하는 동아리 {recruiting.length}곳</h2>
        {recruiting.length === 0 ? (
          <p className="muted">아직 모집을 연 동아리가 없어요.</p>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <tbody>
                {recruiting.map((c) => (
                  <tr key={c.id}>
                    <td style={{ width: 200 }}><Link to={`/club/${c.id}`} className="club-name">{c.name}</Link></td>
                    <td className="muted">{c.summary}</td>
                    <td className="num nowrap">{c.capacity ? `${c.capacity}명 모집` : ''}</td>
                    <td style={{ width: 80, textAlign: 'right' }}><Link to={`/club/${c.id}`} className="link small">보기</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
