// 엑셀 가져오기/내보내기. exceljs는 크기가 커서 필요할 때만 불러옵니다.
import { STATUS_LABEL } from './format.js';

async function loadExcel() {
  const mod = await import('exceljs');
  return mod.default || mod;
}

const GREEN = 'FF19553C';
const MINT = 'FFEAF3EB';
const thin = { style: 'thin', color: { argb: 'FFD5DED7' } };
const BORDER = { top: thin, left: thin, bottom: thin, right: thin };

function cellText(v) {
  if (v == null) return '';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === 'object') {
    if (Array.isArray(v.richText)) return v.richText.map((t) => t.text).join('').trim();
    if (v.result !== undefined) return cellText(v.result);
    if (v.text !== undefined) return cellText(v.text);
    return '';
  }
  return String(v).trim();
}

function normalizeNo(raw) {
  const s = String(raw).replace(/\s/g, '');
  return /^\d+(\.0+)?$/.test(s) ? String(parseInt(s, 10)) : s;
}

function colLetter(n) {
  let s = '';
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function styleHeader(row) {
  row.eachCell((c) => {
    c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: GREEN } };
    c.alignment = { vertical: 'middle', horizontal: 'center' };
    c.border = BORDER;
  });
  row.height = 22;
}

async function download(wb, filename) {
  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
};
const roleOrder = (r) => (r === '부장' ? 0 : r === '차장' ? 1 : 2);
const fmtTime = (v) => {
  const d = new Date(v);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

// ───────── 가져오기 ─────────
// 지원하는 양식
//  1) 원본 양식: 1행 동아리 이름(두 칸 병합), 2행 '학번' '이름', 그 아래 명단, 마지막 '인원' 행
//  2) 목록 양식: '동아리' '학번' '이름' ('직책') 열이 있는 표 (이 사이트에서 내보낸 '부원 상세' 시트)
export async function parseRosterFile(file) {
  if (!/\.xlsx$/i.test(file.name)) throw new Error('.xlsx 파일만 가져올 수 있어요. (엑셀에서 "다른 이름으로 저장 → Excel 통합 문서")');
  const ExcelJS = await loadExcel();
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await file.arrayBuffer());

  for (const ws of wb.worksheets) {
    const result = parseGrid(ws) || parseFlat(ws);
    if (result && result.clubs.length) return { ...result, sheet: ws.name };
  }
  throw new Error('명단을 찾지 못했어요. 1행에 동아리 이름, 2행에 "학번"/"이름"이 있는 양식인지 확인해 주세요.');
}

function finalize(map, errors) {
  const clubs = [];
  for (const [name, list] of map) {
    const seen = new Map();
    for (const m of list) {
      if (seen.has(m.student_no)) errors.push(`${name}: ${m.student_no} 학번이 두 번 있어서 하나만 넣었어요.`);
      seen.set(m.student_no, m);
    }
    clubs.push({ name, members: [...seen.values()] });
  }
  return { clubs, errors };
}

function parseGrid(ws) {
  const maxRow = ws.rowCount;
  const maxCol = ws.columnCount;
  for (let r = 1; r <= Math.min(10, maxRow); r++) {
    const starts = [];
    for (let c = 1; c <= maxCol; c++) {
      if (cellText(ws.getCell(r, c).value) === '학번' && cellText(ws.getCell(r, c + 1).value) === '이름') starts.push(c);
    }
    if (!starts.length || r === 1) continue;
    const map = new Map();
    const errors = [];
    for (const c of starts) {
      const name = cellText(ws.getCell(r - 1, c).value) || cellText(ws.getCell(r - 1, c + 1).value);
      if (!name) continue;
      const hasRole = cellText(ws.getCell(r, c + 2).value) === '직책';
      const list = map.get(name) || [];
      for (let row = r + 1; row <= maxRow; row++) {
        const no = normalizeNo(cellText(ws.getCell(row, c).value));
        const nm = cellText(ws.getCell(row, c + 1).value);
        if (no === '인원' || nm === '인원') break;
        if (!no && !nm) continue;
        if (!/^\d{5}$/.test(no) || !nm) {
          errors.push(`${name} ${row}행: "${no} ${nm}" — 학번(5자리)/이름을 확인해 주세요.`);
          continue;
        }
        const role = hasRole ? cellText(ws.getCell(row, c + 2).value) : '';
        list.push({ student_no: no, name: nm, role: role || undefined });
      }
      map.set(name, list);
    }
    if (map.size) return finalize(map, errors);
  }
  return null;
}

