import { useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useApp } from './store.jsx';
import { Header, Footer } from './components/Layout.jsx';
import { Loading } from './components/ui.jsx';
import ChangePasswordModal from './components/ChangePasswordModal.jsx';
import Home from './pages/Home.jsx';
import Recruit from './pages/Recruit.jsx';
import Login from './pages/Login.jsx';
import MyPage from './pages/MyPage.jsx';
import Manage from './pages/Manage.jsx';
import Admin from './pages/Admin.jsx';
import Setup from './pages/Setup.jsx';

// 로그인/권한이 필요한 화면 보호
function Guard({ roles, children }) {
  const { me } = useApp();
  const location = useLocation();
  if (!me) return <Navigate to={`/login?next=${encodeURIComponent(location.pathname)}`} replace />;
  if (roles && !roles.includes(me.role)) return <Navigate to="/" replace />;
  return children;
}

export default function App() {
  const { loading, error, me, needsSetup, reload, settings } = useApp();
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  if (loading) return <Loading text="동아리 정보를 불러오는 중…" />;
  if (!settings) {
    return (
      <div className="container" style={{ maxWidth: 560, paddingTop: 80 }}>
        <div className="panel stack" style={{ alignItems: 'flex-start' }}>
          <h1 style={{ fontSize: 20 }}>사이트에 연결할 수 없어요</h1>
          <p className="muted">{error || '알 수 없는 오류'}</p>
          <button className="btn primary" onClick={reload}>다시 시도</button>
        </div>
      </div>
    );
  }

  return (
    <>
      <Header />
      <main>
        {error && (
          <div className="container" style={{ marginTop: 20 }}>
            <div className="alert danger row between">
              <span>{error}</span>
              <button className="btn sm" onClick={reload}>다시 시도</button>
            </div>
          </div>
        )}
        {needsSetup && pathname !== '/setup' && (
          <div className="container" style={{ marginTop: 20 }}>
            <div className="alert warn">
              아직 관리자 계정이 없어요. <a href="/setup" style={{ fontWeight: 700, textDecoration: 'underline' }}>초기 설정</a>에서 총무부 계정을 만들어 주세요.
            </div>
          </div>
        )}
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/favorites" element={<Home favoritesOnly />} />
          <Route path="/recruit" element={<Recruit />} />
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<Login initialTab="signup" />} />
          <Route path="/setup" element={<Setup />} />
          <Route path="/me" element={<Guard><MyPage /></Guard>} />
          <Route path="/manage" element={<Guard roles={['leader', 'admin']}><Manage /></Guard>} />
          <Route path="/manage/:clubId" element={<Guard roles={['leader', 'admin']}><Manage /></Guard>} />
          <Route path="/admin" element={<Guard roles={['admin']}><Admin /></Guard>} />
          <Route path="/admin/:tab" element={<Guard roles={['admin']}><Admin /></Guard>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <Footer />
      {me?.must_change_password && <ChangePasswordModal forced />}
    </>
  );
}
