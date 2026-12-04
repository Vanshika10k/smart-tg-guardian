import { useState } from 'react';
import { Download, Plus, Trash2 } from 'lucide-react';
import api, { download, errMsg } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { Async, Badge, Btn, Card, DataTable, Empty, Input, Modal, Notice, PageHeader, Select, fmtDate, fmtDateTime, statusTone, toISODate, useAsync } from '../components/ui';

// ---------- Leaves ----------
function Decide({ leave, onClose, onDone }) {
  const [remarks, setRemarks] = useState(''); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState('');
  const go = async status => { setBusy(status); try { await api.patch(`/leaves/${leave._id}/decision`, { status, remarks: remarks || undefined }); onDone(); } catch (e) { setMsg(errMsg(e)); } finally { setBusy(''); } };
  return <Modal title="Review leave application" onClose={onClose}><div className="space-y-3 text-sm"><Notice>{msg}</Notice><p><b>{leave.student.user.name}</b> ({leave.student.usn})</p><p>{fmtDate(leave.fromDate)} → {fmtDate(leave.toDate)}</p><p className="rounded-xl bg-white p-3">{leave.reason}</p>
    <label className="block"><span className="mb-1 block font-medium text-brown">Remarks (optional)</span><textarea className="inp" rows="3" maxLength="500" value={remarks} onChange={e => setRemarks(e.target.value)} /></label>
    <div className="flex justify-end gap-2"><Btn variant="danger" loading={busy === 'rejected'} onClick={() => go('rejected')}>Reject</Btn><Btn loading={busy === 'approved'} onClick={() => go('approved')}>Approve</Btn></div></div></Modal>;
}
export function LeavesPage() {
  const { user } = useAuth(); const [status, setStatus] = useState(''); const [sel, setSel] = useState(null);
  const st = useAsync(() => api.get('/leaves', { params: { status: status || undefined } }).then(r => r.data.data), [status]);
  const [f, setF] = useState({ fromDate: '', toDate: '', reason: '' }); const [err, setErr] = useState({}); const [msg, setMsg] = useState(null); const [busy, setBusy] = useState(false);
  const apply = async e => { e.preventDefault(); const v = {}; if (!f.fromDate) v.fromDate = 'Required'; if (!f.toDate) v.toDate = 'Required'; else if (f.toDate < f.fromDate) v.toDate = 'Must be on or after the start date'; if (f.reason.trim().length < 5) v.reason = 'Please give a reason (min 5 characters)'; setErr(v); if (Object.keys(v).length) return;
    setBusy(true); setMsg(null); try { await api.post('/leaves', f); setF({ fromDate: '', toDate: '', reason: '' }); setMsg({ t: 'success', m: 'Leave application submitted to your Class In-charge.' }); st.reload(); } catch (ex) { setMsg({ t: 'error', m: errMsg(ex) }); } finally { setBusy(false); } };
  const isStudent = user.role === 'student';
  return <><PageHeader title={isStudent ? 'Leave' : 'Leave applications'} />
    {isStudent && <Card title="Apply for leave" className="mb-6"><form onSubmit={apply} noValidate className="grid gap-3 md:grid-cols-2"><div className="md:col-span-2"><Notice type={msg?.t}>{msg?.m}</Notice></div><Input label="From" type="date" value={f.fromDate} error={err.fromDate} onChange={e => setF({ ...f, fromDate: e.target.value })} /><Input label="To" type="date" value={f.toDate} error={err.toDate} onChange={e => setF({ ...f, toDate: e.target.value })} />
      <div className="md:col-span-2"><label className="block text-sm"><span className="mb-1 block font-medium text-brown">Reason</span><textarea className="inp" rows="3" maxLength="1000" value={f.reason} onChange={e => setF({ ...f, reason: e.target.value })} />{err.reason && <span role="alert" className="text-xs text-red-700">{err.reason}</span>}</label></div><div><Btn type="submit" loading={busy}>Submit application</Btn></div></form></Card>}
    <Card title={isStudent ? 'My applications' : undefined} action={!isStudent && <div className="w-40"><Select label="" aria-label="Status filter" value={status} onChange={e => setStatus(e.target.value)}><option value="">All</option><option value="pending">Pending</option><option value="approved">Approved</option><option value="rejected">Rejected</option></Select></div>}>
      <Async state={st}>{rows => <DataTable rows={rows} empty="No leave applications." searchText={r => `${r.student?.user?.name} ${r.reason}`} columns={[...(!isStudent ? [{ key: 'student', header: 'Student', render: r => `${r.student.user.name} (${r.student.usn})` }] : []), { key: 'dates', header: 'Dates', render: r => `${fmtDate(r.fromDate)} → ${fmtDate(r.toDate)}` }, { key: 'reason', header: 'Reason' }, { key: 'status', header: 'Status', render: r => <Badge tone={statusTone(r.status)}>{r.status}</Badge> }, { key: 'remarks', header: 'Remarks' },
        ...(user.role === 'class_incharge' ? [{ key: 'act', header: '', render: r => r.status === 'pending' && <Btn variant="ghost" onClick={() => setSel(r)}>Review</Btn> }] : [])]} />}</Async></Card>
    {sel && <Decide leave={sel} onClose={() => setSel(null)} onDone={() => { setSel(null); st.reload(); }} />}</>;
}

