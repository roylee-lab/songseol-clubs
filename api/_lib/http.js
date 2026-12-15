// 공통 HTTP 유틸리티
export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const fail = (status, message) => {
  throw new HttpError(status, message);
};

export function sendJson(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

// 요청 본문 읽기 (Vercel은 JSON을 미리 파싱해 주지만, 로컬 개발 서버용으로 직접 읽는 경우도 처리)
export async function readJsonBody(req) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return req.body;
  if (typeof req.body === 'string') return req.body ? JSON.parse(req.body) : {};
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 6 * 1024 * 1024) fail(413, '요청이 너무 큽니다.');
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString('utf8');
  return text ? JSON.parse(text) : {};
}

// 다른 사이트에서 몰래 요청을 보내는 것(CSRF)을 막기 위한 출처 확인
export function checkOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return;
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  try {
    if (new URL(origin).host !== host) fail(403, '허용되지 않은 요청입니다.');
  } catch (e) {
    if (e instanceof HttpError) throw e;
    fail(403, '허용되지 않은 요청입니다.');
  }
}
