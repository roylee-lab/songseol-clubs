import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { rpc, posterUrl } from '../api.js';
import { useAction, useApp } from '../store.jsx';
import { Avatar, Empty, Field, Icon, Loading, Modal, SecretBox, StatusBadge, Switch } from '../components/ui.jsx';
import { fmtDate, parseRosterText, STATUS_LABEL } from '../lib/format.js';
import { compressImage } from '../lib/image.js';
import { exportClub } from '../lib/excel.js';

const ROLES = ['부장', '차장', '부원'];

// ───────── 지원자 ─────────
export function ApplicantItem({ app, isAdmin, onChanged, defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen);
  const [memo, setMemo] = useState(app.memo);
  const [busy, run] = useAction();
  const setStatus = (status) =>
    run(() => rpc('apps.setStatus', { id: app.id, status }), `${app.name}: ${STATUS_LABEL[status]}`).then((ok) => ok && onChanged());
  const saveMemo = () => run(() => rpc('apps.setStatus', { id: app.id, status: app.status, memo }), '메모 저장').then((ok) => ok && onChanged());

  return (
    <div className="app-item">
      <div className="app-item-head" onClick={() => setOpen(!open)}>
        <Icon name={open ? 'minus' : 'plus'} size={15} />
        <b>{app.name}</b>
        <span className="muted small">{app.student_no}</span>
        <StatusBadge status={app.status} />
        {app.enrolled && <span className="badge">부원 등록됨</span>}
        {isAdmin && app.other_clubs?.length > 0 && <span className="badge warn">소속: {app.other_clubs.join(', ')}</span>}
        {isAdmin && app.other_apps?.length > 0 && <span className="badge gray">다른 지원: {app.other_apps.join(', ')}</span>}
        {app.memo && <span className="badge gray" title={app.memo}>메모</span>}
        <span className="grow" />
        <span className="small muted">{fmtDate(app.created_at, true)}</span>
        <div className="seg" onClick={(e) => e.stopPropagation()}>
          {['pending', 'accepted', 'rejected'].map((s) => (
            <button key={s} className={`${s} ${app.status === s ? 'on' : ''}`} disabled={busy} onClick={() => setStatus(s)}>
              {STATUS_LABEL[s]}
            </button>
          ))}
        </div>
      </div>
      {open && (
        <div className="app-item-body">
          <div className="qa"><b>지원 동기</b><p className="pre">{app.motivation}</p></div>
          {app.answer && <div className="qa"><b>동아리 질문 답변</b><p className="pre">{app.answer}</p></div>}
          <div className="row">
            <input className="input sm grow" value={memo} maxLength={300} onChange={(e) => setMemo(e.target.value)} placeholder="심사 메모 (지원자에게는 보이지 않아요)" />
            <button className="btn sm" onClick={saveMemo} disabled={busy || memo === app.memo}>메모 저장</button>
          </div>
        </div>
      )}
    </div>
  );
}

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
    if (!confirm(`합격자 ${toEnroll}명을 부원 명단에 등록할까요?`)) return;
    const r = await run(() => rpc('apps.enroll', { club_id: data.club.id }));
    if (r) {
      reload();
      toast(`${r.added}명을 부원 명단에 등록했어요.`);
    }
  };

  return (
    <div className="stack" style={{ gap: 14 }}>
      <div className="row between">
        <div className="chips">
          {['all', 'pending', 'accepted', 'rejected'].map((k) => (
            <button key={k} className={`chip ${filter === k ? 'on' : ''}`} onClick={() => setFilter(k)}>
              {k === 'all' ? '전체' : STATUS_LABEL[k]} <span className="count">{counts[k]}</span>
            </button>
          ))}
        </div>
        <div className="row">
          <input className="input sm" style={{ width: 160 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder="이름·학번 검색" />
          <button className="btn sm" onClick={() => run(() => exportClub(data))}><Icon name="download" size={14} /> 엑셀</button>
          <button className="btn sm primary" disabled={!toEnroll || busy} onClick={enroll}>
            <Icon name="users" size={14} /> 합격자 부원 등록 ({toEnroll})
          </button>
        </div>
      </div>
      {!data.club.recruiting && apps.length === 0 && (
        <div className="alert small">'소개·설정' 탭에서 <b>신입 부원 모집</b>을 켜면 학생들이 지원할 수 있어요. (모집 기간은 총무부가 정해요)</div>
      )}
      {list.length === 0 ? <Empty>지원자가 없어요.</Empty> : list.map((a) => <ApplicantItem key={a.id} app={a} isAdmin={isAdmin} onChanged={reload} />)}
    </div>
  );
}

// ───────── 부원 명단 ─────────
function MemberEditModal({ member, onClose, onSaved }) {
  const [f, setF] = useState({ ...member });
  const [busy, run] = useAction();
  const save = async () => {
    if (await run(() => rpc('members.update', f), '저장했어요.')) {
      onSaved();
      onClose();
    }
  };
  return (
    <Modal open size="narrow" title="부원 정보 수정" onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>취소</button><button className="btn primary" onClick={save} disabled={busy}>저장</button></>}>
      <div className="stack">
        <div className="form-grid">
          <Field label="학번"><input className="input" value={f.student_no} maxLength={5} onChange={(e) => setF({ ...f, student_no: e.target.value })} /></Field>
          <Field label="이름"><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        </div>
        <Field label="직책">
          <select className="select" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>
            {ROLES.map((r) => <option key={r}>{r}</option>)}
          </select>
        </Field>
        <Field label="메모"><input className="input" value={f.note} maxLength={100} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field>
      </div>
    </Modal>
  );
}

