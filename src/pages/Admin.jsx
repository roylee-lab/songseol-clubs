import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, useParams } from 'react-router-dom';
import { rpc } from '../api.js';
import { useAction, useApp } from '../store.jsx';
import { Avatar, Empty, Field, Icon, Loading, Modal, SecretBox, Switch } from '../components/ui.jsx';
import { ApplicantItem } from './ClubManager.jsx';
import { fmtDate, koSort, recruitPeriod, ROLE_LABEL, STATUS_LABEL } from '../lib/format.js';
import { exportAll, parseRosterFile } from '../lib/excel.js';

const TABS = [
  ['', '한눈에 보기'],
  ['clubs', '동아리'],
  ['accounts', '계정'],
  ['settings', '모집 설정'],
  ['data', '엑셀·데이터'],
];

// 전체 현황 데이터를 화면에서 쓰기 좋게 묶기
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
  useEffect(() => {
    load();
  }, [load]);

  const derived = useMemo(() => {
    if (!ov) return null;
    const clubName = Object.fromEntries(ov.clubs.map((c) => [c.id, c.name]));
    const memberClubs = new Map();
    // 학번은 해가 바뀌면 다른 학생에게 다시 쓰일 수 있어서 '학번+이름'으로 같은 사람인지 판단
    const key = (x) => `${x.student_no}|${x.name}`;
    ov.members.forEach((m) => memberClubs.set(key(m), [...(memberClubs.get(key(m)) || []), m.club_id]));
    const userApps = new Map();
    ov.applications.forEach((a) => userApps.set(a.user_id, [...(userApps.get(a.user_id) || []), a.club_id]));
    const apps = ov.applications.map((a) => ({
      ...a,
      enrolled: (memberClubs.get(key(a)) || []).includes(a.club_id),
      other_clubs: (memberClubs.get(key(a)) || []).filter((id) => id !== a.club_id).map((id) => clubName[id]),
      other_apps: (userApps.get(a.user_id) || []).filter((id) => id !== a.club_id).map((id) => clubName[id]),
    }));
    const clubs = ov.clubs.map((c) => ({
      ...c,
      members: ov.members.filter((m) => m.club_id === c.id).sort((a, b) => (a.role === '부장' ? -1 : b.role === '부장' ? 1 : a.student_no.localeCompare(b.student_no))),
      apps: apps.filter((a) => a.club_id === c.id),
    }));
    const duplicates = [...memberClubs.entries()]
      .filter(([, ids]) => ids.length > 1)
      .map(([k, ids]) => ({ no: k.split('|')[0], name: k.split('|')[1], clubs: ids.map((id) => clubName[id]) }));
    return { clubs, apps, duplicates, clubName };
  }, [ov]);

  return { ov, d: derived, error, reload: load };
}

