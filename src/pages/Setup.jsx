import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { rpc } from '../api.js';
import { useAction, useApp } from '../store.jsx';
import { Field } from '../components/ui.jsx';

// 처음 배포했을 때 한 번만: 첫 총무부(관리자) 계정 만들기
export default function Setup() {
  const { needsSetup, setupKeyRequired, reload } = useApp();
  const navigate = useNavigate();
  const [busy, run] = useAction();
  const [f, setF] = useState({ key: '', username: '', name: '', password: '', confirm: '' });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  if (!needsSetup) return <Navigate to="/login" replace />;

  const submit = async (e) => {
    e.preventDefault();
    if (f.password !== f.confirm) return run(async () => { throw new Error('비밀번호 확인이 달라요.'); });
    if (await run(() => rpc('setup.run', f), '총무부 계정을 만들었어요.')) {
      await reload();
      navigate('/admin/data', { replace: true });
    }
  };

  return (
    <div className="auth">
      <h1>처음 설정</h1>
      <p className="sub">첫 총무부 계정을 만들어요. 계정이 하나 생기면 이 화면은 닫혀요.</p>
      <form onSubmit={submit}>
        {setupKeyRequired && (
          <Field label="설정 키" hint="Vercel 환경변수 SETUP_KEY 값">
            <input className="input" type="password" required value={f.key} onChange={set('key')} />
          </Field>
        )}
        <Field label="아이디" hint="영문과 숫자 3자 이상">
          <input className="input" autoComplete="username" required value={f.username} onChange={set('username')} />
        </Field>
        <Field label="이름">
          <input className="input" required value={f.name} onChange={set('name')} placeholder="학생회 총무부" />
        </Field>
        <Field label="비밀번호" hint="6자 이상">
          <input className="input" type="password" autoComplete="new-password" minLength={6} required value={f.password} onChange={set('password')} />
        </Field>
        <Field label="비밀번호 확인">
          <input className="input" type="password" autoComplete="new-password" required value={f.confirm} onChange={set('confirm')} />
        </Field>
        <button className="btn primary lg block" disabled={busy}>총무부 계정 만들기</button>
      </form>
    </div>
  );
}
