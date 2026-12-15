import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { rpc } from '../api.js';
import { useAction, useApp } from '../store.jsx';
import { Field } from '../components/ui.jsx';

function destination(me, params) {
  const next = params.get('next');
  if (next && next.startsWith('/') && !next.startsWith('//')) return next;
  if (me?.role === 'admin') return '/admin';
  if (me?.role === 'leader') return '/manage';
  return '/';
}

function useAfterAuth() {
  const { reload } = useApp();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  return async () => {
    const data = await reload();
    navigate(destination(data?.me, params), { replace: true });
  };
}

export function Login() {
  const { me } = useApp();
  const [params] = useSearchParams();
  const [busy, run] = useAction();
  const [f, setF] = useState({ username: '', password: '' });
  const after = useAfterAuth();
  if (me) return <Navigate to={destination(me, params)} replace />;

  const submit = async (e) => {
    e.preventDefault();
    if (await run(() => rpc('auth.login', f))) await after();
  };
  const q = params.get('next') ? `?next=${encodeURIComponent(params.get('next'))}` : '';

  return (
    <div className="auth">
      <h1>로그인</h1>
      <p className="sub">학생은 학번으로, 동아리 부장과 총무부는 받은 아이디로 들어와요.</p>
      <form onSubmit={submit}>
        <Field label="아이디 또는 학번">
          <input className="input" autoComplete="username" required autoFocus value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} />
        </Field>
        <Field label="비밀번호">
          <input className="input" type="password" autoComplete="current-password" required value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
        </Field>
        <button className="btn primary lg block" disabled={busy}>로그인</button>
      </form>
      <div className="alt">
        <Link to={`/signup${q}`} className="link">학생 가입</Link>
        <Link to="/find-id" className="link">아이디 찾기</Link>
        <Link to="/reset" className="link">비밀번호 재설정</Link>
      </div>
    </div>
  );
}

export function Signup() {
  const { me, settings } = useApp();
  const [params] = useSearchParams();
  const [busy, run] = useAction();
  const [f, setF] = useState({ student_no: '', name: '', password: '', confirm: '', code: '' });
  const after = useAfterAuth();
  if (me) return <Navigate to={destination(me, params)} replace />;
  const set = (k) => (e) => setF({ ...f, [k]: k === 'student_no' ? e.target.value.replace(/\D/g, '') : e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    if (f.password !== f.confirm) return run(async () => { throw new Error('비밀번호 확인이 달라요.'); });
    if (await run(() => rpc('auth.signup', f), '가입했어요. 내 계정에서 이메일을 등록해 두면 비밀번호를 잊어도 찾을 수 있어요.')) await after();
  };

  return (
    <div className="auth">
      <h1>학생 가입</h1>
      <p className="sub">동아리에 지원하려면 본인 학번으로 가입해 주세요.</p>
      {!settings.signup_open && <p className="note warn" style={{ marginTop: 20 }}>지금은 가입을 받지 않아요. 총무부에 문의해 주세요.</p>}
      <form onSubmit={submit}>
        <div className="form-grid">
          <Field label="학번" hint="숫자 5자리">
            <input className="input" inputMode="numeric" maxLength={5} required value={f.student_no} onChange={set('student_no')} placeholder="10726" />
          </Field>
          <Field label="이름">
            <input className="input" maxLength={20} required value={f.name} onChange={set('name')} />
          </Field>
        </div>
        <Field label="비밀번호" hint="6자 이상">
          <input className="input" type="password" autoComplete="new-password" minLength={6} required value={f.password} onChange={set('password')} />
        </Field>
        <Field label="비밀번호 확인">
          <input className="input" type="password" autoComplete="new-password" required value={f.confirm} onChange={set('confirm')} />
        </Field>
        {settings.signup_code_required && (
          <Field label="가입 코드" hint="반 공지로 받은 코드">
            <input className="input" required value={f.code} onChange={set('code')} />
          </Field>
        )}
        <button className="btn primary lg block" disabled={busy || !settings.signup_open}>가입하기</button>
      </form>
      <div className="alt"><span className="muted">이미 가입했나요?</span><Link to="/login" className="link">로그인</Link></div>
    </div>
  );
}

function MailOff() {
  return <p className="note warn" style={{ marginTop: 20 }}>메일 발송이 아직 설정되지 않았어요. 학생회 총무부에 비밀번호 초기화를 요청해 주세요.</p>;
}

export function FindId() {
  const { settings } = useApp();
  const [busy, run] = useAction();
  const [addr, setAddr] = useState('');
  const [sent, setSent] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    if (await run(() => rpc('auth.findId', { email: addr }))) setSent(true);
  };
  return (
    <div className="auth">
      <h1>아이디 찾기</h1>
      <p className="sub">계정에 등록해 둔 이메일로 아이디를 보내 드려요.</p>
      {!settings.mail_enabled ? <MailOff /> : sent ? (
        <p className="note" style={{ marginTop: 24 }}>{addr}이(가) 등록된 이메일이라면 아이디를 보냈어요. 메일함과 스팸함을 확인해 주세요.</p>
      ) : (
        <form onSubmit={submit}>
          <Field label="이메일"><input className="input" type="email" autoComplete="email" required value={addr} onChange={(e) => setAddr(e.target.value)} /></Field>
          <button className="btn primary lg block" disabled={busy}>아이디 받기</button>
        </form>
      )}
      <div className="alt">
        <Link to="/login" className="link">로그인</Link>
        <Link to="/reset" className="link">비밀번호 재설정</Link>
      </div>
      <p className="small muted" style={{ marginTop: 14 }}>학생 아이디는 학번이에요. 이메일을 등록하지 않았다면 총무부에 문의해 주세요.</p>
    </div>
  );
}

