import { timingSafeEqual } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { fail } from './http.js';
import {
  hashPassword, checkPassword, validatePassword, setSession, clearSession, requireUser,
} from './auth.js';
import { text, studentNo } from './validate.js';
import { mailConfig } from './mailer.js';
import { latestNotices } from './actions-board.js';
import { logActivity } from './log.js';

// ───────── 공통 조회 ─────────
export async function getSettings(sql, { includeSecret = false } = {}) {
  const [s] = await sql`
    select s.*, t.today::text as today,
      (s.recruit_open
        and (s.recruit_start is null or s.recruit_start <= t.today)
        and (s.recruit_end is null or s.recruit_end >= t.today)) as recruit_active
    from settings s, (select (now() at time zone 'Asia/Seoul')::date as today) t
    where s.id = 1`;
  const out = { ...s, signup_code_required: !!s.signup_code };
  if (!includeSecret) delete out.signup_code;
  return out;
}

export async function listClubs(sql) {
  return sql`
    select c.id, c.name, c.category, c.summary, c.description, c.activities, c.apply_question,
           c.recruiting, c.capacity, c.sort_order, c.poster_updated_at, c.logo_updated_at,
           (select count(*)::int from members m where m.club_id = c.id) as member_count
    from clubs c
    order by c.sort_order, c.name`;
}

function sameText(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
}

// 로그인한 사용자 정보 중 화면에 보낼 부분만
export const publicUser = (u) =>
  u && {
    id: u.id, username: u.username, name: u.name, student_no: u.student_no, role: u.role,
    club_id: u.club_id, club_name: u.club_name, must_change_password: u.must_change_password,
    email: u.email || null,
    email_verified: !!u.email_verified_at,
  };

let DUMMY_HASH = null;
const dummyHash = () => (DUMMY_HASH ||= bcrypt.hashSync('not-a-real-password', 10));

