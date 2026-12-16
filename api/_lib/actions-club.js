import { fail } from './http.js';
import { requireUser, requireClub } from './auth.js';
import { getSettings } from './actions-public.js';
import { text, id, optInt, studentNo, oneOf, bool } from './validate.js';
import { logActivity } from './log.js';

export const MEMBER_ROLES = ['부장', '차장', '부원'];
const STATUSES = ['pending', 'accepted', 'rejected'];

async function getClub(sql, clubId) {
  const [c] = await sql`select * from clubs where id = ${clubId}`;
  if (!c) fail(404, '동아리를 찾을 수 없습니다.');
  return c;
}

export const clubActions = {
  // ───────── 학생: 지원 ─────────
  async 'apps.mine'(_, ctx) {
    const me = requireUser(ctx);
    const { sql } = ctx;
    const s = await getSettings(sql);
    const apps = await sql`
      select a.id, a.club_id, c.name as club_name, a.motivation, a.answer, a.status,
             a.created_at, a.updated_at, c.apply_question, c.applicant_note
      from applications a join clubs c on c.id = a.club_id
      where a.user_id = ${me.id}
      order by a.created_at`;
    const memberships = me.student_no
      ? await sql`
          select c.id as club_id, c.name as club_name, m.role
          from members m join clubs c on c.id = m.club_id
          where m.student_no = ${me.student_no} and m.name = ${me.name}`
      : [];
    // 결과 발표 전에는 합격/불합격을 보여주지 않음
    const masked = apps.map((a) => ({ ...a, status: s.results_public ? a.status : 'pending' }));
    return { applications: masked, memberships, resultsPublic: s.results_public };
  },

  async 'apps.apply'(p, ctx) {
    const me = requireUser(ctx);
    const { sql } = ctx;
    // 권한 단계와 관계없이 학번이 있는 계정은 지원 가능 (부장은 자기 동아리 제외)
    if (!me.student_no) fail(403, '학번이 등록된 계정만 지원할 수 있습니다. 총무부에 학번 등록을 요청하세요.');
    const clubId = id(p.club_id, '동아리');
    if (me.role === 'leader' && me.club_id === clubId) fail(400, '담당 동아리에는 지원할 수 없습니다.');
    const s = await getSettings(sql);
    if (!s.recruit_active) fail(400, '모집 기간이 아닙니다.');
    const club = await getClub(sql, clubId);
    if (!club.recruiting) fail(400, '현재 모집하지 않는 동아리입니다.');
    const motivation = text(p.motivation, { max: 1000, required: true, label: '지원 동기' });
    if (motivation.length < 10) fail(400, '지원 동기를 10자 이상 입력해 주세요.');
    const answer = text(p.answer, { max: 1000, required: !!club.apply_question, label: '동아리 질문 답변' });

    const [{ already }] = await sql`
      select exists(select 1 from members where club_id = ${clubId} and student_no = ${me.student_no} and name = ${me.name}) as already`;
    if (already) fail(400, '이미 이 동아리 부원입니다.');
    const [{ n }] = await sql`select count(*)::int as n from applications where user_id = ${me.id}`;
    if (n >= s.max_applications) fail(400, `동아리는 최대 ${s.max_applications}곳까지 지원할 수 있습니다.`);

    const rows = await sql`
      insert into applications (club_id, user_id, student_no, name, motivation, answer)
      values (${clubId}, ${me.id}, ${me.student_no}, ${me.name}, ${motivation}, ${answer})
      on conflict (club_id, user_id) do nothing
      returning id`;
    if (!rows.length) fail(409, '이미 지원한 동아리입니다. 내 정보에서 수정할 수 있습니다.');
    return { id: rows[0].id };
  },

  async 'apps.edit'(p, ctx) {
    const me = requireUser(ctx);
    const { sql } = ctx;
    const appId = id(p.id);
    const s = await getSettings(sql);
    if (!s.recruit_active) fail(400, '모집 기간이 끝나 수정할 수 없습니다.');
    const [a] = await sql`select * from applications where id = ${appId} and user_id = ${me.id}`;
    if (!a) fail(404, '지원서를 찾을 수 없습니다.');
    // 결과 발표 전에는 심사 결과를 드러내지 않도록 모두 '심사 중'처럼 처리
    if (s.results_public && a.status !== 'pending') fail(400, '이미 심사가 끝난 지원서입니다.');
    const club = await getClub(sql, a.club_id);
    const motivation = text(p.motivation, { max: 1000, required: true, label: '지원 동기' });
    if (motivation.length < 10) fail(400, '지원 동기를 10자 이상 입력해 주세요.');
    const answer = text(p.answer, { max: 1000, required: !!club.apply_question, label: '동아리 질문 답변' });
    await sql`update applications set motivation = ${motivation}, answer = ${answer}, updated_at = now() where id = ${appId}`;
    return { ok: true };
  },

  async 'apps.withdraw'(p, ctx) {
    const me = requireUser(ctx);
    const { sql } = ctx;
    const appId = id(p.id);
    const s = await getSettings(sql);
    if (!s.recruit_active) fail(400, '모집 기간이 끝나 취소할 수 없습니다. 총무부에 문의해 주세요.');
    const rows = await sql`
      delete from applications
      where id = ${appId} and user_id = ${me.id} and (status = 'pending' or ${!s.results_public})
      returning id`;
    if (!rows.length) fail(400, '취소할 수 없는 지원서입니다.');
    return { ok: true };
  },

  // ───────── 부장/총무부: 동아리 관리 ─────────
  async 'club.detail'(p, ctx) {
    const clubId = id(p.id, '동아리');
    const me = requireClub(ctx, clubId);
    const { sql } = ctx;
    const isAdmin = me.role === 'admin';
    const club = await getClub(sql, clubId);
    const members = await sql`
      select m.*,
        (select coalesce(json_agg(c2.name order by c2.name), '[]'::json)
           from members m2 join clubs c2 on c2.id = m2.club_id
          where m2.student_no = m.student_no and m2.name = m.name and m2.club_id <> m.club_id) as other_clubs
      from members m where m.club_id = ${clubId}
      order by case m.role when '부장' then 0 when '차장' then 1 else 2 end, m.student_no`;
    const applications = await sql`
      select a.*,
        exists(select 1 from members m where m.club_id = a.club_id and m.student_no = a.student_no and m.name = a.name) as enrolled,
        (select coalesce(json_agg(c2.name order by c2.name), '[]'::json)
           from applications a2 join clubs c2 on c2.id = a2.club_id
          where a2.user_id = a.user_id and a2.club_id <> a.club_id) as other_apps,
        (select coalesce(json_agg(c3.name order by c3.name), '[]'::json)
           from members m3 join clubs c3 on c3.id = m3.club_id
          where m3.student_no = a.student_no and m3.name = a.name and m3.club_id <> a.club_id) as other_clubs
      from applications a where a.club_id = ${clubId}
      order by a.created_at`;
    const leaders = await sql`
      select id, username, name, last_login_at from users where role = 'leader' and club_id = ${clubId}`;
    // 다른 동아리 지원 여부는 공정한 선발을 위해 총무부에게만 보여줌
    const apps = isAdmin ? applications : applications.map(({ other_apps, other_clubs, ...a }) => a);
    const mems = isAdmin ? members : members.map(({ other_clubs, ...m }) => m);
    return { club, members: mems, applications: apps, leaders };
  },

  async 'club.update'(p, ctx) {
    const clubId = id(p.id, '동아리');
    const me = requireClub(ctx, clubId);
    const f = p.fields || {};
    const patch = {};
    if ('summary' in f) patch.summary = text(f.summary, { max: 80, label: '한 줄 소개' });
    if ('description' in f) patch.description = text(f.description, { max: 3000, label: '소개' });
    if ('activities' in f) patch.activities = text(f.activities, { max: 3000, label: '주요 활동' });
    if ('apply_question' in f) patch.apply_question = text(f.apply_question, { max: 300, label: '지원 질문' });
    if ('applicant_note' in f) patch.applicant_note = text(f.applicant_note, { max: 1000, label: '지원자 안내' });
    if ('category' in f) patch.category = text(f.category, { max: 20, label: '분야' });
    if ('recruiting' in f) patch.recruiting = bool(f.recruiting);
    if ('capacity' in f) patch.capacity = optInt(f.capacity, { min: 1, max: 200, label: '모집 인원' });
    if (me.role === 'admin') {
      if ('name' in f) patch.name = text(f.name, { max: 30, required: true, label: '동아리 이름' });
      if ('sort_order' in f) patch.sort_order = optInt(f.sort_order, { min: -1000, max: 1000, label: '정렬 순서' }) ?? 0;
    }
    const [cur] = await ctx.sql`select * from clubs where id = ${clubId}`;
    if (!cur) fail(404, '동아리를 찾을 수 없습니다.');
    const keys = Object.keys(patch).filter((k) => String(cur[k] ?? '') !== String(patch[k] ?? ''));
    if (!keys.length) return { ok: true };
    try {
      await ctx.sql`update clubs set ${ctx.sql(patch, keys)}, updated_at = now() where id = ${clubId}`;
    } catch (e) {
      if (e.code === '23505') fail(409, '같은 이름의 동아리가 이미 있습니다.');
      throw e;
    }
    const LABEL = {
      summary: '한 줄 소개', description: '소개', activities: '주요 활동', apply_question: '지원 질문',
      applicant_note: '지원자 안내', category: '분야', recruiting: patch.recruiting ? '모집 켬' : '모집 끔',
      capacity: '모집 인원', name: '이름', sort_order: '순서',
    };
    await logActivity(ctx, '동아리 정보 수정', keys.map((k) => LABEL[k] || k).join(', '), clubId);
    return { ok: true };
  },

  async 'club.setPoster'(p, ctx) {
    const clubId = id(p.id, '동아리');
    requireClub(ctx, clubId);
    const m = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(p.dataUrl || ''));
    if (!m) fail(400, '이미지 형식이 올바르지 않습니다. (PNG/JPG/WEBP)');
    const buf = Buffer.from(m[2], 'base64');
    if (buf.length > 1.5 * 1024 * 1024) fail(413, '이미지가 너무 큽니다. (최대 1.5MB)');
    const { sql } = ctx;
    await sql.begin(async (tx) => {
      await tx`
        insert into club_posters (club_id, mime, data, updated_at) values (${clubId}, ${m[1]}, ${buf}, now())
        on conflict (club_id) do update set mime = excluded.mime, data = excluded.data, updated_at = now()`;
      await tx`update clubs set poster_updated_at = now() where id = ${clubId}`;
    });
    await logActivity(ctx, '홍보물 등록', '', clubId);
    return { ok: true };
  },

  async 'club.removePoster'(p, ctx) {
    const clubId = id(p.id, '동아리');
    requireClub(ctx, clubId);
    await ctx.sql`delete from club_posters where club_id = ${clubId}`;
    await ctx.sql`update clubs set poster_updated_at = null where id = ${clubId}`;
    await logActivity(ctx, '홍보물 삭제', '', clubId);
    return { ok: true };
  },

  // 동아리 로고 (홍보물과 별도). PNG는 투명 배경을 살리기 위해 그대로 저장
  async 'club.setLogo'(p, ctx) {
    const clubId = id(p.id, '동아리');
    requireClub(ctx, clubId);
    const m = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(p.dataUrl || ''));
    if (!m) fail(400, '이미지 형식이 올바르지 않습니다. (PNG/JPG/WEBP)');
    const buf = Buffer.from(m[2], 'base64');
    if (buf.length > 400 * 1024) fail(413, '로고 이미지가 너무 큽니다. (최대 400KB)');
    await ctx.sql.begin(async (tx) => {
      await tx`
        insert into club_logos (club_id, mime, data, updated_at) values (${clubId}, ${m[1]}, ${buf}, now())
        on conflict (club_id) do update set mime = excluded.mime, data = excluded.data, updated_at = now()`;
      await tx`update clubs set logo_updated_at = now() where id = ${clubId}`;
    });
    await logActivity(ctx, '로고 등록', '', clubId);
    return { ok: true };
  },

  async 'club.removeLogo'(p, ctx) {
    const clubId = id(p.id, '동아리');
    requireClub(ctx, clubId);
    await ctx.sql`delete from club_logos where club_id = ${clubId}`;
    await ctx.sql`update clubs set logo_updated_at = null where id = ${clubId}`;
    await logActivity(ctx, '로고 삭제', '', clubId);
    return { ok: true };
  },

  // ───────── 부원 명단 ─────────
  async 'members.add'(p, ctx) {
    const clubId = id(p.club_id, '동아리');
    requireClub(ctx, clubId);
    const rows = Array.isArray(p.rows) ? p.rows : [p];
    if (!rows.length) fail(400, '추가할 부원이 없습니다.');
    if (rows.length > 300) fail(400, '한 번에 300명까지 추가할 수 있습니다.');
    const clean = rows.map((r) => ({
      club_id: clubId,
      student_no: studentNo(r.student_no),
      name: text(r.name, { max: 20, required: true, label: '이름' }),
      role: oneOf(r.role || '부원', MEMBER_ROLES, '직책'),
    }));
    const inserted = await ctx.sql`
      insert into members ${ctx.sql(clean, 'club_id', 'student_no', 'name', 'role')}
      on conflict (club_id, student_no) do nothing
      returning student_no, name`;
    if (inserted.length) {
      await logActivity(ctx, '부원 추가', inserted.map((r) => `${r.student_no} ${r.name}`).join(', '), clubId);
    }
    return { added: inserted.length, skipped: clean.length - inserted.length };
  },

  async 'members.update'(p, ctx) {
    const memberId = id(p.id);
    const [m] = await ctx.sql`select club_id, student_no, name, role from members where id = ${memberId}`;
    if (!m) fail(404, '부원을 찾을 수 없습니다.');
    requireClub(ctx, m.club_id);
    const patch = {
      student_no: studentNo(p.student_no),
      name: text(p.name, { max: 20, required: true, label: '이름' }),
      role: oneOf(p.role, MEMBER_ROLES, '직책'),
      note: text(p.note, { max: 100, label: '메모' }),
    };
    try {
      await ctx.sql`update members set ${ctx.sql(patch)} where id = ${memberId}`;
    } catch (e) {
      if (e.code === '23505') fail(409, '이 동아리에 같은 학번이 이미 있습니다.');
      throw e;
    }
    await logActivity(ctx, '부원 정보 수정', `${patch.student_no} ${patch.name} (${m.role} → ${patch.role})`, m.club_id);
    return { ok: true };
  },

  async 'members.remove'(p, ctx) {
    const memberId = id(p.id);
    const [m] = await ctx.sql`select club_id, student_no, name from members where id = ${memberId}`;
    if (!m) fail(404, '부원을 찾을 수 없습니다.');
    requireClub(ctx, m.club_id);
    await ctx.sql`delete from members where id = ${memberId}`;
    await logActivity(ctx, '부원 삭제', `${m.student_no} ${m.name}`, m.club_id);
    return { ok: true };
  },

  // ───────── 지원자 심사 ─────────
  async 'apps.setStatus'(p, ctx) {
    const appId = id(p.id);
    const [a] = await ctx.sql`select club_id, student_no, name, status from applications where id = ${appId}`;
    if (!a) fail(404, '지원서를 찾을 수 없습니다.');
    requireClub(ctx, a.club_id);
    const status = oneOf(p.status, STATUSES, '상태');
    const memo = p.memo === undefined ? null : text(p.memo, { max: 300, label: '메모' });
    await ctx.sql`
      update applications set status = ${status}, memo = coalesce(${memo}, memo), updated_at = now()
      where id = ${appId}`;
    if (status !== a.status) {
      const L = { pending: '심사 중', accepted: '합격', rejected: '불합격' };
      await logActivity(ctx, '지원 결과 변경', `${a.student_no} ${a.name}: ${L[a.status]} → ${L[status]}`, a.club_id);
    }
    return { ok: true };
  },

  // 합격자를 부원 명단에 한 번에 등록
  async 'apps.enroll'(p, ctx) {
    const clubId = id(p.club_id, '동아리');
    requireClub(ctx, clubId);
    const rows = await ctx.sql`
      insert into members (club_id, student_no, name, role)
      select a.club_id, a.student_no, a.name, '부원'
      from applications a
      where a.club_id = ${clubId} and a.status = 'accepted'
      on conflict (club_id, student_no) do nothing
      returning id`;
    if (rows.length) await logActivity(ctx, '합격자 부원 등록', `${rows.length}명`, clubId);
    // 학번은 같은데 이름이 다른 학생이 이미 명단에 있으면 등록되지 않음 → 알려줌
    const blocked = await ctx.sql`
      select a.student_no, a.name, m.name as existing
      from applications a join members m on m.club_id = a.club_id and m.student_no = a.student_no and m.name <> a.name
      where a.club_id = ${clubId} and a.status = 'accepted'`;
    return { added: rows.length, blocked: blocked.map((b) => `${b.student_no} ${b.name} (명단의 ${b.existing}와 학번 겹침)`) };
  },
};
