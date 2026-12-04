import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Download, Plus, Sparkles } from 'lucide-react';
import api, { download, errMsg } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { Async, Badge, Btn, Card, DataTable, Empty, Input, Modal, Notice, PageHeader, Select, fmtDate, fmtDateTime, pctTone, statusTone, useAsync } from '../components/ui';

function AddStudent({ classes, onClose, onDone }) {
  const [f, setF] = useState({ name: '', email: '', usn: '', classId: '', tgId: '', contactNo: '' }); const [err, setErr] = useState({}); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false);
  const cls = classes.find(c => c._id === f.classId);
  const tgs = useAsync(() => (cls ? api.get('/users', { params: { role: 'tg', department: cls.department._id, limit: 200 } }).then(r => r.data.data) : Promise.resolve([])), [f.classId]);
  const submit = async e => {
    e.preventDefault(); const v = {};
    if (f.name.trim().length < 2) v.name = 'Name is required'; if (!/^\S+@\S+\.\S+$/.test(f.email)) v.email = 'Valid email required'; if (f.usn.trim().length < 3) v.usn = 'USN is required'; if (!f.classId) v.classId = 'Select a class';
    setErr(v); if (Object.keys(v).length) return; setBusy(true);
    try { await api.post('/students', { ...f, tgId: f.tgId || undefined, contactNo: f.contactNo || undefined }); onDone(); } catch (ex) { setMsg(errMsg(ex)); } finally { setBusy(false); }
  };
  return <Modal title="Register student" onClose={onClose}><form onSubmit={submit} className="space-y-3" noValidate><Notice>{msg}</Notice>
    <Input label="Full name" value={f.name} error={err.name} onChange={e => setF({ ...f, name: e.target.value })} /><Input label="Email" type="email" value={f.email} error={err.email} onChange={e => setF({ ...f, email: e.target.value })} />
    <Input label="USN" value={f.usn} error={err.usn} onChange={e => setF({ ...f, usn: e.target.value })} hint="The USN (uppercase) is the initial password." /><Input label="Contact number" value={f.contactNo} onChange={e => setF({ ...f, contactNo: e.target.value })} />
    <Select label="Class" value={f.classId} error={err.classId} onChange={e => setF({ ...f, classId: e.target.value, tgId: '' })}><option value="">Select…</option>{classes.map(c => <option key={c._id} value={c._id}>{c.department.code} · {c.name} {c.division}</option>)}</Select>
    <Select label="Teacher Guardian" value={f.tgId} onChange={e => setF({ ...f, tgId: e.target.value })} disabled={!f.classId}><option value="">Unassigned</option>{(tgs.data || []).map(t => <option key={t._id} value={t._id}>{t.name}</option>)}</Select>
    <div className="flex justify-end gap-2"><Btn variant="ghost" type="button" onClick={onClose}>Cancel</Btn><Btn loading={busy} type="submit">Register</Btn></div></form></Modal>;
}

export function StudentsPage() {
  const { user } = useAuth(); const nav = useNavigate();
  const [classId, setClassId] = useState(''); const [add, setAdd] = useState(false); const [err, setErr] = useState('');
  const classes = useAsync(() => api.get('/classes').then(r => r.data.data), []);
  const st = useAsync(() => api.get('/students', { params: { risk: 1, limit: 200, classId: classId || undefined } }).then(r => r.data.data), [classId]);
  const canManage = ['admin', 'dept_admin'].includes(user.role);
  return <><PageHeader title={user.role === 'tg' ? 'My students' : 'Students'} subtitle={user.role === 'tg' ? 'Only students assigned to you are listed.' : 'Search, filter and open a student profile'}
    action={<div className="flex gap-2"><Btn variant="ghost" onClick={() => download('/import-export/export/students', { format: 'xlsx', classId: classId || undefined }, 'students.xlsx').catch(e => setErr(errMsg(e)))}><Download className="h-4 w-4" />Export</Btn>{canManage && <Btn onClick={() => setAdd(true)}><Plus className="h-4 w-4" />Add student</Btn>}</div>} />
    <Notice onClose={() => setErr('')}>{err}</Notice>
    <Card><div className="mb-4 max-w-xs"><Select label="Filter by class" value={classId} onChange={e => setClassId(e.target.value)}><option value="">All my classes</option>{(classes.data || []).map(c => <option key={c._id} value={c._id}>{c.name} {c.division}</option>)}</Select></div>
      <Async state={st}>{rows => <DataTable rows={rows} onRowClick={r => nav(`/students/${r._id}`)} searchText={r => `${r.usn} ${r.user.name} ${r.user.email}`}
        columns={[{ key: 'usn', header: 'USN', sortable: true }, { key: 'name', header: 'Name', sortable: true, sortValue: r => r.user.name, render: r => <span className="font-medium">{r.user.name}</span> }, { key: 'class', header: 'Class', render: r => `${r.class.name} ${r.class.division}` }, { key: 'tg', header: 'Teacher Guardian', render: r => r.tg?.name || <Badge tone="gold">Unassigned</Badge> },
          { key: 'att', header: 'Attendance', sortable: true, sortValue: r => r.risk?.attendance ?? -1, render: r => <Badge tone={pctTone(r.risk?.attendance)}>{r.risk?.attendance ?? 'n/a'}{r.risk?.attendance != null && '%'}</Badge> }, { key: 'avg', header: 'Avg marks', render: r => (r.risk?.avgMarks == null ? '–' : r.risk.avgMarks + '%') }, { key: 'risk', header: 'Status', render: r => (r.risk?.atRisk ? <Badge tone="red">At risk</Badge> : <Badge tone="green">On track</Badge>) }]} />}</Async></Card>
    {add && classes.data && <AddStudent classes={classes.data} onClose={() => setAdd(false)} onDone={() => { setAdd(false); st.reload(); }} />}</>;
}

