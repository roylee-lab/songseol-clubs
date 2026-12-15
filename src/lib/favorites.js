// 관심 동아리: 이 브라우저에만 저장됨 (로그인 필요 없음)
const KEY = 'songseol_favorites';

export function loadFavorites() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

export function saveFavorites(ids) {
  try {
    localStorage.setItem(KEY, JSON.stringify(ids));
  } catch {
    /* 저장 불가 환경이면 무시 */
  }
}
