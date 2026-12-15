import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, useParams } from 'react-router-dom';
import { rpc } from '../api.js';
import { useAction, useApp } from '../store.jsx';
import { Dialog, Field, Icon, IssuedDialog, Loading, Toggle } from '../components/ui.jsx';
import { Applicant } from './ClubManager.jsx';
import { fmtDate, koSort, recruitPeriod, ROLE_LABEL, STATUS_LABEL } from '../lib/format.js';
import { exportAll, parseRosterFile } from '../lib/excel.js';

const TABS = [['', '한눈에 보기'], ['clubs', '동아리'], ['accounts', '계정'], ['settings', '모집과 메일'], ['data', '엑셀']];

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

// ───────── 한눈에 보기 ─────────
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
    <div className="stack" style={{ gap: 24 }}>
      <dl className="figures">
        <div><dt>동아리</dt><dd>{d.clubs.length}</dd></div>
        <div><dt>등록 부원</dt><dd>{ov.members.length}</dd></div>
        <div className="hl"><dt>{settings.cohort_label} 지원서</dt><dd>{d.apps.length}<small>{applicants}명</small></dd></div>
        <div><dt>심사할 것</dt><dd>{count('pending')}</dd></div>
        <div><dt>합격</dt><dd>{count('accepted')}</dd></div>
        <div><dt>가입한 학생</dt><dd>{ov.counts.students}</dd></div>
      </dl>

      <div className="toolbar">
        <p className="small">
          {settings.recruit_active ? <span className="tag open" style={{ marginRight: 8 }}>모집 기간</span> : <span className="tag line" style={{ marginRight: 8 }}>모집 기간 아님</span>}
          <span className="muted">{recruitPeriod(settings) || '모집 기간을 정하지 않았어요'}. 결과는 {settings.results_public ? '공개 중' : '비공개'}.</span>{' '}
          <Link to="/admin/settings" className="link">바꾸기</Link>
        </p>
        <button className="btn sm" disabled={busy} onClick={() => run(() => exportAll(ov, settings.cohort_label), '엑셀 파일을 만들었어요.')}>
          <Icon name="download" size={14} /> 전체 엑셀
        </button>
      </div>

      {d.duplicates.length > 0 && (
        <p className="note warn small">
          두 동아리 이상에 들어 있는 학생 {d.duplicates.length}명: {d.duplicates.map((x) => `${x.name}(${x.no}) ${x.clubs.join('/')}`).join(', ')}
        </p>
      )}

      <div className="toolbar">
        <label className="search" style={{ width: 280 }}>
          <Icon name="search" size={16} />
          <span className="sr-only">학생 찾기</span>
          <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="학번이나 이름으로 학생 찾기" />
        </label>
        <div className="row" style={{ gap: 18 }}>
          <Toggle checked={allMembers} onChange={setAllMembers} label="부원 명단 펼치기" />
          <Toggle checked={activeOnly} onChange={setActiveOnly} label="모집·지원 있는 곳만" />
          <div className="seg view" role="group" aria-label="보기 방식">
            <button className={view === 'grid' ? 'on' : ''} aria-pressed={view === 'grid'} onClick={() => setView('grid')} aria-label="칸으로 보기"><Icon name="grid" size={14} /></button>
            <button className={view === 'table' ? 'on' : ''} aria-pressed={view === 'table'} onClick={() => setView('table')} aria-label="표로 보기"><Icon name="list" size={14} /></button>
          </div>
        </div>
      </div>

      {term && (
        <div className="panel tinted">
          <p className="small" style={{ marginBottom: 10 }}><b>{term}</b> 검색 결과 {found.length}건</p>
          {found.length === 0 ? <p className="small muted">찾는 학생이 없어요.</p> : (
            <div className="names">
              {found.map((r) => r.kind === 'app' ? (
                <button key={`a${r.id}`} className={`name ${r.status}`} onClick={() => setPicked(r.id)}>
                  <small>{r.student_no}</small>{r.name}, {r.club} 지원({STATUS_LABEL[r.status]})
                </button>
              ) : (
                <span key={`m${r.id}`} className="name"><small>{r.student_no}</small>{r.name}, {r.club} {r.role}</span>
              ))}
            </div>
          )}
        </div>
      )}

      {view === 'grid' ? (
        <div className="clubgrid">
          {clubs.map((c) => {
            const n = { pending: 0, accepted: 0, rejected: 0 };
            c.apps.forEach((a) => n[a.status]++);
            const showMembers = allMembers || opened.has(c.id) || (term && c.members.some(hit));
            return (
              <section className="clubcell" key={c.id}>
                <header>
                  <h3>{c.name}</h3>
                  {c.recruiting && <span className="tag open">모집</span>}
                  <span className="grow" />
                  <Link to={`/manage/${c.id}`} className="link small">관리</Link>
                </header>
                <div className="sub">
                  신입 지원 {c.apps.length}
                  {c.apps.length > 0 && <span style={{ fontWeight: 400 }}>심사 {n.pending}, 합격 {n.accepted}, 불합격 {n.rejected}</span>}
                </div>
                {c.apps.length > 0 && (
                  <div className="names">
                    {c.apps.map((a) => (
                      <button key={a.id} className={`name ${a.status} ${hit(a) ? 'hit' : ''}`} onClick={() => setPicked(a.id)}
                        title={`${STATUS_LABEL[a.status]}${a.other_apps.length ? `, ${a.other_apps.join(', ')}에도 지원` : ''}`}>
                        <small>{a.student_no}</small>{a.name}{a.other_apps.length > 0 && <small>+{a.other_apps.length}</small>}
                      </button>
                    ))}
                  </div>
                )}
                <button className="sub" style={{ border: 'none', background: 'none', padding: 0, cursor: 'pointer' }} onClick={() => toggleOpen(c.id)} aria-expanded={!!showMembers}>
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
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>동아리</th><th className="num">부원</th><th className="num">지원</th><th className="num">심사</th><th className="num">합격</th><th className="num">불합격</th><th>모집</th><th>지원자</th><th /></tr></thead>
            <tbody>
              {clubs.map((c) => (
                <tr key={c.id}>
                  <td className="club-name nowrap">{c.name}</td>
                  <td className="num">{c.members.length}</td>
                  <td className="num">{c.apps.length}</td>
                  <td className="num">{c.apps.filter((a) => a.status === 'pending').length}</td>
                  <td className="num">{c.apps.filter((a) => a.status === 'accepted').length}</td>
                  <td className="num">{c.apps.filter((a) => a.status === 'rejected').length}</td>
                  <td>{c.recruiting ? <span className="tag open">모집</span> : ''}</td>
                  <td className="small">{c.apps.map((a) => a.name).join(', ')}</td>
                  <td><Link to={`/manage/${c.id}`} className="link small">관리</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {pickedApp && (
        <Dialog size="wide" title={`${pickedApp.name} ${pickedApp.student_no}`} subtitle={`${d.clubName[pickedApp.club_id]} 지원서`} onClose={() => setPicked(null)}>
          <div className="applist"><Applicant key={pickedApp.id + pickedApp.status} app={pickedApp} isAdmin defaultOpen onChanged={reload} /></div>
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
    if (await run(() => rpc('admin.clubCreate', f), `${f.name}을(를) 만들었어요.`)) {
      setF({ name: '', category: '' });
      reload();
      reloadApp();
    }
  };
  return (
    <div className="stack" style={{ gap: 20 }}>
      <form className="addbar" onSubmit={create}>
        <input className="input sm" style={{ width: 180 }} placeholder="새 동아리 이름" required aria-label="새 동아리 이름" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <input className="input sm" style={{ width: 130 }} placeholder="분야" aria-label="분야" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} />
        <button className="btn sm primary" disabled={busy}>동아리 만들기</button>
        <span className="grow" />
        <span className="small muted">명단이 많으면 <Link to="/admin/data" className="link">엑셀</Link>로 한 번에 불러오세요.</span>
      </form>
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>동아리</th><th>분야</th><th className="num">부원</th><th className="num">지원</th><th>모집</th><th>소개</th><th>홍보물</th><th /></tr></thead>
          <tbody>
            {d.clubs.map((c) => (
              <tr key={c.id}>
                <td className="club-name nowrap">{c.name}</td>
                <td className="small">{c.category}</td>
                <td className="num">{c.members.length}</td>
                <td className="num">{c.apps.length}</td>
                <td>{c.recruiting ? <span className="tag open">모집</span> : ''}</td>
                <td className="small">{c.has_intro ? '있음' : <span className="muted">없음</span>}</td>
                <td className="small">{c.poster_updated_at ? '있음' : <span className="muted">없음</span>}</td>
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
function UserDialog({ user, clubs, onClose, onSaved }) {
  const [f, setF] = useState({ id: user.id, name: user.name, role: user.role, club_id: user.club_id || '', student_no: user.student_no || '' });
  const [busy, run] = useAction();
  const save = async () => {
    if (await run(() => rpc('admin.userUpdate', f), '저장했어요.')) { onSaved(); onClose(); }
  };
  return (
    <Dialog size="narrow" title={user.username} subtitle="계정 정보 고치기" onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>취소</button><button className="btn primary" disabled={busy} onClick={save}>저장</button></>}>
      <div className="stack" style={{ gap: 14 }}>
        <Field label="이름"><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="권한">
          <select className="select" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>
            {Object.entries(ROLE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </Field>
        {f.role === 'leader' && (
          <Field label="담당 동아리">
            <select className="select" value={f.club_id} onChange={(e) => setF({ ...f, club_id: e.target.value })}>
              <option value="">고르기</option>
              {clubs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
        )}
        <Field label="학번" hint="선택"><input className="input" maxLength={5} value={f.student_no} onChange={(e) => setF({ ...f, student_no: e.target.value })} /></Field>
      </div>
    </Dialog>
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
    if (!confirm(`${u.name}(${u.username})의 비밀번호를 초기화할까요?`)) return;
    const r = await run(() => rpc('admin.userResetPassword', { id: u.id }));
    if (r) { setIssued(r); load(); }
  };
  const remove = async (u) => {
    if (!confirm(`${u.name}(${u.username}) 계정을 지울까요?${u.app_count ? `\n이 학생이 낸 지원서 ${u.app_count}건도 함께 지워져요.` : ''}`)) return;
    if (await run(() => rpc('admin.userDelete', { id: u.id }), '계정을 지웠어요.')) load();
  };

  if (!users) return <Loading />;
  const n = (r) => users.filter((u) => u.role === r).length;
  const list = users.filter((u) => (role === 'all' || u.role === role)
    && (!q || `${u.username} ${u.name} ${u.student_no || ''} ${u.club_name || ''} ${u.email || ''}`.includes(q.trim())));

  return (
    <div className="stack" style={{ gap: 20 }}>
      <form className="addbar" onSubmit={create}>
        <select className="select sm" style={{ width: 120 }} value={f.role} aria-label="권한" onChange={(e) => setF({ ...f, role: e.target.value })}>
          <option value="leader">동아리 부장</option>
          <option value="admin">총무부</option>
          <option value="student">학생</option>
        </select>
        {f.role !== 'student' && <input className="input sm" style={{ width: 130 }} placeholder="아이디 (영문)" required aria-label="아이디" value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} />}
        <input className="input sm" style={{ width: 110 }} placeholder="이름" required aria-label="이름" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <input className="input sm" style={{ width: 90 }} placeholder="학번" required={f.role === 'student'} maxLength={5} aria-label="학번"
          value={f.student_no} onChange={(e) => setF({ ...f, student_no: e.target.value.replace(/\D/g, '') })} />
        {f.role === 'leader' && (
          <select className="select sm" style={{ width: 140 }} required value={f.club_id} aria-label="담당 동아리" onChange={(e) => setF({ ...f, club_id: e.target.value })}>
            <option value="">담당 동아리</option>
            {clubs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        )}
        <button className="btn sm primary" disabled={busy}>계정 만들기</button>
      </form>

      <div className="toolbar">
        <div className="tabs">
          {[['all', '전체', users.length], ['admin', '총무부', n('admin')], ['leader', '부장', n('leader')], ['student', '학생', n('student')]].map(([k, l, c]) => (
            <button key={k} className={role === k ? 'on' : ''} onClick={() => setRole(k)}>{l}<span className="n">{c}</span></button>
          ))}
        </div>
        <input className="input sm" style={{ width: 200 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder="아이디, 이름, 학번" aria-label="계정 검색" />
      </div>

      {list.length === 0 ? <p className="empty">해당하는 계정이 없어요.</p> : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>아이디</th><th>이름</th><th>권한</th><th>담당</th><th>이메일</th><th className="num">지원</th><th>최근 로그인</th><th /></tr></thead>
            <tbody>
              {list.map((u) => (
                <tr key={u.id}>
                  <td className="nowrap"><b>{u.username}</b>{u.locked && <span className="tag danger" style={{ marginLeft: 6 }}>잠김</span>}</td>
                  <td className="nowrap">{u.name}{u.id === me.id && <span className="small muted"> (나)</span>}</td>
                  <td className="small">{ROLE_LABEL[u.role]}</td>
                  <td className="small">{u.club_name || ''}</td>
                  <td className="small">{u.email_verified_at ? u.email : <span className="muted">없음</span>}</td>
                  <td className="num">{u.role === 'student' ? u.app_count : ''}</td>
                  <td className="small muted nowrap">{u.last_login_at ? fmtDate(u.last_login_at, true) : ''}{u.must_change_password && <span className="tag line" style={{ marginLeft: 6 }}>임시 비번</span>}</td>
                  <td className="nowrap" style={{ textAlign: 'right' }}>
                    <button className="icon-btn" aria-label={`${u.username} 고치기`} onClick={() => setEditing(u)}><Icon name="edit" size={16} /></button>
                    <button className="icon-btn" aria-label={`${u.username} 비밀번호 초기화`} onClick={() => reset(u)}><Icon name="key" size={16} /></button>
                    {u.id !== me.id && <button className="icon-btn" aria-label={`${u.username} 지우기`} onClick={() => remove(u)}><Icon name="trash" size={16} /></button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {editing && <UserDialog user={editing} clubs={clubs} onClose={() => setEditing(null)} onSaved={load} />}
      <IssuedDialog issued={issued} onClose={() => setIssued(null)} />
    </div>
  );
}

// ───────── 모집과 메일 ─────────
function MailPanel() {
  const { me } = useApp();
  const [status, setStatus] = useState(null);
  const [to, setTo] = useState(me.email || '');
  const [busy, run] = useAction();
  useEffect(() => { rpc('admin.mailStatus').then(setStatus).catch(() => {}); }, []);
  if (!status) return null;
  return (
    <div className="stack">
      <h3 className="section-title" style={{ margin: 0 }}>메일 발송</h3>
      {status.configured ? (
        <>
          <p className="small">보내는 주소 <b>{status.from}</b> ({status.host})</p>
          <div className="row">
            <input className="input sm grow" type="email" value={to} onChange={(e) => setTo(e.target.value)} placeholder="받을 주소" aria-label="시험 메일 받을 주소" />
            <button className="btn sm" disabled={busy || !to} onClick={() => run(() => rpc('admin.mailTest', { to }), `${to}(으)로 시험 메일을 보냈어요.`)}>시험 메일</button>
          </div>
        </>
      ) : (
        <p className="note warn small">아직 설정되지 않았어요. Vercel 환경변수에 SMTP_USER(Gmail 주소)와 SMTP_PASS(앱 비밀번호)를 넣고 다시 배포하면 켜져요.</p>
      )}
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
    if (await run(() => rpc('admin.settingsUpdate', f), '설정을 저장했어요.')) reloadApp();
  };
  return (
    <div className="split">
      <form className="stack" onSubmit={save} style={{ gap: 20 }}>
        <Toggle checked={f.recruit_open} onChange={(v) => setF({ ...f, recruit_open: v })} label="지원서 받기" />
        <div className="form-grid">
          <Field label="모집 기수"><input className="input" value={f.cohort_label} onChange={set('cohort_label')} /></Field>
          <Field label="한 사람당 지원 가능 수"><input className="input" type="number" min={1} max={30} value={f.max_applications} onChange={set('max_applications')} /></Field>
          <Field label="시작일" hint="비워 두면 바로 시작"><input className="input" type="date" value={f.recruit_start} onChange={set('recruit_start')} /></Field>
          <Field label="마감일" hint="이날까지 지원 가능"><input className="input" type="date" value={f.recruit_end} onChange={set('recruit_end')} /></Field>
          <Field label="모집 안내문" hint="첫 화면과 모집 페이지에 보여요" className="full">
            <textarea className="textarea" maxLength={3000} value={f.notice} onChange={set('notice')}
              placeholder={'94기 동아리 모집은 3월 3일(화)부터 10일(화)까지예요.\n면접 일정은 동아리마다 따로 알려 줘요.'} />
          </Field>
        </div>
        <p className="note small">학생은 '지원서 받기'가 켜져 있고, 오늘이 기간 안이고, 그 동아리가 모집을 켰을 때만 지원할 수 있어요.</p>
        <div className="stack" style={{ gap: 16, borderTop: '1px solid var(--line)', paddingTop: 20 }}>
          <Toggle checked={f.results_public} onChange={(v) => setF({ ...f, results_public: v })} label="합격 결과 공개" />
          <p className="small muted" style={{ marginTop: -8 }}>끄면 학생에게는 모두 '심사 중'으로 보여요. 부장들이 심사를 마친 뒤에 켜세요.</p>
          <Toggle checked={f.signup_open} onChange={(v) => setF({ ...f, signup_open: v })} label="학생 가입 받기" />
          <Field label="가입 코드" hint="정해 두면 이 코드를 아는 학생만 가입할 수 있어요. 반 공지로만 알려 주세요.">
            <input className="input" maxLength={30} value={f.signup_code} onChange={set('signup_code')} placeholder="비워 두면 코드 없이 가입" />
          </Field>
        </div>
        <div><button className="btn primary lg" disabled={busy}>설정 저장</button></div>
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
    const r = await run(() => rpc('admin.import', { mode, clubs: parsed.clubs }), '명단을 반영했어요.');
    if (r) { setResult(r); setParsed(null); reload(); reloadApp(); }
  };
  const clearApps = async () => {
    const typed = prompt("지원서를 모두 지워요. 먼저 엑셀로 백업해 두세요.\n계속하려면 '전체 삭제'라고 입력하세요.");
    if (typed == null) return;
    const r = await run(() => rpc('admin.clearApplications', { confirm: typed }));
    if (r) { toast(`지원서 ${r.removed}건을 지웠어요.`); reload(); }
  };

  return (
    <div className="split">
      <div className="stack" style={{ gap: 16 }}>
        <h3 className="section-title" style={{ margin: 0 }}>명단 엑셀 불러오기</h3>
        <p className="small muted">1행에 동아리 이름, 2행에 학번과 이름이 있는 지금 총무부 양식을 그대로 읽어요. 이 사이트에서 내려받은 엑셀의 '부원 상세' 시트도 읽을 수 있어요. 없는 동아리는 새로 만들어요.</p>
        <button className="dropzone" onClick={() => fileRef.current?.click()}>
          <Icon name="upload" size={22} />
          <p style={{ marginTop: 8, color: 'var(--ink)' }}>{parsed ? parsed.fileName : '.xlsx 파일 고르기'}</p>
          <p className="small">반영하기 전까지는 저장되지 않아요.</p>
        </button>
        <input ref={fileRef} type="file" accept=".xlsx" hidden onChange={(e) => { pick(e.target.files[0]); e.target.value = ''; }} />

        {parsed && (
          <>
            <p className="note small">'{parsed.sheet}' 시트에서 동아리 {parsed.clubs.length}개, 학생 {total}명을 읽었어요.{newClubs > 0 && ` 새 동아리 ${newClubs}개가 생겨요.`}</p>
            {parsed.errors.length > 0 && <p className="note warn small">건너뛴 칸 {parsed.errors.length}개: {parsed.errors.slice(0, 4).join(' / ')}{parsed.errors.length > 4 ? ' 외' : ''}</p>}
            <div className="table-wrap" style={{ maxHeight: 300, overflowY: 'auto' }}>
              <table className="table">
                <thead><tr><th>동아리</th><th className="num">파일</th><th className="num">지금</th><th /></tr></thead>
                <tbody>
                  {parsed.clubs.map((c) => (
                    <tr key={c.name}>
                      <td className="club-name">{c.name}</td>
                      <td className="num">{c.members.length}</td>
                      <td className="num">{existing.get(c.name) ?? ''}</td>
                      <td className="small">{existing.has(c.name) ? '' : '새로 만듦'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <fieldset className="stack" style={{ border: 'none', padding: 0, margin: 0, gap: 10 }}>
              <legend className="sr-only">불러오는 방식</legend>
              <label className="row small" style={{ alignItems: 'flex-start', cursor: 'pointer' }}>
                <input type="radio" checked={mode === 'merge'} onChange={() => setMode('merge')} style={{ marginTop: 4 }} />
                <span className="grow"><b>더하기</b>: 파일에 있는 학생을 넣고 이름을 고쳐요. 원래 있던 부원은 그대로 둬요.</span>
              </label>
              <label className="row small" style={{ alignItems: 'flex-start', cursor: 'pointer' }}>
                <input type="radio" checked={mode === 'replace'} onChange={() => setMode('replace')} style={{ marginTop: 4 }} />
                <span className="grow"><b>바꾸기</b>: 파일에 있는 동아리는 명단을 파일과 똑같이 맞춰요. 파일에 없는 부원은 빠져요. 새 학년 명단에 써요.</span>
              </label>
            </fieldset>
            <div className="row end">
              <button className="btn" onClick={() => setParsed(null)}>취소</button>
              <button className={`btn ${mode === 'replace' ? 'danger fill' : 'primary'}`} disabled={busy} onClick={apply}>
                {mode === 'replace' ? '명단 바꾸기' : '명단 더하기'}
              </button>
            </div>
          </>
        )}
        {result && <p className="note">반영했어요. 새 동아리 {result.createdClubs}개, 추가 {result.added}명, 수정 {result.updated}명, 빠짐 {result.removed}명.</p>}
      </div>

      <div className="stack" style={{ gap: 22 }}>
        <div className="stack">
          <h3 className="section-title" style={{ margin: 0 }}>엑셀로 내려받기</h3>
          <p className="small muted">동아리 명단(원래 양식), 부원 상세, {settings.cohort_label} 지원자, 동아리별 합계 시트를 담아요.</p>
          <button className="btn primary" disabled={busy} onClick={() => run(() => exportAll(ov, settings.cohort_label), '엑셀 파일을 만들었어요.')}>
            <Icon name="download" size={15} /> 전체 엑셀 내려받기
          </button>
        </div>
        <div className="danger-zone stack">
          <h3>새 모집 준비</h3>
          <p className="small muted">지난 모집의 지원서 {ov.applications.length}건을 모두 지워요. 부원 명단과 계정은 남아요.</p>
          <button className="btn sm danger" disabled={busy || !ov.applications.length} onClick={clearApps}>지원서 모두 지우기</button>
        </div>
      </div>
    </div>
  );
}

export default function Admin() {
  const { tab = '' } = useParams();
  const { ov, d, error, reload } = useOverview();
  return (
    <div className="wrap">
      <div className="page-title">
        <h1>총무부</h1>
        <p>동아리와 부원 명단, 신입생 지원 현황을 관리해요.</p>
      </div>
      <nav className="admin-tabs" aria-label="총무부 메뉴">
        {TABS.map(([k, label]) => <NavLink key={k} to={k ? `/admin/${k}` : '/admin'} end>{label}</NavLink>)}
      </nav>
      {error && <p className="note danger">{error}</p>}
      {!d ? <Loading /> : (
        <>
          {tab === '' && <Overview ov={ov} d={d} reload={reload} />}
          {tab === 'clubs' && <ClubsTab d={d} reload={reload} />}
          {tab === 'accounts' && <AccountsTab clubs={[...ov.clubs].sort((a, b) => koSort(a.name, b.name))} />}
          {tab === 'settings' && <SettingsTab />}
          {tab === 'data' && <DataTab ov={ov} d={d} reload={reload} />}
        </>
      )}
    </div>
  );
}