// ───────── 한눈에 보기 ─────────
function Overview({ ov, d, reload }) {
  const { settings } = useApp();
  const [q, setQ] = useState('');
  const [showMembers, setShowMembers] = useState(false);
  const [onlyActive, setOnlyActive] = useState(false);
  const [view, setView] = useState('board');
  const [picked, setPicked] = useState(null);
  const [expanded, setExpanded] = useState(() => new Set());
  const [busy, run] = useAction();
  const toggleCard = (id) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  const pending = d.apps.filter((a) => a.status === 'pending').length;
  const accepted = d.apps.filter((a) => a.status === 'accepted').length;
  const applicants = new Set(d.apps.map((a) => a.user_id)).size;
  const term = q.trim();
  const hit = (p) => term && (p.name.includes(term) || p.student_no.includes(term));
  const searchResults = term
    ? [
        ...ov.members.filter(hit).map((m) => ({ kind: '부원', ...m, club: d.clubName[m.club_id] })),
        ...d.apps.filter(hit).map((a) => ({ kind: '지원', ...a, club: d.clubName[a.club_id] })),
      ]
    : [];
  const clubs = onlyActive ? d.clubs.filter((c) => c.recruiting || c.apps.length) : d.clubs;
  const pickedApp = picked && d.apps.find((a) => a.id === picked);

  return (
    <div className="stack" style={{ gap: 18 }}>
      <div className="kpis">
        <div className="kpi"><div className="label">동아리</div><div className="value">{d.clubs.length}<small>개</small></div></div>
        <div className="kpi"><div className="label">등록 부원</div><div className="value">{ov.members.length}<small>명</small></div></div>
        <div className="kpi accent"><div className="label">{settings.cohort_label} 지원서</div><div className="value">{d.apps.length}<small>건 · {applicants}명</small></div></div>
        <div className="kpi"><div className="label">심사 대기</div><div className="value">{pending}<small>건</small></div></div>
        <div className="kpi"><div className="label">합격</div><div className="value">{accepted}<small>건</small></div></div>
        <div className="kpi"><div className="label">가입 학생 계정</div><div className="value">{ov.counts.students}<small>명</small></div></div>
      </div>

      <div className="panel row between" style={{ padding: 14 }}>
        <div className="row">
          <span className={`badge ${settings.recruit_active ? 'solid' : 'gray'}`}>{settings.recruit_active ? '모집 기간' : '모집 기간 아님'}</span>
          <span className="small muted">{recruitPeriod(settings) || '모집 기간 미설정'} · 결과 {settings.results_public ? '공개 중' : '비공개'}</span>
          <Link to="/admin/settings" className="small" style={{ color: 'var(--green)', fontWeight: 650 }}>설정 변경</Link>
        </div>
        <button className="btn sm" disabled={busy} onClick={() => run(() => exportAll(ov, settings.cohort_label), '엑셀 파일을 만들었어요.')}>
          <Icon name="download" size={14} /> 전체 엑셀 내려받기
        </button>
      </div>

      {d.duplicates.length > 0 && (
        <div className="alert warn small">
          <b>두 동아리 이상에 소속된 학생 {d.duplicates.length}명:</b>{' '}
          {d.duplicates.map((x) => `${x.name}(${x.no}) – ${x.clubs.join(', ')}`).join(' / ')}
        </div>
      )}

      <div className="row between">
        <label className="search" style={{ width: 300 }}>
          <Icon name="search" size={17} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="학번·이름으로 학생 찾기" />
        </label>
        <div className="row">
          <Switch checked={showMembers} onChange={setShowMembers} label="부원 명단 펼치기" />
          <Switch checked={onlyActive} onChange={setOnlyActive} label="모집·지원 있는 동아리만" />
          <div className="seg">
            <button className={view === 'board' ? 'on accepted' : ''} onClick={() => setView('board')}><Icon name="grid" size={14} /></button>
            <button className={view === 'table' ? 'on accepted' : ''} onClick={() => setView('table')}><Icon name="list" size={14} /></button>
          </div>
        </div>
      </div>

      {term && (
        <div className="panel">
          <div className="panel-title" style={{ fontSize: 15 }}>"{term}" 검색 결과 {searchResults.length}건</div>
          {searchResults.length === 0 ? <p className="muted small" style={{ marginTop: 8 }}>찾는 학생이 없어요.</p> : (
            <div className="name-list" style={{ marginTop: 10 }}>
              {searchResults.map((r) => (
                <span key={`${r.kind}${r.id}`} className={`name-pill ${r.kind === '지원' ? r.status : ''}`} onClick={() => r.kind === '지원' && setPicked(r.id)}>
                  <span className="no">{r.student_no}</span> {r.name} · {r.club} {r.kind === '지원' ? `(${STATUS_LABEL[r.status]})` : `(${r.role})`}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {view === 'board' ? (
        <div className="board">
          {clubs.map((c) => {
            const cnt = { pending: 0, accepted: 0, rejected: 0 };
            c.apps.forEach((a) => cnt[a.status]++);
            return (
              <div className="board-card" key={c.id}>
                <div className="bc-head">
                  <Avatar name={c.name} />
                  <div className="grow">
                    <h3>{c.name}</h3>
                    <div className="row tiny muted" style={{ gap: 6 }}>
                      부원 {c.members.length} · 지원 {c.apps.length}
                      {c.recruiting && <span className="badge solid" style={{ height: 18 }}>모집</span>}
                    </div>
                  </div>
                  <Link to={`/manage/${c.id}`} className="btn sm">관리</Link>
                </div>
                <div className="bc-body">
                  <div className="bc-sub">
                    신입 지원자 {c.apps.length}
                    {c.apps.length > 0 && <span className="tiny">(심사 {cnt.pending} · 합격 {cnt.accepted} · 불합격 {cnt.rejected})</span>}
                  </div>
                  {c.apps.length === 0 ? <span className="small muted">아직 없음</span> : (
                    <div className="name-list">
                      {c.apps.map((a) => (
                        <span key={a.id} className={`name-pill ${a.status} ${hit(a) ? 'hit' : ''}`} onClick={() => setPicked(a.id)} title={`${STATUS_LABEL[a.status]}${a.other_apps.length ? ` · 다른 지원: ${a.other_apps.join(', ')}` : ''}`}>
                          <span className="no">{a.student_no}</span>{a.name}{a.other_apps.length > 0 && <sup>+{a.other_apps.length}</sup>}
                        </span>
                      ))}
                    </div>
                  )}
                  <button className="bc-sub" style={{ marginTop: 4, cursor: 'pointer', border: 'none', background: 'none', padding: 0 }} onClick={() => toggleCard(c.id)}>
                    부원 {c.members.length}명 <Icon name={showMembers || expanded.has(c.id) ? 'minus' : 'plus'} size={12} />
                  </button>
                  {(showMembers || expanded.has(c.id) || (term && c.members.some(hit))) && (
                    <div className="name-list">
                      {c.members.map((m) => (
                        <span key={m.id} className={`name-pill ${m.role !== '부원' ? 'leader' : ''} ${hit(m) ? 'hit' : ''}`}>
                          <span className="no">{m.student_no}</span>{m.name}{m.role !== '부원' && <span className="tiny">·{m.role}</span>}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr><th>동아리</th><th className="num">부원</th><th className="num">지원</th><th className="num">심사 중</th><th className="num">합격</th><th className="num">불합격</th><th>모집</th><th>지원자</th><th /></tr>
            </thead>
            <tbody>
              {clubs.map((c) => (
                <tr key={c.id}>
                  <td className="nowrap"><b>{c.name}</b></td>
                  <td className="num">{c.members.length}</td>
                  <td className="num">{c.apps.length}</td>
                  <td className="num">{c.apps.filter((a) => a.status === 'pending').length}</td>
                  <td className="num">{c.apps.filter((a) => a.status === 'accepted').length}</td>
                  <td className="num">{c.apps.filter((a) => a.status === 'rejected').length}</td>
                  <td>{c.recruiting ? <span className="badge solid">모집</span> : <span className="badge gray">-</span>}</td>
                  <td className="small">{c.apps.map((a) => a.name).join(', ')}</td>
                  <td><Link to={`/manage/${c.id}`} className="btn sm">관리</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {pickedApp && (
        <Modal open size="wide" title={`${pickedApp.name} (${pickedApp.student_no})`} subtitle={`${d.clubName[pickedApp.club_id]} 지원서`} onClose={() => setPicked(null)}>
          <ApplicantItem key={pickedApp.id + pickedApp.status} app={pickedApp} isAdmin defaultOpen onChanged={reload} />
        </Modal>
      )}
    </div>
  );
}

// ───────── 동아리 목록 ─────────
function ClubsTab({ d, reload }) {
  const { reload: reloadApp } = useApp();
  const [busy, run] = useAction();
  const [f, setF] = useState({ name: '', category: '' });
  const create = async (e) => {
    e.preventDefault();
    if (await run(() => rpc('admin.clubCreate', f), `${f.name} 동아리를 만들었어요.`)) {
      setF({ name: '', category: '' });
      reload();
      reloadApp();
    }
  };
  return (
    <div className="stack" style={{ gap: 16 }}>
      <form className="panel row" onSubmit={create} style={{ padding: 14 }}>
        <input className="input sm" style={{ width: 180 }} placeholder="새 동아리 이름" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <input className="input sm" style={{ width: 140 }} placeholder="분야 (선택)" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} />
        <button className="btn sm primary" disabled={busy}><Icon name="plus" size={14} /> 동아리 추가</button>
        <span className="grow" />
        <span className="small muted">명단이 많으면 '엑셀·데이터' 탭에서 한 번에 가져오세요.</span>
      </form>
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr><th>동아리</th><th>분야</th><th className="num">부원</th><th className="num">지원</th><th>모집</th><th>소개</th><th>홍보물</th><th /></tr>
          </thead>
          <tbody>
            {d.clubs.map((c) => (
              <tr key={c.id}>
                <td><div className="row" style={{ gap: 8 }}><Avatar name={c.name} /><b>{c.name}</b></div></td>
                <td className="small">{c.category || <span className="muted">-</span>}</td>
                <td className="num">{c.members.length}</td>
                <td className="num">{c.apps.length}</td>
                <td>{c.recruiting ? <span className="badge solid">모집</span> : <span className="badge gray">-</span>}</td>
                <td>{c.has_intro ? <Icon name="check" size={16} /> : <span className="muted small">준비 중</span>}</td>
                <td>{c.poster_updated_at ? <Icon name="check" size={16} /> : <span className="muted small">-</span>}</td>
                <td style={{ textAlign: 'right' }}><Link to={`/manage/${c.id}`} className="btn sm">관리 <Icon name="arrow" size={13} /></Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ───────── 계정 ─────────
function UserEditModal({ user, clubs, onClose, onSaved }) {
  const [f, setF] = useState({ id: user.id, name: user.name, role: user.role, club_id: user.club_id || '', student_no: user.student_no || '' });
  const [busy, run] = useAction();
  const save = async () => {
    if (await run(() => rpc('admin.userUpdate', f), '저장했어요.')) {
      onSaved();
      onClose();
    }
  };
  return (
    <Modal open size="narrow" title={`계정 수정: ${user.username}`} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>취소</button><button className="btn primary" disabled={busy} onClick={save}>저장</button></>}>
      <div className="stack">
        <Field label="이름"><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="권한">
          <select className="select" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>
            {Object.entries(ROLE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </Field>
        {f.role === 'leader' && (
          <Field label="담당 동아리">
            <select className="select" value={f.club_id} onChange={(e) => setF({ ...f, club_id: e.target.value })}>
              <option value="">선택</option>
              {clubs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
        )}
        <Field label="학번 (선택)"><input className="input" value={f.student_no} maxLength={5} onChange={(e) => setF({ ...f, student_no: e.target.value })} /></Field>
      </div>
    </Modal>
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
  useEffect(() => {
    load();
  }, [load]);

  const create = async (e) => {
    e.preventDefault();
    const r = await run(() => rpc('admin.userCreate', f));
    if (r) {
      setIssued(r);
      setF({ ...f, username: '', name: '', student_no: '' });
      load();
    }
  };
  const reset = async (u) => {
    if (!confirm(`${u.name}(${u.username})의 비밀번호를 초기화할까요?`)) return;
    const r = await run(() => rpc('admin.userResetPassword', { id: u.id }));
    if (r) {
      setIssued(r);
      load();
    }
  };
  const remove = async (u) => {
    if (!confirm(`${u.name}(${u.username}) 계정을 삭제할까요?${u.app_count ? `\n이 학생의 지원서 ${u.app_count}건도 함께 삭제돼요.` : ''}`)) return;
    if (await run(() => rpc('admin.userDelete', { id: u.id }), '삭제했어요.')) load();
  };

  if (!users) return <Loading />;
  const list = users.filter((u) => (role === 'all' || u.role === role) && (!q || `${u.username} ${u.name} ${u.student_no || ''} ${u.club_name || ''}`.includes(q.trim())));
  const count = (r) => users.filter((u) => u.role === r).length;

  return (
    <div className="stack" style={{ gap: 16 }}>
      <form className="panel stack" onSubmit={create}>
        <div className="panel-title" style={{ fontSize: 15 }}>계정 발급</div>
        <div className="row">
          <select className="select sm" style={{ width: 130 }} value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>
            <option value="leader">동아리 부장</option>
            <option value="admin">총무부</option>
            <option value="student">학생</option>
          </select>
          {f.role !== 'student' && <input className="input sm" style={{ width: 140 }} placeholder="아이디 (영문)" required value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} />}
          <input className="input sm" style={{ width: 130 }} placeholder="이름" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          <input className="input sm" style={{ width: 100 }} placeholder={f.role === 'student' ? '학번' : '학번(선택)'} required={f.role === 'student'} maxLength={5}
            value={f.student_no} onChange={(e) => setF({ ...f, student_no: e.target.value.replace(/\D/g, '') })} />
          {f.role === 'leader' && (
            <select className="select sm" style={{ width: 150 }} required value={f.club_id} onChange={(e) => setF({ ...f, club_id: e.target.value })}>
              <option value="">담당 동아리</option>
              {clubs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          )}
          <button className="btn sm primary" disabled={busy}><Icon name="key" size={14} /> 발급 (임시 비밀번호)</button>
        </div>
      </form>

      <div className="row between">
        <div className="chips">
          {[['all', '전체', users.length], ['admin', '총무부', count('admin')], ['leader', '부장', count('leader')], ['student', '학생', count('student')]].map(([k, l, n]) => (
            <button key={k} className={`chip ${role === k ? 'on' : ''}`} onClick={() => setRole(k)}>{l} <span className="count">{n}</span></button>
          ))}
        </div>
        <input className="input sm" style={{ width: 200 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder="아이디·이름·학번 검색" />
      </div>

      {list.length === 0 ? <Empty>계정이 없어요.</Empty> : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>아이디</th><th>이름</th><th>권한</th><th>담당 동아리</th><th className="num">지원</th><th>마지막 로그인</th><th /></tr></thead>
            <tbody>
              {list.map((u) => (
                <tr key={u.id}>
                  <td className="nowrap"><b>{u.username}</b>{u.locked && <span className="badge danger" style={{ marginLeft: 6 }}>잠김</span>}</td>
                  <td className="nowrap">{u.name}{u.id === me.id && <span className="badge" style={{ marginLeft: 6 }}>나</span>}</td>
                  <td><span className={`badge ${u.role === 'admin' ? 'solid' : u.role === 'leader' ? '' : 'gray'}`}>{ROLE_LABEL[u.role]}</span></td>
                  <td className="small">{u.club_name || '-'}</td>
                  <td className="num">{u.role === 'student' ? u.app_count : ''}</td>
                  <td className="small muted nowrap">{u.last_login_at ? fmtDate(u.last_login_at, true) : '-'}{u.must_change_password && <span className="badge warn" style={{ marginLeft: 6 }}>임시 비번</span>}</td>
                  <td className="nowrap" style={{ textAlign: 'right' }}>
                    <button className="icon-btn" title="수정" onClick={() => setEditing(u)}><Icon name="edit" size={16} /></button>
                    <button className="icon-btn" title="비밀번호 초기화" onClick={() => reset(u)}><Icon name="key" size={16} /></button>
                    {u.id !== me.id && <button className="icon-btn" title="삭제" onClick={() => remove(u)}><Icon name="trash" size={16} /></button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editing && <UserEditModal user={editing} clubs={clubs} onClose={() => setEditing(null)} onSaved={load} />}
      {issued && (
        <Modal open size="narrow" title="계정 정보" subtitle="이 창을 닫으면 비밀번호를 다시 볼 수 없어요. 본인에게 직접 전달해 주세요." onClose={() => setIssued(null)}
          footer={<button className="btn primary" onClick={() => setIssued(null)}>확인</button>}>
          <div className="stack">
            <SecretBox label="아이디" value={issued.username} />
            <SecretBox label="임시 비밀번호" value={issued.password} />
            <p className="small muted">처음 로그인하면 비밀번호를 바꾸도록 안내돼요.</p>
          </div>
        </Modal>
      )}
    </div>
  );
}

// ───────── 모집 설정 ─────────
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
    <form className="split" onSubmit={save}>
      <div className="panel stack" style={{ gap: 18 }}>
        <div className="panel-title">모집</div>
        <Switch checked={f.recruit_open} onChange={(v) => setF({ ...f, recruit_open: v })} label="지원 받기 (모집 열기)" />
        <div className="form-grid">
          <Field label="모집 기수"><input className="input" value={f.cohort_label} onChange={set('cohort_label')} /></Field>
          <Field label="1인당 최대 지원 수"><input className="input" type="number" min={1} max={30} value={f.max_applications} onChange={set('max_applications')} /></Field>
          <Field label="모집 시작일" hint="비우면 바로 시작"><input className="input" type="date" value={f.recruit_start} onChange={set('recruit_start')} /></Field>
          <Field label="모집 마감일" hint="이 날까지 지원 가능"><input className="input" type="date" value={f.recruit_end} onChange={set('recruit_end')} /></Field>
          <Field label="모집 안내문" className="full" hint="첫 화면 '모집 안내'와 모집 안내 페이지에 보여요">
            <textarea className="textarea" value={f.notice} onChange={set('notice')} maxLength={3000}
              placeholder={'예) 94기 동아리 모집을 3월 3일(화)부터 3월 10일(화)까지 진행합니다.\n면접 일정은 각 동아리에서 따로 안내합니다.'} />
          </Field>
        </div>
        <div className="alert small">
          학생은 <b>모집 열기</b>가 켜져 있고, 오늘이 기간 안이며, 해당 동아리가 <b>모집 켜짐</b>일 때만 지원할 수 있어요.
        </div>
      </div>
      <div className="stack" style={{ gap: 16 }}>
        <div className="panel stack">
          <div className="panel-title">결과 발표</div>
          <Switch checked={f.results_public} onChange={(v) => setF({ ...f, results_public: v })} label="합격/불합격 결과 공개" />
          <p className="small muted">끄면 학생에게는 모두 '심사 중'으로 보여요. 부장들이 심사를 마친 뒤 켜세요.</p>
        </div>
        <div className="panel stack">
          <div className="panel-title">회원가입</div>
          <Switch checked={f.signup_open} onChange={(v) => setF({ ...f, signup_open: v })} label="학생 회원가입 허용" />
          <Field label="가입 코드 (선택)" hint="정해 두면 이 코드를 아는 학생만 가입할 수 있어요. 반 공지로만 알려 주세요.">
            <input className="input" value={f.signup_code} maxLength={30} onChange={set('signup_code')} placeholder="예: songseol94" />
          </Field>
        </div>
        <button className="btn primary lg" disabled={busy}>설정 저장</button>
      </div>
    </form>
  );
}

// ───────── 엑셀·데이터 ─────────
function DataTab({ ov, d, reload }) {
  const { settings, reload: reloadApp, toast } = useApp();
  const [busy, run] = useAction();
  const [parsed, setParsed] = useState(null);
  const [mode, setMode] = useState('merge');
  const [result, setResult] = useState(null);
  const fileRef = useRef(null);

  const pick = async (file) => {
    if (!file) return;
    setResult(null);
    const r = await run(() => parseRosterFile(file));
    if (r) setParsed({ ...r, fileName: file.name });
  };
  const apply = async () => {
    const r = await run(() => rpc('admin.import', { mode, clubs: parsed.clubs }), '명단을 반영했어요.');
    if (r) {
      setResult(r);
      setParsed(null);
      reload();
      reloadApp();
    }
  };
  const clearApps = async () => {
    const typed = prompt("모든 지원서를 삭제합니다. 계속하려면 '전체 삭제'라고 입력하세요.\n(먼저 엑셀로 백업해 두세요)");
    if (typed == null) return;
    const r = await run(() => rpc('admin.clearApplications', { confirm: typed }));
    if (r) {
      reload();
      toast(`지원서 ${r.removed}건을 삭제했어요.`);
    }
  };

  const existing = new Map(d.clubs.map((c) => [c.name, c.members.length]));
  const total = parsed?.clubs.reduce((s, c) => s + c.members.length, 0) || 0;

  return (
    <div className="stack" style={{ gap: 18 }}>
      <div className="split">
        <div className="panel stack" style={{ gap: 14 }}>
          <div className="panel-title">엑셀 명단 가져오기</div>
          <p className="small muted">
            1행에 동아리 이름, 2행에 <b>학번 / 이름</b>, 그 아래에 명단이 있는 양식(지금 쓰는 총무부 양식)이나, 이 사이트에서 내려받은 엑셀의 '부원 상세' 시트를 읽을 수 있어요. 처음 쓸 때 여기서 기존 명단을 올리면 동아리도 자동으로 만들어져요.
          </p>
          <div className="drop" onClick={() => fileRef.current?.click()}>
            <Icon name="upload" size={26} />
            <p style={{ marginTop: 8, fontWeight: 650 }}>{parsed ? parsed.fileName : '.xlsx 파일 선택'}</p>
            <p className="small muted">파일은 내 컴퓨터에서 읽고, 확인을 누르기 전까지 저장되지 않아요.</p>
          </div>
          <input ref={fileRef} type="file" accept=".xlsx" hidden onChange={(e) => { pick(e.target.files[0]); e.target.value = ''; }} />

          {parsed && (
            <>
              <div className="alert small">
                '{parsed.sheet}' 시트에서 동아리 <b>{parsed.clubs.length}개</b>, 학생 <b>{total}명</b>을 읽었어요.
                {parsed.clubs.filter((c) => !existing.has(c.name)).length > 0 && ` 새 동아리 ${parsed.clubs.filter((c) => !existing.has(c.name)).length}개가 만들어져요.`}
              </div>
              {parsed.errors.length > 0 && (
                <div className="alert warn small">
                  건너뛴 칸 {parsed.errors.length}개: {parsed.errors.slice(0, 4).join(' / ')}{parsed.errors.length > 4 ? ' …' : ''}
                </div>
              )}
              <div className="table-wrap" style={{ maxHeight: 280, overflow: 'auto' }}>
                <table className="table">
                  <thead><tr><th>동아리</th><th className="num">파일</th><th className="num">현재</th><th>비고</th></tr></thead>
                  <tbody>
                    {parsed.clubs.map((c) => (
                      <tr key={c.name}>
                        <td><b>{c.name}</b></td>
                        <td className="num">{c.members.length}</td>
                        <td className="num">{existing.get(c.name) ?? '-'}</td>
                        <td>{existing.has(c.name) ? '' : <span className="badge info">새 동아리</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="stack" style={{ gap: 8 }}>
                <label className="row small" style={{ cursor: 'pointer' }}>
                  <input type="radio" checked={mode === 'merge'} onChange={() => setMode('merge')} />
                  <span><b>추가만</b> — 파일에 있는 학생을 추가하고 이름을 고쳐요. 기존 부원은 그대로 둬요.</span>
                </label>
                <label className="row small" style={{ cursor: 'pointer' }}>
                  <input type="radio" checked={mode === 'replace'} onChange={() => setMode('replace')} />
                  <span><b>파일로 덮어쓰기</b> — 파일에 있는 동아리는 명단을 파일과 똑같이 맞춰요. (파일에 없는 부원은 삭제)</span>
                </label>
              </div>
              <div className="row" style={{ justifyContent: 'flex-end' }}>
                <button className="btn" onClick={() => setParsed(null)}>취소</button>
                <button className={`btn ${mode === 'replace' ? 'danger solid' : 'primary'}`} disabled={busy} onClick={apply}>
                  {mode === 'replace' ? '덮어쓰기 실행' : '명단 반영하기'}
                </button>
              </div>
            </>
          )}
          {result && (
            <div className="alert">
              완료: 새 동아리 {result.createdClubs}개 · 추가 {result.added}명 · 수정 {result.updated}명 · 삭제 {result.removed}명
            </div>
          )}
        </div>

        <div className="stack" style={{ gap: 16 }}>
          <div className="panel stack">
            <div className="panel-title">엑셀로 내보내기</div>
            <p className="small muted">동아리 명단(원본 양식), 부원 상세, {settings.cohort_label} 지원자, 요약 시트가 담긴 파일을 내려받아요.</p>
            <button className="btn primary" disabled={busy} onClick={() => run(() => exportAll(ov, settings.cohort_label), '엑셀 파일을 만들었어요.')}>
              <Icon name="download" size={15} /> 전체 엑셀 내려받기
            </button>
          </div>
          <div className="danger-zone stack">
            <b style={{ color: 'var(--danger)' }}>새 모집 준비: 지원서 전체 삭제</b>
            <p className="small muted">지난 모집의 지원서 {ov.applications.length}건을 모두 지워요. 부원 명단과 계정은 그대로예요. 먼저 엑셀로 백업하세요.</p>
            <button className="btn sm danger" disabled={busy || !ov.applications.length} onClick={clearApps}><Icon name="trash" size={14} /> 지원서 전체 삭제</button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Admin() {
  const { tab = '' } = useParams();
  const { ov, d, error, reload } = useOverview();

  return (
    <div className="container">
      <div className="page-head">
        <div className="eyebrow">Student Council · General Affairs</div>
        <h1 style={{ marginTop: 6 }}>총무부 관리</h1>
        <p>동아리, 부원 명단, 신입생 지원 현황을 한곳에서 관리해요.</p>
      </div>
      <nav className="admin-tabs">
        {TABS.map(([k, label]) => (
          <NavLink key={k} to={k ? `/admin/${k}` : '/admin'} end>{label}</NavLink>
        ))}
      </nav>
      {error && <div className="alert danger">{error}</div>}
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
