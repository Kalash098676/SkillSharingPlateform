import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import api from '../services/api';
import { useAuth } from './AuthContext';
import { buildThemeVars, chartColors, DEFAULT_THEME, isHex } from '../theme/color';

/**
 * Theme = admin's global colours (GET /public/theme) + the member's own preference
 * (light / dark / system and an optional accent that replaces the primary colour for them only).
 * Guests keep their choice in localStorage; signed-in members store it on their profile.
 */
const ThemeContext = createContext(null);
const CACHE_KEY = 'sb_theme';

const readCache = () => {
  try { return JSON.parse(localStorage.getItem(CACHE_KEY) || 'null') || {}; } catch { return {}; }
};
const systemDark = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches;

export function ThemeProvider({ children }) {
  const { user, setUser, isAuthenticated } = useAuth();
  const cached = useMemo(readCache, []);
  const [globalTheme, setGlobalTheme] = useState(() => ({ ...DEFAULT_THEME, ...(cached.global || {}) }));
  const [guestPref, setGuestPref] = useState(() => ({ mode: cached.mode || 'system', accent: cached.accent || '' }));
  const [osDark, setOsDark] = useState(systemDark);

  // Global colours chosen by admins.
  const loadGlobal = useCallback(async () => {
    try {
      const { data } = await api.get('/public/theme');
      if (data?.theme) setGlobalTheme({ ...DEFAULT_THEME, ...data.theme });
    } catch { /* keep cached/default colours */ }
  }, []);
  useEffect(() => { loadGlobal(); }, [loadGlobal]);

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!mq) return undefined;
    const on = (e) => setOsDark(e.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  const pref = isAuthenticated
    ? { mode: user?.preferences?.theme?.mode || guestPref.mode || 'system', accent: user?.preferences?.theme?.accent || '' }
    : guestPref;
  const resolved = pref.mode === 'system' ? (osDark ? 'dark' : 'light') : pref.mode;
  const effective = useMemo(
    () => ({ ...globalTheme, ...(isHex(pref.accent) ? { primary: pref.accent } : {}) }),
    [globalTheme, pref.accent]
  );

  // Apply variables to <html> and cache both modes for the pre-paint script in index.html.
  useEffect(() => {
    const light = buildThemeVars(effective, 'light');
    const dark = buildThemeVars(effective, 'dark');
    const root = document.documentElement;
    const vars = resolved === 'dark' ? dark : light;
    for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
    root.classList.toggle('dark', resolved === 'dark');
    root.style.setProperty('color-scheme', resolved);
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify({ mode: pref.mode, accent: pref.accent, global: globalTheme, light, dark }));
    } catch { /* storage full or disabled */ }
  }, [effective, resolved, pref.mode, pref.accent, globalTheme]);

  /** Save a preference: optimistic, then persisted on the profile when signed in. */
  const setPreference = useCallback(async (changes) => {
    const next = { ...pref, ...changes };
    setGuestPref(next);
    if (!isAuthenticated) return;
    const before = user;
    setUser((u) => (u ? { ...u, preferences: { ...(u.preferences || {}), theme: next } } : u));
    try {
      const { data } = await api.put('/users/me', { preferences: { theme: { mode: next.mode, accent: next.accent || '' } } });
      if (data?.user) setUser(data.user);
    } catch (err) {
      setUser(before);
      throw err;
    }
  }, [pref, isAuthenticated, user, setUser]);

  const toggleMode = useCallback(() => setPreference({ mode: resolved === 'dark' ? 'light' : 'dark' }).catch(() => {}), [resolved, setPreference]);

  const value = useMemo(() => ({
    mode: pref.mode,
    accent: pref.accent,
    resolved,
    isDark: resolved === 'dark',
    globalTheme,
    effectiveTheme: effective,
    chart: chartColors(effective, resolved),
    setPreference,
    toggleMode,
    reloadGlobalTheme: loadGlobal,
    previewGlobalTheme: setGlobalTheme,
  }), [pref.mode, pref.accent, resolved, globalTheme, effective, setPreference, toggleMode, loadGlobal]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);