function parseFlat(ws) {
  for (let r = 1; r <= Math.min(10, ws.rowCount); r++) {
    const cols = {};
    for (let c = 1; c <= ws.columnCount; c++) {
      const t = cellText(ws.getCell(r, c).value);
      if (['동아리', '학번', '이름', '직책'].includes(t) && !cols[t]) cols[t] = c;
    }
    if (!cols['동아리'] || !cols['학번'] || !cols['이름']) continue;
    const map = new Map();
    const errors = [];
    for (let row = r + 1; row <= ws.rowCount; row++) {
      const club = cellText(ws.getCell(row, cols['동아리']).value);
      const no = normalizeNo(cellText(ws.getCell(row, cols['학번']).value));
      const nm = cellText(ws.getCell(row, cols['이름']).value);
      if (!club && !no && !nm) continue;
      if (!club || !/^\d{5}$/.test(no) || !nm) {
        errors.push(`${row}행: "${club} ${no} ${nm}" — 확인해 주세요.`);
        continue;
      }
      const role = cols['직책'] ? cellText(ws.getCell(row, cols['직책']).value) : '';
      if (!map.has(club)) map.set(club, []);
      map.get(club).push({ student_no: no, name: nm, role: role || undefined });
    }
    return finalize(map, errors);
  }
  return null;
}

// ───────── 내보내기: 전체 ─────────
export async function exportAll({ clubs, members, applications }, cohortLabel = '') {
  const ExcelJS = await loadExcel();
  const wb = new ExcelJS.Workbook();
  wb.creator = '김천고 학생회 총무부';
  const clubName = Object.fromEntries(clubs.map((c) => [c.id, c.name]));
  const byClub = clubs.map((c) => ({
    ...c,
    members: members.filter((m) => m.club_id === c.id).sort((a, b) => roleOrder(a.role) - roleOrder(b.role) || a.student_no.localeCompare(b.student_no)),
    apps: applications.filter((a) => a.club_id === c.id),
  }));
  const memberClubs = new Map();
  members.forEach((m) => memberClubs.set(`${m.student_no}|${m.name}`, [...(memberClubs.get(`${m.student_no}|${m.name}`) || []), clubName[m.club_id]]));

  // 1) 원본과 같은 양식의 명단
  const grid = wb.addWorksheet('동아리 명단', { views: [{ state: 'frozen', ySplit: 2 }] });
  const maxRows = Math.max(1, ...byClub.map((c) => c.members.length));
  const lastRow = 3 + maxRows;
  byClub.forEach((c, i) => {
    const col = i * 2 + 1;
    grid.mergeCells(1, col, 1, col + 1);
    grid.getCell(1, col).value = c.name;
    grid.getCell(2, col).value = '학번';
    grid.getCell(2, col + 1).value = '이름';
    c.members.forEach((m, r) => {
      grid.getCell(3 + r, col).value = Number(m.student_no);
      grid.getCell(3 + r, col + 1).value = m.name;
      if (m.role !== '부원') grid.getCell(3 + r, col + 1).font = { bold: true };
    });
    const L = colLetter(col);
    grid.getCell(lastRow, col).value = '인원';
    grid.getCell(lastRow, col + 1).value = { formula: `COUNT(${L}3:${L}${lastRow - 1})`, result: c.members.length };
    grid.getColumn(col).width = 9;
    grid.getColumn(col + 1).width = 10;
  });
  styleHeader(grid.getRow(1));
  grid.getRow(2).eachCell((cell) => {
    cell.font = { bold: true, color: { argb: GREEN } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: MINT } };
    cell.alignment = { horizontal: 'center' };
  });
  grid.getRow(lastRow).eachCell((cell) => {
    cell.font = { bold: true };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: MINT } };
  });

  // 2) 부원 상세 (다시 가져오기에도 쓸 수 있는 목록 양식)
  const detail = wb.addWorksheet('부원 상세', { views: [{ state: 'frozen', ySplit: 1 }] });
  detail.columns = [
    { header: '동아리', key: 'club', width: 14 },
    { header: '학번', key: 'no', width: 9 },
    { header: '이름', key: 'name', width: 10 },
    { header: '직책', key: 'role', width: 8 },
    { header: '메모', key: 'note', width: 20 },
    { header: '중복 소속', key: 'dup', width: 24 },
  ];
  byClub.forEach((c) =>
    c.members.forEach((m) => {
      const others = (memberClubs.get(`${m.student_no}|${m.name}`) || []).filter((n) => n !== c.name);
      detail.addRow({ club: c.name, no: m.student_no, name: m.name, role: m.role, note: m.note, dup: others.join(', ') });
    }),
  );
  styleHeader(detail.getRow(1));
  detail.autoFilter = 'A1:F1';

  // 3) 지원자
  addApplicationsSheet(wb, applications, clubName, members);

  // 4) 요약
  const sum = wb.addWorksheet('요약');
  sum.columns = [
    { header: '동아리', key: 'club', width: 14 },
    { header: '모집 중', key: 'rec', width: 8 },
    { header: '부원 수', key: 'm', width: 8 },
    { header: `${cohortLabel} 지원자`, key: 'a', width: 11 },
    { header: '심사 중', key: 'p', width: 8 },
    { header: '합격', key: 'y', width: 7 },
    { header: '불합격', key: 'n', width: 7 },
  ];
  byClub.forEach((c) =>
    sum.addRow({
      club: c.name, rec: c.recruiting ? 'O' : '', m: c.members.length, a: c.apps.length,
      p: c.apps.filter((a) => a.status === 'pending').length,
      y: c.apps.filter((a) => a.status === 'accepted').length,
      n: c.apps.filter((a) => a.status === 'rejected').length,
    }),
  );
  const total = sum.addRow({ club: '합계', m: members.length, a: applications.length });
  total.font = { bold: true };
  styleHeader(sum.getRow(1));

  await download(wb, `동아리_명단_${today()}.xlsx`);
}

