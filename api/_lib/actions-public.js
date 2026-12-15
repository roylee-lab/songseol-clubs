import { timingSafeEqual } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { fail } from './http.js';
import {
  hashPassword, checkPassword, validatePassword, setSession, clearSession, requireUser,
} from './auth.js';
import { text, studentNo } from './validate.js';
import { mailConfig } from './mailer.js';
import { latestNotices } from './actions-board.js';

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
    const [u] = await sql`
      insert into users (username, password_hash, name, role)
      values (${username}, ${await hashPassword(p.password)}, ${name}, 'admin')
      returning id`;
    await setSession(req, res, u.id);
    return { ok: true };
  },

  async 'auth.login'(p, { sql, req, res }) {
    const username = text(p.username, { max: 40, required: true, label: '아이디' });
    const password = String(p.password || '');
    const [u] = await sql`select * from users where username = ${username}`;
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
    await setSession(req, res, u.id);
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
    const [u] = await ctx.sql`select password_hash from users where id = ${me.id}`;
    if (!(await checkPassword(String(p.current || ''), u.password_hash))) {
      fail(400, '현재 비밀번호가 올바르지 않습니다.');
    }
    validatePassword(p.next);
    if (p.next === p.current) fail(400, '새 비밀번호가 현재 비밀번호와 같습니다.');
    await ctx.sql`
      update users set password_hash = ${await hashPassword(p.next)}, must_change_password = false
      where id = ${me.id}`;
    return { ok: true };
  },
};
