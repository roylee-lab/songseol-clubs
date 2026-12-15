import { Navigate, useParams } from 'react-router-dom';
import { useApp } from '../store.jsx';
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
        <div className="page-title"><h1>담당 동아리가 없어요</h1><p>이 계정에는 관리할 동아리가 지정되지 않았어요. 총무부에 문의해 주세요.</p></div>
      </div>
    );
  }
  if (clubId && Number(clubId) !== me.club_id) return <Navigate to="/manage" replace />;
  return <ClubManager clubId={me.club_id} isAdmin={false} />;
}
