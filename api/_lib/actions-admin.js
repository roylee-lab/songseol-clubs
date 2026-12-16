import { fail } from './http.js';
import { requireAdmin, hashPassword, tempPassword } from './auth.js';
import { getSettings } from './actions-public.js';
import { MEMBER_ROLES } from './actions-club.js';
import { text, id, optInt, studentNo, optDate, oneOf, bool } from './validate.js';
import { logActivity } from './log.js';

const ROLES = ['admin', 'leader', 'student'];

function checkUsername(username) {
  if (!/^[A-Za-z0-9_.-]{3,30}$/.test(username)) fail(400, '아이디는 영문·숫자·._- 3~30자로 입력해 주세요.');
}

export const adminActions = {
  // 전체 현황: 모든 동아리의 부원과 지원자를 한 번에
  async 'admin.overview'(_, ctx) {
    requireAdmin(ctx);
    const { sql } = ctx;
    const [clubs, members, applications, [counts]] = await Promise.all([
      sql`select id, name, category, recruiting, capacity, sort_order, poster_updated_at, logo_updated_at,
                 (summary <> '' or description <> '') as has_intro
          from clubs order by sort_order, name`,
      sql`select id, club_id, student_no, name, role, note from members order by student_no`,
      sql`select id, club_id, user_id, student_no, name, motivation, answer, status, memo, created_at
          from applications order by created_at`,
      sql`select
            (select count(*)::int from users where role = 'student') as students,
            (select count(*)::int from users where role = 'leader') as leaders,
            (select count(*)::int from users where role = 'admin') as admins`,
    ]);
    return { clubs, members, applications, counts };
  },

  async 'admin.clubCreate'(p, ctx) {
    requireAdmin(ctx);
    const name = text(p.name, { max: 30, required: true, label: '동아리 이름' });
    const category = text(p.category, { max: 20, label: '분야' });
    try {
      const [c] = await ctx.sql`
        insert into clubs (name, category, sort_order)
        values (${name}, ${category}, coalesce((select max(sort_order) + 1 from clubs), 0))
        returning id`;
      await logActivity(ctx, '동아리 추가', name, c.id);
      return { id: c.id };
    } catch (e) {
      if (e.code === '23505') fail(409, '같은 이름의 동아리가 이미 있습니다.');
      throw e;
    }
  },

  async 'admin.clubDelete'(p, ctx) {
    requireAdmin(ctx);
    const clubId = id(p.id, '동아리');
    const [c] = await ctx.sql`select name from clubs where id = ${clubId}`;
    if (!c) fail(404, '동아리를 찾을 수 없습니다.');
    if (String(p.confirmName || '').trim() !== c.name) fail(400, '확인용 동아리 이름이 일치하지 않습니다.');
    await ctx.sql`delete from clubs where id = ${clubId}`;
    await logActivity(ctx, '동아리 삭제', c.name);
    return { ok: true };
  },

  // ───────── 계정 ─────────
  async 'admin.users'(_, ctx) {
    requireAdmin(ctx);
    return ctx.sql`
      select u.id, u.username, u.name, u.student_no, u.role, u.club_id, c.name as club_name,
             u.must_change_password, u.last_login_at, u.created_at, u.email, u.email_verified_at,
             (u.locked_until is not null and u.locked_until > now()) as locked,
             (select count(*)::int from applications a where a.user_id = u.id) as app_count
      from users u left join clubs c on c.id = u.club_id
      order by case u.role when 'admin' then 0 when 'leader' then 1 else 2 end, u.username`;
  },

  async 'admin.userCreate'(p, ctx) {
    requireAdmin(ctx);
    const role = oneOf(p.role, ROLES, '권한');
    const name = text(p.name, { max: 20, required: true, label: '이름' });
    const sno = p.student_no ? studentNo(p.student_no) : null;
    let username = text(p.username, { max: 30, label: '아이디' });
    if (role === 'student') {
      if (!sno) fail(400, '학생 계정은 학번이 필요합니다.');
      username = sno;
    } else {
      checkUsername(username);
    }
    // 부장은 담당 동아리 필수, 일반·총무부는 소속 동아리 선택
    const clubId = role === 'leader' ? id(p.club_id, '담당 동아리') : p.club_id ? id(p.club_id, '소속 동아리') : null;
    const password = tempPassword();
    try {
      const [u] = await ctx.sql`
        insert into users (username, password_hash, name, student_no, role, club_id, must_change_password)
        values (${username}, ${await hashPassword(password)}, ${name}, ${sno}, ${role}, ${clubId}, true)
        returning id`;
      await logActivity(ctx, '계정 발급', `${username} (${name})`, clubId);
      return { id: u.id, username, password };
    } catch (e) {
      if (e.code === '23505') fail(409, '이미 있는 아이디(학번)입니다.');
      throw e;
    }
  },

  async 'admin.userUpdate'(p, ctx) {
    const me = requireAdmin(ctx);
    const userId = id(p.id);
    const role = oneOf(p.role, ROLES, '권한');
    if (userId === me.id && role !== 'admin') fail(400, '자기 계정의 총무부 권한은 해제할 수 없습니다.');
    const [before] = await ctx.sql`select username, role from users where id = ${userId}`;
    if (!before) fail(404, '계정을 찾을 수 없습니다.');
    const patch = {
      name: text(p.name, { max: 20, required: true, label: '이름' }),
      role,
      club_id: role === 'leader' ? id(p.club_id, '담당 동아리') : p.club_id ? id(p.club_id, '소속 동아리') : null,
      student_no: p.student_no ? studentNo(p.student_no) : null,
    };
    await ctx.sql`update users set ${ctx.sql(patch)} where id = ${userId}`;
    const L = { admin: '총무부', leader: '동아리 부장', student: '일반' };
    const what = before.role !== role ? `권한 ${L[before.role]} → ${L[role]}` : '정보 수정';
    await logActivity(ctx, '계정 수정', `${before.username} (${patch.name}): ${what}`, patch.club_id);
    return { ok: true };
  },

  // 부원 명단으로 학생 계정 일괄 생성: 아이디·비밀번호 = gchs+학번, 소속 동아리 지정, 첫 로그인 때 변경
  // dry=true면 미리보기만. 비밀번호 해시가 느려서 한 번에 최대 40개씩 만들고 남은 수를 돌려줌
  async 'admin.memberAccounts'(p, ctx) {
    requireAdmin(ctx);
    const { sql } = ctx;
    const people = await sql`
      select distinct on (m.student_no, m.name) m.student_no, m.name, m.club_id, c.name as club_name
      from members m join clubs c on c.id = m.club_id
      order by m.student_no, m.name, c.sort_order, c.name`;
    // 이미 계정이 있는지는 아이디(gchs+학번)와 학번+이름 둘 다로 확인 (아이디를 바꾼 학생도 포함)
    const users = await sql`select lower(username) as u, student_no, name from users`;
    const existing = new Set(users.map((r) => r.u));
    const existingPeople = new Set(users.filter((r) => r.student_no).map((r) => `${r.student_no}|${r.name}`));
    const seen = new Map();
    const todo = [];
    const conflicts = [];
    let have = 0;
    for (const x of people) {
      const username = `gchs${x.student_no}`;
      if (seen.has(username)) {
        conflicts.push(`${x.student_no} ${x.name} (${x.club_name}) / ${seen.get(username)}`);
        continue;
      }
      seen.set(username, `${x.name} (${x.club_name})`);
      if (existing.has(username) || existingPeople.has(`${x.student_no}|${x.name}`)) have++;
      else todo.push({ ...x, username });
    }
    if (p.dry) return { people: people.length, existing: have, toCreate: todo.length, conflicts };

    const batch = todo.slice(0, optInt(p.limit, { min: 1, max: 40, label: '개수' }) || 20);
    let created = 0;
    for (const t of batch) {
      const rows = await sql`
        insert into users (username, password_hash, name, student_no, role, club_id, must_change_password)
        values (${t.username}, ${await hashPassword(t.username)}, ${t.name}, ${t.student_no}, 'student', ${t.club_id}, true)
        on conflict (username) do nothing
        returning id`;
      created += rows.length;
    }
    if (created) await logActivity(ctx, '부원 계정 일괄 생성', `${created}개`);
    return { created, remaining: todo.length - batch.length, conflicts };
  },

  async 'admin.userResetPassword'(p, ctx) {
    requireAdmin(ctx);
    const userId = id(p.id);
    const password = tempPassword();
    const rows = await ctx.sql`
      update users set password_hash = ${await hashPassword(password)}, must_change_password = true,
             failed_logins = 0, locked_until = null, session_version = session_version + 1
      where id = ${userId} returning username`;
    if (!rows.length) fail(404, '계정을 찾을 수 없습니다.');
    await logActivity(ctx, '비밀번호 초기화', rows[0].username);
    return { username: rows[0].username, password };
  },

  async 'admin.userDelete'(p, ctx) {
    const me = requireAdmin(ctx);
    const userId = id(p.id);
    if (userId === me.id) fail(400, '자기 계정은 삭제할 수 없습니다.');
    const del = await ctx.sql`delete from users where id = ${userId} returning username, name`;
    if (del.length) await logActivity(ctx, '계정 삭제', `${del[0].username} (${del[0].name})`);
    return { ok: true };
  },

  // ───────── 설정 ─────────
  async 'admin.settings'(_, ctx) {
    requireAdmin(ctx);
    return getSettings(ctx.sql, { includeSecret: true });
  },

  async 'admin.settingsUpdate'(p, ctx) {
    requireAdmin(ctx);
    const patch = {
      cohort_label: text(p.cohort_label, { max: 20, required: true, label: '모집 기수' }),
      recruit_open: bool(p.recruit_open),
      recruit_start: optDate(p.recruit_start, '모집 시작일'),
      recruit_end: optDate(p.recruit_end, '모집 마감일'),
      notice: text(p.notice, { max: 3000, label: '모집 안내문' }),
      max_applications: optInt(p.max_applications, { min: 1, max: 30, label: '최대 지원 수' }) ?? 1,
      results_public: bool(p.results_public),
      signup_open: bool(p.signup_open),
      signup_code: text(p.signup_code, { max: 30, label: '가입 코드' }),
    };
    if (patch.recruit_start && patch.recruit_end && patch.recruit_start > patch.recruit_end) {
      fail(400, '시작일이 마감일보다 늦습니다.');
    }
    await ctx.sql`update settings set ${ctx.sql(patch)}, updated_at = now() where id = 1`;
    await logActivity(ctx, '모집 설정 변경', `${patch.recruit_open ? '모집 열림' : '모집 닫힘'}, ${patch.recruit_start || '-'}~${patch.recruit_end || '-'}, 결과 ${patch.results_public ? '공개' : '비공개'}`);
    return { ok: true };
  },

  // ───────── 데이터 ─────────
  // 엑셀에서 읽은 명단 반영. mode: 'merge'(추가·수정만) | 'replace'(파일에 있는 동아리는 명단을 파일과 똑같이)
  async 'admin.import'(p, ctx) {
    requireAdmin(ctx);
    const mode = oneOf(p.mode, ['merge', 'replace'], '가져오기 방식');
    const list = Array.isArray(p.clubs) ? p.clubs : [];
    if (!list.length) fail(400, '가져올 동아리가 없습니다.');
    if (list.length > 200) fail(400, '동아리가 너무 많습니다.');
    const clubs = list.map((c) => ({
      name: text(c.name, { max: 30, required: true, label: '동아리 이름' }),
      members: (Array.isArray(c.members) ? c.members : []).map((m) => ({
        student_no: studentNo(m.student_no),
        name: text(m.name, { max: 20, required: true, label: '이름' }),
        role: MEMBER_ROLES.includes(m.role) ? m.role : null,
      })),
    }));
    const summary = { createdClubs: 0, added: 0, updated: 0, removed: 0 };
    await ctx.sql.begin(async (sql) => {
      for (const c of clubs) {
        let [club] = await sql`select id from clubs where name = ${c.name}`;
        if (!club) {
          [club] = await sql`
            insert into clubs (name, sort_order)
            values (${c.name}, coalesce((select max(sort_order) + 1 from clubs), 0)) returning id`;
          summary.createdClubs++;
        }
        if (mode === 'replace') {
          const keep = c.members.map((m) => m.student_no);
          const del = keep.length
            ? await sql`delete from members where club_id = ${club.id} and student_no not in ${sql(keep)} returning id`
            : await sql`delete from members where club_id = ${club.id} returning id`;
          summary.removed += del.length;
        }
        if (c.members.length) {
          const rows = c.members.map((m) => ({
            club_id: club.id, student_no: m.student_no, name: m.name, role: m.role || '부원',
          }));
          const res = await sql`
            insert into members ${sql(rows, 'club_id', 'student_no', 'name', 'role')}
            on conflict (club_id, student_no) do update set name = excluded.name
            returning (xmax = 0) as inserted`;
          res.forEach((r) => (r.inserted ? summary.added++ : summary.updated++));
        }
      }
    });
    await logActivity(ctx, '엑셀 명단 반영', `${mode === 'replace' ? '바꾸기' : '더하기'}: 새 동아리 ${summary.createdClubs}, 추가 ${summary.added}, 수정 ${summary.updated}, 삭제 ${summary.removed}`);
    return summary;
  },

  // 새 모집을 시작할 때 이전 지원서 전체 삭제
  async 'admin.clearApplications'(p, ctx) {
    requireAdmin(ctx);
    if (p.confirm !== '전체 삭제') fail(400, "확인 문구 '전체 삭제'를 정확히 입력해 주세요.");
    const rows = await ctx.sql`delete from applications returning id`;
    await logActivity(ctx, '지원서 전체 삭제', `${rows.length}건`);
    return { removed: rows.length };
  },
};
