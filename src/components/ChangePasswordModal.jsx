import { useState } from 'react';
import { rpc } from '../api.js';
import { useAction, useApp } from '../store.jsx';
import { Field, Icon, Modal } from './ui.jsx';

// forced: 임시 비밀번호로 로그인했을 때 반드시 바꾸게 함
export default function ChangePasswordModal({ forced, onClose }) {
  const { reload, logout } = useApp();
  const [busy, run] = useAction();
  const [form, setForm] = useState({ current: '', next: '', confirm: '' });
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    if (form.next !== form.confirm) return run(async () => { throw new Error('새 비밀번호 확인이 일치하지 않아요.'); });
    const ok = await run(() => rpc('auth.changePassword', { current: form.current, next: form.next }), '비밀번호를 바꿨어요.');
    if (ok) {
      await reload();
      onClose?.();
    }
  };

  return (
    <Modal
      open
      size="narrow"
      onClose={forced ? undefined : onClose}
      title="비밀번호 변경"
      subtitle={forced ? '총무부가 발급한 임시 비밀번호예요. 본인만 아는 비밀번호로 바꿔 주세요.' : undefined}
      icon={<span className="avatar"><Icon name="lock" /></span>}
    >
      <form className="stack" onSubmit={submit}>
        <Field label={forced ? '임시 비밀번호' : '현재 비밀번호'}>
          <input className="input" type="password" autoComplete="current-password" value={form.current} onChange={set('current')} required />
        </Field>
        <Field label="새 비밀번호" hint="6자 이상">
          <input className="input" type="password" autoComplete="new-password" value={form.next} onChange={set('next')} required minLength={6} />
        </Field>
        <Field label="새 비밀번호 확인">
          <input className="input" type="password" autoComplete="new-password" value={form.confirm} onChange={set('confirm')} required />
        </Field>
        <button className="btn primary lg block" disabled={busy}>변경하기</button>
        {forced && (
          <button type="button" className="btn ghost sm" onClick={logout}>나중에 하기 (로그아웃)</button>
        )}
      </form>
    </Modal>
  );
}
