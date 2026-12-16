import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, useParams } from 'react-router-dom';
import { rpc } from '../api.js';
import { useAction, useApp } from '../store.jsx';
import { Dialog, Emblem, Field, Icon, IssuedDialog, Loading, Thumb, Toggle } from '../components/ui.jsx';
import { Applicant, PrintHead } from './ClubManager.jsx';
import { NoticeEditor } from './Notices.jsx';
import { Banner } from './Home.jsx';
import { fmtDate, koSort, recruitPeriod, ROLE_LABEL, ROLE_ORDER, STATUS_LABEL } from '../lib/format.js';
import { exportAll, parseRosterFile } from '../lib/excel.js';

const TABS = [['', '현황'], ['clubs', '동아리'], ['accounts', '계정'], ['notices', '공지'], ['settings', '모집·메일'], ['data', '엑셀'], ['logs', '변경 기록']];

// 전체 현황을 받아 화면에서 쓰기 좋게 묶기
function useOverview() {
  const [ov, setOv] = useState(null);
  const [error, setError] = useState(null);
  const load = useCallback(async () => {
    try {
      setOv(await rpc('admin.overview'));
      setError(null);
    } catch (e) {
      setError(e.message);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const d = useMemo(() => {
    if (!ov) return null;
    const clubName = Object.fromEntries(ov.clubs.map((c) => [c.id, c.name]));
    // 학번은 해마다 다른 학생에게 다시 쓰일 수 있어 '학번+이름'으로 같은 사람을 판단
    const key = (x) => `${x.student_no}|${x.name}`;
    const memberClubs = new Map();
    ov.members.forEach((m) => memberClubs.set(key(m), [...(memberClubs.get(key(m)) || []), m.club_id]));
    const userApps = new Map();
    ov.applications.forEach((a) => userApps.set(a.user_id, [...(userApps.get(a.user_id) || []), a.club_id]));
    const apps = ov.applications.map((a) => ({
      ...a,
      enrolled: (memberClubs.get(key(a)) || []).includes(a.club_id),
      other_clubs: (memberClubs.get(key(a)) || []).filter((id) => id !== a.club_id).map((id) => clubName[id]),
      other_apps: (userApps.get(a.user_id) || []).filter((id) => id !== a.club_id).map((id) => clubName[id]),
    }));
    const order = (r) => (r === '부장' ? 0 : r === '차장' ? 1 : 2);
    const clubs = ov.clubs.map((c) => ({
      ...c,
      members: ov.members.filter((m) => m.club_id === c.id).sort((a, b) => order(a.role) - order(b.role) || a.student_no.localeCompare(b.student_no)),
      apps: apps.filter((a) => a.club_id === c.id),
    }));
    const duplicates = [...memberClubs.entries()].filter(([, ids]) => ids.length > 1)
      .map(([k, ids]) => ({ no: k.split('|')[0], name: k.split('|')[1], clubs: ids.map((id) => clubName[id]) }));
    return { clubs, apps, duplicates, clubName };
  }, [ov]);

  return { ov, d, error, reload: load };
}

// ───────── 현황 ─────────
function Overview({ ov, d, reload }) {
  const { settings } = useApp();
  const [q, setQ] = useState('');
  const [allMembers, setAllMembers] = useState(false);
  const [activeOnly, setActiveOnly] = useState(false);
  const [view, setView] = useState('grid');
  const [opened, setOpened] = useState(() => new Set());
  const [picked, setPicked] = useState(null);
  const [busy, run] = useAction();

  const count = (s) => d.apps.filter((a) => a.status === s).length;
  const applicants = new Set(d.apps.map((a) => a.user_id)).size;
  const term = q.trim();
  const hit = (p) => !!term && (p.name.includes(term) || p.student_no.includes(term));
  const found = term ? [
    ...ov.members.filter(hit).map((m) => ({ kind: 'member', ...m, club: d.clubName[m.club_id] })),
    ...d.apps.filter(hit).map((a) => ({ kind: 'app', ...a, club: d.clubName[a.club_id] })),
  ] : [];
  const clubs = activeOnly ? d.clubs.filter((c) => c.recruiting || c.apps.length) : d.clubs;
  const pickedApp = picked && d.apps.find((a) => a.id === picked);
  const toggleOpen = (id) => setOpened((p) => { const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id); return n; });

  return (
    <div className="stack" style={{ gap: 16 }}>
      <div className="panel no-print">
        <dl className="kpis">
          <div><dt>동아리</dt><dd>{d.clubs.length}</dd></div>
          <div><dt>등록 부원</dt><dd>{ov.members.length}</dd></div>
          <div><dt>{settings.cohort_label} 지원서</dt><dd>{d.apps.length}<small>{applicants}명</small></dd></div>
          <div><dt>심사 대기</dt><dd>{count('pending')}</dd></div>
          <div><dt>합격</dt><dd>{count('accepted')}</dd></div>
          <div><dt>일반 계정</dt><dd>{ov.counts.students}</dd></div>
        </dl>
      </div>

      <div className="toolbar no-print">
        <p className="small">
          <span className={`tag ${settings.recruit_active ? 'green' : 'outline'}`} style={{ marginRight: 8 }}>{settings.recruit_active ? '모집 기간' : '모집 기간 아님'}</span>
          <span className="sub">{recruitPeriod(settings) || '모집 기간 미설정'} | 결과 {settings.results_public ? '공개' : '비공개'}</span>{' '}
          <Link to="/admin/settings" className="link">변경</Link>
        </p>
        <div className="row">
          <button className="btn sm" onClick={() => window.print()}><Icon name="print" size={14} />인쇄</button>
          <button className="btn sm" disabled={busy} onClick={() => run(() => exportAll(ov, settings.cohort_label), '엑셀 파일을 만들었습니다.')}>
            <Icon name="download" size={14} />전체 엑셀
          </button>
        </div>
      </div>

      {d.duplicates.length > 0 && (
        <p className="note warn small no-print">
          두 동아리 이상 소속 {d.duplicates.length}명: {d.duplicates.map((x) => `${x.name}(${x.no}) ${x.clubs.join('/')}`).join(', ')}
        </p>
      )}

      <div className="toolbar no-print">
        <label className="search" style={{ width: 280 }}>
          <Icon name="search" size={16} />
          <span className="sr-only">학생 검색</span>
          <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="학번 또는 이름으로 학생 검색" />
        </label>
        <div className="row" style={{ gap: 16 }}>
          <Toggle checked={allMembers} onChange={setAllMembers} label="부원 명단 펼치기" />
          <Toggle checked={activeOnly} onChange={setActiveOnly} label="모집·지원 있는 동아리만" />
          <div className="seg view" role="group" aria-label="보기 방식">
            <button className={view === 'grid' ? 'on' : ''} aria-pressed={view === 'grid'} onClick={() => setView('grid')} aria-label="카드로 보기"><Icon name="grid" size={14} /></button>
            <button className={view === 'table' ? 'on' : ''} aria-pressed={view === 'table'} onClick={() => setView('table')} aria-label="표로 보기"><Icon name="list" size={14} /></button>
          </div>
        </div>
      </div>

      {term && (
        <div className="panel no-print">
          <div className="panel-head"><h3>"{term}" 검색 결과 {found.length}건</h3></div>
          <div className="panel-body">
            {found.length === 0 ? <p className="small muted">검색 결과가 없습니다.</p> : (
              <div className="names">
                {found.map((r) => r.kind === 'app' ? (
                  <button key={`a${r.id}`} className={`name ${r.status}`} onClick={() => setPicked(r.id)}>
                    <small>{r.student_no}</small>{r.name} | {r.club} 지원({STATUS_LABEL[r.status]})
                  </button>
                ) : (
                  <span key={`m${r.id}`} className="name"><small>{r.student_no}</small>{r.name} | {r.club} {r.role}</span>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <PrintHead title={`동아리별 현황 (${settings.cohort_label} 지원 ${d.apps.length}건)`} />
      {view === 'grid' ? (
        <div className="cells">
          {clubs.map((c) => {
            const n = { pending: 0, accepted: 0, rejected: 0 };
            c.apps.forEach((a) => n[a.status]++);
            const showMembers = allMembers || opened.has(c.id) || (term && c.members.some(hit));
            return (
              <section className="cell" key={c.id}>
                <header>
                  <h3>{c.name}</h3>
                  {c.recruiting && <span className="tag green">모집</span>}
                  <span className="grow" />
                  <Link to={`/manage/${c.id}`} className="btn sm no-print">관리</Link>
                </header>
                <div className="label">
                  지원 {c.apps.length}명
                  {c.apps.length > 0 && <span style={{ fontWeight: 500 }}>(심사 {n.pending} | 합격 {n.accepted} | 불합격 {n.rejected})</span>}
                </div>
                {c.apps.length > 0 && (
                  <div className="names">
                    {c.apps.map((a) => (
                      <button key={a.id} className={`name ${a.status} ${hit(a) ? 'hit' : ''}`} onClick={() => setPicked(a.id)}
                        title={`${STATUS_LABEL[a.status]}${a.other_apps.length ? ` | 중복 지원: ${a.other_apps.join(', ')}` : ''}`}>
                        <small>{a.student_no}</small>{a.name}{a.other_apps.length > 0 && <small>+{a.other_apps.length}</small>}
                      </button>
                    ))}
                  </div>
                )}
                <button className="label" style={{ border: 'none', background: 'none', padding: 0, cursor: 'pointer' }} onClick={() => toggleOpen(c.id)} aria-expanded={!!showMembers}>
                  부원 {c.members.length}명 <Icon name={showMembers ? 'minus' : 'plus'} size={12} />
                </button>
                {showMembers && (
                  <div className="names">
                    {c.members.map((m) => (
                      <span key={m.id} className={`name ${m.role !== '부원' ? 'chief' : ''} ${hit(m) ? 'hit' : ''}`}>
                        <small>{m.student_no}</small>{m.name}{m.role !== '부원' && <small>{m.role}</small>}
                      </span>
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      ) : (
        <div className="panel">
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>동아리</th><th className="num">부원</th><th className="num">지원</th><th className="num">심사</th><th className="num">합격</th><th className="num">불합격</th><th>모집</th><th>지원자</th><th className="no-print" /></tr></thead>
              <tbody>
                {clubs.map((c) => (
                  <tr key={c.id}>
                    <td className="strong nowrap">{c.name}</td>
                    <td className="num">{c.members.length}</td>
                    <td className="num">{c.apps.length}</td>
                    <td className="num">{c.apps.filter((a) => a.status === 'pending').length}</td>
                    <td className="num">{c.apps.filter((a) => a.status === 'accepted').length}</td>
                    <td className="num">{c.apps.filter((a) => a.status === 'rejected').length}</td>
                    <td>{c.recruiting ? <span className="tag green">모집</span> : ''}</td>
                    <td className="small">{c.apps.map((a) => a.name).join(', ')}</td>
                    <td className="no-print"><Link to={`/manage/${c.id}`} className="btn sm">관리</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {pickedApp && (
        <Dialog size="wide" title={`${pickedApp.name} (${pickedApp.student_no})`} subtitle={`${d.clubName[pickedApp.club_id]} 지원서`} onClose={() => setPicked(null)}>
          <div className="applist" style={{ margin: '0 -18px' }}><Applicant key={pickedApp.id + pickedApp.status} app={pickedApp} isAdmin defaultOpen onChanged={reload} /></div>
        </Dialog>
      )}
    </div>
  );
}

// ───────── 동아리 ─────────
function ClubsTab({ d, reload }) {
  const { reload: reloadApp } = useApp();
  const [busy, run] = useAction();
  const [f, setF] = useState({ name: '', category: '' });
  const create = async (e) => {
    e.preventDefault();
    if (await run(() => rpc('admin.clubCreate', f), `${f.name} 동아리를 추가했습니다.`)) {
      setF({ name: '', category: '' });
      reload();
      reloadApp();
    }
  };
  return (
    <div className="panel">
      <div className="panel-head">
        <form className="addbar" onSubmit={create}>
          <input className="input sm" style={{ width: 170 }} placeholder="동아리 이름" required aria-label="동아리 이름" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          <input className="input sm" style={{ width: 120 }} placeholder="분야" aria-label="분야" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} />
          <button className="btn sm primary" disabled={busy}>동아리 추가</button>
        </form>
        <span className="small muted">명단이 많으면 <Link to="/admin/data" className="link">엑셀</Link>로 가져오세요.</span>
      </div>
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>동아리</th><th>분야</th><th className="num">부원</th><th className="num">지원</th><th>모집</th><th>소개</th><th>로고</th><th>홍보물</th><th /></tr></thead>
          <tbody>
            {d.clubs.map((c) => (
              <tr key={c.id}>
                <td className="strong nowrap"><span className="row" style={{ gap: 10 }}><Thumb club={c} className="xs" />{c.name}</span></td>
                <td className="small">{c.category}</td>
                <td className="num">{c.members.length}</td>
                <td className="num">{c.apps.length}</td>
                <td>{c.recruiting ? <span className="tag green">모집</span> : <span className="small muted">-</span>}</td>
                <td className="small">{c.has_intro ? '등록' : <span className="muted">미등록</span>}</td>
                <td className="small">{c.logo_updated_at ? '등록' : <span className="muted">미등록</span>}</td>
                <td className="small">{c.poster_updated_at ? '등록' : <span className="muted">미등록</span>}</td>
                <td style={{ textAlign: 'right' }}><Link to={`/manage/${c.id}`} className="btn sm">관리</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ───────── 계정 ─────────
const ROLE_HELP = {
  student: '동아리 지원, 내 지원 현황',
  leader: '일반 권한 + 담당 동아리의 부원·지원자·소개 관리',
  admin: '동아리 부장 권한 + 모든 동아리, 계정, 모집 설정 관리',
};

// 권한을 올릴 때 확인 문구
function confirmRole(user, role) {
  if (role === user.role) return true;
  if (role === 'admin') return confirm(`${user.name}(${user.username})에게 총무부 권한을 줍니다.\n모든 동아리와 계정, 모집 설정을 관리할 수 있게 됩니다. 계속하시겠습니까?`);
  if (user.role === 'admin') return confirm(`${user.name}(${user.username})의 총무부 권한을 해제하시겠습니까?`);
  return true;
}

function UserDialog({ user, clubs, initialRole, onClose, onSaved }) {
  const [f, setF] = useState({ id: user.id, name: user.name, role: initialRole || user.role, club_id: user.club_id || '', student_no: user.student_no || '' });
  const [busy, run] = useAction();
  const save = async () => {
    if (!confirmRole(user, f.role)) return;
    if (await run(() => rpc('admin.userUpdate', f), '저장했습니다.')) { onSaved(); onClose(); }
  };
  return (
    <Dialog size="narrow" title={`계정 수정: ${user.username}`} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>취소</button><button className="btn primary" disabled={busy} onClick={save}>저장</button></>}>
      <div className="stack" style={{ gap: 14 }}>
        <Field label="이름"><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="권한" hint={ROLE_HELP[f.role]}>
          <select className="select" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>
            {ROLE_ORDER.map((k) => <option key={k} value={k}>{ROLE_LABEL[k]}</option>)}
          </select>
        </Field>
        <Field label={f.role === 'leader' ? '담당 동아리' : '소속 동아리 (선택)'}>
          <select className="select" value={f.club_id} onChange={(e) => setF({ ...f, club_id: e.target.value })}>
            <option value="">{f.role === 'leader' ? '선택' : '없음'}</option>
            {clubs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
        <Field label="학번 (선택)"><input className="input" maxLength={5} value={f.student_no} onChange={(e) => setF({ ...f, student_no: e.target.value })} /></Field>
      </div>
    </Dialog>
  );
}

// 부원 명단으로 계정 일괄 생성 (아이디·비밀번호 = gchs+학번)
function MemberAccounts({ onDone }) {
  const { toast } = useApp();
  const [info, setInfo] = useState(null);
  const [progress, setProgress] = useState(null);
  const [busy, run] = useAction();
  const load = useCallback(() => rpc('admin.memberAccounts', { dry: true }).then(setInfo).catch(() => {}), []);
  useEffect(() => { load(); }, [load]);
  const create = async () => {
    if (!confirm(`부원 계정 ${info.toCreate}개를 만듭니다.\n아이디와 임시 비밀번호는 모두 gchs+학번(예: gchs10726)입니다.`)) return;
    let made = 0;
    const ok = await run(async () => {
      for (;;) {
        const r = await rpc('admin.memberAccounts', { limit: 25 });
        made += r.created;
        setProgress({ made, remaining: r.remaining });
        if (r.remaining <= 0 || r.created === 0) break;
      }
    });
    if (made) toast(`부원 계정 ${made}개를 만들었습니다.`);
    setProgress(null);
    load();
    onDone();
    return ok;
  };
  return (
    <div className="panel">
      <div className="panel-head"><h3>부원 계정 일괄 생성</h3></div>
      <div className="panel-body stack" style={{ gap: 12 }}>
        <p className="small sub">
          부원 명단에 있는 학생마다 계정을 만들고 소속 동아리를 지정합니다. 아이디와 임시 비밀번호는 모두 <b>gchs+학번</b>(예: gchs10726)입니다.
          학생은 첫 로그인 때 이메일을 인증한 뒤 아이디와 비밀번호를 바꿔야 합니다.
        </p>
        {!info ? <p className="small muted">확인 중</p> : (
          <>
            <p className="small">명단 학생 {info.people}명 | 이미 계정 있음 {info.existing}명 | <b>새로 만들 계정 {info.toCreate}개</b></p>
            {info.conflicts.length > 0 && (
              <p className="note warn small">학번이 같은데 이름이 다른 학생 {info.conflicts.length}명은 만들지 않습니다. 명단을 확인하세요: {info.conflicts.join(', ')}</p>
            )}
            {progress && <p className="note small">만드는 중: {progress.made}개 완료, {progress.remaining}개 남음</p>}
            <div><button className="btn primary" disabled={busy || !info.toCreate} onClick={create}>{info.toCreate ? `계정 ${info.toCreate}개 만들기` : '만들 계정 없음'}</button></div>
            <p className="small muted">임시 비밀번호가 학번으로 짐작 가능하므로, 만든 뒤 바로 학생들에게 안내해 먼저 로그인하게 하세요. 아직 설정을 마치지 않은 계정은 아래 목록에 '임시 비밀번호'로 표시됩니다.</p>
          </>
        )}
      </div>
    </div>
  );
}

function AccountsTab({ clubs }) {
  const { me } = useApp();
  const [users, setUsers] = useState(null);
  const [role, setRole] = useState('all');
  const [q, setQ] = useState('');
  const [busy, run] = useAction();
  const [f, setF] = useState({ role: 'leader', username: '', name: '', student_no: '', club_id: '' });
  const [issued, setIssued] = useState(null);
  const [editing, setEditing] = useState(null);
  const load = useCallback(() => rpc('admin.users').then(setUsers).catch(() => setUsers([])), []);
  useEffect(() => { load(); }, [load]);

  const create = async (e) => {
    e.preventDefault();
    const r = await run(() => rpc('admin.userCreate', f));
    if (r) { setIssued(r); setF({ ...f, username: '', name: '', student_no: '' }); load(); }
  };
  const reset = async (u) => {
    if (!confirm(`${u.name}(${u.username})의 비밀번호를 초기화하시겠습니까?`)) return;
    const r = await run(() => rpc('admin.userResetPassword', { id: u.id }));
    if (r) { setIssued(r); load(); }
  };
  const [roleEdit, setRoleEdit] = useState(null);
  // 표에서 권한 바로 바꾸기. 부장으로 올릴 때 담당 동아리가 없으면 동아리를 고르는 창을 띄움
  const changeRole = async (u, role) => {
    if (role === 'leader' && !u.club_id) { setRoleEdit({ user: u, role }); return; }
    if (!confirmRole(u, role)) return;
    const payload = { id: u.id, name: u.name, role, club_id: u.club_id || '', student_no: u.student_no || '' };
    if (await run(() => rpc('admin.userUpdate', payload), `${u.name}: ${ROLE_LABEL[role]} 권한으로 변경했습니다.`)) load();
  };
  const remove = async (u) => {
    if (!confirm(`${u.name}(${u.username}) 계정을 삭제하시겠습니까?${u.app_count ? `\n이 학생의 지원서 ${u.app_count}건도 삭제됩니다.` : ''}`)) return;
    if (await run(() => rpc('admin.userDelete', { id: u.id }), '계정을 삭제했습니다.')) load();
  };

  if (!users) return <Loading />;
  const n = (r) => users.filter((u) => u.role === r).length;
  const list = users.filter((u) => (role === 'all' || u.role === role)
    && (!q || `${u.username} ${u.name} ${u.student_no || ''} ${u.club_name || ''} ${u.email || ''}`.includes(q.trim())));

  return (
    <div className="stack" style={{ gap: 16 }}>
      <MemberAccounts onDone={load} />
      <div className="panel">
        <div className="panel-head"><h3>계정 발급</h3></div>
        <div className="panel-body">
          <form className="addbar" onSubmit={create}>
            <select className="select sm" style={{ width: 120 }} value={f.role} aria-label="권한" onChange={(e) => setF({ ...f, role: e.target.value })}>
              {ROLE_ORDER.map((k) => <option key={k} value={k}>{ROLE_LABEL[k]}</option>)}
            </select>
            {f.role !== 'student' && <input className="input sm" style={{ width: 130 }} placeholder="아이디 (영문)" required aria-label="아이디" value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} />}
            <input className="input sm" style={{ width: 110 }} placeholder="이름" required aria-label="이름" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
            <input className="input sm" style={{ width: 90 }} placeholder="학번" required={f.role === 'student'} maxLength={5} aria-label="학번"
              value={f.student_no} onChange={(e) => setF({ ...f, student_no: e.target.value.replace(/\D/g, '') })} />
            <select className="select sm" style={{ width: 140 }} required={f.role === 'leader'} value={f.club_id} aria-label={f.role === 'leader' ? '담당 동아리' : '소속 동아리'} onChange={(e) => setF({ ...f, club_id: e.target.value })}>
              <option value="">{f.role === 'leader' ? '담당 동아리' : '소속 동아리 (선택)'}</option>
              {clubs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <button className="btn sm primary" disabled={busy}>발급</button>
          </form>
          <p className="small muted" style={{ marginTop: 8 }}>임시 비밀번호가 발급되며, 첫 로그인 때 이메일을 인증하고 비밀번호를 변경하게 됩니다. 일반 계정의 아이디는 학번입니다.</p>
        </div>
      </div>

      <div className="panel">
        <div className="panel-head">
          <div className="segtabs">
            {[['all', '전체', users.length], ['student', '일반', n('student')], ['leader', '동아리 부장', n('leader')], ['admin', '총무부', n('admin')]].map(([k, l, c]) => (
              <button key={k} className={role === k ? 'on' : ''} onClick={() => setRole(k)}>{l}<span className="n">{c}</span></button>
            ))}
          </div>
          <input className="input sm" style={{ width: 200 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder="아이디, 이름, 학번, 이메일" aria-label="계정 검색" />
        </div>
        {list.length === 0 ? <div className="empty">해당하는 계정이 없습니다.</div> : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>아이디</th><th>이름</th><th>권한</th><th>소속·담당</th><th>이메일</th><th className="num">지원</th><th>최근 로그인</th><th /></tr></thead>
              <tbody>
                {list.map((u) => (
                  <tr key={u.id}>
                    <td className="nowrap"><span className="strong">{u.username}</span>{u.locked && <span className="tag red" style={{ marginLeft: 6 }}>잠김</span>}</td>
                    <td className="nowrap">{u.name}{u.id === me.id && <span className="small muted"> (본인)</span>}</td>
                    <td>
                      <select className="select sm role-select" value={u.role} aria-label={`${u.username} 권한`}
                        disabled={u.id === me.id} title={u.id === me.id ? '자기 권한은 바꿀 수 없습니다' : ROLE_HELP[u.role]}
                        onChange={(e) => changeRole(u, e.target.value)}>
                        {ROLE_ORDER.map((k) => <option key={k} value={k}>{ROLE_LABEL[k]}</option>)}
                      </select>
                    </td>
                    <td className="small">{u.club_name || ''}</td>
                    <td className="small">{u.email ? <>{u.email}{!u.email_verified_at && <span className="muted"> (미인증)</span>}</> : <span className="muted">-</span>}</td>
                    <td className="num">{u.app_count || ''}</td>
                    <td className="small muted nowrap">{u.last_login_at ? fmtDate(u.last_login_at, true) : '-'}{u.must_change_password && <span className="tag amber" style={{ marginLeft: 6 }}>임시 비밀번호</span>}</td>
                    <td className="nowrap" style={{ textAlign: 'right' }}>
                      <button className="icon-btn" aria-label={`${u.username} 수정`} title="수정" onClick={() => setEditing(u)}><Icon name="edit" size={16} /></button>
                      <button className="icon-btn" aria-label={`${u.username} 비밀번호 초기화`} title="비밀번호 초기화" onClick={() => reset(u)}><Icon name="key" size={16} /></button>
                      {u.id !== me.id && <button className="icon-btn" aria-label={`${u.username} 삭제`} title="삭제" onClick={() => remove(u)}><Icon name="trash" size={16} /></button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {editing && <UserDialog user={editing} clubs={clubs} onClose={() => setEditing(null)} onSaved={load} />}
      {roleEdit && <UserDialog user={roleEdit.user} initialRole={roleEdit.role} clubs={clubs} onClose={() => setRoleEdit(null)} onSaved={load} />}
      <IssuedDialog issued={issued} onClose={() => setIssued(null)} />
    </div>
  );
}

// ───────── 공지 ─────────
function NoticesTab() {
  const { reload: reloadApp } = useApp();
  const [data, setData] = useState(null);
  const [editing, setEditing] = useState(null);
  const [busy, run] = useAction();
  const load = useCallback(() => rpc('notices.list', { page: 1 }).then(setData), []);
  useEffect(() => { load(); }, [load]);
  const open = async (id) => setEditing(await rpc('notices.get', { id }));
  const remove = async (n) => {
    if (!confirm(`"${n.title}" 공지를 삭제하시겠습니까?`)) return;
    if (await run(() => rpc('admin.noticeDelete', { id: n.id }), '삭제했습니다.')) { load(); reloadApp(); }
  };
  return (
    <div className="panel">
      <div className="panel-head"><h3>공지 {data?.total ?? 0}건</h3><button className="btn sm primary" onClick={() => setEditing({})}>공지 작성</button></div>
      {!data ? <Loading /> : data.items.length === 0 ? <div className="empty"><Emblem />등록된 공지가 없습니다.</div> : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>제목</th><th className="hide-sm">작성</th><th className="hide-sm">날짜</th><th /></tr></thead>
            <tbody>
              {data.items.map((n) => (
                <tr key={n.id}>
                  <td>{n.pinned && <span className="tag solid" style={{ marginRight: 6 }}>고정</span>}<Link to={`/notices/${n.id}`} className="strong">{n.title}</Link></td>
                  <td className="small sub nowrap hide-sm">{n.author_name}</td>
                  <td className="small muted nowrap hide-sm">{fmtDate(n.created_at)}</td>
                  <td className="nowrap" style={{ textAlign: 'right' }}>
                    <button className="btn sm" onClick={() => open(n.id)}>수정</button>{' '}
                    <button className="btn sm danger" disabled={busy} onClick={() => remove(n)}>삭제</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {editing && <NoticeEditor notice={editing.id ? editing : null} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); reloadApp(); }} />}
    </div>
  );
}

// ───────── 모집·메일 ─────────
function MailPanel() {
  const { me } = useApp();
  const [status, setStatus] = useState(null);
  const [to, setTo] = useState(me.email_verified ? me.email : '');
  const [busy, run] = useAction();
  useEffect(() => { rpc('admin.mailStatus').then(setStatus).catch(() => {}); }, []);
  return (
    <div className="panel">
      <div className="panel-head"><h3>메일 발송</h3>{status && <span className={`tag ${status.configured ? 'green' : 'amber'}`}>{status.configured ? '설정됨' : '미설정'}</span>}</div>
      <div className="panel-body stack">
        {!status ? <p className="small muted">확인 중</p> : status.configured ? (
          <>
            <dl className="info">
              <div><dt>보내는 주소</dt><dd className="small">{status.from}</dd></div>
              <div><dt>서버</dt><dd className="small">{status.host}</dd></div>
            </dl>
            <div className="row">
              <input className="input sm grow" type="email" value={to} onChange={(e) => setTo(e.target.value)} placeholder="받는 주소" aria-label="시험 메일 받는 주소" />
              <button className="btn sm" disabled={busy || !to} onClick={() => run(() => rpc('admin.mailTest', { to }), `${to}로 시험 메일을 보냈습니다.`)}>시험 발송</button>
            </div>
          </>
        ) : (
          <p className="note warn small">Vercel 환경변수에 SMTP_USER(Gmail 주소)와 SMTP_PASS(앱 비밀번호)를 등록한 뒤 다시 배포하세요.</p>
        )}
      </div>
    </div>
  );
}

function SettingsTab() {
  const { reload: reloadApp } = useApp();
  const [f, setF] = useState(null);
  const [busy, run] = useAction();
  useEffect(() => {
    rpc('admin.settings').then((s) => setF({ ...s, recruit_start: s.recruit_start || '', recruit_end: s.recruit_end || '' }));
  }, []);
  if (!f) return <Loading />;
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const save = async (e) => {
    e.preventDefault();
    if (await run(() => rpc('admin.settingsUpdate', f), '설정을 저장했습니다.')) reloadApp();
  };
  return (
    <div className="split">
      <form className="panel" onSubmit={save}>
        <div className="panel-head"><h3>모집 설정</h3><Toggle checked={f.recruit_open} onChange={(v) => setF({ ...f, recruit_open: v })} label="지원 접수" /></div>
        <div className="panel-body stack" style={{ gap: 16 }}>
          <div className="form-grid">
            <Field label="모집 기수"><input className="input" value={f.cohort_label} onChange={set('cohort_label')} /></Field>
            <Field label="1인당 지원 가능 수"><input className="input" type="number" min={1} max={30} value={f.max_applications} onChange={set('max_applications')} /></Field>
            <Field label="시작일" hint="비워 두면 즉시 시작"><input className="input" type="date" value={f.recruit_start} onChange={set('recruit_start')} /></Field>
            <Field label="마감일" hint="이날까지 지원 가능"><input className="input" type="date" value={f.recruit_end} onChange={set('recruit_end')} /></Field>
            <Field label="모집 안내문" hint="모집 안내 페이지에 표시" className="full">
              <textarea className="textarea" maxLength={3000} value={f.notice} onChange={set('notice')} />
            </Field>
          </div>
          <p className="note small">학생은 지원 접수가 켜져 있고, 오늘이 기간 안이며, 해당 동아리가 모집을 켰을 때만 지원할 수 있습니다.</p>
          <div className="stack" style={{ gap: 14, borderTop: '1px solid var(--border-weak)', paddingTop: 16 }}>
            <Toggle checked={f.results_public} onChange={(v) => setF({ ...f, results_public: v })} label="합격 결과 공개" />
            <p className="small muted" style={{ marginTop: -6 }}>공개 전에는 학생에게 모두 '심사 중'으로 표시됩니다.</p>
            <Toggle checked={f.signup_open} onChange={(v) => setF({ ...f, signup_open: v })} label="학생 회원가입 허용" />
            <Field label="가입 코드" hint="입력하면 이 코드를 아는 학생만 가입할 수 있습니다. 반 공지로만 안내하세요.">
              <input className="input" maxLength={30} value={f.signup_code} onChange={set('signup_code')} placeholder="비워 두면 코드 없이 가입" />
            </Field>
          </div>
          <div><button className="btn primary" disabled={busy}>저장</button></div>
        </div>
      </form>
      <MailPanel />
    </div>
  );
}

// ───────── 엑셀 ─────────
function DataTab({ ov, d, reload }) {
  const { settings, reload: reloadApp, toast } = useApp();
  const [busy, run] = useAction();
  const [parsed, setParsed] = useState(null);
  const [mode, setMode] = useState('merge');
  const [result, setResult] = useState(null);
  const fileRef = useRef(null);
  const existing = new Map(d.clubs.map((c) => [c.name, c.members.length]));
  const total = parsed?.clubs.reduce((s, c) => s + c.members.length, 0) || 0;
  const newClubs = parsed ? parsed.clubs.filter((c) => !existing.has(c.name)).length : 0;

  const pick = async (file) => {
    if (!file) return;
    setResult(null);
    const r = await run(() => parseRosterFile(file));
    if (r) setParsed({ ...r, fileName: file.name });
  };
  const apply = async () => {
    const r = await run(() => rpc('admin.import', { mode, clubs: parsed.clubs }), '명단을 반영했습니다.');
    if (r) { setResult(r); setParsed(null); reload(); reloadApp(); }
  };
  const clearApps = async () => {
    const typed = prompt("모든 지원서를 삭제합니다. 먼저 엑셀로 백업하세요.\n계속하려면 '전체 삭제'를 입력하세요.");
    if (typed == null) return;
    const r = await run(() => rpc('admin.clearApplications', { confirm: typed }));
    if (r) { toast(`지원서 ${r.removed}건을 삭제했습니다.`); reload(); }
  };

  return (
    <div className="split">
      <div className="panel">
        <div className="panel-head"><h3>명단 엑셀 가져오기</h3></div>
        <div className="panel-body stack" style={{ gap: 14 }}>
          <p className="small sub">총무부 명단 양식(1행 동아리 이름, 2행 학번·이름)과 이 사이트에서 내려받은 '부원 상세' 시트를 읽을 수 있습니다. 없는 동아리는 새로 만듭니다.</p>
          <button className="dropzone" onClick={() => fileRef.current?.click()}>
            <Icon name="upload" size={22} />
            <p style={{ marginTop: 8, color: 'var(--text)', fontWeight: 600 }}>{parsed ? parsed.fileName : '.xlsx 파일 선택'}</p>
            <p className="small">반영 버튼을 누르기 전에는 저장되지 않습니다.</p>
          </button>
          <input ref={fileRef} type="file" accept=".xlsx" hidden onChange={(e) => { pick(e.target.files[0]); e.target.value = ''; }} />

          {parsed && (
            <>
              <p className="note small">'{parsed.sheet}' 시트: 동아리 {parsed.clubs.length}개, 학생 {total}명{newClubs > 0 && `, 새 동아리 ${newClubs}개`}</p>
              {parsed.errors.length > 0 && <p className="note warn small">제외된 칸 {parsed.errors.length}개: {parsed.errors.slice(0, 4).join(' / ')}{parsed.errors.length > 4 ? ' 외' : ''}</p>}
              <div className="table-wrap" style={{ maxHeight: 300, overflowY: 'auto', border: '1px solid var(--border-weak)', borderRadius: 6 }}>
                <table className="table">
                  <thead><tr><th>동아리</th><th className="num">파일</th><th className="num">현재</th><th /></tr></thead>
                  <tbody>
                    {parsed.clubs.map((c) => (
                      <tr key={c.name}>
                        <td className="strong">{c.name}</td>
                        <td className="num">{c.members.length}</td>
                        <td className="num">{existing.get(c.name) ?? '-'}</td>
                        <td className="small">{existing.has(c.name) ? '' : <span className="tag blue">신규</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <fieldset className="stack" style={{ border: 'none', padding: 0, margin: 0, gap: 8 }}>
                <legend className="sr-only">가져오기 방식</legend>
                <label className="check"><input type="radio" checked={mode === 'merge'} onChange={() => setMode('merge')} /><span><b>추가</b>: 파일의 학생을 추가하고 이름을 갱신합니다. 기존 부원은 유지합니다.</span></label>
                <label className="check"><input type="radio" checked={mode === 'replace'} onChange={() => setMode('replace')} /><span><b>교체</b>: 파일에 있는 동아리는 명단을 파일과 똑같이 맞춥니다. (새 학년 명단용)</span></label>
              </fieldset>
              <div className="row end">
                <button className="btn" onClick={() => setParsed(null)}>취소</button>
                <button className={`btn ${mode === 'replace' ? 'danger fill' : 'primary'}`} disabled={busy} onClick={apply}>{mode === 'replace' ? '교체 실행' : '추가 실행'}</button>
              </div>
            </>
          )}
          {result && <p className="note ok">반영 완료: 새 동아리 {result.createdClubs}개, 추가 {result.added}명, 수정 {result.updated}명, 삭제 {result.removed}명</p>}
        </div>
      </div>

      <div className="stack" style={{ gap: 16 }}>
        <div className="panel">
          <div className="panel-head"><h3>엑셀 내려받기</h3></div>
          <div className="panel-body stack">
            <p className="small sub">동아리 명단(기존 양식), 부원 상세, {settings.cohort_label} 지원자, 요약 시트</p>
            <button className="btn primary" disabled={busy} onClick={() => run(() => exportAll(ov, settings.cohort_label), '엑셀 파일을 만들었습니다.')}>
              <Icon name="download" size={15} />전체 엑셀 내려받기
            </button>
          </div>
        </div>
        <div className="panel danger-zone">
          <div className="panel-body stack">
            <h3>지원서 전체 삭제</h3>
            <p className="small muted">다음 모집 전에 지원서 {ov.applications.length}건을 삭제합니다. 부원 명단과 계정은 유지됩니다.</p>
            <button className="btn sm danger" disabled={busy || !ov.applications.length} onClick={clearApps}>전체 삭제</button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ───────── 변경 기록 ─────────
function LogsTab({ clubs }) {
  const [rows, setRows] = useState(null);
  const [club, setClub] = useState('');
  useEffect(() => {
    setRows(null);
    rpc('admin.logs', { club_id: club || undefined }).then(setRows).catch(() => setRows([]));
  }, [club]);
  const when = (v) => { const d = new Date(v); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
  return (
    <div className="panel">
      <div className="panel-head">
        <h3>변경 기록</h3>
        <select className="select sm" style={{ width: 160 }} value={club} onChange={(e) => setClub(e.target.value)} aria-label="동아리 선택">
          <option value="">전체</option>
          {clubs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>
      {!rows ? <Loading /> : rows.length === 0 ? <div className="empty"><Emblem />기록이 없습니다.</div> : (
        <div>
          {rows.map((r) => (
            <div className="log-row" key={r.id}>
              <span className="small muted num">{when(r.created_at)}</span>
              <span className="small">{r.actor_name}<span className="muted"> ({ROLE_LABEL[r.actor_role] || '-'})</span></span>
              <span className="small"><b>{r.action}</b>{r.club_name && <span className="tag" style={{ margin: '0 6px' }}>{r.club_name}</span>} <span className="sub">{r.detail}</span></span>
            </div>
          ))}
        </div>
      )}
      <p className="small muted" style={{ padding: '10px 18px', borderTop: '1px solid var(--border-weak)' }}>최근 300건까지 표시합니다.</p>
    </div>
  );
}

export default function Admin() {
  const { tab = '' } = useParams();
  const { ov, d, error, reload } = useOverview();
  const sortedClubs = ov ? [...ov.clubs].sort((a, b) => koSort(a.name, b.name)) : [];
  return (
    <>
      <div className="no-print"><Banner slim title="총무부 관리" lead="동아리, 부원 명단, 지원 현황 관리" /></div>
      <div className="wrap" style={{ marginTop: 16 }}>
        <nav className="tabs" aria-label="총무부 메뉴">
          {TABS.map(([k, label]) => <NavLink key={k} to={k ? `/admin/${k}` : '/admin'} end>{label}</NavLink>)}
        </nav>
        {error && <p className="note danger">{error}</p>}
        {!d ? <Loading /> : (
          <>
            {tab === '' && <Overview ov={ov} d={d} reload={reload} />}
            {tab === 'clubs' && <ClubsTab d={d} reload={reload} />}
            {tab === 'accounts' && <AccountsTab clubs={sortedClubs} />}
            {tab === 'notices' && <NoticesTab />}
            {tab === 'settings' && <SettingsTab />}
            {tab === 'data' && <DataTab ov={ov} d={d} reload={reload} />}
            {tab === 'logs' && <LogsTab clubs={sortedClubs} />}
          </>
        )}
      </div>
    </>
  );
}
