import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Award, Bell as BellIcon, Building2, CalendarDays, CheckSquare, Circle, ClipboardList, FileBarChart, FileText, GraduationCap, KeyRound, LayoutDashboard, Link2, LogOut, Megaphone, Menu, MessagesSquare, School, ScrollText, ShieldCheck, Upload, UserCircle, Users, BookOpen } from 'lucide-react';
const ICONS = { Award, Building2, CalendarDays, CheckSquare, ClipboardList, FileBarChart, FileText, GraduationCap, LayoutDashboard, Link2, Megaphone, MessagesSquare, School, ScrollText, Upload, UserCircle, Users, BookOpen };
const Icons = { Bell: BellIcon, KeyRound, LogOut, Menu, ShieldCheck };
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import { NAV, ROLE_LABEL } from '../utils/roles';
import { fmtDateTime } from '../components/ui';

function Bell() {
  const [open, setOpen] = useState(false); const [d, setD] = useState({ data: [], unread: 0 });
  const load = () => api.get('/notifications').then(r => setD(r.data)).catch(() => {});
  useEffect(() => { load(); const t = setInterval(load, 60000); return () => clearInterval(t); }, []);
  const readAll = async () => { await api.post('/notifications/read-all'); load(); };
  return <div className="relative">
    <button onClick={() => setOpen(!open)} aria-label="Notifications" className="relative rounded-xl p-2 hover:bg-cream"><Icons.Bell className="h-5 w-5" />{d.unread > 0 && <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-gold px-1 text-[10px] font-bold text-navy">{d.unread}</span>}</button>
    {open && <div className="absolute right-0 z-40 mt-2 w-80 rounded-2xl border border-brown/10 bg-white p-3 shadow-2xl">
      <div className="mb-2 flex items-center justify-between"><p className="font-semibold text-deepolive">Notifications</p>{d.unread > 0 && <button className="text-xs text-olive underline" onClick={readAll}>Mark all read</button>}</div>
      <ul className="max-h-80 space-y-2 overflow-auto">{d.data.length === 0 && <li className="py-6 text-center text-sm text-brown/60">You're all caught up.</li>}
        {d.data.map(n => <li key={n._id} className={`rounded-xl p-2 text-sm ${n.read ? '' : 'bg-gold/10'}`}><p className="font-medium">{n.title}</p>{n.body && <p className="text-xs text-brown/70">{n.body}</p>}<p className="text-[11px] text-brown/50">{fmtDateTime(n.createdAt)}</p></li>)}</ul></div>}
  </div>;
}

export default function AppLayout() {
  const { user, logout } = useAuth(); const nav = useNavigate(); const loc = useLocation();
  const [side, setSide] = useState(false); const [menu, setMenu] = useState(false);
  useEffect(() => { setSide(false); setMenu(false); }, [loc.pathname]);
  const items = NAV[user.role] || [];
  const current = items.find(([, p]) => (p === '/' ? loc.pathname === '/' : loc.pathname.startsWith(p)));
  return <div className="flex min-h-screen">
    {side && <div className="fixed inset-0 z-30 bg-navy/50 lg:hidden" onClick={() => setSide(false)} />}
    <aside className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col bg-gradient-to-b from-deepolive to-[#243229] text-cream transition-transform lg:translate-x-0 ${side ? 'translate-x-0' : '-translate-x-full'}`}>
      <div className="flex items-center gap-3 px-5 py-5"><div className="rounded-xl bg-gold p-2 text-navy"><Icons.ShieldCheck className="h-5 w-5" /></div><div><p className="text-sm font-bold leading-tight">Smart TG Guardian</p><p className="text-[11px] text-cream/60">S.B. Jain Institute</p></div></div>
      <nav className="flex-1 space-y-1 overflow-auto px-3 pb-4" aria-label="Main navigation">
        {items.map(([label, path, icon]) => { const I = ICONS[icon] || Circle; return <NavLink key={path} to={path} end={path === '/'} className={({ isActive }) => `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition ${isActive ? 'bg-gold text-navy font-semibold' : 'text-cream/80 hover:bg-white/10'}`}><I className="h-4 w-4" />{label}</NavLink>; })}
      </nav>
      <div className="border-t border-white/10 p-4 text-xs text-cream/60">{ROLE_LABEL[user.role]}</div>
    </aside>
    <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-brown/10 bg-white/80 px-4 py-3 backdrop-blur">
        <div className="flex items-center gap-3"><button className="rounded-xl p-2 hover:bg-cream lg:hidden" onClick={() => setSide(true)} aria-label="Open menu"><Icons.Menu className="h-5 w-5" /></button>
          <div><p className="text-lg font-bold leading-tight text-deepolive">Dashboard</p>{current && current[1] !== '/' && <p className="text-xs text-brown/60">{current[0]}</p>}</div></div>
        <div className="flex items-center gap-2"><Bell />
          <div className="relative"><button onClick={() => setMenu(!menu)} className="flex items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-cream" aria-label="Profile menu"><span className="flex h-8 w-8 items-center justify-center rounded-full bg-olive text-sm font-bold text-cream">{user.name[0]}</span><span className="hidden text-left text-sm sm:block"><span className="block font-medium leading-tight">{user.name}</span><span className="block text-[11px] text-brown/60">{ROLE_LABEL[user.role]}</span></span></button>
            {menu && <div className="absolute right-0 z-40 mt-2 w-48 rounded-2xl border border-brown/10 bg-white p-2 shadow-2xl"><button className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm hover:bg-cream" onClick={() => nav('/account')}><Icons.KeyRound className="h-4 w-4" />Account &amp; password</button><button className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm hover:bg-cream" onClick={() => { logout(); nav('/login'); }}><Icons.LogOut className="h-4 w-4" />Sign out</button></div>}</div></div>
      </header>
      <main className="flex-1 p-4 md:p-8"><Outlet /></main>
    </div></div>;
}
