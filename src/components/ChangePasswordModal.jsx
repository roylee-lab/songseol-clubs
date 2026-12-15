import { useState } from 'react';
import { rpc } from '../api.js';
import { useAction, useApp } from '../store.jsx';
import { Dialog, Field } from './ui.jsx';

export function PasswordForm({ temp, onDone }) {
  const [busy, run] = useAction();
  const [f, setF] = useState({ current: '', next: '', confirm: '' });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault();
    if (f.next !== f.confirm) return run(async () => { throw new Error('새 비밀번호 확인이 달라요.'); });
    if (await run(() => rpc('auth.changePassword', { current: f.current, next: f.next }), '비밀번호를 바꿨어요.')) {
      setF({ current: '', next: '', confirm: '' });
      onDone?.();
    }
  };
  return (
    <form className="stack" onSubmit={submit} style={{ gap: 14 }}>
      <Field label={temp ? '임시 비밀번호' : '지금 비밀번호'}>
        <input className="input" type="password" autoComplete="current-password" required value={f.current} onChange={set('current')} />
      </Field>
      <Field label="새 비밀번호" hint="6자 이상">
        <input className="input" type="password" autoComplete="new-password" minLength={6} required value={f.next} onChange={set('next')} />
      </Field>
      <Field label="새 비밀번호 확인">
        <input className="input" type="password" autoComplete="new-password" required value={f.confirm} onChange={set('confirm')} />
      </Field>
      <button className="btn primary" disabled={busy}>비밀번호 바꾸기</button>
    </form>
  );
}

// 총무부가 발급한 임시 비밀번호로 로그인했을 때 반드시 바꾸게 함
export default function ForcedPasswordDialog() {
  const { reload, logout } = useApp();
  return (
    <Dialog size="narrow" title="비밀번호를 바꿔 주세요" subtitle="총무부가 발급한 임시 비밀번호예요. 본인만 아는 비밀번호로 바꿔야 계속 쓸 수 있어요.">
      <PasswordForm temp onDone={reload} />
      <button className="btn quiet sm" style={{ marginTop: 10 }} onClick={logout}>나중에 하기 (로그아웃)</button>
    </Dialog>
  );
}
