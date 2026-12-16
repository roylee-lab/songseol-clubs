// 이메일 등록·인증, 아이디 찾기, 비밀번호 재설정
import { createHash, randomBytes, randomInt } from 'node:crypto';
import { fail } from './http.js';
import { requireUser, requireAdmin, hashPassword, validatePassword } from './auth.js';
import { sendMail, mailConfig, esc } from './mailer.js';
import { text } from './validate.js';

const sha = (v) => createHash('sha256').update(String(v)).digest('hex');
const ROLE = { admin: '총무부', leader: '동아리 부장', student: '일반' };

function email(value) {
  const v = text(value, { max: 120, required: true, label: '이메일' }).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) fail(400, '이메일 주소를 확인해 주세요.');
  return v;
}

// 재설정 링크에 들어갈 사이트 주소. 요청 헤더를 믿지 않고 설정값·Vercel 기본 주소를 우선 사용
function appUrl(req) {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, '');
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  return `http://${req.headers.host}`;
}

// 같은 주소로 너무 자주 보내지 않게 (한 시간에 limit번)
async function checkRate(sql, addr, purpose, limit) {
  const [{ n }] = await sql`
    select count(*)::int as n from email_codes
    where lower(email) = ${addr} and purpose = ${purpose} and created_at > now() - interval '1 hour'`;
  if (n >= limit) fail(429, '메일 요청이 너무 많습니다. 1시간 뒤에 다시 시도해 주세요.');
}