const MiniChart = ({ data, k, color }) => !data.length ? <Empty>No records yet.</Empty> : <div className="h-56"><ResponsiveContainer width="100%" height="100%"><BarChart data={data} margin={{ left: -15 }}><CartesianGrid strokeDasharray="3 3" stroke="#59433322" /><XAxis dataKey="code" tick={{ fontSize: 11 }} /><YAxis domain={[0, 100]} tick={{ fontSize: 11 }} /><Tooltip formatter={v => v + '%'} /><Bar dataKey={k} fill={color} radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer></div>;

function AiPanel({ studentId, role }) {
  const [out, setOut] = useState(null); const [err, setErr] = useState(''); const [busy, setBusy] = useState('');
  const run = async kind => { setBusy(kind); setErr(''); setOut(null); try { setOut((await api.post(`/ai/student/${kind}`, { studentId })).data); } catch (e) { setErr(errMsg(e)); } finally { setBusy(''); } };
  const kinds = [['summary', 'Performance summary'], ['risk', 'Explain risk flags'], ['improvement', 'Improvement tips'], ...(role === 'tg' ? [['agenda', 'Mentoring agenda']] : [])].filter(([k]) => k !== 'risk' || role !== 'student');
  return <Card title="AI assistant" action={<Badge tone="navy">Optional</Badge>}>
    <div className="flex flex-wrap gap-2">{kinds.map(([k, l]) => <Btn key={k} variant="ghost" loading={busy === k} onClick={() => run(k)}><Sparkles className="h-4 w-4" />{l}</Btn>)}</div>
    <div className="mt-4"><Notice type="warn">{err}</Notice>
      {out && <div className="rounded-xl border border-gold/40 bg-gold/10 p-4 text-sm"><div className="mb-2 flex items-center gap-2"><Badge tone="gold">AI-generated</Badge><span className="text-xs text-brown/60">{out.disclaimer}</span></div><p className="whitespace-pre-wrap">{out.text}</p></div>}</div></Card>;
}