export const publicActions = {
  // 첫 화면에 필요한 모든 정보를 한 번에
  async bootstrap(_, { sql, user }) {
    const [settings, clubs, [{ admins }], notices] = await Promise.all([
      getSettings(sql),
      listClubs(sql),
      sql`select count(*)::int as admins from users where role = 'admin'`,
      latestNotices(sql, 4),
    ]);
    return {
      settings: { ...settings, mail_enabled: mailConfig().configured },
      clubs,
      notices,
      me: publicUser(user),
      needsSetup: admins === 0,
      setupKeyRequired: admins === 0 && !!process.env.SETUP_KEY,
    };
  },

  // 최초 1회: 첫 관리자 계정 만들기 (SETUP_KEY 환경변수가 있어야 함)
  async 'setup.run'(p, { sql, req, res }) {
    // SETUP_KEY 환경변수를 정해 두었다면 그 값을 알아야만 첫 관리자를 만들 수 있음
    const expected = process.env.SETUP_KEY;
    if (expected && !sameText(p.key || '', expected)) fail(403, '설정 키가 올바르지 않습니다.');
    const [{ n }] = await sql`select count(*)::int as n from users where role = 'admin'`;
    if (n > 0) fail(409, '이미 관리자 계정이 있습니다. 로그인해 주세요.');
    const username = text(p.username, { max: 30, required: true, label: '아이디' });
    if (!/^[A-Za-z0-9_.-]{3,30}$/.test(username)) fail(400, '아이디는 영문·숫자 3~30자로 입력해 주세요.');
    const name = text(p.name, { max: 20, required: true, label: '이름' });
    validatePassword(p.password);
    let u;
    try {
      [u] = await sql`
        insert into users (username, password_hash, name, role)
        values (${username}, ${await hashPassword(p.password)}, ${name}, 'admin')
        returning id`;
    } catch (e) {
      if (e.code === '23505') fail(409, '이미 있는 아이디입니다.');
      throw e;
    }
    await setSession(req, res, u.id);
    return { ok: true };
  },

  async 'auth.login'(p, { sql, req, res }) {
    const username = text(p.username, { max: 40, required: true, label: '아이디' });
    const password = String(p.password || '');
    let [u] = await sql`select * from users where username = ${username}`;
    if (!u) {
      const rows = await sql`select * from users where lower(username) = lower(${username}) limit 2`;
      if (rows.length === 1) u = rows[0];
    }
    if (!u) {
      await bcrypt.compare(password, dummyHash()); // 계정 존재 여부를 응답 시간으로 알 수 없게
      fail(401, '아이디(학번) 또는 비밀번호가 올바르지 않습니다.');
    }
    if (u.locked_until && new Date(u.locked_until) > new Date()) {
      fail(429, '로그인에 여러 번 실패해 10분간 잠겼습니다. 잠시 후 다시 시도해 주세요.');
    }
    if (!(await checkPassword(password, u.password_hash))) {
      await sql`
        update users set
          locked_until = case when failed_logins + 1 >= 5 then now() + interval '10 minutes' else locked_until end,
          failed_logins = case when failed_logins + 1 >= 5 then 0 else failed_logins + 1 end
        where id = ${u.id}`;
      fail(401, '아이디(학번) 또는 비밀번호가 올바르지 않습니다.');
    }
    await sql`update users set failed_logins = 0, locked_until = null, last_login_at = now() where id = ${u.id}`;
    await setSession(req, res, u.id, u.session_version);
    return { ok: true };
  },

  async 'auth.logout'(_, { req, res }) {
    clearSession(req, res);
    return { ok: true };
  },

  async 'auth.signup'(p, { sql, req, res }) {
    const s = await getSettings(sql, { includeSecret: true });
    if (!s.signup_open) fail(403, '현재 회원가입을 받지 않습니다. 총무부에 문의해 주세요.');
    if (s.signup_code && !sameText(String(p.code || '').trim(), s.signup_code)) {
      fail(403, '가입 코드가 올바르지 않습니다. (반 단톡방/공지에서 확인)');
    }
    const no = studentNo(p.student_no);
    const name = text(p.name, { max: 20, required: true, label: '이름' });
    const email = text(p.email, { max: 120, label: '이메일' }).toLowerCase() || null;
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) fail(400, '이메일 주소를 확인해 주세요.');
    validatePassword(p.password);
    const rows = await sql`
      insert into users (username, password_hash, name, student_no, role, last_login_at, email)
      values (${no}, ${await hashPassword(p.password)}, ${name}, ${no}, 'student', now(), ${email})
      on conflict (username) do nothing
      returning id`;
    if (!rows.length) fail(409, '이미 가입된 학번입니다. 본인이 가입한 적이 없다면 총무부에 알려 주세요.');
    await setSession(req, res, rows[0].id);
    return { ok: true };
  },

  async 'auth.changePassword'(p, ctx) {
    const me = requireUser(ctx);
    const [u] = await ctx.sql`select password_hash, must_change_password, email_verified_at from users where id = ${me.id}`;
    if (u.must_change_password && mailConfig().configured && !u.email_verified_at) fail(403, '먼저 이메일을 인증하세요.');
    if (!(await checkPassword(String(p.current || ''), u.password_hash))) {
      fail(400, '현재 비밀번호가 올바르지 않습니다.');
    }
    validatePassword(p.next);
    if (p.next === p.current) fail(400, '새 비밀번호가 현재 비밀번호와 같습니다.');
    const [{ session_version: sv }] = await ctx.sql`
      update users set password_hash = ${await hashPassword(p.next)}, must_change_password = false,
             session_version = session_version + 1
      where id = ${me.id} returning session_version`;
    await setSession(ctx.req, ctx.res, me.id, sv); // 지금 기기는 로그인 유지, 다른 기기는 로그아웃
    return { ok: true };
  },

  // 임시 계정 첫 로그인: 이메일 인증 → 아이디(선택)·비밀번호 변경
  async 'auth.setupAccount'(p, ctx) {
    const me = requireUser(ctx);
    const [u] = await ctx.sql`select username, password_hash, must_change_password, email_verified_at from users where id = ${me.id}`;
    if (!u.must_change_password) fail(400, '이미 계정 설정을 마쳤습니다.');
    if (mailConfig().configured && !u.email_verified_at) fail(403, '먼저 이메일을 인증하세요.');
    const wanted = String(p.username || '').trim();
    const username = wanted && wanted.toLowerCase() !== u.username.toLowerCase()
      ? await checkNewUsername(ctx.sql, wanted, me.id) : u.username;
    validatePassword(p.next);
    if (p.next.toLowerCase() === username.toLowerCase() || p.next.toLowerCase() === u.username.toLowerCase()) {
      fail(400, '아이디와 같은 비밀번호는 쓸 수 없습니다.');
    }
    if (await checkPassword(p.next, u.password_hash)) fail(400, '임시 비밀번호와 다른 비밀번호를 입력하세요.');
    await saveUsername(ctx.sql, me.id, username, { password_hash: await hashPassword(p.next), must_change_password: false });
    const [{ session_version: sv }] = await ctx.sql`
      update users set session_version = session_version + 1 where id = ${me.id} returning session_version`;
    await setSession(ctx.req, ctx.res, me.id, sv);
    if (username !== u.username) await logActivity(ctx, '아이디 변경', `${u.username} → ${username}`);
    return { ok: true, username };
  },

  // 아이디 변경: 이메일 인증을 마친 계정만, 현재 비밀번호 확인
  async 'auth.changeUsername'(p, ctx) {
    const me = requireUser(ctx);
    const [u] = await ctx.sql`select username, password_hash, email_verified_at from users where id = ${me.id}`;
    if (!u.email_verified_at) fail(403, '이메일을 인증한 뒤 아이디를 변경할 수 있습니다.');
    if (!(await checkPassword(String(p.password || ''), u.password_hash))) fail(400, '비밀번호가 올바르지 않습니다.');
    const username = await checkNewUsername(ctx.sql, String(p.username || '').trim(), me.id);
    if (username === u.username) fail(400, '현재 아이디와 같습니다.');
    await saveUsername(ctx.sql, me.id, username);
    await logActivity(ctx, '아이디 변경', `${u.username} → ${username}`);
    return { ok: true, username };
  },
};