// ---------- Mentoring ----------
function Schedule({ onClose, onDone }) {
  const studs = useAsync(() => api.get('/students', { params: { limit: 200 } }).then(r => r.data.data), []);
  const [f, setF] = useState({ studentId: '', scheduledAt: '', agenda: '' }); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false);
  const go = async e => { e.preventDefault(); if (!f.studentId || !f.scheduledAt) return setMsg('Select a student and a date/time'); setBusy(true); try { await api.post('/mentoring', { ...f, scheduledAt: new Date(f.scheduledAt).toISOString() }); onDone(); } catch (ex) { setMsg(errMsg(ex)); } finally { setBusy(false); } };
  return <Modal title="Schedule meeting" onClose={onClose}><form onSubmit={go} className="space-y-3"><Notice>{msg}</Notice><Async state={studs}>{list => <Select label="Student" value={f.studentId} onChange={e => setF({ ...f, studentId: e.target.value })}><option value="">Select…</option>{list.map(s => <option key={s._id} value={s._id}>{s.usn} · {s.user.name}</option>)}</Select>}</Async>
    <Input label="Date & time" type="datetime-local" value={f.scheduledAt} onChange={e => setF({ ...f, scheduledAt: e.target.value })} /><label className="block text-sm"><span className="mb-1 block font-medium text-brown">Agenda</span><textarea className="inp" rows="3" value={f.agenda} onChange={e => setF({ ...f, agenda: e.target.value })} /></label>
    <div className="flex justify-end gap-2"><Btn variant="ghost" type="button" onClick={onClose}>Cancel</Btn><Btn type="submit" loading={busy}>Schedule</Btn></div></form></Modal>;
}
function SessionEditor({ s, onClose, onDone }) {
  const [f, setF] = useState({ remarks: s.remarks || '', concerns: s.concerns || '', status: s.status, followUps: s.followUps || [] }); const [nf, setNf] = useState(''); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false);
  const save = async () => { setBusy(true); try { await api.patch(`/mentoring/${s._id}`, { ...f, followUps: f.followUps.map(x => ({ action: x.action, due: x.due || undefined, done: !!x.done })) }); onDone(); } catch (e) { setMsg(errMsg(e)); } finally { setBusy(false); } };
  return <Modal wide title={`${s.student?.user?.name} · ${fmtDateTime(s.scheduledAt)}`} onClose={onClose}><div className="space-y-3 text-sm"><Notice>{msg}</Notice><p className="text-brown/70">Agenda: {s.agenda || '–'}</p>
    <Select label="Status" value={f.status} onChange={e => setF({ ...f, status: e.target.value })}><option value="scheduled">Scheduled</option><option value="completed">Completed</option><option value="cancelled">Cancelled</option></Select>
    <label className="block"><span className="mb-1 block font-medium text-brown">Meeting remarks (visible to the student)</span><textarea className="inp" rows="3" value={f.remarks} onChange={e => setF({ ...f, remarks: e.target.value })} /></label>
    <label className="block"><span className="mb-1 block font-medium text-brown">Private mentoring notes / student concerns (not shown to the student)</span><textarea className="inp" rows="3" value={f.concerns} onChange={e => setF({ ...f, concerns: e.target.value })} /></label>
    <div><p className="mb-1 font-medium text-brown">Follow-up actions</p><ul className="space-y-1">{f.followUps.map((x, i) => <li key={i} className="flex items-center gap-2"><input type="checkbox" aria-label="Done" checked={!!x.done} onChange={e => setF({ ...f, followUps: f.followUps.map((y, j) => (j === i ? { ...y, done: e.target.checked } : y)) })} /><span className={x.done ? 'line-through' : ''}>{x.action}</span><button aria-label="Remove" onClick={() => setF({ ...f, followUps: f.followUps.filter((_, j) => j !== i) })}><Trash2 className="h-4 w-4 text-red-700" /></button></li>)}</ul>
      <div className="mt-2 flex gap-2"><input className="inp" placeholder="Add follow-up action" value={nf} onChange={e => setNf(e.target.value)} /><Btn variant="ghost" type="button" onClick={() => { if (nf.trim()) { setF({ ...f, followUps: [...f.followUps, { action: nf.trim(), done: false }] }); setNf(''); } }}>Add</Btn></div></div>
    <div className="flex justify-end gap-2"><Btn variant="ghost" onClick={onClose}>Close</Btn><Btn loading={busy} onClick={save}>Save</Btn></div></div></Modal>;
}
export function MentoringPage() {
  const { user } = useAuth(); const st = useAsync(() => api.get('/mentoring').then(r => r.data.data), []); const [add, setAdd] = useState(false); const [sel, setSel] = useState(null); const tg = user.role === 'tg';
  return <><PageHeader title="Mentoring" subtitle={tg ? 'Schedule meetings, record remarks and track follow-ups' : 'Your meetings with your Teacher Guardian'} action={tg && <Btn onClick={() => setAdd(true)}><Plus className="h-4 w-4" />Schedule meeting</Btn>} />
    <Card><Async state={st}>{rows => <DataTable rows={rows} empty="No mentoring sessions yet." onRowClick={tg ? setSel : undefined} searchText={r => `${r.student?.user?.name} ${r.agenda} ${r.remarks}`} columns={[{ key: 'when', header: 'When', sortable: true, sortValue: r => r.scheduledAt, render: r => fmtDateTime(r.scheduledAt) }, ...(tg ? [{ key: 'student', header: 'Student', render: r => `${r.student?.user?.name} (${r.student?.usn})` }] : [{ key: 'tg', header: 'Teacher Guardian', render: r => r.tg?.name }]), { key: 'agenda', header: 'Agenda' }, { key: 'remarks', header: 'Remarks' }, { key: 'f', header: 'Follow-ups', render: r => (r.followUps?.length ? `${r.followUps.filter(x => x.done).length}/${r.followUps.length} done` : '–') }, { key: 'status', header: 'Status', render: r => <Badge tone={statusTone(r.status)}>{r.status}</Badge> }]} />}</Async></Card>
    {add && <Schedule onClose={() => setAdd(false)} onDone={() => { setAdd(false); st.reload(); }} />}{sel && <SessionEditor s={sel} onClose={() => setSel(null)} onDone={() => { setSel(null); st.reload(); }} />}</>;
}

