// 변경 기록 남기기. 기록이 실패해도 원래 작업은 계속 진행
export async function logActivity(ctx, action, detail = '', clubId = null) {
  try {
    const u = ctx.user;
    await ctx.sql`
      insert into activity_log (actor_id, actor_name, actor_role, club_id, action, detail)
      values (${u?.id ?? null}, ${u?.name ?? ''}, ${u?.role ?? ''}, ${clubId}, ${action}, ${String(detail).slice(0, 500)})`;
  } catch (e) {
    console.error('기록 실패:', e.message);
  }
}
