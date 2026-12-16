import { useMemo, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useApp } from '../store.jsx';
import { Emblem, Icon, Thumb } from '../components/ui.jsx';
import { daysLeft, fmtDate, koSort, recruitShort, STATUS_LABEL } from '../lib/format.js';

export function RecruitTag({ club, settings }) {
  if (!club.recruiting) return null;
  return settings?.recruit_active ? <span className="tag green">모집 중</span> : <span className="tag outline">모집 예정</span>;
}

export function RecruitBar() {
  const { settings: s, clubs } = useApp();
  const left = daysLeft(s.today, s.recruit_end);
  const open = clubs.filter((c) => c.recruiting).length;
  if (s.recruit_active) {
    return (
      <div className="recruit-bar">
        <b>{s.cohort_label} 동아리 모집 중</b>
        {recruitShort(s) && <span className="when">{recruitShort(s)}</span>}
        {left != null && <span className="dday">{left === 0 ? '오늘 마감' : `D-${left}`}</span>}
        <span className="when">모집 동아리 {open}개</span>
        <Link to="/recruit" className="btn sm">모집 안내</Link>
      </div>
    );
  }
  return (
    <div className="recruit-bar off">
      <b>{s.cohort_label} 동아리 모집</b>
      <span className="when">{recruitShort(s) ? `${recruitShort(s)} 예정` : '일정 미정'}</span>
      <Link to="/recruit" className="btn sm">모집 안내</Link>
    </div>
  );
}

// 보라색 머리 띠 + 교표
export function Banner({ title, lead, children, slim }) {
  return (
    <section className={`banner ${slim ? 'slim' : ''}`}>
      <div className="wrap">
        <Emblem className="mark" />
        <div>
          <h1>{title}</h1>
          {lead && <p className="lead">{lead}</p>}
          {children}
        </div>
        <Emblem className="water" />
      </div>
    </section>
  );
}

function Row({ club }) {
  const { settings, favorites, toggleFavorite } = useApp();
  const navigate = useNavigate();
  const fav = favorites.includes(club.id);
  const go = () => navigate(`/club/${club.id}`);
  return (
    <li>
      <div className="club-row" onClick={go} role="link" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && go()}>
        <Thumb club={club} />
        <div style={{ minWidth: 0 }}>
          <div className="line">
            <span className="club-name">{club.name}</span>
            {club.category && <span className="tag">{club.category}</span>}
            <RecruitTag club={club} settings={settings} />
          </div>
          <p className={`desc ${club.summary ? '' : 'none'}`}>{club.summary || '소개 준비 중'}</p>
        </div>
        <div className="side">
          <span className="count">부원 {club.member_count}명</span>
          <button className={`icon-btn ${fav ? 'on' : ''}`} aria-pressed={fav}
            aria-label={fav ? `${club.name} 관심 동아리 해제` : `${club.name} 관심 동아리 추가`}
            onClick={(e) => { e.stopPropagation(); toggleFavorite(club.id); }}>
            <Icon name="bookmark" size={18} fill={fav ? 'currentColor' : 'none'} />
          </button>
        </div>
      </div>
    </li>
  );
}

