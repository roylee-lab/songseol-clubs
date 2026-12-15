import { useState } from 'react';
import { Link } from 'react-router-dom';
import { rpc } from '../api.js';
import { useAction, useApp } from '../store.jsx';
import { Avatar, Empty, Field, Icon, StatusBadge } from '../components/ui.jsx';
import ChangePasswordModal from '../components/ChangePasswordModal.jsx';
import { fmtDate, ROLE_LABEL } from '../lib/format.js';

function ApplicationCard({ app, canEdit, onChanged }) {
  const [busy, run] = useAction();
  const [editing, setEditing] = useState(false);
  const [motivation, setMotivation] = useState(app.motivation);
  const [answer, setAnswer] = useState(app.answer);

  const save = async () => {
    if (await run(() => rpc('apps.edit', { id: app.id, motivation, answer }), '지원서를 수정했어요.')) {
      setEditing(false);
      onChanged();
    }
  };
  const withdraw = async () => {
    if (!confirm(`${app.club_name} 지원을 취소할까요?`)) return;
    if (await run(() => rpc('apps.withdraw', { id: app.id }), '지원을 취소했어요.')) onChanged();
  };

  return (
    <div className="panel stack">
      <div className="row">
        <Avatar name={app.club_name} />
        <div className="grow">
          <div className="row" style={{ gap: 8 }}>
            <h3 style={{ fontSize: 18 }}>{app.club_name}</h3>
            <StatusBadge status={app.status} />
          </div>
          <span className="small muted">{fmtDate(app.created_at, true)} 지원</span>
        </div>
        {canEdit && app.status === 'pending' && !editing && (
          <div className="row" style={{ gap: 6 }}>
            <button className="btn sm" onClick={() => setEditing(true)}><Icon name="edit" size={14} /> 수정</button>
            <button className="btn sm danger" onClick={withdraw} disabled={busy}>지원 취소</button>
          </div>
        )}
      </div>
      {editing ? (
        <>
          <Field label="지원 동기">
            <textarea className="textarea" value={motivation} maxLength={1000} onChange={(e) => setMotivation(e.target.value)} />
          </Field>
          {app.apply_question && (
            <Field label={`동아리 질문: ${app.apply_question}`}>
              <textarea className="textarea" value={answer} maxLength={1000} onChange={(e) => setAnswer(e.target.value)} />
            </Field>
          )}
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button className="btn" onClick={() => setEditing(false)}>취소</button>
            <button className="btn primary" onClick={save} disabled={busy}>저장</button>
          </div>
        </>
      ) : (
        <>
          <div className="qa"><b>지원 동기</b><p className="pre">{app.motivation}</p></div>
          {app.apply_question && <div className="qa"><b>{app.apply_question}</b><p className="pre">{app.answer}</p></div>}
        </>
      )}
    </div>
  );
}

export default function MyPage() {
  const { me, settings, myApps, reloadMyApps } = useApp();
  const [pw, setPw] = useState(false);
  const apps = myApps?.applications || [];

  return (
    <div className="container" style={{ maxWidth: 820 }}>
      <div className="page-head row between">
        <div>
          <h1>{me.role === 'student' ? '내 지원 현황' : '내 계정'}</h1>
          <p>{me.name} · {me.student_no || me.username} · {ROLE_LABEL[me.role]}</p>
        </div>
        <button className="btn" onClick={() => setPw(true)}><Icon name="key" size={15} /> 비밀번호 변경</button>
      </div>

      {me.role === 'student' && (
        <div className="stack" style={{ gap: 14 }}>
          {myApps?.memberships?.length > 0 && (
            <div className="alert">
              현재 소속 동아리: {myApps.memberships.map((m) => `${m.club_name}(${m.role})`).join(', ')}
            </div>
          )}
          <div className="row between">
            <span className="small muted">
              {apps.length} / {settings.max_applications}곳 지원 · {settings.recruit_active ? '모집 기간이라 수정·취소할 수 있어요' : '모집 기간이 아니에요'}
            </span>
            {!myApps?.resultsPublic && apps.length > 0 && <span className="badge info">결과 발표 전</span>}
          </div>
          {apps.length === 0 ? (
            <Empty>
              아직 지원한 동아리가 없어요.
              <div style={{ marginTop: 12 }}>
                <Link to="/" className="btn soft">동아리 둘러보기</Link>
              </div>
            </Empty>
          ) : (
            apps.map((a) => <ApplicationCard key={a.id} app={a} canEdit={settings.recruit_active} onChanged={reloadMyApps} />)
          )}
        </div>
      )}
      {pw && <ChangePasswordModal onClose={() => setPw(false)} />}
    </div>
  );
}
