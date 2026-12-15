import { Link } from 'react-router-dom';
import { useApp } from '../store.jsx';
import { Avatar, Empty, Icon } from '../components/ui.jsx';
import { daysLeft, recruitPeriod } from '../lib/format.js';

export default function Recruit() {
  const { settings: s, clubs, me } = useApp();
  const left = daysLeft(s.today, s.recruit_end);
  const recruiting = clubs.filter((c) => c.recruiting);
  const period = recruitPeriod(s);
  const notStarted = s.recruit_open && s.recruit_start && s.today < s.recruit_start;

  const steps = [
    { t: '학번으로 회원가입', d: '학번·이름·비밀번호로 가입해요. 가입 코드가 있다면 반 공지에서 확인하세요.' },
    { t: '동아리 둘러보기', d: '소개와 홍보물을 보고, 마음에 드는 동아리를 관심 동아리에 담아 두세요.' },
    { t: '지원서 제출', d: `최대 ${s.max_applications}곳까지 지원할 수 있어요. 마감 전까지는 수정·취소할 수 있어요.` },
    { t: '결과 확인', d: '결과가 발표되면 내 지원 현황에서 합격 여부를 확인할 수 있어요.' },
  ];

  return (
    <div className="container">
      <div className="page-head">
        <div className="eyebrow">Recruitment</div>
        <h1 style={{ marginTop: 6 }}>{s.cohort_label} 동아리 모집 안내</h1>
        <p>새로 함께할 신입생을 기다리고 있어요.</p>
      </div>

      <div className={`status-banner ${s.recruit_active ? 'open' : 'closed'}`}>
        <div>
          <div className="row" style={{ gap: 8 }}>
            <span className={`badge ${s.recruit_active ? '' : 'gray'}`}>
              {s.recruit_active ? '모집 중' : notStarted ? '모집 예정' : '모집 기간 아님'}
            </span>
          </div>
          <h2 style={{ fontSize: 22, fontWeight: 800, marginTop: 10 }}>
            {period || (s.recruit_active ? '지금 지원할 수 있어요' : '모집 일정이 확정되면 이곳에 안내할게요')}
          </h2>
          {s.recruit_active && <p style={{ marginTop: 6, opacity: 0.85 }}>현재 {recruiting.length}개 동아리가 신입 부원을 찾고 있어요.</p>}
        </div>
        {s.recruit_active && left != null && <div className="dday">{left === 0 ? 'D-DAY' : `D-${left}`}</div>}
        {s.recruit_active && !me && (
          <Link to="/signup" className="btn lg" style={{ background: '#fff', color: 'var(--green)' }}>
            회원가입하고 지원하기 <Icon name="arrow" size={16} />
          </Link>
        )}
      </div>

      {s.notice && (
        <div className="panel" style={{ marginTop: 16 }}>
          <div className="panel-title">총무부 안내</div>
          <p className="pre" style={{ marginTop: 10 }}>{s.notice}</p>
        </div>
      )}

      <section className="section">
        <h2 style={{ fontSize: 20, fontWeight: 800, marginBottom: 14 }}>지원 방법</h2>
        <div className="steps">
          {steps.map((st, i) => (
            <div className="step" key={st.t}>
              <span className="n">{i + 1}</span>
              <h3>{st.t}</h3>
              <p>{st.d}</p>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 style={{ fontSize: 20, fontWeight: 800, marginBottom: 14 }}>모집하는 동아리</h2>
        {recruiting.length === 0 ? (
          <Empty>아직 모집을 연 동아리가 없어요.</Empty>
        ) : (
          <div className="club-grid">
            {recruiting.map((c) => (
              <Link key={c.id} to={`/?club=${c.id}`} className="club-card">
                <div className="top">
                  <Avatar name={c.name} />
                  <div className="grow">
                    <h3>{c.name}</h3>
                    <p className="small muted">부원 {c.member_count}명{c.capacity ? ` · ${c.capacity}명 모집` : ''}</p>
                  </div>
                </div>
                <p className="desc">{c.summary || '동아리 소개를 준비하고 있어요.'}</p>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
