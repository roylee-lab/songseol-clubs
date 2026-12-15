import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { rpc } from '../api.js';
import { useAction, useApp } from '../store.jsx';
import { Emblem, Field } from '../components/ui.jsx';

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

// 로그인 계열 화면의 공통 틀 (교표 + 제목)
export function AuthBox({ title, desc, children, links }) {
  return (
    <div className="auth">
      <div className="panel">
        <div className="panel-body">
          <Emblem className="auth-mark" />
          <h1>{title}</h1>
          {desc && <p className="desc">{desc}</p>}
          {children}
        </div>
      </div>
      {links && <div className="alt">{links}</div>}
    </div>
  );
}

export function Login() {
  const { me } = useApp();
  const [params] = useSearchParams();
  const [busy, run] = useAction();
  const [f, setF] = useState({ username: '', password: '' });
  const after = useAfterAuth();
  if (me) return <Navigate to={destination(me, params)} replace />;
  const q = params.get('next') ? `?next=${encodeURIComponent(params.get('next'))}` : '';

  const submit = async (e) => {
    e.preventDefault();
    if (await run(() => rpc('auth.login', f))) await after();
  };

  return (
    <AuthBox title="로그인" desc="학생은 학번, 동아리 부장과 총무부는 발급받은 아이디를 입력하세요."
      links={<><Link to={`/signup${q}`}>회원가입</Link><Link to="/find-id">아이디 찾기</Link><Link to="/reset">비밀번호 재설정</Link></>}>
      <form onSubmit={submit}>
        <Field label="아이디 또는 학번">
          <input className="input" autoComplete="username" required autoFocus value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} />
        </Field>
        <Field label="비밀번호">
          <input className="input" type="password" autoComplete="current-password" required value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
        </Field>
        <button className="btn primary lg block" disabled={busy}>로그인</button>
      </form>
    </AuthBox>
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
    if (f.password !== f.confirm) return run(async () => { throw new Error('비밀번호 확인이 일치하지 않습니다.'); });
    if (await run(() => rpc('auth.signup', f), '가입되었습니다. 내 정보에서 이메일을 등록하면 아이디·비밀번호를 찾을 수 있습니다.')) await after();
  };

  return (
    <AuthBox title="학생 회원가입" desc="동아리 지원은 본인 학번으로 가입한 계정으로만 할 수 있습니다."
      links={<><Link to="/login">로그인</Link></>}>
      {!settings.signup_open && <p className="note warn" style={{ marginTop: 18 }}>현재 회원가입을 받지 않습니다.</p>}
      <form onSubmit={submit}>
        <div className="form-grid">
          <Field label="학번" hint="숫자 5자리">
            <input className="input" inputMode="numeric" maxLength={5} required value={f.student_no} onChange={set('student_no')} placeholder="10726" />
          </Field>
          <Field label="이름"><input className="input" maxLength={20} required value={f.name} onChange={set('name')} /></Field>
        </div>
        <Field label="비밀번호" hint="6자 이상">
          <input className="input" type="password" autoComplete="new-password" minLength={6} required value={f.password} onChange={set('password')} />
        </Field>
        <Field label="비밀번호 확인">
          <input className="input" type="password" autoComplete="new-password" required value={f.confirm} onChange={set('confirm')} />
        </Field>
        {settings.signup_code_required && (
          <Field label="가입 코드" hint="반 공지로 안내된 코드"><input className="input" required value={f.code} onChange={set('code')} /></Field>
        )}
        <button className="btn primary lg block" disabled={busy || !settings.signup_open}>가입</button>
      </form>
    </AuthBox>
  );
}

const MailOff = () => <p className="note warn" style={{ marginTop: 18 }}>메일 발송이 설정되지 않았습니다. 총무부에 비밀번호 초기화를 요청하세요.</p>;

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
    <AuthBox title="아이디 찾기" desc="계정에 등록한 이메일로 아이디를 보내드립니다. 학생 아이디는 학번입니다."
      links={<><Link to="/login">로그인</Link><Link to="/reset">비밀번호 재설정</Link></>}>
      {!settings.mail_enabled ? <MailOff /> : sent ? (
        <p className="note ok" style={{ marginTop: 18 }}>등록된 이메일이면 아이디를 발송했습니다. 받은편지함과 스팸함을 확인하세요.</p>
      ) : (
        <form onSubmit={submit}>
          <Field label="이메일"><input className="input" type="email" autoComplete="email" required value={addr} onChange={(e) => setAddr(e.target.value)} /></Field>
          <button className="btn primary lg block" disabled={busy}>아이디 받기</button>
        </form>
      )}
    </AuthBox>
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
    if (f.password !== f.confirm) return run(async () => { throw new Error('비밀번호 확인이 일치하지 않습니다.'); });
    if (await run(() => rpc('auth.resetPassword', { token, password: f.password }))) setDone(true);
  };
  if (valid === null) return <p className="muted" style={{ marginTop: 18 }}>링크를 확인하는 중입니다.</p>;
  if (!valid) return <p className="note danger" style={{ marginTop: 18 }}>만료되었거나 이미 사용한 링크입니다. <Link to="/reset" className="link">다시 요청</Link></p>;
  if (done) return <p className="note ok" style={{ marginTop: 18 }}>비밀번호를 변경했습니다. <Link to="/login" className="link">로그인</Link></p>;
  return (
    <form onSubmit={submit}>
      <Field label="새 비밀번호" hint="6자 이상">
        <input className="input" type="password" autoComplete="new-password" minLength={6} required value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
      </Field>
      <Field label="새 비밀번호 확인">
        <input className="input" type="password" autoComplete="new-password" required value={f.confirm} onChange={(e) => setF({ ...f, confirm: e.target.value })} />
      </Field>
      <button className="btn primary lg block" disabled={busy}>비밀번호 변경</button>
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
    <AuthBox title="비밀번호 재설정" desc={token ? '새 비밀번호를 입력하세요.' : '아이디와 등록한 이메일을 입력하면 재설정 링크를 보내드립니다.'}
      links={<><Link to="/login">로그인</Link><Link to="/find-id">아이디 찾기</Link></>}>
      {token ? <NewPassword token={token} /> : !settings.mail_enabled ? <MailOff /> : sent ? (
        <p className="note ok" style={{ marginTop: 18 }}>정보가 일치하면 {f.email}로 링크를 발송했습니다. 링크는 30분간 유효합니다.</p>
      ) : (
        <form onSubmit={submit}>
          <Field label="아이디 또는 학번"><input className="input" autoComplete="username" required value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} /></Field>
          <Field label="등록한 이메일"><input className="input" type="email" autoComplete="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
          <button className="btn primary lg block" disabled={busy}>재설정 링크 받기</button>
        </form>
      )}
    </AuthBox>
  );
}
