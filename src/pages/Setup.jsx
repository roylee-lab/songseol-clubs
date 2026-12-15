import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { rpc } from '../api.js';
import { useAction, useApp } from '../store.jsx';
import { Emblem, Field } from '../components/ui.jsx';

// 처음 배포했을 때 딱 한 번 쓰는 화면: 첫 총무부(관리자) 계정 만들기
export default function Setup() {
  const { needsSetup, reload } = useApp();
  const navigate = useNavigate();
  const [busy, run] = useAction();
  const [f, setF] = useState({ key: '', username: '', name: '', password: '', confirm: '' });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  if (!needsSetup) return <Navigate to="/login" replace />;

  const submit = async (e) => {
    e.preventDefault();
    if (f.password !== f.confirm) return run(async () => { throw new Error('비밀번호 확인이 일치하지 않아요.'); });
    if (await run(() => rpc('setup.run', f), '관리자 계정을 만들었어요!')) {
      await reload();
      navigate('/admin/data', { replace: true });
    }
  };

  return (
    <div className="container" style={{ maxWidth: 520, padding: '40px 0' }}>
      <form className="panel stack" onSubmit={submit} style={{ gap: 16 }}>
        <div className="row">
          <Emblem size={40} />
          <div>
            <h1 style={{ fontSize: 22, fontWeight: 800 }}>초기 설정</h1>
            <p className="muted small">첫 총무부(관리자) 계정을 만들어요. 한 번만 할 수 있어요.</p>
          </div>
        </div>
        <Field label="설정 키" hint="Vercel 환경변수 SETUP_KEY에 넣은 값">
          <input className="input" type="password" value={f.key} onChange={set('key')} required />
        </Field>
        <div className="form-grid">
          <Field label="아이디" hint="영문/숫자 3자 이상">
            <input className="input" value={f.username} onChange={set('username')} required autoComplete="username" />
          </Field>
          <Field label="이름">
            <input className="input" value={f.name} onChange={set('name')} required placeholder="예: 학생회 총무부" />
          </Field>
          <Field label="비밀번호" hint="6자 이상">
            <input className="input" type="password" value={f.password} onChange={set('password')} required minLength={6} autoComplete="new-password" />
          </Field>
          <Field label="비밀번호 확인">
            <input className="input" type="password" value={f.confirm} onChange={set('confirm')} required autoComplete="new-password" />
          </Field>
        </div>
        <button className="btn primary lg block" disabled={busy}>관리자 계정 만들기</button>
      </form>
    </div>
  );
}
