import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, ChevronLeft, ChevronRight, Inbox, Loader2, Search, X } from 'lucide-react';
import { errMsg } from '../services/api';

export function useAsync(fn, deps = []) {
  const [s, set] = useState({ loading: true, data: null, error: null });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(async () => { set(p => ({ ...p, loading: true, error: null })); try { set({ loading: false, data: await fn(), error: null }); } catch (e) { set({ loading: false, data: null, error: errMsg(e) }); } }, deps);
  useEffect(() => { run(); }, [run]);
  return { ...s, reload: run };
}

export const Spinner = ({ label = 'Loading…' }) => <div className="flex items-center justify-center gap-2 py-10 text-brown/70"><Loader2 className="h-5 w-5 animate-spin" />{label}</div>;
export const Empty = ({ children = 'Nothing to show yet.' }) => <div className="flex flex-col items-center gap-2 py-10 text-brown/60"><Inbox className="h-8 w-8" /><p className="text-sm">{children}</p></div>;
export const Notice = ({ type = 'error', children, onClose }) => !children ? null : (
  <div role={type === 'error' ? 'alert' : 'status'} className={`flex items-start gap-2 rounded-xl px-4 py-3 text-sm ${type === 'error' ? 'bg-red-50 text-red-800 border border-red-200' : type === 'success' ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-amber-50 text-amber-900 border border-amber-200'}`}>
    {type === 'success' ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />}<div className="flex-1 break-words">{children}</div>{onClose && <button onClick={onClose} aria-label="Dismiss"><X className="h-4 w-4" /></button>}
  </div>);
export const Async = ({ state, children }) => state.loading ? <Spinner /> : state.error ? <Notice>{state.error}</Notice> : children(state.data);

export const Card = ({ title, action, children, className = '' }) => (
  <section className={`card p-5 ${className}`}>{(title || action) && <div className="mb-4 flex items-center justify-between gap-2"><h2 className="font-semibold text-deepolive">{title}</h2>{action}</div>}{children}</section>);
export const PageHeader = ({ title, subtitle, action }) => (
  <div className="mb-6 flex flex-wrap items-end justify-between gap-3"><div><h1 className="text-2xl font-bold text-deepolive">{title}</h1>{subtitle && <p className="text-sm text-brown/70">{subtitle}</p>}</div>{action}</div>);
