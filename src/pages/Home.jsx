import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useApp } from '../store.jsx';
import { posterUrl } from '../api.js';
import { Avatar, Emblem, Empty, Icon } from '../components/ui.jsx';
import ClubModal, { clubStatus } from '../components/ClubModal.jsx';
import { daysLeft, koSort, recruitPeriod } from '../lib/format.js';

function NoticeBar() {
  const { settings } = useApp();
  const [open, setOpen] = useState(false);
  const left = daysLeft(settings.today, settings.recruit_end);
  const headline = settings.recruit_active
    ? `${settings.cohort_label} 동아리 모집 중! ${recruitPeriod(settings)}${left != null ? ` (마감 D-${left === 0 ? 'DAY' : left})` : ''}`
    : settings.notice?.split('\n')[0] || `${settings.cohort_label} 동아리 모집을 준비하고 있어요. 확정된 일정은 이곳에 안내할게요.`;
  return (
    <div className="notice-bar">
      <div className="notice-bar-head" onClick={() => setOpen(!open)} role="button" aria-expanded={open}>
        <span className="label">
          <Icon name="calendar" size={16} /> 모집 안내
        </span>
        <span className="text">{headline}</span>
        <span className="row small" style={{ gap: 4, fontWeight: 650 }}>
          안내 확인 <Icon name={open ? 'minus' : 'plus'} size={15} />
        </span>
      </div>
      {open && (
        <div className="notice-bar-body stack">
          {settings.notice ? <p className="pre">{settings.notice}</p> : <p className="muted">아직 등록된 안내문이 없어요.</p>}
          <Link to="/recruit" className="btn sm soft" style={{ alignSelf: 'flex-start' }}>
            모집 안내 자세히 보기 <Icon name="arrow" size={14} />
          </Link>
        </div>
      )}
    </div>
  );
}

function ClubCard({ club, onOpen }) {
  const { settings, favorites, toggleFavorite } = useApp();
  const st = clubStatus(club, settings);
  const fav = favorites.includes(club.id);
  const poster = posterUrl(club);
  return (
    <article className="club-card" onClick={onOpen} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && onOpen()}>
      <div className="top">
        <Avatar name={club.name} />
        <div className="grow">
          <h3>{club.name}</h3>
          <div className="row" style={{ gap: 5, marginTop: 4 }}>
            {st && <span className={`badge ${st.cls}`}>{st.label}</span>}
            {poster && <span className="badge info"><Icon name="image" size={12} /> 홍보물</span>}
            {club.category && <span className="badge gray">{club.category}</span>}
          </div>
        </div>
        <button
          className={`icon-btn ${fav ? 'on' : ''}`}
          aria-label={fav ? '관심 동아리에서 빼기' : '관심 동아리에 추가'}
          onClick={(e) => {
            e.stopPropagation();
            toggleFavorite(club.id);
          }}
        >
          <Icon name="bookmark" size={18} fill={fav ? 'currentColor' : 'none'} />
        </button>
      </div>
      <p className="desc">{club.summary || club.description || '동아리 소개를 준비하고 있어요.'}</p>
      <div className="foot">
        <span className="row" style={{ gap: 5 }}>
          <Icon name="users" size={15} /> 부원 {club.member_count}명
        </span>
        <span className="more">자세히 보기 +</span>
      </div>
    </article>
  );
}

const FILTERS = [
  { key: 'all', label: '전체' },
  { key: 'poster', label: '홍보물 있음' },
  { key: 'recruiting', label: '모집 중' },
];

