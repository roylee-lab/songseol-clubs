import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { rpc, posterUrl } from '../api.js';
import { useAction, useApp } from '../store.jsx';
import { Dialog, Field, Icon, IssuedDialog, Loading, StatusTag, Toggle } from '../components/ui.jsx';
import { fmtDate, parseRosterText, STATUS_LABEL } from '../lib/format.js';
import { compressImage } from '../lib/image.js';
import { exportClub } from '../lib/excel.js';

const ROLES = ['부장', '차장', '부원'];

// ───────── 지원자 한 명 ─────────
export function Applicant({ app, isAdmin, onChanged, defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen);
  const [memo, setMemo] = useState(app.memo);
  const [busy, run] = useAction();
  const setStatus = (status) =>
    run(() => rpc('apps.setStatus', { id: app.id, status }), `${app.name}: ${STATUS_LABEL[status]}`).then((ok) => ok && onChanged());
  const saveMemo = () =>
    run(() => rpc('apps.setStatus', { id: app.id, status: app.status, memo }), '메모를 저장했어요.').then((ok) => ok && onChanged());

  return (
    <div className="app">
      <div className="app-head">
        <button className="who" onClick={() => setOpen(!open)} aria-expanded={open}>
          <Icon name={open ? 'minus' : 'plus'} size={14} />
          <b>{app.name}</b>
          <span className="small muted num">{app.student_no}</span>
        </button>
        {app.enrolled && <span className="tag status-accepted">부원 등록됨</span>}
        {isAdmin && app.other_clubs?.length > 0 && <span className="tag danger">이미 {app.other_clubs.join(', ')} 소속</span>}
        {isAdmin && app.other_apps?.length > 0 && <span className="tag line">{app.other_apps.join(', ')}에도 지원</span>}
        {app.memo && !open && <span className="tag line" title={app.memo}>메모 있음</span>}
        <span className="grow" />
        <span className="small muted">{fmtDate(app.created_at, true)}</span>
        <div className="seg" role="group" aria-label={`${app.name} 심사 결과`}>
          {['pending', 'accepted', 'rejected'].map((s) => (
            <button key={s} className={`${s} ${app.status === s ? 'on' : ''}`} aria-pressed={app.status === s} disabled={busy} onClick={() => setStatus(s)}>
              {STATUS_LABEL[s]}
            </button>
          ))}
        </div>
      </div>
      {open && (
        <div className="app-body">
          <dl className="qa" style={{ margin: 0, display: 'grid', gap: 12 }}>
            <div><dt>지원 동기</dt><dd>{app.motivation}</dd></div>
            {app.answer && <div><dt>동아리 질문 답변</dt><dd>{app.answer}</dd></div>}
          </dl>
          <div className="row">
            <input className="input sm grow" value={memo} maxLength={300} onChange={(e) => setMemo(e.target.value)} placeholder="심사 메모 (지원자에게는 안 보여요)" />
            <button className="btn sm" onClick={saveMemo} disabled={busy || memo === app.memo}>메모 저장</button>
          </div>
        </div>
      )}
    </div>
  );
}

