import { useMemo, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useApp } from '../store.jsx';
import { Icon } from '../components/ui.jsx';
import { daysLeft, koSort, recruitShort } from '../lib/format.js';

export function RecruitTag({ club, settings }) {
  if (!club.recruiting) return null;
  return settings?.recruit_active ? <span className="tag open">모집 중</span> : <span className="tag line">모집 예정</span>;
}

function RecruitSlip() {
  const { settings: s, clubs } = useApp();
  const left = daysLeft(s.today, s.recruit_end);
  const open = clubs.filter((c) => c.recruiting).length;
  if (s.recruit_active) {
    return (
      <aside className="slip open">
        <div className="label">{s.cohort_label} 모집 중</div>
        <div className="when">{recruitShort(s) || '지금 지원할 수 있어요'}</div>
        <div className="left">
          {left != null && (left === 0 ? '오늘 마감이에요. ' : `마감까지 ${left}일 남았어요. `)}
          동아리 {open}곳이 신입 부원을 찾고 있어요.
        </div>
        <div className="actions">
          <Link to="/recruit" className="btn sm primary">지원 방법</Link>
        </div>
      </aside>
    );
  }
  const first = s.notice?.split('\n').find((l) => l.trim());
  return (
    <aside className="slip closed">
      <div className="label">{s.cohort_label} 모집</div>
      <div className="when">{recruitShort(s) || '일정을 준비하고 있어요'}</div>
      <div className="left">{first || '모집 일정이 정해지면 이곳과 모집 안내 페이지에 알려 드릴게요.'}</div>
      <div className="actions"><Link to="/recruit" className="btn sm">모집 안내</Link></div>
    </aside>
  );
}

function Row({ club }) {
  const { settings, favorites, toggleFavorite } = useApp();
  const navigate = useNavigate();
  const fav = favorites.includes(club.id);
  const go = () => navigate(`/club/${club.id}`);
  return (
    <li>
      <div className="dir-row" onClick={go} role="link" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && go()}>
        <div className="dir-name">
          {club.name}
          {club.category && <span className="dir-cat">{club.category}</span>}
        </div>
        <p className={`dir-summary ${club.summary ? '' : 'is-empty'}`}>{club.summary || '소개를 준비하고 있어요'}</p>
        <div className="dir-meta">
          <div className="dir-members"><b>{club.member_count}</b>명</div>
          <div className="dir-status">
            <RecruitTag club={club} settings={settings} />
            {!club.recruiting && club.poster_updated_at && <span className="tag line">홍보물</span>}
          </div>
        </div>
        <button
          className={`icon-btn dir-fav ${fav ? 'on' : ''}`}
          aria-label={fav ? `${club.name} 관심 동아리에서 빼기` : `${club.name} 관심 동아리에 담기`}
          aria-pressed={fav}
          onClick={(e) => { e.stopPropagation(); toggleFavorite(club.id); }}
        >
          <Icon name="bookmark" size={18} fill={fav ? 'currentColor' : 'none'} />
        </button>
      </div>
    </li>
  );
}

export default function Home({ favoritesOnly }) {
  const { clubs, favorites } = useApp();
  const [params] = useSearchParams();
  const [q, setQ] = useState('');
  const [tab, setTab] = useState('all');
  const total = clubs.reduce((s, c) => s + c.member_count, 0);

  const counts = {
    all: clubs.length,
    recruiting: clubs.filter((c) => c.recruiting).length,
    poster: clubs.filter((c) => c.poster_updated_at).length,
  };

  const list = useMemo(() => {
    let r = favoritesOnly ? clubs.filter((c) => favorites.includes(c.id)) : clubs;
    if (tab === 'recruiting') r = r.filter((c) => c.recruiting);
    if (tab === 'poster') r = r.filter((c) => c.poster_updated_at);
    const t = q.trim().toLowerCase();
    if (t) r = r.filter((c) => [c.name, c.summary, c.category, c.description, c.activities].join(' ').toLowerCase().includes(t));
    if (tab === 'name') r = [...r].sort((a, b) => koSort(a.name, b.name));
    return r;
  }, [clubs, favorites, favoritesOnly, tab, q]);

  // 예전 주소(/?club=3)로 들어오면 동아리 페이지로
  if (params.get('club')) return <Navigate to={`/club/${params.get('club')}`} replace />;

  return (
    <div className="wrap">
      {favoritesOnly ? (
        <div className="page-title">
          <h1>관심 동아리</h1>
          <p>목록에서 책갈피를 누른 동아리예요. 이 기기에만 저장돼요.</p>
        </div>
      ) : (
        <div className="intro">
          <div>
            <h1>
              {clubs.length ? <>{clubs.length}개의 동아리,<br />{total}명의 송설인.</> : <>김천고등학교<br />동아리 안내</>}
            </h1>
            <p className="lead">동아리마다 무엇을 하는지 읽어 보고, 함께하고 싶은 곳에 지원하세요. 부원 수는 총무부가 관리하는 명단 기준이에요.</p>
          </div>
          <RecruitSlip />
        </div>
      )}

      <div className="board-head">
        <div className="tabs" role="tablist" aria-label="동아리 보기">
          {[
            ['all', '전체', counts.all],
            ['recruiting', '모집하는 곳', counts.recruiting],
            ['poster', '홍보물 있음', counts.poster],
            ['name', '가나다순'],
          ].map(([k, label, n]) => (
            <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>
              {label}{n != null && <span className="n">{n}</span>}
            </button>
          ))}
        </div>
        <label className="search">
          <Icon name="search" size={16} />
          <span className="sr-only">동아리 검색</span>
          <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="이름이나 활동으로 찾기" />
        </label>
      </div>

      {list.length === 0 ? (
        <p className="empty">
          {!clubs.length
            ? '아직 등록된 동아리가 없어요. 총무부가 명단을 올리면 여기에 보여요.'
            : favoritesOnly && !favorites.length
              ? <>아직 담은 동아리가 없어요. <Link to="/" className="link">동아리 목록</Link>에서 책갈피를 눌러 보세요.</>
              : q ? '찾는 동아리가 없어요. 다른 낱말로 검색해 보세요.' : '해당하는 동아리가 없어요.'}
        </p>
      ) : (
        <ul className="directory">
          {list.map((c) => <Row key={c.id} club={c} />)}
        </ul>
      )}
    </div>
  );
}
