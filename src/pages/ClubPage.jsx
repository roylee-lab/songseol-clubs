import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { rpc, posterUrl } from '../api.js';
import { useAction, useApp } from '../store.jsx';
import { Emblem, Field, Icon, StatusTag, Thumb } from '../components/ui.jsx';
import { RecruitTag } from './Home.jsx';
import { canManage, daysLeft, recruitShort } from '../lib/format.js';

function ApplyForm({ club, onDone, onCancel }) {
  const { settings, myApps } = useApp();
  const [busy, run] = useAction();
  const [motivation, setMotivation] = useState('');
  const [answer, setAnswer] = useState('');
  const used = myApps?.applications?.length || 0;

  const submit = async (e) => {
    e.preventDefault();
    if (await run(() => rpc('apps.apply', { club_id: club.id, motivation, answer }), `${club.name} 지원서를 제출했습니다.`)) onDone();
  };

  return (
    <form className="stack" onSubmit={submit} style={{ gap: 14 }}>
      <p className="small muted">1인당 최대 {settings.max_applications}개 동아리 지원 가능 (현재 {used}개 지원). 마감 전까지 내 정보에서 수정·취소할 수 있습니다.</p>
      <Field label="지원 동기" hint={`${motivation.length}/1000자, 10자 이상`}>
        <textarea className="textarea" value={motivation} maxLength={1000} required onChange={(e) => setMotivation(e.target.value)} />
      </Field>
      {club.apply_question && (
        <Field label={club.apply_question}>
          <textarea className="textarea" style={{ minHeight: 90 }} value={answer} maxLength={1000} required onChange={(e) => setAnswer(e.target.value)} />
        </Field>
      )}
      <div className="row">
        <button className="btn primary lg grow" disabled={busy}>제출</button>
        <button type="button" className="btn lg" onClick={onCancel}>취소</button>
      </div>
    </form>
  );
}

// 오른쪽 '지원' 상자
function ApplyBox({ club, onWrite }) {
  const { me, settings, myApps } = useApp();
  const mine = myApps?.applications?.find((a) => a.club_id === club.id);
  const isMember = myApps?.memberships?.some((m) => m.club_id === club.id);
  const used = myApps?.applications?.length || 0;

  if (!club.recruiting) return <p className="note">현재 신입 부원을 모집하지 않습니다.</p>;
  if (!settings.recruit_active) {
    return <p className="note">{settings.cohort_label} 모집 기간{recruitShort(settings) ? `(${recruitShort(settings)})` : ''}에 지원할 수 있습니다.</p>;
  }
  if (!me) {
    return (
      <div className="stack">
        <Link to={`/login?next=/club/${club.id}`} className="btn primary lg block">로그인 후 지원</Link>
        <Link to={`/signup?next=/club/${club.id}`} className="btn block">회원가입</Link>
      </div>
    );
  }
  if (!me.student_no) return <p className="note">학번이 등록된 계정만 지원할 수 있습니다.</p>;
  if (me.role === 'leader' && me.club_id === club.id) return <p className="note">담당 동아리에는 지원할 수 없습니다.</p>;
  if (isMember) return <p className="note">이미 이 동아리 부원입니다.</p>;
  if (mine) {
    return (
      <div className="note ok stack" style={{ gap: 6 }}>
        <div className="row between"><b>지원 완료</b><StatusTag status={mine.status} /></div>
        <Link to="/me" className="link small">지원서 확인·수정</Link>
      </div>
    );
  }
  if (used >= settings.max_applications) {
    return <p className="note">지원 가능한 수({settings.max_applications}개)를 모두 사용했습니다. <Link to="/me" className="link">내 정보</Link>에서 다른 지원을 취소하면 지원할 수 있습니다.</p>;
  }
  return <button className="btn primary lg block" onClick={onWrite}>지원서 작성</button>;
}

