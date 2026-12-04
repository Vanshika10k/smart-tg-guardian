import axios from 'axios';
const api = axios.create({ baseURL: import.meta.env.VITE_API_URL || '/api' });
const TOKEN_KEY = 'stgs_token';
export const tokenStore = { get: () => localStorage.getItem(TOKEN_KEY), set: t => localStorage.setItem(TOKEN_KEY, t), clear: () => localStorage.removeItem(TOKEN_KEY) };

api.interceptors.request.use(c => { const t = tokenStore.get(); if (t) c.headers.Authorization = `Bearer ${t}`; return c; });
api.interceptors.response.use(r => r, e => {
  if (e.response?.status === 401 && !e.config.url.includes('/auth/login')) { tokenStore.clear(); if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/login')) window.location.assign('/login'); }
  return Promise.reject(e);
});

export function errMsg(e) {
  const d = e?.response?.data;
  if (d?.errors?.length) return `${d.message}: ` + d.errors.slice(0, 5).map(x => (x.row ? `row ${x.row}: ` : x.field ? `${x.field}: ` : '') + x.message).join('; ');
  return d?.message || e?.message || 'Something went wrong';
}
export async function download(url, params, fallbackName) {
  const r = await api.get(url, { params, responseType: 'blob' });
  const cd = r.headers['content-disposition'] || ''; const name = /filename="?([^"]+)"?/.exec(cd)?.[1] || fallbackName;
  const a = document.createElement('a'); a.href = URL.createObjectURL(r.data); a.download = name; a.click(); URL.revokeObjectURL(a.href);
}
export default api;
