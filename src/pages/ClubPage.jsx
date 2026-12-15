import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { rpc, posterUrl } from '../api.js';
import { useAction, useApp } from '../store.jsx';
import { Field, Icon, StatusTag } from '../components/ui.jsx';
import { RecruitTag } from './Home.jsx';
import { canManage, daysLeft, recruitShort } from '../lib/format.js';

function ApplyForm({ club, onDone, onCancel }) {
  const { settings, myApps } = useApp();
  const [busy, run] = useAction();
  const [motivation, setMotivation] = useState('');
  const [answer, setAnswer] = useState('');
  const used = myApps?.applications?.length || 0;
  const full = used >= settings.max_applications;

  const submit = async (e) => {
    e.preventDefault();
    if (await run(() => rpc('apps.apply', { club_id: club.id, motivation, answer }), `${club.name}에 지원서를 냈어요.`)) onDone();
  };

  return (
    <form className="stack" onSubmit={submit} style={{ gap: 14 }}>
      <p className="small muted">
        한 사람당 {settings.max_applications}곳까지 지원할 수 있고, 지금 {used}곳에 지원했어요. 마감 전까지는 내 계정에서 고치거나 취소할 수 있어요.
      </p>
      <Field label="지원 동기" hint={`${motivation.length} / 1000자, 10자 이상`}>
        <textarea className="textarea" value={motivation} maxLength={1000} required onChange={(e) => setMotivation(e.target.value)}
          placeholder="관심을 갖게 된 계기, 동아리에서 해 보고 싶은 활동" />
      </Field>
      {club.apply_question && (
        <Field label={club.apply_question}>
          <textarea className="textarea" style={{ minHeight: 90 }} value={answer} maxLength={1000} required onChange={(e) => setAnswer(e.target.value)} />
        </Field>
      )}
      <div className="row">
        <button className="btn primary grow" disabled={busy || full}>{full ? '지원 가능한 수를 다 썼어요' : '지원서 내기'}</button>
        <button type="button" className="btn" onClick={onCancel}>취소</button>
      </div>
    </form>
  );
}

function ApplyBox({ club }) {
  const { me, settings, myApps } = useApp();
  const mine = myApps?.applications?.find((a) => a.club_id === club.id);
  const isMember = myApps?.memberships?.some((m) => m.club_id === club.id);
  const left = daysLeft(settings.today, settings.recruit_end);

  if (!club.recruiting) return <p className="note">지금은 신입 부원을 모집하지 않아요.</p>;
  if (!settings.recruit_active) {
    return <p className="note">{settings.cohort_label} 모집 기간에 지원할 수 있어요. {recruitShort(settings) && `(${recruitShort(settings)})`} <Link to="/recruit" className="link">모집 안내</Link></p>;
  }
  const deadline = left != null && <p className="small muted">{left === 0 ? '오늘 마감' : `마감까지 ${left}일`}</p>;
  if (!me) {
    return (
      <div className="stack">
        {deadline}
        <Link to={`/login?next=/club/${club.id}`} className="btn primary lg block">로그인하고 지원하기</Link>
        <p className="small muted">처음이라면 <Link to={`/signup?next=/club/${club.id}`} className="link">학번으로 가입</Link>부터 해 주세요.</p>
      </div>
    );
  }
  if (me.role !== 'student') return <p className="note">지원은 학생 계정으로 할 수 있어요.</p>;
  if (isMember) return <p className="note">이미 이 동아리 부원이에요.</p>;
  if (mine) {
    return (
      <div className="panel tinted stack">
        <div className="row between"><b style={{ color: 'var(--ink)' }}>지원서를 냈어요</b><StatusTag status={mine.status} /></div>
        <Link to="/me" className="link small">내 계정에서 보기</Link>
      </div>
    );
  }
  return null;
}