// ---------- Announcements ----------
export function AnnouncementsPage() {
  const { user } = useAuth(); const st = useAsync(() => api.get('/announcements').then(r => r.data.data), []); const [open, setOpen] = useState(false);
  const can = ['admin', 'dept_admin', 'class_incharge', 'subject_teacher'].includes(user.role);
  const del = async id => { if (window.confirm('Delete this announcement?')) { await api.delete(`/announcements/${id}`); st.reload(); } };
  return <><PageHeader title="Announcements" action={can && <Btn onClick={() => setOpen(true)}><Plus className="h-4 w-4" />New announcement</Btn>} />
    <Async state={st}>{rows => !rows.length ? <Card><Empty>No announcements yet.</Empty></Card> : <div className="space-y-4">{rows.map(a => <Card key={a._id}><div className="flex items-start justify-between gap-3"><div><div className="mb-1 flex flex-wrap items-center gap-2"><h3 className="font-semibold text-deepolive">{a.title}</h3><Badge tone="olive">{a.scope}</Badge>{a.class && <Badge tone="navy">{a.class.name}</Badge>}{a.subject && <Badge tone="gold">{a.subject.code}</Badge>}</div><p className="whitespace-pre-wrap text-sm">{a.body}</p><p className="mt-2 text-xs text-brown/60">{a.author?.name} · {fmtDateTime(a.createdAt)}</p></div>
      {(user.role === 'admin' || a.author?._id === user.id || a.author?._id === user._id) && <button aria-label="Delete announcement" onClick={() => del(a._id)}><Trash2 className="h-4 w-4 text-red-700" /></button>}</div></Card>)}</div>}</Async>
    {open && <NewAnnouncement onClose={() => setOpen(false)} onDone={() => { setOpen(false); st.reload(); }} />}</>;
}
function NewAnnouncement({ onClose, onDone }) {
  const { user } = useAuth(); const r = user.role;
  const scopes = { admin: ['institution', 'department', 'class'], dept_admin: ['department', 'class'], class_incharge: ['class'], subject_teacher: ['subject'] }[r];
  const [f, setF] = useState({ title: '', body: '', scope: scopes[0], classId: '', subjectKey: '', departmentId: '' }); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false);
  const classes = useAsync(() => (r === 'subject_teacher' ? Promise.resolve([]) : api.get('/classes').then(x => x.data.data)), []);
  const asg = useAsync(() => (r === 'subject_teacher' ? api.get('/assignments').then(x => x.data.data) : Promise.resolve([])), []);
  const deps = useAsync(() => (r === 'admin' ? api.get('/departments').then(x => x.data.data) : Promise.resolve([])), []);
  const go = async e => { e.preventDefault(); if (f.title.trim().length < 3 || f.body.trim().length < 3) return setMsg('Title and message are required');
    const body = { title: f.title, body: f.body, scope: f.scope }; if (f.scope === 'class') body.classId = f.classId; if (f.scope === 'department' && r === 'admin') body.departmentId = f.departmentId;
    if (f.scope === 'subject') { const a = asg.data.find(x => x._id === f.subjectKey); if (!a) return setMsg('Select a subject'); body.classId = a.class._id; body.subjectId = a.subject._id; }
    if (f.scope === 'class' && !f.classId) return setMsg('Select a class'); setBusy(true); try { await api.post('/announcements', body); onDone(); } catch (ex) { setMsg(errMsg(ex)); } finally { setBusy(false); } };
  return <Modal title="New announcement" onClose={onClose}><form onSubmit={go} className="space-y-3"><Notice>{msg}</Notice><Input label="Title" value={f.title} onChange={e => setF({ ...f, title: e.target.value })} maxLength={150} />
    <label className="block text-sm"><span className="mb-1 block font-medium text-brown">Message</span><textarea className="inp" rows="4" value={f.body} onChange={e => setF({ ...f, body: e.target.value })} /></label>
    <Select label="Audience" value={f.scope} onChange={e => setF({ ...f, scope: e.target.value })}>{scopes.map(s => <option key={s} value={s}>{s === 'institution' ? 'Whole institution' : s === 'department' ? 'Department' : s === 'class' ? 'A class' : 'Subject students'}</option>)}</Select>
    {f.scope === 'department' && r === 'admin' && <Select label="Department" value={f.departmentId} onChange={e => setF({ ...f, departmentId: e.target.value })}><option value="">Select…</option>{(deps.data || []).map(d => <option key={d._id} value={d._id}>{d.name}</option>)}</Select>}
    {f.scope === 'class' && <Select label="Class" value={f.classId} onChange={e => setF({ ...f, classId: e.target.value })}><option value="">Select…</option>{(classes.data || []).map(c => <option key={c._id} value={c._id}>{c.name} {c.division}</option>)}</Select>}
    {f.scope === 'subject' && <Select label="Subject & class" value={f.subjectKey} onChange={e => setF({ ...f, subjectKey: e.target.value })}><option value="">Select…</option>{(asg.data || []).map(a => <option key={a._id} value={a._id}>{a.subject.code} · {a.class.name}</option>)}</Select>}
    <div className="flex justify-end gap-2"><Btn variant="ghost" type="button" onClick={onClose}>Cancel</Btn><Btn type="submit" loading={busy}>Publish</Btn></div></form></Modal>;
}

