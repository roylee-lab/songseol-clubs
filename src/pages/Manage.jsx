import { Navigate, useParams } from 'react-router-dom';
import { useApp } from '../store.jsx';
import { Emblem } from '../components/ui.jsx';
import ClubManager from './ClubManager.jsx';

export default function Manage() {
  const { me } = useApp();
  const { clubId } = useParams();

  if (me.role === 'admin') {
    if (!clubId) return <Navigate to="/admin/clubs" replace />;
    return <ClubManager clubId={Number(clubId)} isAdmin />;
  }
  if (!me.club_id) {
    return (
      <div className="wrap narrow">
        <div className="panel" style={{ marginTop: 30 }}>
          <div className="empty"><Emblem />담당 동아리가 지정되지 않은 계정입니다. 총무부에 문의하세요.</div>
        </div>
      </div>
    );
  }
  if (clubId && Number(clubId) !== me.club_id) return <Navigate to="/manage" replace />;
  return <ClubManager clubId={me.club_id} isAdmin={false} />;
}