const TONES = { olive: 'bg-olive/15 text-deepolive', gold: 'bg-gold/20 text-brown', red: 'bg-red-100 text-red-800', navy: 'bg-navy/10 text-navy', green: 'bg-emerald-100 text-emerald-800', gray: 'bg-gray-100 text-gray-700' };
export const Badge = ({ tone = 'gray', children }) => <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${TONES[tone]}`}>{children}</span>;
export const statusTone = s => ({ approved: 'green', rejected: 'red', pending: 'gold', present: 'green', absent: 'red', late: 'gold', completed: 'green', scheduled: 'navy', cancelled: 'gray' }[s] || 'gray');
export const Kpi = ({ label, value, icon: Icon, tone = 'olive', hint }) => (
  <div className="card flex items-center gap-4 p-5"><div className={`rounded-xl p-3 ${tone === 'gold' ? 'bg-gold/20 text-brown' : tone === 'red' ? 'bg-red-100 text-red-700' : tone === 'navy' ? 'bg-navy/10 text-navy' : 'bg-olive/15 text-deepolive'}`}>{Icon && <Icon className="h-6 w-6" />}</div>
    <div><p className="text-2xl font-bold text-navy">{value ?? '–'}</p><p className="text-xs text-brown/70">{label}</p>{hint && <p className="text-[11px] text-brown/50">{hint}</p>}</div></div>);

export function Field({ label, error, children, hint }) {
  return <label className="block text-sm"><span className="mb-1 block font-medium text-brown">{label}</span>{children}{hint && <span className="mt-1 block text-xs text-brown/50">{hint}</span>}{error && <span role="alert" className="mt-1 block text-xs text-red-700">{error}</span>}</label>;
}
export const Input = ({ label, error, hint, ...p }) => <Field label={label} error={error} hint={hint}><input className="inp" {...p} /></Field>;
export const Select = ({ label, error, children, hint, ...p }) => <Field label={label} error={error} hint={hint}><select className="inp" {...p}>{children}</select></Field>;
export const Btn = ({ variant = 'primary', loading, children, ...p }) => <button className={`btn btn-${variant}`} {...p} disabled={loading || p.disabled}>{loading && <Loader2 className="h-4 w-4 animate-spin" />}{children}</button>;

export function Modal({ title, onClose, children, wide }) {
  useEffect(() => { const h = e => e.key === 'Escape' && onClose(); window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); }, [onClose]);
  return <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy/50 p-4" role="dialog" aria-modal="true" aria-label={title}>
    <div className={`max-h-[90vh] w-full overflow-auto rounded-2xl bg-cream p-6 shadow-2xl ${wide ? 'max-w-3xl' : 'max-w-lg'}`}><div className="mb-4 flex items-center justify-between"><h2 className="text-lg font-bold text-deepolive">{title}</h2><button onClick={onClose} aria-label="Close"><X /></button></div>{children}</div></div>;
}

export function DataTable({ columns, rows, searchText, pageSize = 10, empty = 'No records found.', onRowClick }) {
  const [q, setQ] = useState(''); const [page, setPage] = useState(1); const [sort, setSort] = useState(null);
  const filtered = useMemo(() => { let r = rows || []; if (q && searchText) r = r.filter(x => searchText(x).toLowerCase().includes(q.toLowerCase()));
    if (sort) { const c = columns.find(c => c.key === sort.key); const v = x => (c.sortValue ? c.sortValue(x) : x[sort.key]); r = [...r].sort((a, b) => (v(a) > v(b) ? 1 : v(a) < v(b) ? -1 : 0) * sort.dir); } return r; }, [rows, q, sort, columns, searchText]);
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize)); const cur = Math.min(page, pages);
  const slice = filtered.slice((cur - 1) * pageSize, cur * pageSize);
  return <div>
    {searchText && <div className="relative mb-3 max-w-xs"><Search className="absolute left-3 top-2.5 h-4 w-4 text-brown/50" /><input aria-label="Search" className="inp pl-9" placeholder="Search…" value={q} onChange={e => { setQ(e.target.value); setPage(1); }} /></div>}
    {!filtered.length ? <Empty>{empty}</Empty> : <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b border-brown/10">{columns.map(c => <th key={c.key} className="px-3 py-2">{c.sortable ? <button onClick={() => setSort(s => ({ key: c.key, dir: s?.key === c.key ? -s.dir : 1 }))}>{c.header}{sort?.key === c.key ? (sort.dir === 1 ? ' ▲' : ' ▼') : ''}</button> : c.header}</th>)}</tr></thead>
      <tbody>{slice.map((r, i) => <tr key={r._id || r.id || r.studentId || i} onClick={onRowClick && (() => onRowClick(r))} className={`border-b border-brown/5 ${onRowClick ? 'cursor-pointer hover:bg-olive/5' : ''}`}>{columns.map(c => <td key={c.key} className="px-3 py-2.5">{c.render ? c.render(r) : r[c.key] ?? '–'}</td>)}</tr>)}</tbody></table></div>}
    {filtered.length > pageSize && <div className="mt-3 flex items-center justify-end gap-3 text-sm"><span className="text-brown/60">Page {cur} of {pages}</span><button className="btn btn-ghost !p-2" disabled={cur <= 1} onClick={() => setPage(cur - 1)} aria-label="Previous page"><ChevronLeft className="h-4 w-4" /></button><button className="btn btn-ghost !p-2" disabled={cur >= pages} onClick={() => setPage(cur + 1)} aria-label="Next page"><ChevronRight className="h-4 w-4" /></button></div>}
  </div>;
}
export const fmtDate = d => (d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '–');
export const fmtDateTime = d => (d ? new Date(d).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '–');
export const pctTone = p => (p == null ? 'gray' : p < 75 ? 'red' : p < 85 ? 'gold' : 'green');
export const toISODate = d => new Date(d).toISOString().slice(0, 10);
