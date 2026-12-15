import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useApp } from '../store.jsx';
import { Emblem, Icon } from './ui.jsx';
import { ROLE_LABEL } from '../lib/format.js';

function NavLinks() {
  const { settings } = useApp();
  return (
    <>
      <NavLink to="/" end>동아리 둘러보기</NavLink>
      <NavLink to="/recruit">{settings?.cohort_label || '94기'} 모집 안내</NavLink>
      <NavLink to="/favorites">관심 동아리</NavLink>
    </>
  );
}

export function Header() {
  const { me, logout } = useApp();
  const navigate = useNavigate();
  const home = me?.role === 'admin' ? '/admin' : me?.role === 'leader' ? '/manage' : '/me';
  const homeLabel = me?.role === 'admin' ? '총무부 관리' : me?.role === 'leader' ? '동아리 관리실' : '내 지원 현황';

  return (
    <header className="header">
      <div className="container header-inner">
        <Link to="/" className="brand">
          <Emblem size={38} />
          <div>
            <div className="brand-title">김천고 동아리</div>
            <div className="brand-sub">학생회 총무부 · SONGSEOL CLUBS</div>
          </div>
        </Link>
        <nav className="nav" aria-label="주 메뉴">
          <NavLinks />
        </nav>
        <div className="header-actions">
          {me ? (
            <>
              <span className="user-chip">
                <span className="who">
                  {me.name} · {ROLE_LABEL[me.role]}
                </span>
              </span>
              <Link to={home} className="btn sm soft">
                <Icon name={me.role === 'student' ? 'user' : 'shield'} size={15} /> {homeLabel}
              </Link>
              <button
                className="icon-btn"
                title="로그아웃"
                aria-label="로그아웃"
                onClick={async () => {
                  await logout();
                  navigate('/');
                }}
              >
                <Icon name="logout" />
              </button>
            </>
          ) : (
            <Link to="/login" className="btn sm">
              <Icon name="shield" size={15} /> 로그인
            </Link>
          )}
        </div>
      </div>
      <nav className="mobile-nav" aria-label="주 메뉴">
        <NavLinks />
      </nav>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="footer">
      <div className="container row between">
        <div className="row">
          <Emblem size={30} />
          <div>
            <b>김천고 동아리</b>
            <div>관심을 나누고, 함께 성장하는 송설.</div>
          </div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div>김천고등학교 학생회 총무부</div>
          <div className="tiny">SONGSEOL CLUB COMMUNITY · {new Date().getFullYear()}</div>
        </div>
      </div>
    </footer>
  );
}
