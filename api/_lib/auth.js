import bcrypt from 'bcryptjs';
import { SignJWT, jwtVerify } from 'jose';
import { randomInt, randomBytes } from 'node:crypto';
import { fail } from './http.js';

const COOKIE = 'sc_session';
const MAX_AGE = 60 * 60 * 24 * 7; // 7일

// 로그인 쿠키 서명 키: SESSION_SECRET 환경변수가 있으면 그걸 쓰고,
// 없으면 처음 실행될 때 무작위로 만들어 DB(app_secrets)에 보관해 둔 값을 씀.
let cachedKey = null;

export async function loadSecret(sql) {
  if (cachedKey) return;
  let s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) {
    await sql`insert into app_secrets (name, value) values ('session', ${randomBytes(32).toString('hex')})
              on conflict (name) do nothing`;
    [{ value: s }] = await sql`select value from app_secrets where name = 'session'`;
  }
  cachedKey = new TextEncoder().encode(s);
}

function secretKey() {
  if (!cachedKey) fail(500, '서버 준비 중입니다. 잠시 후 다시 시도해 주세요.');
  return cachedKey;
}

export const hashPassword = (pw) => bcrypt.hash(pw, 10);
export const checkPassword = (pw, hash) => bcrypt.compare(pw, hash);

// 헷갈리는 글자(0/O, 1/l/I)를 뺀 임시 비밀번호
export function tempPassword(len = 8) {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  let out = '';
  for (let i = 0; i < len; i++) out += chars[randomInt(chars.length)];
  return out;
}

export function validatePassword(pw) {
  if (typeof pw !== 'string' || pw.length < 6) fail(400, '비밀번호는 6자 이상이어야 합니다.');
  if (pw.length > 72) fail(400, '비밀번호가 너무 깁니다.');
}

function parseCookies(header = '') {
  const out = {};
  header.split(';').forEach((part) => {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  });
  return out;
}

function isHttps(req) {
  return req.headers['x-forwarded-proto'] === 'https' || process.env.VERCEL === '1';
}

export async function setSession(req, res, userId, version = 0) {
  const token = await new SignJWT({ uid: userId, sv: version })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(secretKey());
  const parts = [`${COOKIE}=${token}`, 'Path=/', 'HttpOnly', 'SameSite=Lax', `Max-Age=${MAX_AGE}`];
  if (isHttps(req)) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function clearSession(req, res) {
  const parts = [`${COOKIE}=`, 'Path=/', 'HttpOnly', 'SameSite=Lax', 'Max-Age=0'];
  if (isHttps(req)) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

// 쿠키 → 로그인한 사용자 (없으면 null). 매번 DB에서 읽어서, 계정이 삭제되거나 권한이 바뀌면 바로 반영됨.
export async function loadUser(req, sql) {
  const token = parseCookies(req.headers.cookie)[COOKIE];
  if (!token) return null;
  let payload;
  try {
    ({ payload } = await jwtVerify(token, secretKey()));
  } catch {
    return null;
  }
  const [user] = await sql`
    select u.id, u.username, u.name, u.student_no, u.role, u.club_id, u.must_change_password,
           u.email, u.email_verified_at, u.session_version, c.name as club_name
    from users u left join clubs c on c.id = u.club_id
    where u.id = ${payload.uid}`;
  // 비밀번호가 바뀐 뒤에는 이전에 발급된 로그인은 무효
  if (!user || (payload.sv ?? 0) !== user.session_version) return null;
  return user;
}

export function requireUser(ctx) {
  if (!ctx.user) fail(401, '로그인이 필요합니다.');
  return ctx.user;
}

// 권한 단계: 일반(student) < 동아리 부장(leader) < 총무부(admin). 위 단계는 아래 단계 권한을 모두 가짐
export const ROLE_RANK = { student: 1, leader: 2, admin: 3 };

export function requireAdmin(ctx) {
  const u = requireUser(ctx);
  if (u.role !== 'admin') fail(403, '총무부(관리자)만 할 수 있습니다.');
  return u;
}

export function canManageClub(user, clubId) {
  if (!user) return false;
  if (user.role === 'admin') return true;
  return user.role === 'leader' && Number(user.club_id) === Number(clubId);
}

export function requireClub(ctx, clubId) {
  const u = requireUser(ctx);
  if (!canManageClub(u, clubId)) fail(403, '이 동아리를 관리할 권한이 없습니다.');
  return u;
}
