// 메일 보내기 (SMTP). Gmail이면 SMTP_USER(주소)와 SMTP_PASS(앱 비밀번호)만 설정하면 됨.
import nodemailer from 'nodemailer';
import { fail } from './http.js';

let transport = null;

export function mailConfig() {
  const user = process.env.SMTP_USER || '';
  const host = process.env.SMTP_HOST || (user.endsWith('@naver.com') ? 'smtp.naver.com' : 'smtp.gmail.com');
  const port = Number(process.env.SMTP_PORT || 465);
  const secure = process.env.SMTP_SECURE ? process.env.SMTP_SECURE === 'true' : port === 465;
  const from = process.env.MAIL_FROM || (user ? `김천고 동아리 <${user}>` : '');
  return { configured: !!(user && process.env.SMTP_PASS) || !!process.env.SMTP_HOST, host, port, secure, user, from };
}

function getTransport() {
  const c = mailConfig();
  if (!c.configured) fail(503, '메일 발송이 아직 설정되지 않았습니다. 총무부에 문의해 주세요.');
  if (!transport) {
    transport = nodemailer.createTransport({
      host: c.host,
      port: c.port,
      secure: c.secure,
      auth: c.user ? { user: c.user, pass: process.env.SMTP_PASS } : undefined,
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
    });
  }
  return transport;
}

const esc = (s) => String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);

// 단순한 메일 틀: 제목, 문단들, (선택) 버튼 하나
function layout({ title, paragraphs, button, code }) {
  const body = paragraphs.map((p) => `<p style="margin:0 0 14px;line-height:1.7">${p}</p>`).join('');
  const codeHtml = code
    ? `<div style="margin:22px 0;font-size:30px;letter-spacing:8px;font-weight:700;color:#1f4d3a">${esc(code)}</div>`
    : '';
  const btn = button
    ? `<p style="margin:24px 0"><a href="${esc(button.url)}" style="display:inline-block;background:#1f4d3a;color:#fff;text-decoration:none;padding:12px 20px;border-radius:6px;font-weight:600">${esc(button.label)}</a></p>
       <p style="margin:0 0 14px;font-size:12px;color:#6b7570;line-height:1.6">버튼이 안 눌리면 이 주소를 복사해 브라우저에 붙여넣으세요.<br>${esc(button.url)}</p>`
    : '';
  return `<!doctype html><html><body style="margin:0;background:#f3f5f4;font-family:-apple-system,'Apple SD Gothic Neo','Malgun Gothic',sans-serif;color:#20302a">
  <div style="max-width:520px;margin:0 auto;padding:32px 20px">
    <div style="font-size:14px;color:#1f4d3a;font-weight:700;margin-bottom:18px">김천고등학교 동아리</div>
    <div style="background:#fff;border:1px solid #d9e0dc;border-radius:8px;padding:28px">
      <h1 style="font-size:20px;margin:0 0 16px">${esc(title)}</h1>${body}${codeHtml}${btn}
    </div>
    <p style="font-size:12px;color:#6b7570;margin-top:16px;line-height:1.6">김천고 93기 학생회 총무부 동아리 사이트에서 자동으로 발송한 메일입니다. 요청한 적이 없다면 무시하세요.</p>
  </div></body></html>`;
}

export async function sendMail({ to, subject, title, paragraphs, button, code }) {
  const c = mailConfig();
  const text = [title, '', ...paragraphs.map((p) => p.replace(/<[^>]+>/g, '')), code ? `\n${code}\n` : '', button ? `${button.label}: ${button.url}` : '']
    .join('\n');
  try {
    await getTransport().sendMail({ from: c.from, to, subject, text, html: layout({ title, paragraphs, button, code }) });
  } catch (e) {
    console.error('메일 발송 실패:', e.message);
    fail(502, '메일을 보내지 못했습니다. 잠시 후 다시 시도하거나 총무부에 알려 주세요.');
  }
}

export { esc };