function NewPassword({ token }) {
  const [busy, run] = useAction();
  const [valid, setValid] = useState(null);
  const [f, setF] = useState({ password: '', confirm: '' });
  const [done, setDone] = useState(false);
  useEffect(() => {
    rpc('auth.checkReset', { token }).then((r) => setValid(r.valid)).catch(() => setValid(false));
  }, [token]);
  const submit = async (e) => {
    e.preventDefault();
    if (f.password !== f.confirm) return run(async () => { throw new Error('비밀번호 확인이 달라요.'); });
    if (await run(() => rpc('auth.resetPassword', { token, password: f.password }))) setDone(true);
  };
  if (valid === null) return <p className="muted" style={{ marginTop: 24 }}>링크를 확인하고 있어요.</p>;
  if (!valid) return <p className="note danger" style={{ marginTop: 24 }}>링크가 만료됐거나 이미 사용됐어요. <Link to="/reset" className="link">다시 요청하기</Link></p>;
  if (done) return <p className="note" style={{ marginTop: 24 }}>새 비밀번호로 바꿨어요. <Link to="/login" className="link">로그인하기</Link></p>;
  return (
    <form onSubmit={submit}>
      <Field label="새 비밀번호" hint="6자 이상">
        <input className="input" type="password" autoComplete="new-password" minLength={6} required value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
      </Field>
      <Field label="새 비밀번호 확인">
        <input className="input" type="password" autoComplete="new-password" required value={f.confirm} onChange={(e) => setF({ ...f, confirm: e.target.value })} />
      </Field>
      <button className="btn primary lg block" disabled={busy}>비밀번호 바꾸기</button>
    </form>
  );
}

export function ResetPassword() {
  const { settings } = useApp();
  const [params] = useSearchParams();
  const token = params.get('token');
  const [busy, run] = useAction();
  const [f, setF] = useState({ username: '', email: '' });
  const [sent, setSent] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    if (await run(() => rpc('auth.requestReset', f))) setSent(true);
  };
  return (
    <div className="auth">
      <h1>비밀번호 재설정</h1>
      <p className="sub">{token ? '새로 쓸 비밀번호를 정해 주세요.' : '아이디와 등록한 이메일을 입력하면 재설정 링크를 보내 드려요.'}</p>
      {token ? <NewPassword token={token} /> : !settings.mail_enabled ? <MailOff /> : sent ? (
        <p className="note" style={{ marginTop: 24 }}>정보가 맞다면 {f.email}(으)로 링크를 보냈어요. 링크는 30분 동안 쓸 수 있어요.</p>
      ) : (
        <form onSubmit={submit}>
          <Field label="아이디 또는 학번"><input className="input" autoComplete="username" required value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} /></Field>
          <Field label="등록한 이메일"><input className="input" type="email" autoComplete="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
          <button className="btn primary lg block" disabled={busy}>재설정 링크 받기</button>
        </form>
      )}
      <div className="alt">
        <Link to="/login" className="link">로그인</Link>
        <Link to="/find-id" className="link">아이디 찾기</Link>
      </div>
    </div>
  );
}