function MembersTab({ data, isAdmin, reload }) {
  const { toast } = useApp();
  const [busy, run] = useAction();
  const [add, setAdd] = useState({ student_no: '', name: '', role: '부원' });
  const [bulk, setBulk] = useState(null);
  const [editing, setEditing] = useState(null);
  const [q, setQ] = useState('');
  const parsed = useMemo(() => (bulk ? parseRosterText(bulk) : null), [bulk]);
  const list = data.members.filter((m) => !q || `${m.name} ${m.student_no}`.includes(q.trim()));

  const addOne = async (e) => {
    e.preventDefault();
    const r = await run(() => rpc('members.add', { club_id: data.club.id, ...add }));
    if (r) {
      if (r.skipped) toast('이미 명단에 있는 학번이에요.', 'error');
      else toast(`${add.name}님을 추가했어요.`);
      setAdd({ student_no: '', name: '', role: '부원' });
      reload();
    }
  };
  const addBulk = async () => {
    const r = await run(() => rpc('members.add', { club_id: data.club.id, rows: parsed.rows }));
    if (r) {
      toast(`${r.added}명 추가${r.skipped ? `, ${r.skipped}명은 이미 있어서 건너뜀` : ''}`);
      setBulk(null);
      reload();
    }
  };
  const changeRole = (m, role) => run(() => rpc('members.update', { ...m, role }), '직책을 바꿨어요.').then((ok) => ok && reload());
  const remove = async (m) => {
    if (!confirm(`${m.name}(${m.student_no})을(를) 명단에서 삭제할까요?`)) return;
    if (await run(() => rpc('members.remove', { id: m.id }), '삭제했어요.')) reload();
  };

  return (
    <div className="stack" style={{ gap: 16 }}>
      <form className="panel row" onSubmit={addOne} style={{ padding: 14 }}>
        <input className="input sm" style={{ width: 100 }} placeholder="학번" inputMode="numeric" maxLength={5} required
          value={add.student_no} onChange={(e) => setAdd({ ...add, student_no: e.target.value.replace(/\D/g, '') })} />
        <input className="input sm" style={{ width: 120 }} placeholder="이름" required value={add.name} onChange={(e) => setAdd({ ...add, name: e.target.value })} />
        <select className="select sm" style={{ width: 90 }} value={add.role} onChange={(e) => setAdd({ ...add, role: e.target.value })}>
          {ROLES.map((r) => <option key={r}>{r}</option>)}
        </select>
        <button className="btn sm primary" disabled={busy}><Icon name="plus" size={14} /> 부원 추가</button>
        <span className="grow" />
        <button type="button" className="btn sm" onClick={() => setBulk(bulk == null ? '' : null)}>여러 명 붙여넣기</button>
        <button type="button" className="btn sm" onClick={() => run(() => exportClub(data))}><Icon name="download" size={14} /> 엑셀</button>
      </form>

      {bulk != null && (
        <div className="panel stack">
          <Field label="한 줄에 한 명씩 '학번 이름' (엑셀에서 학번·이름 두 칸을 복사해 붙여넣어도 돼요)">
            <textarea className="textarea" value={bulk} onChange={(e) => setBulk(e.target.value)} placeholder={'10101 홍길동\n10102 김송설'} />
          </Field>
          {parsed.errors.length > 0 && <div className="alert warn small">읽을 수 없는 줄: {parsed.errors.slice(0, 5).join(', ')}{parsed.errors.length > 5 ? ' …' : ''}</div>}
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <span className="small muted">{parsed.rows.length}명 인식됨</span>
            <button className="btn primary sm" disabled={!parsed.rows.length || busy} onClick={addBulk}>{parsed.rows.length}명 추가</button>
          </div>
        </div>
      )}

      <div className="row between">
        <span className="small muted">총 <b style={{ color: 'var(--ink)' }}>{data.members.length}</b>명</span>
        <input className="input sm" style={{ width: 180 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder="이름·학번 검색" />
      </div>
      {list.length === 0 ? (
        <Empty>명단이 비어 있어요.</Empty>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr><th>학번</th><th>이름</th><th>직책</th><th>메모</th>{isAdmin && <th>다른 동아리 소속</th>}<th /></tr>
            </thead>
            <tbody>
              {list.map((m) => (
                <tr key={m.id}>
                  <td className="nowrap">{m.student_no}</td>
                  <td className="nowrap"><b>{m.name}</b></td>
                  <td>
                    <select className="select sm" style={{ width: 82 }} value={m.role} onChange={(e) => changeRole(m, e.target.value)}>
                      {ROLES.map((r) => <option key={r}>{r}</option>)}
                    </select>
                  </td>
                  <td className="small muted">{m.note}</td>
                  {isAdmin && <td>{m.other_clubs?.length > 0 && <span className="badge warn">{m.other_clubs.join(', ')}</span>}</td>}
                  <td className="nowrap" style={{ textAlign: 'right' }}>
                    <button className="icon-btn" title="수정" onClick={() => setEditing(m)}><Icon name="edit" size={16} /></button>
                    <button className="icon-btn" title="삭제" onClick={() => remove(m)}><Icon name="trash" size={16} /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {editing && <MemberEditModal member={editing} onClose={() => setEditing(null)} onSaved={reload} />}
    </div>
  );
}

// ───────── 소개·홍보물·설정 ─────────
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

  const save = async (e) => {
    e?.preventDefault();
    if (await run(() => rpc('club.update', { id: c.id, fields: f }), '저장했어요.')) {
      reload();
      reloadApp();
    }
  };
  const upload = async (file) => {
    if (!file) return;
    const ok = await run(async () => {
      const dataUrl = await compressImage(file);
      await rpc('club.setPoster', { id: c.id, dataUrl });
    }, '홍보물을 올렸어요.');
    if (ok) {
      reload();
      reloadApp();
    }
  };
  const removePoster = async () => {
    if (!confirm('홍보물을 삭제할까요?')) return;
    if (await run(() => rpc('club.removePoster', { id: c.id }), '삭제했어요.')) {
      reload();
      reloadApp();
    }
  };
  const deleteClub = async () => {
    const typed = prompt(`정말 삭제하려면 동아리 이름 "${c.name}"을(를) 입력하세요.\n부원 명단과 지원서도 모두 함께 삭제됩니다.`);
    if (typed == null) return;
    if (await run(() => rpc('admin.clubDelete', { id: c.id, confirmName: typed }), '동아리를 삭제했어요.')) {
      await reloadApp();
      navigate('/admin/clubs');
    }
  };

  return (
    <div className="split">
      <form className="panel stack" onSubmit={save} style={{ gap: 16 }}>
        <div className="row between">
          <div className="panel-title">동아리 소개</div>
          <Switch checked={f.recruiting} onChange={(v) => setF({ ...f, recruiting: v })} label="신입 부원 모집" />
        </div>
        {f.recruiting && !settings.recruit_active && (
          <div className="alert small">모집을 켜 두면 총무부가 정한 모집 기간에 지원서를 받아요. (지금은 모집 기간이 아니에요)</div>
        )}
        <div className="form-grid">
          {isAdmin && (
            <>
              <Field label="동아리 이름"><input className="input" value={f.name} onChange={set('name')} /></Field>
              <Field label="정렬 순서" hint="작을수록 앞에 보여요"><input className="input" type="number" value={f.sort_order} onChange={set('sort_order')} /></Field>
            </>
          )}
          <Field label="분야" hint="예: 과학, 인문, 봉사"><input className="input" value={f.category} maxLength={20} onChange={set('category')} /></Field>
          <Field label="모집 인원" hint="비워 두면 표시 안 함"><input className="input" type="number" min={1} value={f.capacity} onChange={set('capacity')} /></Field>
          <Field label="한 줄 소개" className="full" hint={`${f.summary.length}/80`}>
            <input className="input" value={f.summary} maxLength={80} onChange={set('summary')} placeholder="카드에 보이는 짧은 소개" />
          </Field>
          <Field label="동아리 소개" className="full">
            <textarea className="textarea" value={f.description} maxLength={3000} onChange={set('description')} placeholder="어떤 동아리인지, 분위기, 지난 활동 성과 등" />
          </Field>
          <Field label="주요 활동" className="full">
            <textarea className="textarea" value={f.activities} maxLength={3000} onChange={set('activities')} placeholder={'- 매주 목요일 정기 모임\n- 학기별 탐구 발표회'} />
          </Field>
          <Field label="지원서 추가 질문 (선택)" className="full" hint="적어 두면 지원자가 꼭 답해야 해요">
            <input className="input" value={f.apply_question} maxLength={300} onChange={set('apply_question')} placeholder="예: 가장 인상 깊었던 과학 실험은?" />
          </Field>
        </div>
        <button className="btn primary lg" disabled={busy}>저장하기</button>
      </form>

      <div className="stack" style={{ gap: 16 }}>
        <div className="panel stack">
          <div className="panel-title">홍보물</div>
          {poster ? (
            <img src={poster} alt="홍보물" style={{ borderRadius: 10, border: '1px solid var(--line)' }} />
          ) : (
            <div className="drop" onClick={() => fileRef.current?.click()}>
              <Icon name="image" size={28} />
              <p className="small muted" style={{ marginTop: 8 }}>포스터 이미지를 올려 주세요<br />(JPG·PNG, 자동으로 용량을 줄여요)</p>
            </div>
          )}
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => { upload(e.target.files[0]); e.target.value = ''; }} />
          <div className="row">
            <button className="btn sm grow" onClick={() => fileRef.current?.click()} disabled={busy}><Icon name="upload" size={14} /> {poster ? '바꾸기' : '올리기'}</button>
            {poster && <button className="btn sm danger" onClick={removePoster} disabled={busy}>삭제</button>}
          </div>
        </div>
        <Link to={`/?club=${c.id}`} className="btn block"><Icon name="arrow" size={14} /> 학생들에게 보이는 화면 보기</Link>
        {isAdmin && (
          <div className="danger-zone stack">
            <b style={{ color: 'var(--danger)' }}>동아리 삭제</b>
            <p className="small muted">부원 명단·지원서·홍보물이 모두 지워지고 되돌릴 수 없어요.</p>
            <button className="btn sm danger" onClick={deleteClub}><Icon name="trash" size={14} /> 이 동아리 삭제</button>
          </div>
        )}
      </div>
    </div>
  );
}

// ───────── 부장 계정 (총무부 전용) ─────────
function LeadersTab({ data, reload }) {
  const [busy, run] = useAction();
  const [f, setF] = useState({ username: '', name: '' });
  const [issued, setIssued] = useState(null);
  const create = async (e) => {
    e.preventDefault();
    const r = await run(() => rpc('admin.userCreate', { ...f, role: 'leader', club_id: data.club.id }));
    if (r) {
      setIssued(r);
      setF({ username: '', name: '' });
      reload();
    }
  };
  const reset = async (u) => {
    if (!confirm(`${u.name}(${u.username})의 비밀번호를 초기화할까요?`)) return;
    const r = await run(() => rpc('admin.userResetPassword', { id: u.id }));
    if (r) setIssued(r);
  };
  return (
    <div className="stack" style={{ gap: 16 }}>
      <form className="panel row" onSubmit={create} style={{ padding: 14 }}>
        <input className="input sm" style={{ width: 160 }} placeholder="아이디 (영문)" required value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} />
        <input className="input sm" style={{ width: 160 }} placeholder="이름 (예: 홍길동 부장)" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <button className="btn sm primary" disabled={busy}><Icon name="key" size={14} /> 부장 계정 발급</button>
      </form>
      {data.leaders.length === 0 ? (
        <Empty>이 동아리를 관리할 부장 계정이 아직 없어요.</Empty>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>아이디</th><th>이름</th><th>마지막 로그인</th><th /></tr></thead>
            <tbody>
              {data.leaders.map((u) => (
                <tr key={u.id}>
                  <td>{u.username}</td>
                  <td>{u.name}</td>
                  <td className="small muted">{u.last_login_at ? fmtDate(u.last_login_at, true) : '아직 없음'}</td>
                  <td style={{ textAlign: 'right' }}><button className="btn sm" onClick={() => reset(u)}>비밀번호 초기화</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {issued && (
        <Modal open size="narrow" title="계정 정보" subtitle="이 창을 닫으면 비밀번호를 다시 볼 수 없어요. 부장에게 전달해 주세요." onClose={() => setIssued(null)}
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

  if (error) return <div className="container"><div className="alert danger" style={{ marginTop: 30 }}>{error}</div></div>;
  if (!data) return <Loading />;
  const c = data.club;
  const pending = data.applications.filter((a) => a.status === 'pending').length;
  const tabs = [
    ['apps', `지원자 ${data.applications.length}`],
    ['members', `부원 명단 ${data.members.length}`],
    ['intro', '소개·홍보물·설정'],
    ...(isAdmin ? [['leaders', `부장 계정 ${data.leaders.length}`]] : []),
  ];

  return (
    <div className="container">
      <div className="page-head">
        {isAdmin && <Link to="/admin/clubs" className="small muted row" style={{ gap: 4, marginBottom: 10 }}><Icon name="back" size={14} /> 전체 동아리</Link>}
        <div className="club-head">
          <Avatar name={c.name} large />
          <div className="grow">
            <div className="eyebrow">{isAdmin ? '총무부 · 동아리 관리' : '동아리 관리실'}</div>
            <h1>{c.name}</h1>
          </div>
          <div className="row">
            <span className={`badge ${c.recruiting ? 'solid' : 'gray'}`}>{c.recruiting ? '모집 켜짐' : '모집 꺼짐'}</span>
            {pending > 0 && <span className="badge info">심사 대기 {pending}</span>}
          </div>
        </div>
      </div>
      <div className="admin-tabs">
        {tabs.map(([k, label]) => (
          <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{label}</button>
        ))}
      </div>
      {tab === 'apps' && <ApplicantsTab data={data} isAdmin={isAdmin} reload={load} />}
      {tab === 'members' && <MembersTab data={data} isAdmin={isAdmin} reload={load} />}
      {tab === 'intro' && <IntroTab key={c.updated_at} data={data} isAdmin={isAdmin} reload={load} />}
      {tab === 'leaders' && isAdmin && <LeadersTab data={data} reload={load} />}
    </div>
  );
}
