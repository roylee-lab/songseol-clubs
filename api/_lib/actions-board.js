// 공지사항과 변경 기록
import { fail } from './http.js';
import { requireAdmin } from './auth.js';
import { text, id, bool, optInt } from './validate.js';
import { logActivity } from './log.js';

export async function latestNotices(sql, limit = 5) {
  return sql`
    select id, title, pinned, created_at from notices
    order by pinned desc, created_at desc limit ${limit}`;
}

export const boardActions = {
  async 'notices.list'(p, { sql }) {
    const page = optInt(p.page, { min: 1, max: 1000, label: '페이지' }) ?? 1;
    const rows = await sql`
      select id, title, pinned, author_name, created_at, updated_at,
             count(*) over ()::int as total
      from notices order by pinned desc, created_at desc
      limit 20 offset ${(page - 1) * 20}`;
    return { items: rows.map(({ total, ...r }) => r), total: rows[0]?.total ?? 0, page };
  },

  async 'notices.get'(p, { sql }) {
    const [n] = await sql`select * from notices where id = ${id(p.id)}`;
    if (!n) fail(404, '공지를 찾을 수 없습니다.');
    return n;
  },

  async 'admin.noticeSave'(p, ctx) {
    const me = requireAdmin(ctx);
    const title = text(p.title, { max: 100, required: true, label: '제목' });
    const body = text(p.body, { max: 5000, label: '내용' });
    const pinned = bool(p.pinned);
    if (p.id) {
      const rows = await ctx.sql`
        update notices set title = ${title}, body = ${body}, pinned = ${pinned}, updated_at = now()
        where id = ${id(p.id)} returning id`;
      if (!rows.length) fail(404, '공지를 찾을 수 없습니다.');
      await logActivity(ctx, '공지 수정', title);
      return { id: rows[0].id };
    }
    const [n] = await ctx.sql`
      insert into notices (title, body, pinned, author_id, author_name)
      values (${title}, ${body}, ${pinned}, ${me.id}, ${me.name}) returning id`;
    await logActivity(ctx, '공지 등록', title);
    return { id: n.id };
  },

  async 'admin.noticeDelete'(p, ctx) {
    requireAdmin(ctx);
    const rows = await ctx.sql`delete from notices where id = ${id(p.id)} returning title`;
    if (rows.length) await logActivity(ctx, '공지 삭제', rows[0].title);
    return { ok: true };
  },

  async 'admin.logs'(p, ctx) {
    requireAdmin(ctx);
    const clubId = p.club_id ? id(p.club_id) : null;
    const rows = await ctx.sql`
      select l.id, l.actor_name, l.actor_role, l.action, l.detail, l.created_at, c.name as club_name
      from activity_log l left join clubs c on c.id = l.club_id
      where (${clubId}::int is null or l.club_id = ${clubId})
      order by l.created_at desc limit 300`;
    return rows;
  },
};