export function StudentDetail({ me }) {
  const { user } = useAuth(); const params = useParams();
  const [reassign, setReassign] = useState(false);
  const st = useAsync(async () => {
    const id = me ? (await api.get('/students/me')).data.data._id : params.id;
    const [s, a, m, ms, pf] = await Promise.all([api.get(`/students/${id}`), api.get(`/attendance/summary/${id}`), api.get(`/marks/student/${id}`), api.get('/mentoring', { params: { studentId: id } }), api.get('/portfolio', { params: { studentId: id } })]);
    return { id, s: s.data.data, att: a.data, marks: m.data.data, sessions: ms.data.data, portfolio: pf.data.data };
  }, [params.id, me]);
  return <Async state={st}>{({ id, s, att, marks, sessions, portfolio }) => <>
    <PageHeader title={s.user.name} subtitle={`${s.usn} · ${s.department.name} · ${s.class.name} ${s.class.division}`} action={['admin', 'dept_admin'].includes(user.role) && <Btn variant="ghost" onClick={() => setReassign(true)}>Reassign TG</Btn>} />
    <div className="grid gap-6 lg:grid-cols-3">
      <Card title="Profile"><dl className="space-y-2 text-sm">{[['Email', s.user.email], ['Contact', s.contactNo || s.user.phone], ['Teacher Guardian', s.tg ? `${s.tg.name} (${s.tg.email})` : 'Not assigned'], ['Class In-charge', s.class.inCharge ? `${s.class.inCharge.name} (${s.class.inCharge.email})` : 'Not assigned'], ['Semester', s.class.semester]].map(([k, v]) => <div key={k}><dt className="text-xs text-brown/60">{k}</dt><dd className="font-medium">{v || '–'}</dd></div>)}</dl></Card>
      <Card title="Academic status" className="lg:col-span-2"><div className="mb-3 flex flex-wrap gap-3"><Badge tone={pctTone(att.overall)}>Attendance {att.overall ?? 'n/a'}{att.overall != null && '%'}</Badge><Badge tone="olive">Average marks {s.risk.avgMarks ?? 'n/a'}{s.risk.avgMarks != null && '%'}</Badge>{s.risk.atRisk ? <Badge tone="red">At risk</Badge> : <Badge tone="green">On track</Badge>}</div>
        {s.risk.flags.length ? <ul className="space-y-1 text-sm">{s.risk.flags.map(f => <li key={f.message} className="rounded-lg bg-red-50 px-3 py-2 text-red-800">⚠ {f.message}</li>)}</ul> : <p className="text-sm text-brown/70">No risk indicators from the recorded attendance and marks.</p>}
        <p className="mt-3 text-xs text-brown/50">Indicators are rule-based (configurable thresholds) and describe academic records only.</p></Card></div>
    <div className="mt-6 grid gap-6 lg:grid-cols-2"><Card title="Subject-wise attendance"><MiniChart data={att.data} k="percentage" color="#737B43" /><DataTable pageSize={6} rows={att.data} columns={[{ key: 'code', header: 'Subject' }, { key: 'present', header: 'Present', render: r => `${r.present}/${r.total}` }, { key: 'percentage', header: '%', render: r => <Badge tone={pctTone(r.percentage)}>{r.percentage}%</Badge> }]} /></Card>
      <Card title="Marks"><MiniChart data={marks} k="percent" color="#D69A52" /><DataTable pageSize={6} rows={marks} columns={[{ key: 'code', header: 'Subject' }, { key: 'ca1', header: 'CA1' }, { key: 'ca2', header: 'CA2' }, { key: 'ta', header: 'TA' }, { key: 'endSem', header: 'End Sem' }, { key: 'total', header: 'Total', render: r => `${r.total}/${r.max}` }, { key: 'percent', header: '%' }]} /></Card></div>
    <div className="mt-6 grid gap-6 lg:grid-cols-2"><Card title="Mentoring history">{!sessions.length ? <Empty>No mentoring sessions yet.</Empty> : <ul className="divide-y divide-brown/10 text-sm">{sessions.map(x => <li key={x._id} className="py-2"><div className="flex items-center justify-between"><b>{fmtDateTime(x.scheduledAt)}</b><Badge tone={statusTone(x.status)}>{x.status}</Badge></div><p className="text-xs text-brown/70">{x.agenda}</p>{x.remarks && <p className="mt-1">{x.remarks}</p>}{x.concerns && <p className="mt-1 text-xs text-brown/70">Concerns: {x.concerns}</p>}{x.followUps?.map((f, i) => <p key={i} className="text-xs">{f.done ? '✓' : '○'} {f.action}</p>)}</li>)}</ul>}</Card>
      <Card title="Portfolio">{!portfolio.length ? <Empty>Nothing added yet.</Empty> : <ul className="space-y-2 text-sm">{portfolio.map(p => <li key={p._id}><Badge tone="olive">{p.type}</Badge> <b>{p.title}</b> <span className="text-xs text-brown/60">{fmtDate(p.date)}</span><p className="text-xs text-brown/70">{p.description}</p></li>)}</ul>}</Card></div>
    {user.role !== 'subject_teacher' && <div className="mt-6"><AiPanel studentId={id} role={user.role} /></div>}
    {reassign && <ReassignTg student={s} onClose={() => setReassign(false)} onDone={() => { setReassign(false); st.reload(); }} />}</>}</Async>;
}

function ReassignTg({ student, onClose, onDone }) {
  const tgs = useAsync(() => api.get('/users', { params: { role: 'tg', department: student.department._id, limit: 200 } }).then(r => r.data.data), []);
  const [tg, setTg] = useState(student.tg?._id || ''); const [msg, setMsg] = useState('');
  const save = async () => { try { await api.patch(`/students/${student._id}`, { tgId: tg || null }); onDone(); } catch (e) { setMsg(errMsg(e)); } };
  return <Modal title="Assign Teacher Guardian" onClose={onClose}><Notice>{msg}</Notice><Async state={tgs}>{list => <div className="space-y-3"><Select label="Teacher Guardian" value={tg} onChange={e => setTg(e.target.value)}><option value="">Unassigned</option>{list.map(t => <option key={t._id} value={t._id}>{t.name}</option>)}</Select><div className="flex justify-end gap-2"><Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn onClick={save}>Save</Btn></div></div>}</Async></Modal>;
}
