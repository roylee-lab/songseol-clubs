import { useEffect } from 'react';
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useApp } from './store.jsx';
import { Topbar, Footer } from './components/Layout.jsx';
import { Loading } from './components/ui.jsx';
import ForcedPasswordDialog from './components/ChangePasswordModal.jsx';
import Home from './pages/Home.jsx';
import ClubPage from './pages/ClubPage.jsx';
import Recruit from './pages/Recruit.jsx';
import { NoticeList, NoticeView } from './pages/Notices.jsx';
import { Login, Signup, FindId, ResetPassword, AuthBox } from './pages/Login.jsx';
import MyPage from './pages/MyPage.jsx';
import Manage from './pages/Manage.jsx';
import Admin from './pages/Admin.jsx';
import Setup from './pages/Setup.jsx';

// 로그인·권한이 필요한 화면
function Guard({ roles, children }) {
  const { me } = useApp();
  const { pathname } = useLocation();
  if (!me) return <Navigate to={`/login?next=${encodeURIComponent(pathname)}`} replace />;
  if (roles && !roles.includes(me.role)) return <Navigate to="/" replace />;
  return children;
}

export default function App() {
  const { loading, error, me, needsSetup, reload, settings } = useApp();
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  if (loading) return <Loading />;
  if (!settings) {
    return (
      <AuthBox title="연결 오류" desc={`${error || '알 수 없는 오류입니다.'} 잠시 후 다시 시도하세요.`}>
        <button className="btn primary" style={{ marginTop: 18 }} onClick={reload}>다시 시도</button>
      </AuthBox>
    );
  }

  return (
    <>
      <Topbar />
      <main>
        {error && <div className="wrap" style={{ marginTop: 16 }}><p className="note danger">{error}</p></div>}
        {needsSetup && pathname !== '/setup' && (
          <div className="wrap" style={{ marginTop: 16 }}>
            <p className="note warn">총무부 계정이 없습니다. <Link to="/setup" className="link">초기 설정</Link>에서 계정을 만드세요.</p>
          </div>
        )}
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/club/:id" element={<ClubPage />} />
          <Route path="/favorites" element={<Home favoritesOnly />} />
          <Route path="/recruit" element={<Recruit />} />
          <Route path="/notices" element={<NoticeList />} />
          <Route path="/notices/:id" element={<NoticeView />} />
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<Signup />} />
          <Route path="/find-id" element={<FindId />} />
          <Route path="/reset" element={<ResetPassword />} />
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
      {me?.must_change_password && <ForcedPasswordDialog />}
    </>
  );
}