// ---------- Timetable ----------
const DAYS = ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export function TimetablePage() {
  const { user } = useAuth(); const classes = useAsync(() => api.get('/classes').then(r => r.data.data), []); const [cid, setCid] = useState(''); const [add, setAdd] = useState(false);
  const st = useAsync(() => api.get('/timetable', { params: { classId: cid || undefined } }).then(r => r.data), [cid, classes.data]);
  const manage = ['admin', 'dept_admin', 'class_incharge'].includes(user.role);
  const del = async id => { await api.delete(`/timetable/${id}`); st.reload(); };
  return <><PageHeader title="Timetable" action={manage && <Btn onClick={() => setAdd(true)}><Plus className="h-4 w-4" />Add slot</Btn>} />
    <Card>{user.role !== 'student' && <div className="mb-4 max-w-xs"><Select label="Class" value={cid || st.data?.classId || ''} onChange={e => setCid(e.target.value)}>{(classes.data || []).map(c => <option key={c._id} value={c._id}>{c.name} {c.division}</option>)}</Select></div>}
      <Async state={st}>{d => !d.data.length ? <Empty>No timetable entries yet.</Empty> : <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{[1, 2, 3, 4, 5, 6].map(day => { const slots = d.data.filter(s => s.day === day); return <div key={day} className="rounded-xl bg-cream p-4"><h3 className="mb-2 font-semibold text-deepolive">{DAYS[day]}</h3>{!slots.length ? <p className="text-xs text-brown/50">No classes</p> : <ul className="space-y-2 text-sm">{slots.map(s => <li key={s._id} className="flex items-start justify-between gap-2"><span><b>{s.startTime}–{s.endTime}</b> {s.subject.code}<br /><span className="text-xs text-brown/60">{s.subject.name}{s.teacher ? ` · ${s.teacher.name}` : ''}{s.room ? ` · ${s.room}` : ''}</span></span>{manage && <button aria-label="Delete slot" onClick={() => del(s._id)}><Trash2 className="h-4 w-4 text-red-700" /></button>}</li>)}</ul>}</div>; })}</div>}</Async></Card>
    {add && <AddSlot classId={cid || st.data?.classId} classes={classes.data || []} onClose={() => setAdd(false)} onDone={() => { setAdd(false); st.reload(); }} />}</>;
}
function AddSlot({ classId, classes, onClose, onDone }) {
  const { user } = useAuth(); const [f, setF] = useState({ class: classId || classes[0]?._id || '', day: 1, startTime: '09:00', endTime: '10:00', subject: '', teacher: '', room: '' }); const [msg, setMsg] = useState('');
  const subs = useAsync(() => api.get('/subjects').then(r => r.data.data), []); const teachers = useAsync(() => (['admin', 'dept_admin'].includes(user.role) ? api.get('/users', { params: { role: 'subject_teacher', limit: 200 } }).then(r => r.data.data) : Promise.resolve([])), []);
  const cls = classes.find(c => c._id === f.class); const options = (subs.data || []).filter(s => !cls || String(s.department._id) === String(cls.department._id));
  const go = async e => { e.preventDefault(); if (!f.subject) return setMsg('Select a subject'); if (f.endTime <= f.startTime) return setMsg('End time must be after start time'); try { await api.post('/timetable', { ...f, day: +f.day, teacher: f.teacher || undefined, room: f.room || undefined }); onDone(); } catch (ex) { setMsg(errMsg(ex)); } };
  return <Modal title="Add timetable slot" onClose={onClose}><form onSubmit={go} className="space-y-3"><Notice>{msg}</Notice><Select label="Class" value={f.class} onChange={e => setF({ ...f, class: e.target.value })}>{classes.map(c => <option key={c._id} value={c._id}>{c.name} {c.division}</option>)}</Select>
    <Select label="Day" value={f.day} onChange={e => setF({ ...f, day: e.target.value })}>{[1, 2, 3, 4, 5, 6].map(d => <option key={d} value={d}>{DAYS[d]}</option>)}</Select><div className="grid grid-cols-2 gap-3"><Input label="Start" type="time" value={f.startTime} onChange={e => setF({ ...f, startTime: e.target.value })} /><Input label="End" type="time" value={f.endTime} onChange={e => setF({ ...f, endTime: e.target.value })} /></div>
    <Select label="Subject" value={f.subject} onChange={e => setF({ ...f, subject: e.target.value })}><option value="">Select…</option>{options.map(s => <option key={s._id} value={s._id}>{s.code} · {s.name}</option>)}</Select>
    {['admin', 'dept_admin'].includes(user.role) && <Select label="Teacher (optional)" value={f.teacher} onChange={e => setF({ ...f, teacher: e.target.value })}><option value="">—</option>{(teachers.data || []).map(t => <option key={t._id} value={t._id}>{t.name}</option>)}</Select>}<Input label="Room (optional)" value={f.room} onChange={e => setF({ ...f, room: e.target.value })} />
    <div className="flex justify-end gap-2"><Btn variant="ghost" type="button" onClick={onClose}>Cancel</Btn><Btn type="submit">Add</Btn></div></form></Modal>;
}