export const emailActions = {
  // 로그인한 사용자: 이메일 등록 → 인증번호 발송
  async 'email.sendCode'(p, ctx) {
    const me = requireUser(ctx);
    const { sql } = ctx;
    const addr = email(p.email);
    const [taken] = await sql`
      select id from users where lower(email) = ${addr} and id <> ${me.id} and email_verified_at is not null`;
    if (taken) fail(409, '다른 계정에 이미 등록된 이메일입니다.');
    // 메일 발송 설정 전에는 주소만 저장해 두고, 설정 후에 인증
    if (!mailConfig().configured) {
      await sql`update users set email = ${addr}, email_verified_at = null where id = ${me.id}`;
      return { saved: true, verified: false };
    }
    await checkRate(sql, addr, 'verify', 5);
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    await sql`update email_codes set used_at = now() where user_id = ${me.id} and purpose = 'verify' and used_at is null`;
    await sql`
      insert into email_codes (user_id, purpose, email, code_hash, expires_at)
      values (${me.id}, 'verify', ${addr}, ${sha(`${me.id}:${code}`)}, now() + interval '10 minutes')`;
    await sendMail({
      to: addr,
      subject: `[김천고 동아리] 인증번호 ${code}`,
      title: '이메일 인증번호',
      paragraphs: [`${esc(me.name)}님, 아래 인증번호를 10분 안에 사이트에 입력해 주세요.`],
      code,
    });
    return { sent: true };
  },

  async 'email.verify'(p, ctx) {
    const me = requireUser(ctx);
    const { sql } = ctx;
    const code = String(p.code || '').replace(/\D/g, '');
    const [row] = await sql`
      select * from email_codes
      where user_id = ${me.id} and purpose = 'verify' and used_at is null and expires_at > now()
      order by created_at desc limit 1`;
    if (!row) fail(400, '인증번호가 만료되었습니다. 다시 받아 주세요.');
    if (row.attempts >= 5) fail(429, '인증번호를 여러 번 틀렸습니다. 다시 받아 주세요.');
    if (row.code_hash !== sha(`${me.id}:${code}`)) {
      await sql`update email_codes set attempts = attempts + 1 where id = ${row.id}`;
      fail(400, `인증번호가 맞지 않습니다. (${4 - row.attempts}번 남음)`);
    }
    try {
      await sql.begin(async (tx) => {
        await tx`update email_codes set used_at = now() where id = ${row.id}`;
        await tx`update users set email = ${row.email}, email_verified_at = now() where id = ${me.id}`;
      });
    } catch (e) {
      if (e.code === '23505') fail(409, '다른 계정에 이미 등록된 이메일입니다.');
      throw e;
    }
    return { email: row.email };
  },

  async 'email.remove'(_, ctx) {
    const me = requireUser(ctx);
    await ctx.sql`update users set email = null, email_verified_at = null where id = ${me.id}`;
    return { ok: true };
  },

  // 아이디 찾기: 등록된 이메일로 아이디 목록 보내기 (있든 없든 같은 응답)
  async 'auth.findId'(p, { sql }) {
    if (!mailConfig().configured) fail(503, '메일 발송이 아직 설정되지 않았습니다. 총무부에 문의해 주세요.');
    const addr = email(p.email);
    await checkRate(sql, addr, 'find_id', 3);
    await sql`
      insert into email_codes (purpose, email, code_hash, expires_at, used_at)
      values ('find_id', ${addr}, ${sha(randomBytes(8))}, now(), now())`;
    const users = await sql`
      select username, name, role from users where lower(email) = ${addr} and email_verified_at is not null`;
    if (users.length) {
      await sendMail({
        to: addr,
        subject: '[김천고 동아리] 아이디 안내',
        title: '이 이메일로 등록된 아이디',
        paragraphs: [
          ...users.map((u) => `<b>${esc(u.username)}</b> (${esc(u.name)}, ${ROLE[u.role]})`),
          '비밀번호가 기억나지 않으면 로그인 화면의 "비밀번호 재설정"을 이용해 주세요.',
        ],
      });
    }
    return { ok: true };
  },

  // 비밀번호 재설정 링크 보내기
  async 'auth.requestReset'(p, { sql, req }) {
    if (!mailConfig().configured) fail(503, '메일 발송이 아직 설정되지 않았습니다. 총무부에 문의해 주세요.');
    const username = text(p.username, { max: 40, required: true, label: '아이디' });
    const addr = email(p.email);
    await checkRate(sql, addr, 'reset', 3);
    const [u] = await sql`
      select id, name from users
      where lower(username) = lower(${username}) and lower(email) = ${addr} and email_verified_at is not null`;
    const token = randomBytes(32).toString('base64url');
    await sql`
      insert into email_codes (user_id, purpose, email, code_hash, expires_at, used_at)
      values (${u?.id ?? null}, 'reset', ${addr}, ${sha(token)}, now() + interval '30 minutes', ${u ? null : new Date()})`;
    if (u) {
      await sendMail({
        to: addr,
        subject: '[김천고 동아리] 비밀번호 재설정',
        title: '비밀번호 재설정',
        paragraphs: [`${esc(u.name)}님, 아래 버튼을 눌러 새 비밀번호를 정해 주세요. 링크는 30분 동안 한 번만 사용할 수 있습니다.`],
        button: { label: '새 비밀번호 정하기', url: `${appUrl(req)}/reset?token=${token}` },
      });
    }
    return { ok: true };
  },

  async 'auth.checkReset'(p, { sql }) {
    const [row] = await sql`
      select 1 from email_codes
      where purpose = 'reset' and code_hash = ${sha(p.token || '')} and used_at is null and expires_at > now()`;
    return { valid: !!row };
  },

  async 'auth.resetPassword'(p, { sql }) {
    validatePassword(p.password);
    const [row] = await sql`
      select * from email_codes
      where purpose = 'reset' and code_hash = ${sha(p.token || '')} and used_at is null and expires_at > now()`;
    if (!row || !row.user_id) fail(400, '만료되었거나 이미 사용한 링크입니다. 다시 요청해 주세요.');
    const hash = await hashPassword(p.password);
    await sql.begin(async (tx) => {
      await tx`update email_codes set used_at = now() where user_id = ${row.user_id} and purpose = 'reset' and used_at is null`;
      await tx`
        update users set password_hash = ${hash}, must_change_password = false, failed_logins = 0, locked_until = null,
               session_version = session_version + 1
        where id = ${row.user_id}`;
    });
    return { ok: true };
  },

  // 총무부: 메일 설정 확인과 시험 발송
  async 'admin.mailStatus'(_, ctx) {
    requireAdmin(ctx);
    const c = mailConfig();
    return { configured: c.configured, host: c.host, port: c.port, from: c.from };
  },

  async 'admin.mailTest'(p, ctx) {
    const me = requireAdmin(ctx);
    const to = p.to ? email(p.to) : me.email;
    if (!to) fail(400, '받을 이메일 주소를 입력해 주세요.');
    await sendMail({
      to,
      subject: '[김천고 동아리] 메일 발송 시험',
      title: '메일 발송 설정 확인',
      paragraphs: ['이 메일을 받았다면 아이디 찾기와 비밀번호 재설정 메일도 정상적으로 발송됩니다.'],
    });
    return { ok: true, to };
  },
};
