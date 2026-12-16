// 모든 기능을 처리하는 단일 API 입구: POST /api/rpc  { action: '...', params: {...} }
// (Vercel 무료 플랜은 서버리스 함수 개수가 제한되어 있어서, 함수 하나로 모았습니다.
//  실제 기능 코드는 api/_lib/ 폴더에 있고, _lib 안의 파일은 함수 개수에 포함되지 않습니다.)
import { getSql, ensureSchema } from './_lib/db.js';
import { loadUser, loadSecret } from './_lib/auth.js';
import { HttpError, sendJson, readJsonBody, checkOrigin } from './_lib/http.js';
import { publicActions } from './_lib/actions-public.js';
import { clubActions } from './_lib/actions-club.js';
import { adminActions } from './_lib/actions-admin.js';
import { emailActions } from './_lib/actions-email.js';
import { boardActions } from './_lib/actions-board.js';

const actions = { ...publicActions, ...clubActions, ...adminActions, ...emailActions, ...boardActions };

// 임시 비밀번호 계정이 계정 설정 전에 쓸 수 있는 요청
const SETUP_ALLOWED = new Set([
  'bootstrap', 'auth.logout', 'auth.setupAccount', 'auth.changePassword',
  'email.sendCode', 'email.verify', 'email.remove', 'notices.list', 'notices.get',
]);

export default async function handler(req, res) {
  try {
    if (req.method !== 'POST') throw new HttpError(405, 'POST 요청만 받습니다.');
    checkOrigin(req);
    const body = await readJsonBody(req);
    const fn = actions[body.action];
    if (!fn) throw new HttpError(404, `알 수 없는 요청: ${body.action}`);
    const sql = getSql();
    await ensureSchema(sql);
    await loadSecret(sql);
    const user = await loadUser(req, sql);
    if (user?.must_change_password && !SETUP_ALLOWED.has(body.action)) {
      throw new HttpError(403, '먼저 계정 설정(이메일 인증, 비밀번호 변경)을 마치세요.');
    }
    const data = await fn(body.params || {}, { sql, user, req, res });
    sendJson(res, 200, { data });
  } catch (e) {
    if (e instanceof HttpError) return sendJson(res, e.status, { error: e.message });
    if (e instanceof SyntaxError) return sendJson(res, 400, { error: '요청 형식이 올바르지 않습니다.' });
    console.error(e);
    sendJson(res, 500, { error: '서버 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.' });
  }
}