// ---------- Portfolio ----------
export function PortfolioPage() {
  const st = useAsync(() => api.get('/portfolio').then(r => r.data.data), []); const [open, setOpen] = useState(false);
  const [f, setF] = useState({ type: 'project', title: '', description: '', date: toISODate(new Date()), link: '' }); const [msg, setMsg] = useState('');
  const add = async e => { e.preventDefault(); if (f.title.trim().length < 2) return setMsg('Title is required'); try { await api.post('/portfolio', { ...f, link: f.link || undefined, description: f.description || undefined }); setOpen(false); setF({ ...f, title: '', description: '', link: '' }); setMsg(''); st.reload(); } catch (ex) { setMsg(errMsg(ex)); } };
  const del = async id => { await api.delete(`/portfolio/${id}`); st.reload(); };
  return <><PageHeader title="Portfolio" subtitle="Projects, achievements, certificates and activities" action={<Btn onClick={() => setOpen(true)}><Plus className="h-4 w-4" />Add item</Btn>} />
    <Async state={st}>{rows => !rows.length ? <Card><Empty>Your portfolio is empty. Add your first project or certificate.</Empty></Card> : <div className="grid gap-4 md:grid-cols-2">{rows.map(p => <Card key={p._id}><div className="flex justify-between"><div><Badge tone="olive">{p.type}</Badge><h3 className="mt-1 font-semibold">{p.title}</h3><p className="text-xs text-brown/60">{fmtDate(p.date)}</p></div><button aria-label="Delete item" onClick={() => del(p._id)}><Trash2 className="h-4 w-4 text-red-700" /></button></div><p className="mt-2 text-sm">{p.description}</p>{p.link && <a href={p.link} target="_blank" rel="noreferrer" className="text-sm text-olive underline">Open link</a>}</Card>)}</div>}</Async>
    {open && <Modal title="Add to portfolio" onClose={() => setOpen(false)}><form onSubmit={add} className="space-y-3"><Notice>{msg}</Notice><Select label="Type" value={f.type} onChange={e => setF({ ...f, type: e.target.value })}>{['project', 'achievement', 'certificate', 'activity'].map(t => <option key={t} value={t}>{t}</option>)}</Select><Input label="Title" value={f.title} onChange={e => setF({ ...f, title: e.target.value })} /><Input label="Date" type="date" value={f.date} onChange={e => setF({ ...f, date: e.target.value })} />
      <label className="block text-sm"><span className="mb-1 block font-medium text-brown">Description</span><textarea className="inp" rows="3" value={f.description} onChange={e => setF({ ...f, description: e.target.value })} /></label><Input label="Link (optional)" type="url" value={f.link} onChange={e => setF({ ...f, link: e.target.value })} /><div className="flex justify-end gap-2"><Btn variant="ghost" type="button" onClick={() => setOpen(false)}>Cancel</Btn><Btn type="submit">Save</Btn></div></form></Modal>}</>;
}