function NoticeBox() {
  const { notices } = useApp();
  return (
    <div className="panel">
      <div className="panel-head"><h3>공지사항</h3><Link to="/notices" className="small muted">전체 보기</Link></div>
      {notices?.length ? (
        <ul className="mini-list">
          {notices.map((n) => (
            <li key={n.id}>
              <Link to={`/notices/${n.id}`}>
                {n.pinned && <span className="tag solid">공지</span>}
                <span className="t">{n.title}</span>
                <span className="d">{fmtDate(n.created_at)}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : <p className="empty" style={{ padding: '22px 18px' }}>등록된 공지가 없습니다.</p>}
    </div>
  );
}

function MyBox() {
  const { me, settings, myApps } = useApp();
  if (!me) {
    return (
      <div className="panel">
        <div className="panel-body stack">
          <p className="small sub">동아리에 지원하려면 학번으로 회원가입 후 로그인하세요.</p>
          <div className="row">
            <Link to="/login" className="btn grow">로그인</Link>
            <Link to="/signup" className="btn primary grow">회원가입</Link>
          </div>
        </div>
      </div>
    );
  }
  const shortcut = me.role !== 'student' && (
    <div className="panel">
      <div className="panel-body stack">
        <p className="small sub">{me.role === 'admin' ? '총무부' : `${me.club_name || ''} 부장`} 권한이 있는 계정입니다.</p>
        <Link to={me.role === 'admin' ? '/admin' : '/manage'} className="btn primary">{me.role === 'admin' ? '총무부 관리' : '동아리 관리'}</Link>
      </div>
    </div>
  );
  if (!me.student_no) return shortcut;
  const apps = myApps?.applications || [];
  return (
    <>
    {shortcut}
    <div className="panel">
      <div className="panel-head"><h3>내 지원</h3><span className="small muted">{apps.length} / {settings.max_applications}</span></div>
      {apps.length ? (
        <ul className="mini-list">
          {apps.map((a) => (
            <li key={a.id}><Link to="/me"><span className="t">{a.club_name}</span><span className={`tag status-${a.status}`}>{STATUS_LABEL[a.status]}</span></Link></li>
          ))}
        </ul>
      ) : <p className="empty" style={{ padding: '22px 18px' }}>지원한 동아리가 없습니다.</p>}
    </div>
    </>
  );
}

const SORTS = { default: '기본순', name: '이름순', members: '부원 많은 순' };

export default function Home({ favoritesOnly }) {
  const { clubs, favorites } = useApp();
  const [params] = useSearchParams();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [onlyOpen, setOnlyOpen] = useState(false);
  const [onlyPoster, setOnlyPoster] = useState(false);
  const [sort, setSort] = useState('default');
  const total = clubs.reduce((s, c) => s + c.member_count, 0);
  const openCount = clubs.filter((c) => c.recruiting).length;

  const base = useMemo(() => (favoritesOnly ? clubs.filter((c) => favorites.includes(c.id)) : clubs), [clubs, favorites, favoritesOnly]);
  const cats = useMemo(() => {
    const m = new Map();
    base.forEach((c) => c.category && m.set(c.category, (m.get(c.category) || 0) + 1));
    return [...m.entries()].sort((a, b) => koSort(a[0], b[0]));
  }, [base]);

  const list = useMemo(() => {
    let r = base;
    if (cat) r = r.filter((c) => c.category === cat);
    if (onlyOpen) r = r.filter((c) => c.recruiting);
    if (onlyPoster) r = r.filter((c) => c.poster_updated_at);
    const t = q.trim().toLowerCase();
    if (t) r = r.filter((c) => [c.name, c.summary, c.category, c.description, c.activities].join(' ').toLowerCase().includes(t));
    if (sort === 'name') r = [...r].sort((a, b) => koSort(a.name, b.name));
    if (sort === 'members') r = [...r].sort((a, b) => b.member_count - a.member_count);
    return r;
  }, [base, cat, onlyOpen, onlyPoster, q, sort]);

  // 예전 주소(/?club=3) 호환
  if (params.get('club')) return <Navigate to={`/club/${params.get('club')}`} replace />;

  return (
    <>
      {favoritesOnly ? (
        <Banner slim title="관심 동아리" lead="동아리 목록에서 책갈피를 누른 동아리입니다. 이 기기에만 저장됩니다." />
      ) : (
        <Banner title="김천고등학교 동아리">
          <div className="stats">
            <span>동아리<b>{clubs.length}개</b></span>
            <span>등록 학생<b>{total}명</b></span>
            <span>모집 중<b>{openCount}개</b></span>
          </div>
        </Banner>
      )}
      <div className="wrap" style={{ marginTop: 20 }}>
        {!favoritesOnly && <RecruitBar />}
        <div className="layout">
          <div className="panel">
            <div className="filters">
              <label className="search">
                <Icon name="search" size={16} />
                <span className="sr-only">동아리 검색</span>
                <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="동아리 이름, 활동 내용 검색" />
              </label>
              {cats.length > 0 && (
                <div className="chips" role="group" aria-label="분야">
                  <button className={`chip ${cat === '' ? 'on' : ''}`} onClick={() => setCat('')}>전체<span className="n">{base.length}</span></button>
                  {cats.map(([c, n]) => (
                    <button key={c} className={`chip ${cat === c ? 'on' : ''}`} onClick={() => setCat(cat === c ? '' : c)}>{c}<span className="n">{n}</span></button>
                  ))}
                </div>
              )}
            </div>
            <div className="list-meta">
              <div className="row" style={{ gap: 14 }}>
                <span>{list.length}개</span>
                <label className="check"><input type="checkbox" checked={onlyOpen} onChange={(e) => setOnlyOpen(e.target.checked)} />모집 중만</label>
                <label className="check"><input type="checkbox" checked={onlyPoster} onChange={(e) => setOnlyPoster(e.target.checked)} />홍보물 있음</label>
              </div>
              <select className="select sm" style={{ width: 'auto' }} value={sort} onChange={(e) => setSort(e.target.value)} aria-label="정렬">
                {Object.entries(SORTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
            {list.length === 0 ? (
              <div className="empty">
                <Emblem />
                {!clubs.length ? '등록된 동아리가 없습니다.'
                  : favoritesOnly && !favorites.length ? <>관심 동아리가 없습니다. <Link to="/" className="link">동아리 목록</Link>에서 책갈피를 눌러 추가하세요.</>
                    : '조건에 맞는 동아리가 없습니다.'}
              </div>
            ) : (
              <ul className="club-list">{list.map((c) => <Row key={c.id} club={c} />)}</ul>
            )}
          </div>
          <aside>
            <MyBox />
            <NoticeBox />
          </aside>
        </div>
      </div>
    </>
  );
}
