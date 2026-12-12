import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import api, { TOKEN_KEY } from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY));
  const [loading, setLoading] = useState(Boolean(localStorage.getItem(TOKEN_KEY)));

  const saveSession = useCallback((newToken, newUser) => {
    localStorage.setItem(TOKEN_KEY, newToken);
    setToken(newToken);
    setUser(newUser);
  }, []);

  const clearSession = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setUser(null);
  }, []);

  const refreshUser = useCallback(async () => {
    const { data } = await api.get('/auth/me');
    setUser(data.user);
    return data.user;
  }, []);

  // Restore session on first load (persistent login).
  useEffect(() => {
    if (!token) return;
    refreshUser()
      .catch(() => clearSession())
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep the member's timezone in sync with the browser, so availability slots map to real times
  // (used to auto-schedule the first session after a match).
  useEffect(() => {
    if (!user?._id || user.role === 'admin') return;
    let tz;
    try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { return; }
    if (!tz || tz === user.timezone) return;
    api.patch('/users/me/timezone', { timezone: tz }).then(() => setUser((u) => (u ? { ...u, timezone: tz } : u))).catch(() => {});
  }, [user?._id, user?.timezone, user?.role]);

  useEffect(() => {
    const onLogout = (e) => {
      clearSession();
      if (e.detail) toast.error(e.detail);
    };
    window.addEventListener('auth:logout', onLogout);
    return () => window.removeEventListener('auth:logout', onLogout);
  }, [clearSession]);

  const login = useCallback(async (email, password) => {
    const { data } = await api.post('/auth/login', { email, password });
    saveSession(data.token, data.user);
    return data.user;
  }, [saveSession]);

  const register = useCallback(async (formData) => {
    const { data } = await api.post('/auth/register', formData, { headers: { 'Content-Type': 'multipart/form-data' } });
    saveSession(data.token, data.user);
    return data.user;
  }, [saveSession]);

  const logout = useCallback(async () => {
    try { await api.post('/auth/logout'); } catch { /* token may already be invalid */ }
    clearSession();
    toast.success('Logged out. See you soon!');
  }, [clearSession]);

  const value = useMemo(
    () => ({ user, token, loading, isAuthenticated: Boolean(user), isAdmin: user?.role === 'admin', login, register, logout, setUser, refreshUser, saveSession }),
    [user, token, loading, login, register, logout, refreshUser, saveSession]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
