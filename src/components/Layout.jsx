import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useApp } from '../store.jsx';
import { Emblem } from './ui.jsx';
import { ORG, SITE } from '../config.js';

function Nav({ mobile }) {
  const { settings, me } = useApp();
  return (
    <>
      <NavLink to="/" end>동아리</NavLink>
      <NavLink to="/recruit">{settings?.cohort_label || '94기'} 모집</NavLink>
      <NavLink to="/notices">공지사항</NavLink>
      <NavLink to="/favorites">관심 동아리</NavLink>
      {me?.role === 'leader' && <NavLink to="/manage">동아리 관리</NavLink>}
      {me?.role === 'admin' && <NavLink to="/admin">총무부 관리</NavLink>}
      {mobile && me && <NavLink to="/me">내 정보</NavLink>}
    </>
  );
}

export function Topbar() {
  const { me, logout } = useApp();
  const navigate = useNavigate();
  return (
    <header className="topbar">
      <div className="wrap topbar-inner">
        <Link to="/" className="logo"><Emblem size={30} />{SITE}</Link>
        <nav className="gnb" aria-label="주 메뉴"><Nav /></nav>
        <div className="util">
          {me ? (
            <>
              <Link to="/me" className="who">{me.name} 님</Link>
              <button className="btn sm" onClick={async () => { await logout(); navigate('/'); }}>로그아웃</button>
            </>
          ) : (
            <>
              <Link to="/login" className="btn sm ghost">로그인</Link>
              <Link to="/signup" className="btn sm primary">회원가입</Link>
            </>
          )}
        </div>
      </div>
      <nav className="mnav" aria-label="주 메뉴"><Nav mobile /></nav>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="footer">
      <div className="wrap"><Emblem />{ORG}</div>
    </footer>
  );
}