// ───────── 지원자 탭 ─────────
function ApplicantsTab({ data, isAdmin, reload }) {
  const { toast } = useApp();
  const [filter, setFilter] = useState('all');
  const [q, setQ] = useState('');
  const [busy, run] = useAction();
  const apps = data.applications;
  const counts = { all: apps.length, pending: 0, accepted: 0, rejected: 0 };
  apps.forEach((a) => counts[a.status]++);
  const toEnroll = apps.filter((a) => a.status === 'accepted' && !a.enrolled).length;
  const list = apps.filter((a) => (filter === 'all' || a.status === filter) && (!q || `${a.name} ${a.student_no}`.includes(q.trim())));

  const enroll = async () => {
    if (!confirm(`합격한 ${toEnroll}명을 부원 명단에 넣을까요?`)) return;
    const r = await run(() => rpc('apps.enroll', { club_id: data.club.id }));
    if (r) {
      toast(`${r.added}명을 부원 명단에 넣었어요.`);
      reload();
    }
  };

  return (
    <div className="stack" style={{ gap: 18 }}>
      <div className="toolbar">
        <div className="tabs">
          {['all', 'pending', 'accepted', 'rejected'].map((k) => (
            <button key={k} className={filter === k ? 'on' : ''} onClick={() => setFilter(k)}>
              {k === 'all' ? '전체' : STATUS_LABEL[k]}<span className="n">{counts[k]}</span>
            </button>
          ))}
        </div>
        <div className="row">
          <input className="input sm" style={{ width: 150 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder="이름, 학번" aria-label="지원자 검색" />
          <button className="btn sm" onClick={() => run(() => exportClub(data))}><Icon name="download" size={14} /> 엑셀</button>
          <button className="btn sm primary" disabled={!toEnroll || busy} onClick={enroll}>합격자 {toEnroll}명 부원으로 등록</button>
        </div>
      </div>
      {!data.club.recruiting && apps.length === 0 && (
        <p className="note">'소개와 설정'에서 신입 부원 모집을 켜면 모집 기간에 지원서를 받을 수 있어요. 모집 기간은 총무부가 정해요.</p>
      )}
      {list.length === 0 ? <p className="empty">아직 지원서가 없어요.</p> : (
        <div className="applist">{list.map((a) => <Applicant key={a.id} app={a} isAdmin={isAdmin} onChanged={reload} />)}</div>
      )}
    </div>
  );
}

// ───────── 부원 명단 탭 ─────────
function MemberDialog({ member, onClose, onSaved }) {
  const [f, setF] = useState({ ...member });
  const [busy, run] = useAction();
  const save = async () => {
    if (await run(() => rpc('members.update', f), '저장했어요.')) {
      onSaved();
      onClose();
    }
  };
  return (
    <Dialog size="narrow" title="부원 정보" onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>취소</button><button className="btn primary" onClick={save} disabled={busy}>저장</button></>}>
      <div className="stack" style={{ gap: 14 }}>
        <div className="form-grid">
          <Field label="학번"><input className="input" maxLength={5} value={f.student_no} onChange={(e) => setF({ ...f, student_no: e.target.value })} /></Field>
          <Field label="이름"><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        </div>
        <Field label="직책">
          <select className="select" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>{ROLES.map((r) => <option key={r}>{r}</option>)}</select>
        </Field>
        <Field label="메모"><input className="input" maxLength={100} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field>
      </div>
    </Dialog>
  );
}

function MembersTab({ data, isAdmin, reload }) {
  const { toast } = useApp();
  const [busy, run] = useAction();
  const [add, setAdd] = useState({ student_no: '', name: '', role: '부원' });
  const [bulk, setBulk] = useState(null);
  const [editing, setEditing] = useState(null);
  const [q, setQ] = useState('');
  const parsed = useMemo(() => (bulk != null ? parseRosterText(bulk) : null), [bulk]);
  const list = data.members.filter((m) => !q || `${m.name} ${m.student_no}`.includes(q.trim()));

  const addOne = async (e) => {
    e.preventDefault();
    const r = await run(() => rpc('members.add', { club_id: data.club.id, ...add }));
    if (r) {
      if (r.skipped) toast('이미 명단에 있는 학번이에요.', 'error');
      else toast(`${add.name}을(를) 명단에 넣었어요.`);
      setAdd({ student_no: '', name: '', role: '부원' });
      reload();
    }
  };
  const addBulk = async () => {
    const r = await run(() => rpc('members.add', { club_id: data.club.id, rows: parsed.rows }));
    if (r) {
      toast(`${r.added}명을 넣었어요.${r.skipped ? ` ${r.skipped}명은 이미 있어서 건너뛰었어요.` : ''}`);
      setBulk(null);
      reload();
    }
  };
  const changeRole = (m, role) => run(() => rpc('members.update', { ...m, role }), `${m.name}: ${role}`).then((ok) => ok && reload());
  const remove = async (m) => {
    if (!confirm(`${m.name}(${m.student_no})을(를) 명단에서 뺄까요?`)) return;
    if (await run(() => rpc('members.remove', { id: m.id }), '명단에서 뺐어요.')) reload();
  };

  return (
    <div className="stack" style={{ gap: 18 }}>
      <form className="addbar" onSubmit={addOne}>
        <input className="input sm" style={{ width: 92 }} placeholder="학번" inputMode="numeric" maxLength={5} required aria-label="학번"
          value={add.student_no} onChange={(e) => setAdd({ ...add, student_no: e.target.value.replace(/\D/g, '') })} />
        <input className="input sm" style={{ width: 110 }} placeholder="이름" required aria-label="이름" value={add.name} onChange={(e) => setAdd({ ...add, name: e.target.value })} />
        <select className="select sm" style={{ width: 80 }} value={add.role} aria-label="직책" onChange={(e) => setAdd({ ...add, role: e.target.value })}>
          {ROLES.map((r) => <option key={r}>{r}</option>)}
        </select>
        <button className="btn sm primary" disabled={busy}>부원 추가</button>
        <span className="grow" />
        <button type="button" className="btn sm" onClick={() => setBulk(bulk == null ? '' : null)}>{bulk == null ? '여러 명 붙여넣기' : '붙여넣기 닫기'}</button>
        <button type="button" className="btn sm" onClick={() => run(() => exportClub(data))}><Icon name="download" size={14} /> 엑셀</button>
      </form>

      {bulk != null && (
        <div className="stack">
          <Field label="한 줄에 한 명씩 학번과 이름" hint="엑셀에서 학번, 이름 두 칸을 복사해 그대로 붙여넣어도 돼요.">
            <textarea className="textarea" value={bulk} onChange={(e) => setBulk(e.target.value)} placeholder={'10101 홍길동\n10102 김송설'} />
          </Field>
          {parsed.errors.length > 0 && <p className="note warn small">읽지 못한 줄: {parsed.errors.slice(0, 5).join(', ')}{parsed.errors.length > 5 ? ' 외' : ''}</p>}
          <div className="row end">
            <span className="small muted">{parsed.rows.length}명을 읽었어요</span>
            <button className="btn sm primary" disabled={!parsed.rows.length || busy} onClick={addBulk}>{parsed.rows.length}명 추가</button>
          </div>
        </div>
      )}

      <div className="toolbar">
        <span className="small muted">모두 {data.members.length}명</span>
        <input className="input sm" style={{ width: 170 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder="이름, 학번" aria-label="부원 검색" />
      </div>
      {list.length === 0 ? <p className="empty">명단이 비어 있어요. 위에서 부원을 추가해 주세요.</p> : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>학번</th><th>이름</th><th>직책</th><th>메모</th>{isAdmin && <th>다른 동아리</th>}<th /></tr></thead>
            <tbody>
              {list.map((m) => (
                <tr key={m.id}>
                  <td className="num">{m.student_no}</td>
                  <td className="nowrap"><b>{m.name}</b></td>
                  <td>
                    <select className="select sm" style={{ width: 78 }} value={m.role} aria-label={`${m.name} 직책`} onChange={(e) => changeRole(m, e.target.value)}>
                      {ROLES.map((r) => <option key={r}>{r}</option>)}
                    </select>
                  </td>
                  <td className="small muted">{m.note}</td>
                  {isAdmin && <td>{m.other_clubs?.length > 0 && <span className="tag danger">{m.other_clubs.join(', ')}</span>}</td>}
                  <td className="nowrap" style={{ textAlign: 'right' }}>
                    <button className="icon-btn" aria-label={`${m.name} 정보 고치기`} onClick={() => setEditing(m)}><Icon name="edit" size={16} /></button>
                    <button className="icon-btn" aria-label={`${m.name} 명단에서 빼기`} onClick={() => remove(m)}><Icon name="trash" size={16} /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {editing && <MemberDialog member={editing} onClose={() => setEditing(null)} onSaved={reload} />}
    </div>
  );
}

// ───────── 소개와 설정 탭 ─────────
function IntroTab({ data, isAdmin, reload }) {
  const { reload: reloadApp, settings } = useApp();
  const navigate = useNavigate();
  const c = data.club;
  const [f, setF] = useState({
    name: c.name, category: c.category, summary: c.summary, description: c.description, activities: c.activities,
    apply_question: c.apply_question, recruiting: c.recruiting, capacity: c.capacity ?? '', sort_order: c.sort_order,
  });
  const [busy, run] = useAction();
  const fileRef = useRef(null);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const poster = posterUrl(c);
  const refresh = () => { reload(); reloadApp(); };

  const save = async (e) => {
    e.preventDefault();
    if (await run(() => rpc('club.update', { id: c.id, fields: f }), '저장했어요.')) refresh();
  };
  const upload = async (file) => {
    if (!file) return;
    if (await run(async () => rpc('club.setPoster', { id: c.id, dataUrl: await compressImage(file) }), '홍보물을 올렸어요.')) refresh();
  };
  const removePoster = async () => {
    if (!confirm('홍보물을 내릴까요?')) return;
    if (await run(() => rpc('club.removePoster', { id: c.id }), '홍보물을 내렸어요.')) refresh();
  };
  const deleteClub = async () => {
    const typed = prompt(`동아리를 지우면 부원 명단, 지원서, 홍보물도 함께 지워지고 되돌릴 수 없어요.\n계속하려면 동아리 이름 "${c.name}"을(를) 입력하세요.`);
    if (typed == null) return;
    if (await run(() => rpc('admin.clubDelete', { id: c.id, confirmName: typed }), '동아리를 지웠어요.')) {
      await reloadApp();
      navigate('/admin/clubs');
    }
  };

  return (
    <div className="split">
      <form className="stack" onSubmit={save} style={{ gap: 18 }}>
        <Toggle checked={f.recruiting} onChange={(v) => setF({ ...f, recruiting: v })} label="신입 부원 모집" />
        {f.recruiting && !settings.recruit_active && (
          <p className="note small">모집을 켜 두면 총무부가 정한 모집 기간에 지원서를 받아요. 지금은 모집 기간이 아니에요.</p>
        )}
        <div className="form-grid">
          {isAdmin && (
            <>
              <Field label="동아리 이름"><input className="input" value={f.name} onChange={set('name')} /></Field>
              <Field label="목록 순서" hint="작은 숫자가 위로"><input className="input" type="number" value={f.sort_order} onChange={set('sort_order')} /></Field>
            </>
          )}
          <Field label="분야" hint="예: 과학, 인문, 예술"><input className="input" maxLength={20} value={f.category} onChange={set('category')} /></Field>
          <Field label="모집 인원" hint="비워 두면 안 보여요"><input className="input" type="number" min={1} value={f.capacity} onChange={set('capacity')} /></Field>
          <Field label="한 줄 소개" hint={`목록에 보여요. ${f.summary.length} / 80자`} className="full">
            <input className="input" maxLength={80} value={f.summary} onChange={set('summary')} />
          </Field>
          <Field label="어떤 동아리인가요" className="full">
            <textarea className="textarea" maxLength={3000} value={f.description} onChange={set('description')} placeholder="동아리 분위기, 지난 활동, 이런 학생에게 맞아요" />
          </Field>
          <Field label="주요 활동" className="full">
            <textarea className="textarea" maxLength={3000} value={f.activities} onChange={set('activities')} placeholder={'매주 목요일 정기 모임\n학기마다 탐구 발표회'} />
          </Field>
          <Field label="지원서에 넣을 질문" hint="적어 두면 지원자가 꼭 답해야 해요. 비워 두면 질문 없음." className="full">
            <input className="input" maxLength={300} value={f.apply_question} onChange={set('apply_question')} placeholder="가장 기억에 남는 실험은?" />
          </Field>
        </div>
        <div className="row"><button className="btn primary lg" disabled={busy}>저장</button><Link to={`/club/${c.id}`} className="link small">학생에게 보이는 페이지</Link></div>
      </form>

      <div className="stack" style={{ gap: 22 }}>
        <div className="stack">
          <h3 className="section-title" style={{ margin: 0 }}>홍보물</h3>
          {poster ? <img src={poster} alt="홍보물" style={{ borderRadius: 6, border: '1px solid var(--line)' }} /> : (
            <button className="dropzone" onClick={() => fileRef.current?.click()}>
              <Icon name="image" size={24} />
              <p className="small" style={{ marginTop: 8 }}>포스터 이미지를 올려 주세요.<br />용량은 자동으로 줄여요.</p>
            </button>
          )}
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => { upload(e.target.files[0]); e.target.value = ''; }} />
          <div className="row">
            <button className="btn sm grow" onClick={() => fileRef.current?.click()} disabled={busy}><Icon name="upload" size={14} /> {poster ? '바꾸기' : '올리기'}</button>
            {poster && <button className="btn sm danger" onClick={removePoster} disabled={busy}>내리기</button>}
          </div>
        </div>
        {isAdmin && (
          <div className="danger-zone stack">
            <h3>동아리 지우기</h3>
            <p className="small muted">부원 명단, 지원서, 홍보물이 모두 지워져요.</p>
            <button className="btn sm danger" onClick={deleteClub}>이 동아리 지우기</button>
          </div>
        )}
      </div>
    </div>
  );
}

// ───────── 부장 계정 탭 (총무부) ─────────
function LeadersTab({ data, reload }) {
  const [busy, run] = useAction();
  const [f, setF] = useState({ username: '', name: '' });
  const [issued, setIssued] = useState(null);
  const create = async (e) => {
    e.preventDefault();
    const r = await run(() => rpc('admin.userCreate', { ...f, role: 'leader', club_id: data.club.id }));
    if (r) { setIssued(r); setF({ username: '', name: '' }); reload(); }
  };
  const reset = async (u) => {
    if (!confirm(`${u.name}(${u.username})의 비밀번호를 초기화할까요?`)) return;
    const r = await run(() => rpc('admin.userResetPassword', { id: u.id }));
    if (r) setIssued(r);
  };
  return (
    <div className="stack" style={{ gap: 18 }}>
      <form className="addbar" onSubmit={create}>
        <input className="input sm" style={{ width: 150 }} placeholder="아이디 (영문)" required aria-label="아이디" value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} />
        <input className="input sm" style={{ width: 150 }} placeholder="이름" required aria-label="이름" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <button className="btn sm primary" disabled={busy}>부장 계정 만들기</button>
      </form>
      {data.leaders.length === 0 ? <p className="empty">이 동아리를 관리할 부장 계정이 아직 없어요.</p> : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>아이디</th><th>이름</th><th>마지막 로그인</th><th /></tr></thead>
            <tbody>
              {data.leaders.map((u) => (
                <tr key={u.id}>
                  <td><b>{u.username}</b></td>
                  <td>{u.name}</td>
                  <td className="small muted">{u.last_login_at ? fmtDate(u.last_login_at, true) : '아직 없음'}</td>
                  <td style={{ textAlign: 'right' }}><button className="btn sm" onClick={() => reset(u)}>비밀번호 초기화</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <IssuedDialog issued={issued} onClose={() => setIssued(null)} />
    </div>
  );
}

export default function ClubManager({ clubId, isAdmin }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [tab, setTab] = useState('apps');

  const load = useCallback(async () => {
    try {
      setData(await rpc('club.detail', { id: clubId }));
      setError(null);
    } catch (e) {
      setError(e.message);
    }
  }, [clubId]);
  useEffect(() => {
    setData(null);
    load();
  }, [load]);

  if (error) return <div className="wrap"><p className="note danger" style={{ marginTop: 32 }}>{error}</p></div>;
  if (!data) return <Loading />;
  const c = data.club;
  const pending = data.applications.filter((a) => a.status === 'pending').length;
  const tabs = [
    ['apps', '지원자', data.applications.length],
    ['members', '부원 명단', data.members.length],
    ['intro', '소개와 설정'],
    ...(isAdmin ? [['leaders', '부장 계정', data.leaders.length]] : []),
  ];

  return (
    <div className="wrap">
      {isAdmin && <Link to="/admin/clubs" className="crumb"><Icon name="back" size={16} /> 전체 동아리</Link>}
      <div className="page-title">
        <div className="row" style={{ gap: 14, alignItems: 'baseline' }}>
          <h1>{c.name}</h1>
          <span className={`tag ${c.recruiting ? 'open' : 'line'}`}>{c.recruiting ? '모집 켜짐' : '모집 꺼짐'}</span>
          {pending > 0 && <span className="tag status-pending">심사할 지원서 {pending}</span>}
        </div>
        <p>{isAdmin ? '총무부 권한으로 보고 있어요.' : '동아리 부장 관리 화면이에요. 바꾼 내용은 바로 학생들에게 보여요.'}</p>
      </div>
      <div className="admin-tabs" role="tablist">
        {tabs.map(([k, label, n]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>
            {label}{n != null && <span className="n">{n}</span>}
          </button>
        ))}
      </div>
      {tab === 'apps' && <ApplicantsTab data={data} isAdmin={isAdmin} reload={load} />}
      {tab === 'members' && <MembersTab data={data} isAdmin={isAdmin} reload={load} />}
      {tab === 'intro' && <IntroTab key={c.updated_at} data={data} isAdmin={isAdmin} reload={load} />}
      {tab === 'leaders' && isAdmin && <LeadersTab data={data} reload={load} />}
    </div>
  );
}
