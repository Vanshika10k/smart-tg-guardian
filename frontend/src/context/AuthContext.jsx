import { createContext, useContext, useEffect, useState } from 'react';
import api, { tokenStore } from '../services/api';

const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(!!tokenStore.get());
  useEffect(() => {
    if (!tokenStore.get()) return;
    api.get('/auth/me').then(r => setUser(r.data.user)).catch(() => tokenStore.clear()).finally(() => setLoading(false));
  }, []);
  const login = async (email, password, role) => {
    const r = await api.post('/auth/login', { email, password, role });
    tokenStore.set(r.data.token); setUser(r.data.user); return r.data.user;
  };
  const logout = () => { tokenStore.clear(); setUser(null); };
  return <Ctx.Provider value={{ user, loading, login, logout }}>{children}</Ctx.Provider>;
}