export default function ClubPage() {
  const { id } = useParams();
  const { clubs, settings, me, favorites, toggleFavorite, reloadMyApps } = useApp();
  const [zoom, setZoom] = useState(false);
  const [writing, setWriting] = useState(false);
  const club = clubs.find((c) => c.id === Number(id));

  if (!club) {
    return (
      <div className="wrap narrow">
        <div className="panel" style={{ marginTop: 30 }}>
          <div className="empty"><Emblem />동아리를 찾을 수 없습니다.<div style={{ marginTop: 14 }}><Link to="/" className="btn">동아리 목록</Link></div></div>
        </div>
      </div>
    );
  }
  const poster = posterUrl(club);
  const fav = favorites.includes(club.id);
  const left = daysLeft(settings.today, settings.recruit_end);

  return (
    <div className="wrap">
      <nav className="crumbs" aria-label="위치"><Link to="/">동아리 목록</Link><Icon name="chevron" size={12} /><span>{club.name}</span></nav>
      <div className="layout" style={{ marginTop: 12 }}>
        <article className="panel">
          <div className="panel-body">
            <div className="club-head">
              <Thumb club={club} />
              <div className="grow">
                <div className="row" style={{ marginBottom: 4 }}>
                  {club.category && <span className="tag">{club.category}</span>}
                  <RecruitTag club={club} settings={settings} />
                </div>
                <h1>{club.name}</h1>
                <p className="summary">{club.summary || '소개 준비 중'}</p>
              </div>
            </div>
          </div>
          <div className="panel-body" style={{ borderTop: '1px solid var(--border-weak)' }}>
            {writing ? (
              <div className="sect">
                <h2>{club.name} 지원서</h2>
                <ApplyForm club={club} onCancel={() => setWriting(false)} onDone={() => { setWriting(false); reloadMyApps(); }} />
              </div>
            ) : (
              <>
                {club.description && <div className="sect"><h2>동아리 소개</h2><p className="pre">{club.description}</p></div>}
                {club.activities && <div className="sect"><h2>주요 활동</h2><p className="pre">{club.activities}</p></div>}
                {poster && (
                  <div className="sect">
                    <h2>홍보물</h2>
                    <button className="poster" onClick={() => setZoom(true)} aria-label="홍보물 크게 보기"><img src={poster} alt={`${club.name} 홍보물`} /></button>
                  </div>
                )}
                {!club.description && !club.activities && !poster && <p className="muted" style={{ padding: '10px 0' }}>등록된 소개가 없습니다.</p>}
              </>
            )}
          </div>
        </article>

        <aside>
          <div className="panel">
            <div className="panel-head"><h3>모집 정보</h3></div>
            <div className="panel-body stack" style={{ gap: 14 }}>
              <dl className="info">
                <div><dt>부원</dt><dd>{club.member_count}명</dd></div>
                {club.capacity && <div><dt>모집 인원</dt><dd>{club.capacity}명</dd></div>}
                <div><dt>모집 여부</dt><dd>{club.recruiting ? (settings.recruit_active ? '모집 중' : '모집 예정') : '모집 안 함'}</dd></div>
                {club.recruiting && recruitShort(settings) && <div><dt>모집 기간</dt><dd>{recruitShort(settings)}</dd></div>}
                {club.recruiting && settings.recruit_active && left != null && <div><dt>마감</dt><dd>{left === 0 ? '오늘' : `${left}일 남음`}</dd></div>}
              </dl>
              {!writing && <ApplyBox club={club} onWrite={() => { setWriting(true); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />}
              <button className="btn block" onClick={() => toggleFavorite(club.id)} aria-pressed={fav}>
                <Icon name="bookmark" size={16} fill={fav ? 'currentColor' : 'none'} /> {fav ? '관심 동아리 해제' : '관심 동아리 추가'}
              </button>
              {canManage(me, club.id) && <Link to={me.role === 'admin' ? `/manage/${club.id}` : '/manage'} className="btn weak block">동아리 관리</Link>}
            </div>
          </div>
        </aside>
      </div>
      {zoom && <div className="lightbox" onClick={() => setZoom(false)}><img src={poster} alt="" /></div>}
    </div>
  );
}