export default function ClubPage() {
  const { id } = useParams();
  const { clubs, settings, me, favorites, toggleFavorite, myApps, reloadMyApps } = useApp();
  const [zoom, setZoom] = useState(false);
  const [writing, setWriting] = useState(false);
  const club = clubs.find((c) => c.id === Number(id));

  if (!club) {
    return (
      <div className="wrap narrow">
        <div className="page-title"><h1>동아리를 찾을 수 없어요</h1><p>주소가 바뀌었거나 삭제된 동아리예요.</p></div>
        <Link to="/" className="btn">동아리 목록으로</Link>
      </div>
    );
  }
  const poster = posterUrl(club);
  const fav = favorites.includes(club.id);
  const canWrite = settings.recruit_active && club.recruiting && me?.role === 'student'
    && !myApps?.applications?.some((a) => a.club_id === club.id) && !myApps?.memberships?.some((m) => m.club_id === club.id);

  return (
    <div className="wrap">
      <Link to="/" className="crumb"><Icon name="back" size={16} /> 동아리 목록</Link>
      <div className="club-page">
        <article>
          <div className="row" style={{ marginBottom: 12 }}>
            <RecruitTag club={club} settings={settings} />
            {club.category && <span className="tag line">{club.category}</span>}
          </div>
          <h1>{club.name}</h1>
          <p className="lead">{club.summary || '동아리 소개를 준비하고 있어요.'}</p>

          {writing && canWrite && (
            <section>
              <h2>지원서</h2>
              <ApplyForm club={club} onCancel={() => setWriting(false)} onDone={() => { setWriting(false); reloadMyApps(); }} />
            </section>
          )}
          {poster && (
            <section>
              <h2>홍보물</h2>
              <button className="poster" onClick={() => setZoom(true)} aria-label="홍보물 크게 보기">
                <img src={poster} alt={`${club.name} 홍보물`} />
              </button>
            </section>
          )}
          {club.description && (
            <section><h2>어떤 동아리인가요</h2><p className="pre">{club.description}</p></section>
          )}
          {club.activities && (
            <section><h2>주요 활동</h2><p className="pre">{club.activities}</p></section>
          )}
          {!club.description && !club.activities && !poster && (
            <section><p className="muted">아직 자세한 소개가 없어요. 부장이 소개를 채우면 여기에 보여요.</p></section>
          )}
        </article>

        <aside className="aside">
          <dl className="facts">
            <div><dt>부원</dt><dd>{club.member_count}명</dd></div>
            {club.capacity && <div><dt>모집 인원</dt><dd>{club.capacity}명</dd></div>}
            <div><dt>신입 모집</dt><dd>{club.recruiting ? (settings.recruit_active ? '모집 중' : '모집 예정') : '안 함'}</dd></div>
          </dl>
          {writing && canWrite ? <p className="small muted">지원서를 작성하고 있어요.</p> : (
            <ApplyBoxWrapper club={club} onWrite={() => setWriting(true)} />
          )}
          <button className="btn" onClick={() => toggleFavorite(club.id)} aria-pressed={fav}>
            <Icon name="bookmark" size={16} fill={fav ? 'currentColor' : 'none'} /> {fav ? '관심 동아리에 담겨 있어요' : '관심 동아리에 담기'}
          </button>
          {canManage(me, club.id) && <Link to={me.role === 'admin' ? `/manage/${club.id}` : '/manage'} className="link small">이 동아리 관리하기</Link>}
        </aside>
      </div>
      {zoom && <div className="lightbox" onClick={() => setZoom(false)}><img src={poster} alt="" /></div>}
    </div>
  );
}

// '지원서 쓰기'를 누르면 본문 쪽에 양식을 펼침
function ApplyBoxWrapper({ club, onWrite }) {
  const { me, settings, myApps } = useApp();
  const ready = settings.recruit_active && club.recruiting && me?.role === 'student'
    && !myApps?.applications?.some((a) => a.club_id === club.id) && !myApps?.memberships?.some((m) => m.club_id === club.id);
  if (ready && (myApps?.applications?.length || 0) >= settings.max_applications) {
    return <p className="note">한 사람당 {settings.max_applications}곳까지 지원할 수 있는데 이미 다 썼어요. <Link to="/me" className="link">내 계정</Link>에서 다른 지원을 취소하면 지원할 수 있어요.</p>;
  }
  if (ready) {
    const left = daysLeft(settings.today, settings.recruit_end);
    return (
      <div className="stack">
        {left != null && <p className="small muted">{left === 0 ? '오늘 마감이에요' : `마감까지 ${left}일 남았어요`}</p>}
        <button className="btn primary lg block" onClick={onWrite}>지원서 쓰기</button>
      </div>
    );
  }
  return <ApplyBox club={club} />;
}