function addApplicationsSheet(wb, applications, clubName, members) {
  const ws = wb.addWorksheet('지원자', { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = [
    { header: '동아리', key: 'club', width: 14 },
    { header: '학번', key: 'no', width: 9 },
    { header: '이름', key: 'name', width: 10 },
    { header: '상태', key: 'status', width: 8 },
    { header: '지원 일시', key: 'at', width: 17 },
    { header: '지원 동기', key: 'mot', width: 50 },
    { header: '질문 답변', key: 'ans', width: 36 },
    { header: '메모', key: 'memo', width: 20 },
    { header: '부원 등록', key: 'enrolled', width: 9 },
  ];
  const memberKey = new Set(members.map((m) => `${m.club_id}:${m.student_no}:${m.name}`));
  applications.forEach((a) => {
    const row = ws.addRow({
      club: clubName[a.club_id], no: a.student_no, name: a.name, status: STATUS_LABEL[a.status],
      at: fmtTime(a.created_at), mot: a.motivation, ans: a.answer, memo: a.memo,
      enrolled: memberKey.has(`${a.club_id}:${a.student_no}:${a.name}`) ? 'O' : '',
    });
    row.alignment = { vertical: 'top', wrapText: true };
  });
  styleHeader(ws.getRow(1));
  ws.autoFilter = 'A1:I1';
}

// ───────── 내보내기: 동아리 하나 ─────────
export async function exportClub({ club, members, applications }) {
  const ExcelJS = await loadExcel();
  const wb = new ExcelJS.Workbook();
  const ms = wb.addWorksheet('부원 명단');
  ms.columns = [
    { header: '동아리', key: 'club', width: 14 },
    { header: '학번', key: 'no', width: 9 },
    { header: '이름', key: 'name', width: 10 },
    { header: '직책', key: 'role', width: 8 },
    { header: '메모', key: 'note', width: 24 },
  ];
  members.forEach((m) => ms.addRow({ club: club.name, no: m.student_no, name: m.name, role: m.role, note: m.note }));
  styleHeader(ms.getRow(1));
  addApplicationsSheet(wb, applications, { [club.id]: club.name }, members);
  await download(wb, `${club.name.replace(/[\\/:*?"<>|]/g, '')}_${today()}.xlsx`);
}
