import { useState } from 'react';
import { rpc } from '../api.js';
import { useAction, useApp } from '../store.jsx';
import { Dialog, Field } from './ui.jsx';
import EmailSection from './EmailSection.jsx';

export function PasswordForm({ temp, onDone }) {
  const [busy, run] = useAction();
  const [f, setF] = useState({ current: '', next: '', confirm: '' });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault();
    if (f.next !== f.confirm) return run(async () => { throw new Error('새 비밀번호 확인이 일치하지 않습니다.'); });
    if (await run(() => rpc('auth.changePassword', { current: f.current, next: f.next }), '비밀번호를 변경했습니다.')) {
      setF({ current: '', next: '', confirm: '' });
      onDone?.();
    }
  };
  return (
    <form className="stack" onSubmit={submit} style={{ gap: 14 }}>
      <Field label={temp ? '임시 비밀번호' : '현재 비밀번호'}>
        <input className="input" type="password" autoComplete="current-password" required value={f.current} onChange={set('current')} />
      </Field>
      <Field label="새 비밀번호" hint="6자 이상">
        <input className="input" type="password" autoComplete="new-password" minLength={6} required value={f.next} onChange={set('next')} />
      </Field>
      <Field label="새 비밀번호 확인">
        <input className="input" type="password" autoComplete="new-password" required value={f.confirm} onChange={set('confirm')} />
      </Field>
      <div><button className="btn primary" disabled={busy}>비밀번호 변경</button></div>
    </form>
  );
}

// 임시 비밀번호(총무부 발급, 부원 일괄 계정)로 로그인했을 때: 이메일 인증 → 아이디·비밀번호 변경
function SetupForm() {
  const { me, reload } = useApp();
  const [busy, run] = useAction();
  const [f, setF] = useState({ username: me.username, next: '', confirm: '' });
  const set = (k) => (e) => setF({ ...f, [k]: k === 'username' ? e.target.value.toLowerCase() : e.target.value });
  const submit = async (e) => {
    e.preventDefault();
    if (f.next !== f.confirm) return run(async () => { throw new Error('새 비밀번호 확인이 일치하지 않습니다.'); });
    const r = await run(() => rpc('auth.setupAccount', { username: f.username, next: f.next }));
    if (r) { alert(`설정을 마쳤습니다. 앞으로 아이디 '${r.username}'(으)로 로그인하세요.`); reload(); }
  };
  return (
    <form className="stack" onSubmit={submit} style={{ gap: 14 }}>
      <Field label="아이디" hint="바꾸지 않으려면 그대로 두세요. 영문 소문자·숫자·._- 4~30자">
        <input className="input" autoComplete="username" required value={f.username} onChange={set('username')} />
      </Field>
      <Field label="새 비밀번호" hint="6자 이상, 아이디와 다르게">
        <input className="input" type="password" autoComplete="new-password" minLength={6} required value={f.next} onChange={set('next')} />
      </Field>
      <Field label="새 비밀번호 확인">
        <input className="input" type="password" autoComplete="new-password" required value={f.confirm} onChange={set('confirm')} />
      </Field>
      <div><button className="btn primary" disabled={busy}>저장</button></div>
    </form>
  );
}

export default function ForcedPasswordDialog() {
  const { me, settings, logout } = useApp();
  const needEmail = settings.mail_enabled && !me.email_verified;
  return (
    <Dialog size="narrow" title="계정 설정"
      subtitle="임시 아이디·비밀번호로 로그인했습니다. 이메일을 인증한 뒤 아이디와 비밀번호를 변경해야 계속 이용할 수 있습니다.">
      <ol className="setup-steps">
        <li className={needEmail ? 'on' : 'done'}>이메일 인증</li>
        <li className={needEmail ? '' : 'on'}>아이디·비밀번호 변경</li>
      </ol>
      {needEmail ? (
        <div className="stack" style={{ gap: 12 }}>
          <p className="small sub">아이디·비밀번호를 잊었을 때 이 메일로 찾을 수 있습니다.</p>
          <EmailSection />
        </div>
      ) : <SetupForm />}
      <button className="btn ghost sm" style={{ marginTop: 10 }} onClick={logout}>로그아웃</button>
    </Dialog>
  );
}
