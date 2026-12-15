import { useState } from 'react';
import { Link } from 'react-router-dom';
import { rpc, posterUrl } from '../api.js';
import { useAction, useApp } from '../store.jsx';
import { Avatar, Field, Icon, Modal, StatusBadge } from './ui.jsx';

export function clubStatus(club, settings) {
  if (club.recruiting && settings?.recruit_active) return { label: '모집 중', cls: 'solid' };
  if (club.recruiting) return { label: '모집 예정', cls: '' };
  if (!club.summary && !club.description) return { label: '준비 중', cls: 'gray' };
  return null;
}

function ApplyForm({ club, onDone }) {
  const { settings, myApps } = useApp();
  const [busy, run] = useAction();
  const [motivation, setMotivation] = useState('');
  const [answer, setAnswer] = useState('');
  const used = myApps?.applications?.length || 0;

  const submit = async (e) => {
    e.preventDefault();
    const ok = await run(() => rpc('apps.apply', { club_id: club.id, motivation, answer }), `${club.name}에 지원했어요!`);
    if (ok) onDone();
  };

  return (
    <form className="stack" onSubmit={submit}>
      <div className="alert info small">
        최대 {settings.max_applications}곳까지 지원할 수 있어요. (현재 {used}곳 지원) 모집 기간 안에는 내 지원 현황에서 수정·취소할 수 있어요.
      </div>
      <Field label="지원 동기" hint={`${motivation.length}/1000자 · 10자 이상`}>
        <textarea className="textarea" value={motivation} maxLength={1000} required onChange={(e) => setMotivation(e.target.value)}
          placeholder="이 동아리에서 하고 싶은 활동, 관심을 갖게 된 계기 등을 자유롭게 적어 주세요." />
      </Field>
      {club.apply_question && (
        <Field label={`동아리 질문: ${club.apply_question}`}>
          <textarea className="textarea" style={{ minHeight: 80 }} value={answer} maxLength={1000} required onChange={(e) => setAnswer(e.target.value)} />
        </Field>
      )}
      <button className="btn primary lg block" disabled={busy || used >= settings.max_applications}>
        {used >= settings.max_applications ? '지원 가능 개수를 모두 사용했어요' : '지원서 제출'}
      </button>
    </form>
  );
}

function ApplySection({ club }) {
  const { me, settings, myApps, reloadMyApps } = useApp();
  const [open, setOpen] = useState(false);
  const mine = myApps?.applications?.find((a) => a.club_id === club.id);
  const isMember = myApps?.memberships?.some((m) => m.club_id === club.id);

  if (!club.recruiting) return <div className="alert small">이 동아리는 지금 신입 부원을 모집하지 않아요.</div>;
  if (!settings.recruit_active) {
    return <div className="alert small">곧 모집을 시작해요. 모집 일정은 <Link to="/recruit" style={{ textDecoration: 'underline' }}>{settings.cohort_label} 모집 안내</Link>에서 확인하세요.</div>;
  }
  if (!me) {
    return (
      <Link to={`/login?next=/&club=${club.id}`} className="btn primary lg block">
        로그인하고 지원하기 <Icon name="arrow" size={16} />
      </Link>
    );
  }
  if (me.role !== 'student') return <div className="alert small">지원은 학생 계정으로만 할 수 있어요.</div>;
  if (isMember) return <div className="alert small">이미 이 동아리의 부원이에요.</div>;
  if (mine) {
    return (
      <div className="row between alert">
        <span className="row">이 동아리에 지원했어요 <StatusBadge status={mine.status} /></span>
        <Link to="/me" className="btn sm">내 지원 현황</Link>
      </div>
    );
  }
  if (!open) {
    return (
      <button className="btn primary lg block" onClick={() => setOpen(true)}>
        {club.name} 지원하기 <Icon name="arrow" size={16} />
      </button>
    );
  }
  return <ApplyForm club={club} onDone={() => { setOpen(false); reloadMyApps(); }} />;
}

export default function ClubModal({ club, onClose }) {
  const { settings, favorites, toggleFavorite } = useApp();
  const [zoom, setZoom] = useState(false);
  if (!club) return null;
  const st = clubStatus(club, settings);
  const poster = posterUrl(club);
  const fav = favorites.includes(club.id);

  return (
    <Modal
      open
      onClose={onClose}
      size="wide"
      icon={<Avatar name={club.name} large />}
      title={club.name}
      subtitle={
        <span className="row" style={{ gap: 6 }}>
          {st && <span className={`badge ${st.cls}`}>{st.label}</span>}
          {club.category && <span className="badge gray">{club.category}</span>}
          <span>부원 {club.member_count}명{club.capacity ? ` · 모집 ${club.capacity}명` : ''}</span>
        </span>
      }
    >
      <div className="stack" style={{ gap: 18 }}>
        <div className="row between">
          <p style={{ fontSize: 16, fontWeight: 600 }}>{club.summary || '동아리 소개를 준비하고 있어요.'}</p>
          <button className={`btn sm ${fav ? 'soft' : ''}`} onClick={() => toggleFavorite(club.id)}>
            <Icon name="bookmark" size={15} fill={fav ? 'currentColor' : 'none'} /> {fav ? '관심 동아리' : '관심 추가'}
          </button>
        </div>
        {poster && (
          <button onClick={() => setZoom(true)} style={{ border: 'none', padding: 0, background: 'none', cursor: 'zoom-in' }}>
            <img src={poster} alt={`${club.name} 홍보물`} style={{ borderRadius: 12, maxHeight: 420, margin: '0 auto', objectFit: 'contain' }} />
          </button>
        )}
        {club.description && (
          <div>
            <div className="bc-sub">동아리 소개</div>
            <p className="pre" style={{ marginTop: 6 }}>{club.description}</p>
          </div>
        )}
        {club.activities && (
          <div>
            <div className="bc-sub">주요 활동</div>
            <p className="pre" style={{ marginTop: 6 }}>{club.activities}</p>
          </div>
        )}
        <ApplySection club={club} />
      </div>
      {zoom && (
        <div className="modal-backdrop" onClick={() => setZoom(false)} style={{ cursor: 'zoom-out' }}>
          <img src={poster} alt="" style={{ maxHeight: '92vh', borderRadius: 8 }} />
        </div>
      )}
    </Modal>
  );
}
