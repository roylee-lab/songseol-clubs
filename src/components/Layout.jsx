import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useApp } from '../store.jsx';
import { Emblem } from './ui.jsx';

function Nav() {
  const { settings, me } = useApp();
  return (
    <>
      <NavLink to="/" end>동아리</NavLink>
      <NavLink to="/recruit">{settings?.cohort_label || '94기'} 모집</NavLink>
      <NavLink to="/favorites">관심 동아리</NavLink>
      {me?.role === 'leader' && <NavLink to="/manage">동아리 관리</NavLink>}
      {me?.role === 'admin' && <NavLink to="/admin">총무부</NavLink>}
    </>
  );
}

export function Masthead() {
  const { me, logout } = useApp();
  const navigate = useNavigate();
  return (
    <header className="masthead">
      <div className="wrap masthead-inner">
        <Link to="/" className="wordmark" aria-label="김천고 동아리 첫 화면">
          <Emblem size={30} />
          <b>김천고 동아리</b>
          <span>학생회 총무부</span>
        </Link>
        <nav className="mainnav" aria-label="주 메뉴"><Nav /></nav>
        <div className="account">
          {me ? (
            <>
              <Link to="/me" className="who">{me.name}</Link>
              <button className="btn sm" onClick={async () => { await logout(); navigate('/'); }}>로그아웃</button>
            </>
          ) : (
            <>
              <Link to="/login" className="who" style={{ display: 'inline' }}>로그인</Link>
              <Link to="/signup" className="btn sm primary">학생 가입</Link>
            </>
          )}
        </div>
      </div>
      <nav className="subnav" aria-label="주 메뉴"><Nav />{me && <NavLink to="/me">내 계정</NavLink>}</nav>
    </header>
  );
}

export function Colophon() {
  return (
    <footer className="colophon">
      <div className="wrap row between">
        <div className="row">
          <b>김천고 동아리</b>
          <span>김천고등학교 학생회 총무부가 운영해요.</span>
        </div>
        <span>계정·명단 문의는 학생회 총무부로</span>
      </div>
    </footer>
  );
}
