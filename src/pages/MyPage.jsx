import { useState } from 'react';
import { Link } from 'react-router-dom';
import { rpc } from '../api.js';
import { useAction, useApp } from '../store.jsx';
import { Field, StatusTag } from '../components/ui.jsx';
import { PasswordForm } from '../components/ChangePasswordModal.jsx';
import { fmtDate, ROLE_LABEL } from '../lib/format.js';

function Application({ app, editable, onChanged }) {
  const [busy, run] = useAction();
  const [editing, setEditing] = useState(false);
  const [motivation, setMotivation] = useState(app.motivation);
  const [answer, setAnswer] = useState(app.answer);
  const save = async () => {
    if (await run(() => rpc('apps.edit', { id: app.id, motivation, answer }), '지원서를 고쳤어요.')) {
      setEditing(false);
      onChanged();
    }
  };
  const withdraw = async () => {
    if (!confirm(`${app.club_name} 지원을 취소할까요? 취소하면 다시 써야 해요.`)) return;
    if (await run(() => rpc('apps.withdraw', { id: app.id }), '지원을 취소했어요.')) onChanged();
  };
  return (
    <div className="app">
      <div className="app-head">
        <Link to={`/club/${app.club_id}`} className="serif" style={{ fontSize: 20, fontWeight: 600, color: 'var(--ink)' }}>{app.club_name}</Link>
        <StatusTag status={app.status} />
        <span className="grow" />
        <span className="small muted">{fmtDate(app.created_at, true)}에 냄</span>
        {editable && app.status === 'pending' && !editing && (
          <>
            <button className="btn sm" onClick={() => setEditing(true)}>고치기</button>
            <button className="btn sm danger" onClick={withdraw} disabled={busy}>지원 취소</button>
          </>
        )}
      </div>
      <div className="app-body">
        {editing ? (
          <>
            <Field label="지원 동기"><textarea className="textarea" value={motivation} maxLength={1000} onChange={(e) => setMotivation(e.target.value)} /></Field>
            {app.apply_question && (
              <Field label={app.apply_question}><textarea className="textarea" value={answer} maxLength={1000} onChange={(e) => setAnswer(e.target.value)} /></Field>
            )}
            <div className="row end">
              <button className="btn" onClick={() => setEditing(false)}>그만두기</button>
              <button className="btn primary" onClick={save} disabled={busy}>저장</button>
            </div>
          </>
        ) : (
          <dl className="qa" style={{ margin: 0, display: 'grid', gap: 12 }}>
            <div><dt>지원 동기</dt><dd>{app.motivation}</dd></div>
            {app.apply_question && <div><dt>{app.apply_question}</dt><dd>{app.answer}</dd></div>}
          </dl>
        )}
      </div>
    </div>
  );
}

function EmailSection() {
  const { me, settings, reload } = useApp();
  const [busy, run] = useAction();
  const [addr, setAddr] = useState('');
  const [sentTo, setSentTo] = useState(null);
  const [code, setCode] = useState('');
  const [changing, setChanging] = useState(false);

  const send = async (e) => {
    e.preventDefault();
    if (await run(() => rpc('email.sendCode', { email: addr }))) setSentTo(addr);
  };
  const verify = async (e) => {
    e.preventDefault();
    if (await run(() => rpc('email.verify', { code }), '이메일을 등록했어요.')) {
      setSentTo(null); setCode(''); setAddr(''); setChanging(false);
      reload();
    }
  };
  const remove = async () => {
    if (!confirm('등록한 이메일을 지울까요? 지우면 아이디·비밀번호를 메일로 찾을 수 없어요.')) return;
    if (await run(() => rpc('email.remove'), '이메일을 지웠어요.')) reload();
  };

  if (!settings.mail_enabled && !me.email) {
    return <p className="muted small">메일 발송이 설정되면 이메일을 등록할 수 있어요.</p>;
  }
  if (me.email && !changing) {
    return (
      <div className="row">
        <span style={{ color: 'var(--ink)' }}>{me.email}</span><span className="tag status-accepted">인증됨</span>
        <span className="grow" />
        <button className="btn sm" onClick={() => setChanging(true)}>바꾸기</button>
        <button className="btn sm danger" onClick={remove} disabled={busy}>지우기</button>
      </div>
    );
  }
  return sentTo ? (
    <form className="stack" onSubmit={verify} style={{ maxWidth: 420 }}>
      <p className="small">{sentTo}(으)로 보낸 6자리 인증번호를 입력해 주세요. 10분 동안 유효해요.</p>
      <div className="row">
        <input className="input grow" inputMode="numeric" maxLength={6} autoComplete="one-time-code" required value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} placeholder="000000" style={{ letterSpacing: '0.3em', fontSize: 18 }} />
        <button className="btn primary" disabled={busy || code.length !== 6}>확인</button>
      </div>
      <button type="button" className="btn quiet sm" style={{ alignSelf: 'flex-start' }} onClick={() => setSentTo(null)}>다른 주소로 받기</button>
    </form>
  ) : (
    <form className="row" onSubmit={send} style={{ maxWidth: 520 }}>
      <input className="input grow" type="email" autoComplete="email" required value={addr} onChange={(e) => setAddr(e.target.value)} placeholder="자주 쓰는 이메일" />
      <button className="btn primary" disabled={busy}>인증번호 받기</button>
      {changing && <button type="button" className="btn" onClick={() => setChanging(false)}>취소</button>}
    </form>
  );
}

export default function MyPage() {
  const { me, settings, myApps, reloadMyApps } = useApp();
  const apps = myApps?.applications || [];
  return (
    <div className="wrap narrow">
      <div className="page-title">
        <h1>내 계정</h1>
        <p>{me.name}, {me.student_no || me.username}, {ROLE_LABEL[me.role]}{me.club_name ? ` (${me.club_name})` : ''}</p>
      </div>

      {me.role === 'student' && (
        <div className="block" style={{ paddingTop: 0 }}>
          <div className="row between" style={{ marginBottom: 12 }}>
            <h2 className="section-title" style={{ margin: 0 }}>지원 현황</h2>
            <span className="small muted">{apps.length} / {settings.max_applications}곳{!myApps?.resultsPublic && apps.length > 0 ? ', 결과 발표 전' : ''}</span>
          </div>
          {myApps?.memberships?.length > 0 && (
            <p className="note" style={{ marginBottom: 14 }}>소속 동아리: {myApps.memberships.map((m) => `${m.club_name}(${m.role})`).join(', ')}</p>
          )}
          {apps.length === 0 ? (
            <p className="muted">아직 낸 지원서가 없어요. <Link to="/" className="link">동아리 목록</Link>에서 마음에 드는 곳을 찾아보세요.</p>
          ) : (
            <div className="applist">
              {apps.map((a) => <Application key={a.id} app={a} editable={settings.recruit_active} onChanged={reloadMyApps} />)}
            </div>
          )}
        </div>
      )}

      <div className="block">
        <h2 className="section-title">이메일</h2>
        <p className="small muted" style={{ marginBottom: 14 }}>등록해 두면 아이디를 잊거나 비밀번호를 잃어버렸을 때 메일로 찾을 수 있어요.</p>
        <EmailSection />
      </div>

      <div className="block">
        <h2 className="section-title">비밀번호 바꾸기</h2>
        <div style={{ maxWidth: 420 }}><PasswordForm /></div>
      </div>
    </div>
  );
}
