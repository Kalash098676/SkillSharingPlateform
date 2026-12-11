import axios from 'axios';

export const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000').replace(/\/$/, '');
export const TOKEN_KEY = 'sb_token';

const api = axios.create({ baseURL: `${API_URL}/api`, timeout: 20000 });

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    const status = err.response?.status;
    const url = err.config?.url || '';
    // Expired/invalid session or suspended account -> global logout (but not for the login call itself).
    if ((status === 401 || (status === 403 && /suspended/i.test(err.response?.data?.message || ''))) && !url.includes('/auth/login')) {
      if (localStorage.getItem(TOKEN_KEY)) window.dispatchEvent(new CustomEvent('auth:logout', { detail: err.response?.data?.message }));
    }
    return Promise.reject(err);
  }
);

export const getErrorMessage = (err, fallback = 'Something went wrong. Please try again.') =>
  err?.response?.data?.message || (err?.code === 'ERR_NETWORK' ? 'Cannot reach the server. Is the API running?' : err?.message) || fallback;

export const getFieldErrors = (err) =>
  (err?.response?.data?.errors || []).reduce((acc, e) => ({ ...acc, [e.field]: e.message }), {});

export default api;
