import { useState } from 'react';
import { rpc } from '../api.js';
import { useAction, useApp } from '../store.jsx';

// 이메일 등록·인증 (내 정보, 첫 로그인 설정에서 함께 사용)
export default function EmailSection() {
  const { me, settings, reload } = useApp();
  const [busy, run] = useAction();
  const [addr, setAddr] = useState('');
  const [sentTo, setSentTo] = useState(null);
  const [code, setCode] = useState('');
  const [changing, setChanging] = useState(false);
  const verified = me.email && me.email_verified;

  const send = async (e) => {
    e.preventDefault();
    const r = await run(() => rpc('email.sendCode', { email: addr }));
    if (!r) return;
    if (r.saved) { reload(); setAddr(''); setChanging(false); } else setSentTo(addr);
  };
  const verify = async (e) => {
    e.preventDefault();
    if (await run(() => rpc('email.verify', { code }), '이메일을 등록했습니다.')) {
      setSentTo(null); setCode(''); setAddr(''); setChanging(false);
      reload();
    }
  };
  const remove = async () => {
    if (!confirm('등록한 이메일을 삭제하시겠습니까? 삭제하면 메일로 아이디·비밀번호를 찾을 수 없습니다.')) return;
    if (await run(() => rpc('email.remove'), '이메일을 삭제했습니다.')) reload();
  };

  if (me.email && !changing && !sentTo) {
    return (
      <div className="row">
        <span>{me.email}</span>
        {verified ? <span className="tag green">인증됨</span> : <span className="tag amber">인증 전</span>}
        <span className="grow" />
        {!verified && settings.mail_enabled && <button className="btn sm primary" disabled={busy} onClick={async () => {
          const r = await run(() => rpc('email.sendCode', { email: me.email }));
          if (r?.sent) setSentTo(me.email);
        }}>인증번호 받기</button>}
        <button className="btn sm" onClick={() => setChanging(true)}>변경</button>
        <button className="btn sm danger" onClick={remove} disabled={busy}>삭제</button>
      </div>
    );
  }
  return sentTo ? (
    <form className="stack" onSubmit={verify} style={{ maxWidth: 420 }}>
      <p className="small sub">{sentTo}로 발송한 6자리 인증번호를 입력하세요. (10분간 유효)</p>
      <div className="row">
        <input className="input grow" inputMode="numeric" maxLength={6} autoComplete="one-time-code" required value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} placeholder="000000" style={{ letterSpacing: '0.3em', fontSize: 18 }} />
        <button className="btn primary" disabled={busy || code.length !== 6}>확인</button>
      </div>
      <button type="button" className="btn ghost sm" style={{ alignSelf: 'flex-start' }} onClick={() => setSentTo(null)}>다른 주소 입력</button>
    </form>
  ) : (
    <form className="row" onSubmit={send} style={{ maxWidth: 520 }}>
      <input className="input grow" type="email" autoComplete="email" required value={addr} onChange={(e) => setAddr(e.target.value)} placeholder="이메일 주소" />
      <button className="btn primary" disabled={busy}>{settings.mail_enabled ? '인증번호 받기' : '저장'}</button>
      {changing && <button type="button" className="btn" onClick={() => setChanging(false)}>취소</button>}
    </form>
  );
}