// ---------- Reports ----------
const REPORTS = [
  ['attendance', 'Subject-wise attendance', ['subject_teacher', 'class_incharge', 'dept_admin', 'admin'], ['class', 'subject']],
  ['marks', 'Assessment performance (marks)', ['subject_teacher', 'class_incharge', 'dept_admin', 'admin'], ['class', 'subject']],
  ['low-attendance', 'Low attendance', ['subject_teacher', 'class_incharge', 'dept_admin', 'admin', 'tg'], ['class?', 'threshold']],
  ['progress', 'Student progress & risk indicators', ['tg', 'class_incharge', 'dept_admin', 'admin'], []],
  ['student', 'Student academic report', ['tg', 'class_incharge', 'dept_admin', 'admin', 'student'], ['student']],
  ['leaves', 'Leave applications', ['class_incharge', 'dept_admin', 'admin'], []],
  ['department', 'Department report', ['dept_admin', 'admin'], []],
  ['institution', 'Institution-wide report', ['admin'], []],
];
export function ReportsPage() {
  const { user } = useAuth(); const avail = REPORTS.filter(r => r[2].includes(user.role)); const [type, setType] = useState(avail[0][0]); const [p, setP] = useState({ classId: '', subjectId: '', studentId: '', threshold: 75 });
  const [data, setData] = useState(null); const [err, setErr] = useState(''); const [busy, setBusy] = useState('');
  const def = REPORTS.find(r => r[0] === type); const needs = k => def[3].some(x => x.startsWith(k));
  const teacher = user.role === 'subject_teacher';
  const classes = useAsync(() => (teacher ? Promise.resolve([]) : api.get('/classes').then(r => r.data.data)), []);
  const asg = useAsync(() => (teacher ? api.get('/assignments').then(r => r.data.data) : Promise.resolve([])), []);
  const subs = useAsync(() => (teacher ? Promise.resolve([]) : api.get('/subjects').then(r => r.data.data)), []);
  const studs = useAsync(() => (user.role === 'student' ? Promise.resolve([]) : api.get('/students', { params: { limit: 200 } }).then(r => r.data.data)), []);
  const params = () => { const q = {}; if (teacher && p.key) { const a = asg.data.find(x => x._id === p.key); if (a) { q.classId = a.class._id; q.subjectId = a.subject._id; } } else { if (p.classId) q.classId = p.classId; if (p.subjectId) q.subjectId = p.subjectId; } if (type === 'low-attendance') q.threshold = p.threshold;
    if (type === 'student') { if (user.role === 'student') return api.get('/students/me').then(r => ({ ...q, studentId: r.data.data._id })); q.studentId = p.studentId; } return Promise.resolve(q); };
  const run = async format => { setErr(''); setBusy(format); try { const q = await params(); if (needs('class') && !needs('class?') && !q.classId) throw new Error('Select a class'); if (needs('subject') && !q.subjectId) throw new Error('Select a subject'); if (type === 'student' && !q.studentId) throw new Error('Select a student');
    if (format === 'json') setData((await api.get(`/reports/${type}`, { params: { ...q, format } })).data); else await download(`/reports/${type}`, { ...q, format }, `${type}.${format}`); } catch (e) { setErr(errMsg(e)); } finally { setBusy(''); } };
  return <><PageHeader title="Reports" subtitle="Preview on screen or download as Excel / PDF. Access follows your role." />
    <Card><div className="grid gap-3 md:grid-cols-2"><Select label="Report" value={type} onChange={e => { setType(e.target.value); setData(null); setErr(''); }}>{avail.map(r => <option key={r[0]} value={r[0]}>{r[1]}</option>)}</Select>
      {teacher && (needs('class')) && <Select label="Subject & class" value={p.key || ''} onChange={e => setP({ ...p, key: e.target.value })}><option value="">Select…</option>{(asg.data || []).map(a => <option key={a._id} value={a._id}>{a.subject.code} · {a.class.name}</option>)}</Select>}
      {!teacher && needs('class') && <Select label="Class" value={p.classId} onChange={e => setP({ ...p, classId: e.target.value })}><option value="">{needs('class?') ? 'All my classes' : 'Select…'}</option>{(classes.data || []).map(c => <option key={c._id} value={c._id}>{c.name} {c.division}</option>)}</Select>}
      {!teacher && needs('subject') && <Select label="Subject" value={p.subjectId} onChange={e => setP({ ...p, subjectId: e.target.value })}><option value="">Select…</option>{(subs.data || []).map(s => <option key={s._id} value={s._id}>{s.code} · {s.name}</option>)}</Select>}
      {needs('threshold') && <Input label="Attendance threshold %" type="number" min="1" max="100" value={p.threshold} onChange={e => setP({ ...p, threshold: e.target.value })} />}
      {needs('student') && user.role !== 'student' && <Select label="Student" value={p.studentId} onChange={e => setP({ ...p, studentId: e.target.value })}><option value="">Select…</option>{(studs.data || []).map(s => <option key={s._id} value={s._id}>{s.usn} · {s.user.name}</option>)}</Select>}</div>
      <div className="mt-4 flex flex-wrap gap-2"><Btn loading={busy === 'json'} onClick={() => run('json')}>Preview</Btn><Btn variant="ghost" loading={busy === 'xlsx'} onClick={() => run('xlsx')}><Download className="h-4 w-4" />Excel</Btn><Btn variant="ghost" loading={busy === 'pdf'} onClick={() => run('pdf')}><Download className="h-4 w-4" />PDF</Btn></div><div className="mt-3"><Notice>{err}</Notice></div></Card>
    {data && <Card className="mt-6" title={data.title}><DataTable pageSize={15} rows={data.data} empty="No rows for this report." searchText={r => Object.values(r).join(' ')} columns={data.columns.map(c => ({ key: c.key, header: c.header, sortable: true }))} /></Card>}</>;
}
