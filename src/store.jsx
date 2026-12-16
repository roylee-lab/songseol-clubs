import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { rpc } from './api.js';
import { loadFavorites, saveFavorites } from './lib/favorites.js';

const AppContext = createContext(null);
export const useApp = () => useContext(AppContext);

export function AppProvider({ children }) {
  const [state, setState] = useState({ loading: true, error: null, settings: null, clubs: [], me: null, needsSetup: false });
  const [myApps, setMyApps] = useState(null); // 학생: 내 지원서 목록
  const [favorites, setFavorites] = useState(loadFavorites);
  const [toasts, setToasts] = useState([]);
  const toastId = useRef(0);

  const toast = useCallback((message, type = 'ok') => {
    const tid = ++toastId.current;
    setToasts((t) => [...t, { id: tid, message, type }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== tid)), type === 'error' ? 4500 : 2800);
  }, []);

  const reloadMyApps = useCallback(async (me) => {
    if (!me || !me.student_no || me.must_change_password) return setMyApps(null);
    try {
      setMyApps(await rpc('apps.mine'));
    } catch {
      setMyApps(null);
    }
  }, []);

  const reload = useCallback(async () => {
    try {
      const data = await rpc('bootstrap');
      setState({ loading: false, error: null, ...data });
      reloadMyApps(data.me);
      return data;
    } catch (e) {
      setState((s) => ({ ...s, loading: false, error: e.message }));
      return null;
    }
  }, [reloadMyApps]);

  useEffect(() => {
    reload();
  }, [reload]);

  const toggleFavorite = useCallback((clubId) => {
    setFavorites((prev) => {
      const next = prev.includes(clubId) ? prev.filter((x) => x !== clubId) : [...prev, clubId];
      saveFavorites(next);
      return next;
    });
  }, []);

  const logout = useCallback(async () => {
    await rpc('auth.logout').catch(() => {});
    await reload();
  }, [reload]);

  const value = useMemo(
    () => ({ ...state, myApps, reload, reloadMyApps: () => reloadMyApps(state.me), toast, favorites, toggleFavorite, logout }),
    [state, myApps, reload, reloadMyApps, toast, favorites, toggleFavorite, logout],
  );

  return (
    <AppContext.Provider value={value}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.type === 'error' ? 'error' : ''}`}>
            {t.message}
          </div>
        ))}
      </div>
    </AppContext.Provider>
  );
}

// 버튼 처리용: 실행 중 표시 + 에러는 토스트로
export function useAction() {
  const { toast } = useApp();
  const [busy, setBusy] = useState(false);
  const run = useCallback(
    async (fn, successMessage) => {
      setBusy(true);
      try {
        const r = await fn();
        if (successMessage) toast(successMessage);
        return r ?? true;
      } catch (e) {
        toast(e.message, 'error');
        return false;
      } finally {
        setBusy(false);
      }
    },
    [toast],
  );
  return [busy, run];
}
