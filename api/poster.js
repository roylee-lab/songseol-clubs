// 동아리 홍보물·로고 이미지: GET /api/poster?id=동아리ID&v=수정시각 (&kind=logo 이면 로고)
import { getSql, ensureSchema } from './_lib/db.js';

export default async function handler(req, res) {
  try {
    const url = new URL(req.url, 'http://x');
    const clubId = Number(url.searchParams.get('id'));
    if (!Number.isInteger(clubId) || clubId <= 0) {
      res.statusCode = 400;
      return res.end('bad id');
    }
    const sql = getSql();
    await ensureSchema(sql);
    const isLogo = url.searchParams.get('kind') === 'logo';
    const [p] = isLogo
      ? await sql`select mime, data from club_logos where club_id = ${clubId}`
      : await sql`select mime, data from club_posters where club_id = ${clubId}`;
    if (!p) {
      res.statusCode = 404;
      return res.end('not found');
    }
    res.statusCode = 200;
    res.setHeader('Content-Type', p.mime);
    // 주소에 v(수정시각)가 붙어 있으니 오래 캐시해도 새 이미지로 잘 바뀜
    res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=604800, immutable');
    res.end(Buffer.from(p.data));
  } catch (e) {
    console.error(e);
    res.statusCode = 500;
    res.end('error');
  }
}
