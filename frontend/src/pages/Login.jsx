import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { Eye, EyeOff, LayoutDashboard, Loader2, ShieldCheck, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { errMsg } from '../services/api';
import { ROLES, ROLE_LABEL } from '../utils/roles';
import { Notice } from '../components/ui';

export default function Login() {
  const { user, login } = useAuth();
  const [f, setF] = useState({ email: '', password: '', role: 'admin' });
  const [show, setShow] = useState(false);
  const [err, setErr] = useState({}); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false);
  if (user) return <Navigate to="/" replace />;

  const submit = async e => {
    e.preventDefault(); setMsg('');
    const v = {};
    if (!/^\S+@\S+\.\S+$/.test(f.email)) v.email = 'Enter a valid email address';
    if (!f.password) v.password = 'Password is required';
    setErr(v); if (Object.keys(v).length) return;
    setBusy(true);
    try { await login(f.email.trim(), f.password, f.role); } catch (ex) { setMsg(errMsg(ex)); } finally { setBusy(false); }
  };

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-gradient-to-br from-[#0f1a2b] via-navy to-[#1b2c40] p-4">
      <div className="pointer-events-none absolute -left-32 top-10 h-96 w-96 rounded-full bg-olive/30 blur-[120px]" />
      <div className="pointer-events-none absolute -bottom-32 right-0 h-[28rem] w-[28rem] rounded-full bg-deepolive/50 blur-[130px]" />
      <div className="pointer-events-none absolute right-1/3 top-1/4 h-52 w-52 rounded-full bg-gold/10 blur-[100px]" />
      <div className="relative z-10 grid w-full max-w-6xl items-center gap-10 lg:grid-cols-2">
        <section className="hidden text-cream lg:block">
          <div className="mb-8 flex items-center gap-3"><div className="rounded-xl bg-gold/90 p-2.5 text-navy"><ShieldCheck className="h-6 w-6" /></div><div><p className="text-lg font-bold">S.B. Jain Institute</p><p className="text-xs text-cream/60">of Technology, Management &amp; Research</p></div></div>
          <h1 className="text-5xl font-bold leading-tight">Smarter Education <span className="text-gold">Starts Here.</span></h1>
          <p className="mt-5 max-w-md text-cream/70">One connected platform for attendance, assessments, mentoring and leave management, built for administrators, teachers, guardians and students.</p>
          <div className="glass mt-10 flex max-w-sm items-center gap-4 rounded-2xl p-5"><div className="rounded-xl bg-olive/70 p-3"><LayoutDashboard className="h-6 w-6" /></div><div><p className="font-semibold">Smart Dashboard</p><p className="text-sm text-cream/60">Live insights tailored to your role, with early at-risk indicators.</p></div><Sparkles className="ml-auto h-5 w-5 text-gold" /></div>
        </section>
        <section className="glass mx-auto w-full max-w-md rounded-3xl p-8 text-cream">
          <div className="mb-6 flex items-center gap-3"><div className="rounded-xl bg-olive/80 p-2.5"><ShieldCheck className="h-6 w-6" /></div><div><h2 className="text-2xl font-bold">Welcome Back</h2><p className="text-sm text-cream/60">Sign in to Smart TG Guardian System</p></div></div>
          <form onSubmit={submit} noValidate className="space-y-4">
            <Notice>{msg}</Notice>
            <div><label htmlFor="role" className="mb-1 block text-sm text-cream/80">Sign in as</label>
              <select id="role" value={f.role} onChange={e => setF({ ...f, role: e.target.value })} className="w-full rounded-xl border border-white/20 bg-navy/60 px-3 py-2.5 text-sm text-cream outline-none focus:border-gold">{ROLES.map(r => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</select></div>
            <div><label htmlFor="email" className="mb-1 block text-sm text-cream/80">Email</label>
              <input id="email" type="email" autoComplete="username" value={f.email} onChange={e => setF({ ...f, email: e.target.value })} placeholder="you@sbjain.edu" className="w-full rounded-xl border border-white/20 bg-navy/60 px-3 py-2.5 text-sm text-cream placeholder:text-cream/40 outline-none focus:border-gold" />
              {err.email && <p role="alert" className="mt-1 text-xs text-red-300">{err.email}</p>}</div>
            <div><label htmlFor="password" className="mb-1 block text-sm text-cream/80">Password</label>
              <div className="relative"><input id="password" type={show ? 'text' : 'password'} autoComplete="current-password" value={f.password} onChange={e => setF({ ...f, password: e.target.value })} placeholder="••••••••" className="w-full rounded-xl border border-white/20 bg-navy/60 px-3 py-2.5 pr-10 text-sm text-cream placeholder:text-cream/40 outline-none focus:border-gold" />
                <button type="button" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'} className="absolute right-3 top-2.5 text-cream/60 hover:text-cream">{show ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}</button></div>
              {err.password && <p role="alert" className="mt-1 text-xs text-red-300">{err.password}</p>}</div>
            <button type="submit" disabled={busy} className="btn btn-gold w-full !py-3">{busy && <Loader2 className="h-4 w-4 animate-spin" />}Sign In</button>
          </form>
        </section>
      </div>
    </main>
  );
}
