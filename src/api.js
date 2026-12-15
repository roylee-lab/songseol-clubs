// 서버 API 호출: rpc('action.name', { ...params })
export async function rpc(action, params = {}) {
  let res;
  try {
    res = await fetch('/api/rpc', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ action, params }),
    });
  } catch {
    throw new Error('서버에 연결할 수 없어요. 인터넷 연결을 확인해 주세요.');
  }
  let body = null;
  try {
    body = await res.json();
  } catch {
    /* 응답이 JSON이 아님 */
  }
  if (!res.ok) throw new Error(body?.error || `요청 실패 (${res.status})`);
  return body?.data;
}

export const logoUrl = (club) =>
  club?.logo_updated_at ? `/api/poster?kind=logo&id=${club.id}&v=${new Date(club.logo_updated_at).getTime()}` : null;
export const posterUrl = (club) =>
  club?.poster_updated_at ? `/api/poster?id=${club.id}&v=${new Date(club.poster_updated_at).getTime()}` : null;