export default function Home({ favoritesOnly }) {
  const { settings, clubs, favorites, me } = useApp();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('all');
  const [sort, setSort] = useState('default');
  const openId = Number(params.get('club')) || null;
  const openClub = clubs.find((c) => c.id === openId);
  const setOpen = (id) => setParams(id ? { club: String(id) } : {}, { replace: !id });

  const totalMembers = clubs.reduce((s, c) => s + c.member_count, 0);

  const list = useMemo(() => {
    let r = clubs;
    if (favoritesOnly) r = r.filter((c) => favorites.includes(c.id));
    if (filter === 'poster') r = r.filter((c) => c.poster_updated_at);
    if (filter === 'recruiting') r = r.filter((c) => c.recruiting);
    const t = q.trim().toLowerCase();
    if (t) r = r.filter((c) => [c.name, c.summary, c.category, c.description].join(' ').toLowerCase().includes(t));
    r = [...r];
    if (sort === 'name') r.sort((a, b) => koSort(a.name, b.name));
    if (sort === 'recruiting') r.sort((a, b) => Number(b.recruiting) - Number(a.recruiting));
    if (sort === 'members') r.sort((a, b) => b.member_count - a.member_count);
    return r;
  }, [clubs, favorites, favoritesOnly, filter, q, sort]);

  return (
    <div className="container">
      {!favoritesOnly && (
        <>
          <section className="hero">
            <div>
              <div className="eyebrow">Gimcheon High School · Club Community</div>
              <h1>나의 관심이, 우리의 동아리로.</h1>
              <p className="lead">함께할 동아리를 찾고, 새로운 소식을 만나보세요.</p>
              <div className="hero-stats">
                <span><b>{clubs.length}</b>개 동아리</span>
                <span className="sep" />
                <span><b>{totalMembers}</b>명 등록</span>
                <span className="small muted">등록 명단 기준</span>
              </div>
            </div>
            <div className="hero-mark">
              <Emblem size={96} />
              <span className="cap">함께 만들어 가는 송설</span>
            </div>
          </section>
          <NoticeBar />
        </>
      )}

      <section className="section">
        <div className="toolbar">
          <div>
            {favoritesOnly ? (
              <>
                <h2 style={{ fontSize: 26, fontWeight: 800 }}>관심 동아리</h2>
                <p className="muted" style={{ marginTop: 4 }}>북마크한 동아리를 모아 봤어요. (이 기기에만 저장돼요)</p>
              </>
            ) : (
              <>
                <div className="eyebrow">Explore your interests</div>
                <h2 style={{ fontSize: 26, fontWeight: 800, marginTop: 6 }}>우리 학교 동아리</h2>
                <p className="muted" style={{ marginTop: 4 }}>동아리 소개와 홍보물을 한곳에서 확인하세요.</p>
              </>
            )}
          </div>
          <label className="search">
            <Icon name="search" size={17} />
            <span className="sr-only">동아리 검색</span>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="찾고 싶은 동아리를 검색하세요" />
          </label>
        </div>

        <div className="row between" style={{ marginTop: 18 }}>
          <div className="chips">
            {FILTERS.map((f) => (
              <button key={f.key} className={`chip ${filter === f.key ? 'on' : ''}`} onClick={() => setFilter(f.key)}>
                {f.key === 'all' && <Icon name="grid" size={14} />} {f.label}
              </button>
            ))}
          </div>
        </div>
        <div className="row between" style={{ marginTop: 14 }}>
          <span className="small muted"><b style={{ color: 'var(--ink)' }}>{list.length}</b>개의 동아리</span>
          <select className="select-plain" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="정렬">
            <option value="default">기본순</option>
            <option value="name">이름순</option>
            <option value="recruiting">모집 중 먼저</option>
            <option value="members">부원 많은 순</option>
          </select>
        </div>

        {list.length === 0 ? (
          <Empty>
            {favoritesOnly ? '아직 관심 동아리가 없어요. 동아리 카드의 북마크를 눌러 추가해 보세요.' : '조건에 맞는 동아리가 없어요.'}
          </Empty>
        ) : (
          <div className="club-grid">
            {list.map((c) => (
              <ClubCard key={c.id} club={c} onOpen={() => setOpen(c.id)} />
            ))}
            {!favoritesOnly && filter === 'all' && !q && (
              <Link to={me?.role === 'leader' || me?.role === 'admin' ? '/manage' : '/login'} className="club-card cta">
                <div className="top">
                  <span className="avatar" style={{ background: 'rgba(255,255,255,0.12)', color: '#fff' }}>
                    <Icon name="spark" />
                  </span>
                </div>
                <h3>동아리의 이야기를 직접 채워 주세요</h3>
                <p className="desc">동아리 부장은 소개, 홍보물, 부원 명단과 지원자를 한곳에서 관리할 수 있어요.</p>
                <div className="foot" style={{ borderColor: 'rgba(255,255,255,0.15)', color: '#cfe3d5' }}>
                  <span>동아리 관리실</span>
                  <Icon name="arrow" size={16} />
                </div>
              </Link>
            )}
          </div>
        )}
      </section>

      {openClub && <ClubModal club={openClub} onClose={() => setOpen(null)} />}
    </div>
  );
}
