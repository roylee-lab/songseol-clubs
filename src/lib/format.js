export const STATUS_LABEL = { pending: '심사 중', accepted: '합격', rejected: '불합격' };
export const ROLE_LABEL = { admin: '총무부', leader: '동아리 부장', student: '일반' };
// 권한 단계: 오른쪽으로 갈수록 크고, 아래 단계 권한을 모두 가짐
export const ROLE_ORDER = ['student', 'leader', 'admin'];

export function fmtDate(value, withTime = false) {
  if (!value) return '';
  const d = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(value + 'T00:00:00') : new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const base = `${d.getMonth() + 1}/${d.getDate()}`;
  if (!withTime) return base;
  return `${base} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function fmtFullDate(value) {
  if (!value) return '';
  const d = new Date(value + 'T00:00:00');
  const w = '일월화수목금토'[d.getDay()];
  return `${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}.(${w})`;
}

// 모집 마감까지 남은 날 (오늘 기준, 'YYYY-MM-DD' 문자열)
export function daysLeft(today, end) {
  if (!today || !end) return null;
  return Math.round((new Date(end + 'T00:00:00') - new Date(today + 'T00:00:00')) / 86400000);
}

// 'M월 D일(요일)'
export function fmtDay(value) {
  if (!value) return '';
  const d = new Date(value + 'T00:00:00');
  return `${d.getMonth() + 1}월 ${d.getDate()}일(${'일월화수목금토'[d.getDay()]})`;
}

export function recruitShort(s) {
  if (!s?.recruit_start && !s?.recruit_end) return '';
  if (s.recruit_start && s.recruit_end) return `${fmtDay(s.recruit_start)} – ${fmtDay(s.recruit_end)}`;
  return s.recruit_end ? `${fmtDay(s.recruit_end)}까지` : `${fmtDay(s.recruit_start)}부터`;
}

export function recruitPeriod(s) {
  if (!s) return '';
  if (s.recruit_start && s.recruit_end) return `${fmtFullDate(s.recruit_start)} ~ ${fmtFullDate(s.recruit_end)}`;
  if (s.recruit_start) return `${fmtFullDate(s.recruit_start)}부터`;
  if (s.recruit_end) return `${fmtFullDate(s.recruit_end)}까지`;
  return '';
}

export const koSort = (a, b) => a.localeCompare(b, 'ko');

// "10726 이찬유" 같은 줄들을 [{student_no, name}]로 (엑셀에서 두 칸 복사해 붙여넣어도 됨)
export function parseRosterText(textValue) {
  const rows = [];
  const errors = [];
  textValue.split(/\r?\n/).forEach((line, i) => {
    const t = line.trim();
    if (!t) return;
    const m = /^(\d{5})[\s,\t]+(.+)$/.exec(t) || /^(.+?)[\s,\t]+(\d{5})$/.exec(t);
    if (!m) return errors.push(`${i + 1}번째 줄: "${t}"`);
    const [no, name] = /^\d{5}$/.test(m[1]) ? [m[1], m[2]] : [m[2], m[1]];
    rows.push({ student_no: no, name: name.trim() });
  });
  return { rows, errors };
}

export const canManage = (me, clubId) => !!me && (me.role === 'admin' || (me.role === 'leader' && me.club_id === clubId));
