import { useState } from 'react';
import { Link } from 'react-router-dom';
import { rpc } from '../api.js';
import { useAction, useApp } from '../store.jsx';
import { Emblem, Field, StatusTag } from '../components/ui.jsx';
import { PasswordForm } from '../components/ChangePasswordModal.jsx';
import EmailSection from '../components/EmailSection.jsx';
import { fmtDate, ROLE_LABEL } from '../lib/format.js';

function Application({ app, editable, onChanged }) {
  const [busy, run] = useAction();
  const [editing, setEditing] = useState(false);
  const [motivation, setMotivation] = useState(app.motivation);
  const [answer, setAnswer] = useState(app.answer);
  const save = async () => {
    if (await run(() => rpc('apps.edit', { id: app.id, motivation, answer }), '지원서를 수정했습니다.')) {
      setEditing(false);
      onChanged();
    }
  };
  const withdraw = async () => {
    if (!confirm(`${app.club_name} 지원을 취소하시겠습니까?`)) return;
    if (await run(() => rpc('apps.withdraw', { id: app.id }), '지원을 취소했습니다.')) onChanged();
  };
  return (
    <div className="app">
      <div className="app-head">
        <Link to={`/club/${app.club_id}`} className="strong" style={{ fontSize: 16, fontWeight: 700 }}>{app.club_name}</Link>
        <StatusTag status={app.status} />
        <span className="grow" />
        <span className="small muted">{fmtDate(app.created_at, true)} 제출</span>
        {editable && app.status === 'pending' && !editing && (
          <>
            <button className="btn sm" onClick={() => setEditing(true)}>수정</button>
            <button className="btn sm danger" onClick={withdraw} disabled={busy}>취소</button>
          </>
        )}
      </div>
      <div className="app-body" style={{ paddingLeft: 18 }}>
        {app.applicant_note && <p className="note info"><b>동아리 안내</b><br /><span className="pre">{app.applicant_note}</span></p>}
        {editing ? (
          <>
            <Field label="지원 동기"><textarea className="textarea" value={motivation} maxLength={1000} onChange={(e) => setMotivation(e.target.value)} /></Field>
            {app.apply_question && <Field label={app.apply_question}><textarea className="textarea" value={answer} maxLength={1000} onChange={(e) => setAnswer(e.target.value)} /></Field>}
            <div className="row end">
              <button className="btn" onClick={() => setEditing(false)}>취소</button>
              <button className="btn primary" onClick={save} disabled={busy}>저장</button>
            </div>
          </>
        ) : (
          <dl className="qa">
            <div><dt>지원 동기</dt><dd>{app.motivation}</dd></div>
            {app.apply_question && <div><dt>{app.apply_question}</dt><dd>{app.answer}</dd></div>}
          </dl>
        )}
      </div>
    </div>
  );
}

function UsernameForm() {
  const { me, reload } = useApp();
  const [busy, run] = useAction();
  const [f, setF] = useState({ username: '', password: '' });
  const submit = async (e) => {
    e.preventDefault();
    if (await run(() => rpc('auth.changeUsername', f), '아이디를 변경했습니다.')) { setF({ username: '', password: '' }); reload(); }
  };
  return (
    <div className="stack" style={{ gap: 14 }}>
      <p>현재 아이디: <b>{me.username}</b></p>
      {!me.email_verified ? (
        <p className="note small">이메일을 인증한 뒤 아이디를 변경할 수 있습니다.</p>
      ) : (
        <form className="stack" style={{ gap: 14 }} onSubmit={submit}>
          <Field label="새 아이디" hint="영문 소문자·숫자·._- 4~30자">
            <input className="input" autoComplete="username" required value={f.username} onChange={(e) => setF({ ...f, username: e.target.value.toLowerCase() })} />
          </Field>
          <Field label="현재 비밀번호">
            <input className="input" type="password" autoComplete="current-password" required value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
          </Field>
          <div><button className="btn primary" disabled={busy}>아이디 변경</button></div>
        </form>
      )}
    </div>
  );
}

export default function MyPage() {
  const { me, settings, myApps, reloadMyApps } = useApp();
  const apps = myApps?.applications || [];
  return (
    <div className="wrap narrow">
      <div className="page-head">
        <h1>내 정보</h1>
        <p>{me.name} | {me.student_no || me.username} | {ROLE_LABEL[me.role]}{me.club_name ? ` | ${me.club_name}` : ''}</p>
      </div>

      {me.role === 'student' && (
        <div className="panel">
          <div className="panel-head">
            <h2>지원 현황</h2>
            <span className="small muted">{apps.length} / {settings.max_applications}개{!myApps?.resultsPublic && apps.length > 0 ? ' | 결과 발표 전' : ''}</span>
          </div>
          {myApps?.memberships?.length > 0 && (
            <div className="panel-body" style={{ paddingBottom: 0 }}>
              <p className="note">소속 동아리: {myApps.memberships.map((m) => `${m.club_name}(${m.role})`).join(', ')}</p>
            </div>
          )}
          {apps.length === 0 ? (
            <div className="empty"><Emblem />지원한 동아리가 없습니다. <Link to="/" className="link">동아리 목록</Link></div>
          ) : (
            <div className="applist">
              {apps.map((a) => <Application key={a.id} app={a} editable={settings.recruit_active} onChanged={reloadMyApps} />)}
            </div>
          )}
        </div>
      )}

      <div className="panel">
        <div className="panel-head"><h2>이메일</h2></div>
        <div className="panel-body stack">
          <p className="small muted">아이디 찾기와 비밀번호 재설정에 사용합니다.</p>
          <EmailSection />
        </div>
      </div>

      <div className="panel">
        <div className="panel-head"><h2>아이디</h2></div>
        <div className="panel-body" style={{ maxWidth: 440 }}><UsernameForm /></div>
      </div>

      <div className="panel">
        <div className="panel-head"><h2>비밀번호 변경</h2></div>
        <div className="panel-body" style={{ maxWidth: 440 }}><PasswordForm /></div>
      </div>
    </div>
  );
}
