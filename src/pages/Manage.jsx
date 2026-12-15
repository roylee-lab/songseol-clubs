import { useState } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { useApp } from '../store.jsx';
import { Icon } from '../components/ui.jsx';
import ClubManager from './ClubManager.jsx';
import ChangePasswordModal from '../components/ChangePasswordModal.jsx';

export default function Manage() {
  const { me } = useApp();
  const { clubId } = useParams();
  const [pw, setPw] = useState(false);

  if (me.role === 'admin') {
    if (!clubId) return <Navigate to="/admin/clubs" replace />;
    return <ClubManager clubId={Number(clubId)} isAdmin />;
  }
  // 부장은 자기 동아리만
  if (!me.club_id) {
    return (
      <div className="container">
        <div className="alert warn" style={{ marginTop: 30 }}>담당 동아리가 지정되지 않은 계정이에요. 총무부에 문의해 주세요.</div>
      </div>
    );
  }
  if (clubId && Number(clubId) !== me.club_id) return <Navigate to="/manage" replace />;
  return (
    <>
      <ClubManager clubId={me.club_id} isAdmin={false} />
      <div className="container" style={{ marginTop: 24 }}>
        <button className="btn sm" onClick={() => setPw(true)}><Icon name="key" size={14} /> 비밀번호 변경</button>
      </div>
      {pw && <ChangePasswordModal onClose={() => setPw(false)} />}
    </>
  );
}
