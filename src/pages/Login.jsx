import { useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { rpc } from '../api.js';
import { useAction, useApp } from '../store.jsx';
import { Field, Icon } from '../components/ui.jsx';

function destination(me, params) {
  const next = params.get('next');
  const club = params.get('club');
  if (next && next.startsWith('/') && !next.startsWith('//')) return club ? `${next}?club=${club}` : next;
  if (me?.role === 'admin') return '/admin';
  if (me?.role === 'leader') return '/manage';
  return '/';
}

export default function Login({ initialTab = 'login' }) {
  const { me, settings, reload } = useApp();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [tab, setTab] = useState(initialTab);
  const [busy, run] = useAction();
  const [login, setLogin] = useState({ username: '', password: '' });
  const [signup, setSignup] = useState({ student_no: '', name: '', password: '', confirm: '', code: '' });

  if (me) return <Navigate to={destination(me, params)} replace />;

  const afterAuth = async () => {
    const data = await reload();
    navigate(destination(data?.me, params), { replace: true });
  };

  const doLogin = async (e) => {
    e.preventDefault();
    if (await run(() => rpc('auth.login', login))) await afterAuth();
  };

  const doSignup = async (e) => {
    e.preventDefault();
    if (signup.password !== signup.confirm) return run(async () => { throw new Error('비밀번호 확인이 일치하지 않아요.'); });
    if (await run(() => rpc('auth.signup', signup), '가입을 환영해요!')) await afterAuth();
  };

  return (
    <div className="container">
      <div className="auth-wrap">
        <aside className="auth-side">
          <div className="eyebrow">For Songseol Students</div>
          <h2>좋은 동아리의 시작,<br />함께 만드는 관리.</h2>
          <p>소개와 홍보, 부원 명단과 지원까지.<br />동아리에 필요한 일을 한곳에서.</p>
          <span className="ring" />
          <ul>
            <li className="row"><Icon name="shield" size={16} /> 총무부 · 전체 동아리와 계정 관리</li>
            <li className="row"><Icon name="users" size={16} /> 동아리 부장 · 담당 동아리 관리</li>
            <li className="row"><Icon name="user" size={16} /> 학생 · 학번으로 가입하고 동아리 지원</li>
          </ul>
        </aside>

        <div className="auth-main">
          <div className="tabs" role="tablist">
            <button className={tab === 'login' ? 'on' : ''} onClick={() => setTab('login')} role="tab">로그인</button>
            <button className={tab === 'signup' ? 'on' : ''} onClick={() => setTab('signup')} role="tab">학생 회원가입</button>
          </div>

          {tab === 'login' ? (
            <form className="stack" onSubmit={doLogin}>
              <div>
                <h1>로그인</h1>
                <p className="muted small" style={{ marginTop: 4 }}>학생은 학번, 부장·총무부는 발급받은 아이디로 로그인해 주세요.</p>
              </div>
              <Field label="아이디 또는 학번">
                <input className="input" autoComplete="username" value={login.username} required autoFocus
                  onChange={(e) => setLogin({ ...login, username: e.target.value })} placeholder="예: 10726 또는 발급받은 아이디" />
              </Field>
              <Field label="비밀번호">
                <input className="input" type="password" autoComplete="current-password" value={login.password} required
                  onChange={(e) => setLogin({ ...login, password: e.target.value })} placeholder="비밀번호를 입력해 주세요" />
              </Field>
              <button className="btn primary lg block" disabled={busy}>로그인</button>
              <p className="small muted row" style={{ gap: 6 }}>
                <Icon name="lock" size={14} /> 계정 발급이나 비밀번호 초기화가 필요하면 학생회 총무부에 문의해 주세요.
              </p>
            </form>
          ) : (
            <form className="stack" onSubmit={doSignup}>
              <div>
                <h1>학생 회원가입</h1>
                <p className="muted small" style={{ marginTop: 4 }}>동아리에 지원하려면 학번으로 가입해 주세요. 본인 학번으로만 가입해야 해요.</p>
              </div>
              {!settings.signup_open && <div className="alert warn small">지금은 회원가입을 받지 않고 있어요.</div>}
              <div className="form-grid">
                <Field label="학번" hint="숫자 5자리 (예: 10726)">
                  <input className="input" inputMode="numeric" maxLength={5} value={signup.student_no} required
                    onChange={(e) => setSignup({ ...signup, student_no: e.target.value.replace(/\D/g, '') })} />
                </Field>
                <Field label="이름">
                  <input className="input" value={signup.name} required maxLength={20}
                    onChange={(e) => setSignup({ ...signup, name: e.target.value })} />
                </Field>
                <Field label="비밀번호" hint="6자 이상">
                  <input className="input" type="password" autoComplete="new-password" value={signup.password} required minLength={6}
                    onChange={(e) => setSignup({ ...signup, password: e.target.value })} />
                </Field>
                <Field label="비밀번호 확인">
                  <input className="input" type="password" autoComplete="new-password" value={signup.confirm} required
                    onChange={(e) => setSignup({ ...signup, confirm: e.target.value })} />
                </Field>
                {settings.signup_code_required && (
                  <Field label="가입 코드" hint="총무부가 공지한 코드를 입력하세요" className="full">
                    <input className="input" value={signup.code} required onChange={(e) => setSignup({ ...signup, code: e.target.value })} />
                  </Field>
                )}
              </div>
              <button className="btn primary lg block" disabled={busy || !settings.signup_open}>가입하기</button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
