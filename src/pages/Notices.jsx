import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { rpc } from '../api.js';
import { useAction, useApp } from '../store.jsx';
import { Dialog, Emblem, Field, Icon, Loading } from '../components/ui.jsx';
import { Banner } from './Home.jsx';
import { fmtDate } from '../lib/format.js';

const fullDate = (v) => {
  const d = new Date(v);
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
};

// 총무부 공지 쓰기·고치기
export function NoticeEditor({ notice, onClose, onSaved }) {
  const [f, setF] = useState({ id: notice?.id, title: notice?.title || '', body: notice?.body || '', pinned: !!notice?.pinned });
  const [busy, run] = useAction();
  const save = async () => {
    const r = await run(() => rpc('admin.noticeSave', f), notice ? '공지를 수정했습니다.' : '공지를 등록했습니다.');
    if (r) onSaved(r.id);
  };
  return (
    <Dialog size="wide" title={notice ? '공지 수정' : '공지 작성'} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>취소</button><button className="btn primary" onClick={save} disabled={busy || !f.title.trim()}>{notice ? '수정' : '등록'}</button></>}>
      <div className="stack" style={{ gap: 14 }}>
        <Field label="제목"><input className="input" maxLength={100} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
        <Field label="내용"><textarea className="textarea" style={{ minHeight: 240 }} maxLength={5000} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} /></Field>
        <label className="check"><input type="checkbox" checked={f.pinned} onChange={(e) => setF({ ...f, pinned: e.target.checked })} />목록 맨 위에 고정</label>
      </div>
    </Dialog>
  );
}

export function NoticeList() {
  const { me, reload } = useApp();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [page, setPage] = useState(1);
  const [writing, setWriting] = useState(false);
  const load = useCallback(() => rpc('notices.list', { page }).then(setData).catch(() => setData({ items: [], total: 0 })), [page]);
  useEffect(() => { load(); }, [load]);
  const pages = data ? Math.max(1, Math.ceil(data.total / 20)) : 1;

  return (
    <>
      <Banner slim title="공지사항" />
      <div className="wrap narrow" style={{ marginTop: 20 }}>
        <div className="panel">
          <div className="panel-head">
            <h2>전체 {data?.total ?? 0}건</h2>
            {me?.role === 'admin' && <button className="btn sm primary" onClick={() => setWriting(true)}>공지 작성</button>}
          </div>
          {!data ? <Loading /> : data.items.length === 0 ? <div className="empty"><Emblem />등록된 공지가 없습니다.</div> : (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th style={{ width: 60 }} className="hide-sm">구분</th><th>제목</th><th style={{ width: 120 }} className="hide-sm">작성</th><th style={{ width: 100 }}>날짜</th></tr></thead>
                <tbody>
                  {data.items.map((n) => (
                    <tr key={n.id}>
                      <td className="hide-sm">{n.pinned ? <span className="tag solid">공지</span> : <span className="small muted">일반</span>}</td>
                      <td>{n.pinned && <span className="tag solid show-sm" style={{ marginRight: 6 }}>공지</span>}<Link to={`/notices/${n.id}`} className="strong">{n.title}</Link></td>
                      <td className="small sub nowrap hide-sm">{n.author_name}</td>
                      <td className="small muted nowrap">{fullDate(n.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        {pages > 1 && (
          <div className="row" style={{ justifyContent: 'center', marginTop: 14 }}>
            <button className="btn sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>이전</button>
            <span className="small muted">{page} / {pages}</span>
            <button className="btn sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>다음</button>
          </div>
        )}
      </div>
      {writing && <NoticeEditor onClose={() => setWriting(false)} onSaved={(nid) => { setWriting(false); reload(); navigate(`/notices/${nid}`); }} />}
    </>
  );
}

export function NoticeView() {
  const { id } = useParams();
  const { me, reload } = useApp();
  const navigate = useNavigate();
  const [n, setN] = useState(null);
  const [err, setErr] = useState(null);
  const [editing, setEditing] = useState(false);
  const [busy, run] = useAction();
  const load = useCallback(() => rpc('notices.get', { id }).then(setN).catch((e) => setErr(e.message)), [id]);
  useEffect(() => { load(); }, [load]);

  const remove = async () => {
    if (!confirm('이 공지를 삭제하시겠습니까?')) return;
    if (await run(() => rpc('admin.noticeDelete', { id }), '공지를 삭제했습니다.')) { reload(); navigate('/notices'); }
  };

  return (
    <div className="wrap narrow">
      <nav className="crumbs" aria-label="위치"><Link to="/notices">공지사항</Link><Icon name="chevron" size={12} /><span>상세</span></nav>
      <div className="panel article" style={{ marginTop: 12 }}>
        {err ? <p className="empty">{err}</p> : !n ? <Loading /> : (
          <>
            <div className="panel-head" style={{ display: 'block' }}>
              <div className="row">{n.pinned && <span className="tag solid">공지</span>}<h1>{n.title}</h1></div>
              <p className="meta">{n.author_name} | {fullDate(n.created_at)}{n.updated_at !== n.created_at && ` (수정 ${fmtDate(n.updated_at)})`}</p>
            </div>
            <div className="panel-body"><div className="body">{n.body || '내용 없음'}</div></div>
          </>
        )}
      </div>
      <div className="row between" style={{ marginTop: 14 }}>
        <Link to="/notices" className="btn">목록</Link>
        {me?.role === 'admin' && n && (
          <div className="row">
            <button className="btn" onClick={() => setEditing(true)}>수정</button>
            <button className="btn danger" onClick={remove} disabled={busy}>삭제</button>
          </div>
        )}
      </div>
      {editing && <NoticeEditor notice={n} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); reload(); load(); }} />}
    </div>
  );
}