// 새 아이디 규칙: 영문 소문자·숫자·._- 4~30자. 숫자만(학번 아이디)과 gchs+학번(임시 아이디)은 막음
const RESERVED = new Set(['admin', 'administrator', 'root', 'system', 'manager', 'staff', 'support', 'gchs', 'chongmu', 'student', 'leader', 'test']);
async function checkNewUsername(sql, raw, userId) {
  const username = raw.toLowerCase();
  if (!/^[a-z0-9_.-]{4,30}$/.test(username)) fail(400, '아이디는 영문 소문자·숫자·._- 4~30자로 입력하세요.');
  if (/^\d+$/.test(username)) fail(400, '숫자로만 된 아이디는 쓸 수 없습니다. (학번 아이디와 겹치지 않도록)');
  if (/^gchs\d{5}$/.test(username)) fail(400, "'gchs+학번' 형식은 임시 아이디 전용입니다.");
  if (RESERVED.has(username)) fail(400, '사용할 수 없는 아이디입니다.');
  const [taken] = await sql`select 1 from users where lower(username) = ${username} and id <> ${userId}`;
  if (taken) fail(409, '이미 사용 중인 아이디입니다.');
  return username;
}

async function saveUsername(sql, userId, username, extra = {}) {
  try {
    await sql`update users set ${sql({ username, ...extra })} where id = ${userId}`;
  } catch (e) {
    if (e.code === '23505') fail(409, '이미 사용 중인 아이디입니다.');
    throw e;
  }
}
