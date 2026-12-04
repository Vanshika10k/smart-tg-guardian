import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import api, { errMsg } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { ROLES, ROLE_LABEL } from '../utils/roles';
import { Async, Badge, Btn, Card, DataTable, Input, Modal, Notice, PageHeader, Select, fmtDateTime, useAsync } from '../components/ui';

const req = (v, m = 'Required') => (String(v ?? '').trim() ? null : m);
const useDepts = () => useAsync(() => api.get('/departments').then(r => r.data.data), []);

function UserForm({ user: u, depts, onClose, onDone }) {
  const edit = !!u; const [f, setF] = useState({ name: u?.name || '', email: u?.email || '', password: '', role: u?.role || 'subject_teacher', department: u?.department?._id || '', phone: u?.phone || '', active: u?.active ?? true });
  const [err, setErr] = useState({}); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false);
  const submit = async e => { e.preventDefault(); const v = {};
    if (req(f.name) || f.name.trim().length < 2) v.name = 'Name is required'; if (!edit && !/^\S+@\S+\.\S+$/.test(f.email)) v.email = 'Valid email required'; if ((!edit || f.password) && f.password.length < 8) v.password = 'At least 8 characters'; if (f.role !== 'admin' && !f.department) v.department = 'Select a department';
    setErr(v); if (Object.keys(v).length) return; setBusy(true);
    try { if (edit) await api.patch(`/users/${u._id}`, { name: f.name, phone: f.phone || '', active: f.active, ...(f.password ? { password: f.password } : {}) }); else await api.post('/users', { name: f.name, email: f.email, password: f.password, role: f.role, department: f.department || undefined, phone: f.phone || undefined }); onDone(); } catch (ex) { setMsg(errMsg(ex)); } finally { setBusy(false); } };
  return <Modal title={edit ? 'Edit user' : 'Create user'} onClose={onClose}><form onSubmit={submit} className="space-y-3" noValidate><Notice>{msg}</Notice><Input label="Full name" value={f.name} error={err.name} onChange={e => setF({ ...f, name: e.target.value })} />
    <Input label="Email" type="email" value={f.email} error={err.email} disabled={edit} onChange={e => setF({ ...f, email: e.target.value })} />
    {!edit && <Select label="Role" value={f.role} onChange={e => setF({ ...f, role: e.target.value })}>{ROLES.filter(r => r !== 'student').map(r => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</Select>}
    {!edit && f.role !== 'admin' && <Select label="Department" value={f.department} error={err.department} onChange={e => setF({ ...f, department: e.target.value })}><option value="">Select…</option>{depts.map(d => <option key={d._id} value={d._id}>{d.name}</option>)}</Select>}
    <Input label={edit ? 'Reset password (leave blank to keep)' : 'Initial password'} type="password" autoComplete="new-password" value={f.password} error={err.password} onChange={e => setF({ ...f, password: e.target.value })} /><Input label="Phone" value={f.phone} onChange={e => setF({ ...f, phone: e.target.value })} />
    {edit && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.active} onChange={e => setF({ ...f, active: e.target.checked })} />Account active</label>}
    <div className="flex justify-end gap-2"><Btn variant="ghost" type="button" onClick={onClose}>Cancel</Btn><Btn type="submit" loading={busy}>{edit ? 'Save' : 'Create'}</Btn></div></form></Modal>;
}
export function UsersPage() {
  const { user } = useAuth(); const [role, setRole] = useState(''); const [modal, setModal] = useState(null); const admin = user.role === 'admin';
  const depts = useDepts(); const st = useAsync(() => api.get('/users', { params: { role: role || undefined, limit: 200 } }).then(r => r.data.data), [role]);
  return <><PageHeader title={admin ? 'Users' : 'Teachers & staff'} subtitle={admin ? 'Create accounts, assign roles and manage access' : 'Staff in your department'} action={admin && <Btn onClick={() => setModal({})}><Plus className="h-4 w-4" />Create user</Btn>} />
    <Card><div className="mb-4 max-w-xs"><Select label="Role" value={role} onChange={e => setRole(e.target.value)}><option value="">All roles</option>{ROLES.map(r => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</Select></div>
      <Async state={st}>{rows => <DataTable rows={rows} searchText={r => `${r.name} ${r.email}`} onRowClick={admin ? setModal : undefined} columns={[{ key: 'name', header: 'Name', sortable: true }, { key: 'email', header: 'Email' }, { key: 'role', header: 'Role', render: r => <Badge tone="olive">{ROLE_LABEL[r.role]}</Badge> }, { key: 'dept', header: 'Department', render: r => r.department?.code || '–' }, { key: 'active', header: 'Status', render: r => (r.active ? <Badge tone="green">Active</Badge> : <Badge tone="red">Deactivated</Badge>) }]} />}</Async></Card>
    {modal && depts.data && <UserForm user={modal._id ? modal : null} depts={depts.data} onClose={() => setModal(null)} onDone={() => { setModal(null); st.reload(); }} />}</>;
}

export function DepartmentsPage() {
  const depts = useDepts(); const ays = useAsync(() => api.get('/departments/academic-years/all').then(r => r.data.data), []);
  const [f, setF] = useState({ name: '', code: '' }); const [ay, setAy] = useState({ label: '', current: false }); const [msg, setMsg] = useState(null);
  const add = async e => { e.preventDefault(); if (f.name.trim().length < 2 || f.code.trim().length < 2) return setMsg({ t: 'error', m: 'Name and code are required' }); try { await api.post('/departments', f); setF({ name: '', code: '' }); setMsg({ t: 'success', m: 'Department created' }); depts.reload(); } catch (ex) { setMsg({ t: 'error', m: errMsg(ex) }); } };
  const addAy = async e => { e.preventDefault(); try { await api.post('/departments/academic-years', ay); setAy({ label: '', current: false }); setMsg({ t: 'success', m: 'Academic year created' }); ays.reload(); } catch (ex) { setMsg({ t: 'error', m: errMsg(ex) }); } };
  const toggle = async d => { await api.patch(`/departments/${d._id}`, { active: !d.active }); depts.reload(); };
  return <><PageHeader title="Departments & academic years" /><div className="mb-4"><Notice type={msg?.t} onClose={() => setMsg(null)}>{msg?.m}</Notice></div>
    <div className="grid gap-6 lg:grid-cols-2"><Card title="Departments"><form onSubmit={add} className="mb-4 grid grid-cols-[1fr_6rem_auto] items-end gap-2"><Input label="Name" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /><Input label="Code" value={f.code} maxLength={8} onChange={e => setF({ ...f, code: e.target.value })} /><Btn type="submit">Add</Btn></form>
      <Async state={depts}>{rows => <DataTable rows={rows} columns={[{ key: 'code', header: 'Code' }, { key: 'name', header: 'Name' }, { key: 'active', header: 'Status', render: d => <button onClick={() => toggle(d)}><Badge tone={d.active ? 'green' : 'gray'}>{d.active ? 'Active' : 'Inactive'} (toggle)</Badge></button> }]} />}</Async></Card>
      <Card title="Academic years"><form onSubmit={addAy} className="mb-4 flex flex-wrap items-end gap-2"><Input label="Label" placeholder="2027-28" value={ay.label} onChange={e => setAy({ ...ay, label: e.target.value })} /><label className="flex items-center gap-1 pb-2 text-sm"><input type="checkbox" checked={ay.current} onChange={e => setAy({ ...ay, current: e.target.checked })} />Current</label><Btn type="submit">Add</Btn></form>
        <Async state={ays}>{rows => <DataTable rows={rows} columns={[{ key: 'label', header: 'Year' }, { key: 'current', header: '', render: r => (r.current ? <Badge tone="green">Current</Badge> : '') }]} />}</Async></Card></div></>;
}

function ClassForm({ cls, depts, onClose, onDone }) {
  const { user } = useAuth(); const ays = useAsync(() => api.get('/departments/academic-years/all').then(r => r.data.data), []);
  const [f, setF] = useState({ name: cls?.name || '', division: cls?.division || 'A', semester: cls?.semester || 1, department: cls?.department?._id || (user.role === 'dept_admin' ? user.department : ''), academicYear: cls?.academicYear?._id || '', inCharge: cls?.inCharge?._id || '' }); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false);
  const staff = useAsync(() => (f.department ? api.get('/users', { params: { role: 'class_incharge', department: f.department, limit: 200 } }).then(r => r.data.data) : Promise.resolve([])), [f.department]);
  const go = async e => { e.preventDefault(); if (f.name.trim().length < 2 || !f.department || (!cls && !f.academicYear)) return setMsg('Name, department and academic year are required'); setBusy(true);
    try { if (cls) await api.patch(`/classes/${cls._id}`, { name: f.name, division: f.division, semester: +f.semester, inCharge: f.inCharge || undefined }); else await api.post('/classes', { ...f, semester: +f.semester, inCharge: f.inCharge || undefined }); onDone(); } catch (ex) { setMsg(errMsg(ex)); } finally { setBusy(false); } };
  return <Modal title={cls ? 'Edit class' : 'Create class'} onClose={onClose}><form onSubmit={go} className="space-y-3"><Notice>{msg}</Notice><Input label="Class name" placeholder="CSE Sem 5" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /><div className="grid grid-cols-2 gap-3"><Input label="Division" value={f.division} onChange={e => setF({ ...f, division: e.target.value })} /><Input label="Semester" type="number" min="1" max="8" value={f.semester} onChange={e => setF({ ...f, semester: e.target.value })} /></div>
    {!cls && user.role === 'admin' && <Select label="Department" value={f.department} onChange={e => setF({ ...f, department: e.target.value, inCharge: '' })}><option value="">Select…</option>{depts.map(d => <option key={d._id} value={d._id}>{d.name}</option>)}</Select>}
    {!cls && <Select label="Academic year" value={f.academicYear} onChange={e => setF({ ...f, academicYear: e.target.value })}><option value="">Select…</option>{(ays.data || []).map(a => <option key={a._id} value={a._id}>{a.label}</option>)}</Select>}
    <Select label="Class In-charge" value={f.inCharge} onChange={e => setF({ ...f, inCharge: e.target.value })}><option value="">Unassigned</option>{(staff.data || []).map(t => <option key={t._id} value={t._id}>{t.name}</option>)}</Select>
    <div className="flex justify-end gap-2"><Btn variant="ghost" type="button" onClick={onClose}>Cancel</Btn><Btn type="submit" loading={busy}>Save</Btn></div></form></Modal>;
}
export function ClassesPage() {
  const depts = useDepts(); const st = useAsync(() => api.get('/classes').then(r => r.data.data), []); const [modal, setModal] = useState(null);
  return <><PageHeader title="Classes & divisions" action={<Btn onClick={() => setModal({})}><Plus className="h-4 w-4" />Create class</Btn>} /><Card><Async state={st}>{rows => <DataTable rows={rows} onRowClick={setModal} searchText={r => `${r.name} ${r.department.code}`} columns={[{ key: 'name', header: 'Class', render: r => `${r.name} ${r.division}` }, { key: 'dept', header: 'Department', render: r => r.department.code }, { key: 'semester', header: 'Sem' }, { key: 'ay', header: 'Year', render: r => r.academicYear?.label }, { key: 'inCharge', header: 'In-charge', render: r => r.inCharge?.name || <Badge tone="gold">Unassigned</Badge> }]} />}</Async></Card>
    {modal && depts.data && <ClassForm cls={modal._id ? modal : null} depts={depts.data} onClose={() => setModal(null)} onDone={() => { setModal(null); st.reload(); }} />}</>;
}

function SubjectForm({ sub, depts, onClose, onDone }) {
  const { user } = useAuth(); const [f, setF] = useState({ code: sub?.code || '', name: sub?.name || '', department: sub?.department?._id || (user.role === 'dept_admin' ? user.department : ''), semester: sub?.semester || 1, ca1: sub?.maxMarks?.ca1 ?? 20, ca2: sub?.maxMarks?.ca2 ?? 20, ta: sub?.maxMarks?.ta ?? 10, endSem: sub?.maxMarks?.endSem ?? 50 }); const [msg, setMsg] = useState('');
  const go = async e => { e.preventDefault(); if (f.name.trim().length < 2 || (!sub && (f.code.trim().length < 2 || !f.department))) return setMsg('Code, name and department are required'); const maxMarks = { ca1: +f.ca1, ca2: +f.ca2, ta: +f.ta, endSem: +f.endSem }; if (Object.values(maxMarks).some(n => !(n >= 0))) return setMsg('Maximum marks must be zero or more');
    try { if (sub) await api.patch(`/subjects/${sub._id}`, { name: f.name, semester: +f.semester, maxMarks }); else await api.post('/subjects', { code: f.code, name: f.name, department: f.department, semester: +f.semester, maxMarks }); onDone(); } catch (ex) { setMsg(errMsg(ex)); } };
  return <Modal title={sub ? 'Edit subject' : 'Create subject'} onClose={onClose}><form onSubmit={go} className="space-y-3"><Notice>{msg}</Notice><div className="grid grid-cols-2 gap-3"><Input label="Code" value={f.code} disabled={!!sub} onChange={e => setF({ ...f, code: e.target.value })} /><Input label="Semester" type="number" min="1" max="8" value={f.semester} onChange={e => setF({ ...f, semester: e.target.value })} /></div><Input label="Name" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} />
    {!sub && user.role === 'admin' && <Select label="Department" value={f.department} onChange={e => setF({ ...f, department: e.target.value })}><option value="">Select…</option>{depts.map(d => <option key={d._id} value={d._id}>{d.name}</option>)}</Select>}
    <p className="text-sm font-medium text-brown">Maximum marks (assessment rules)</p><div className="grid grid-cols-4 gap-2">{[['ca1', 'CA1'], ['ca2', 'CA2'], ['ta', 'TA'], ['endSem', 'End Sem']].map(([k, l]) => <Input key={k} label={l} type="number" min="0" value={f[k]} onChange={e => setF({ ...f, [k]: e.target.value })} />)}</div>
    <div className="flex justify-end gap-2"><Btn variant="ghost" type="button" onClick={onClose}>Cancel</Btn><Btn type="submit">Save</Btn></div></form></Modal>;
}
export function SubjectsPage() {
  const depts = useDepts(); const st = useAsync(() => api.get('/subjects').then(r => r.data.data), []); const [modal, setModal] = useState(null);
  return <><PageHeader title="Subjects" action={<Btn onClick={() => setModal({})}><Plus className="h-4 w-4" />Create subject</Btn>} /><Card><Async state={st}>{rows => <DataTable rows={rows} onRowClick={setModal} searchText={r => `${r.code} ${r.name}`} columns={[{ key: 'code', header: 'Code', sortable: true }, { key: 'name', header: 'Name' }, { key: 'dept', header: 'Dept', render: r => r.department?.code }, { key: 'semester', header: 'Sem' }, { key: 'max', header: 'Max marks (CA1/CA2/TA/ESE)', render: r => `${r.maxMarks.ca1}/${r.maxMarks.ca2}/${r.maxMarks.ta}/${r.maxMarks.endSem}` }]} />}</Async></Card>
    {modal && depts.data && <SubjectForm sub={modal._id ? modal : null} depts={depts.data} onClose={() => setModal(null)} onDone={() => { setModal(null); st.reload(); }} />}</>;
}

export function AssignmentsPage() {
  const st = useAsync(() => api.get('/assignments').then(r => r.data.data), []); const classes = useAsync(() => api.get('/classes').then(r => r.data.data), []); const subs = useAsync(() => api.get('/subjects').then(r => r.data.data), []);
  const teachers = useAsync(() => api.get('/users', { params: { role: 'subject_teacher', limit: 200 } }).then(r => r.data.data), []);
  const [f, setF] = useState({ class: '', subject: '', teacher: '' }); const [msg, setMsg] = useState(null); const [busy, setBusy] = useState(false);
  const cls = classes.data?.find(c => c._id === f.class);
  const subOpts = (subs.data || []).filter(s => cls && String(s.department._id) === String(cls.department._id) && (!s.semester || s.semester === cls.semester));
  const tOpts = (teachers.data || []).filter(t => t.active && cls && String(t.department?._id) === String(cls.department._id));
  const go = async e => { e.preventDefault(); if (!f.class || !f.subject || !f.teacher) return setMsg({ t: 'error', m: 'Select class, subject and teacher' }); setBusy(true); try { await api.post('/assignments', f); setMsg({ t: 'success', m: 'Teacher assigned.' }); setF({ ...f, subject: '', teacher: '' }); st.reload(); } catch (ex) { setMsg({ t: 'error', m: errMsg(ex) }); } finally { setBusy(false); } };
  const del = async id => { if (window.confirm('Remove this assignment?')) { await api.delete(`/assignments/${id}`); st.reload(); } };
  return <><PageHeader title="Subject teacher assignments" subtitle="Assigning a teacher gives them access to that subject in that class only" />
    <Card title="Assign a teacher" className="mb-6"><form onSubmit={go} className="grid items-end gap-3 md:grid-cols-4"><Select label="Class" value={f.class} onChange={e => setF({ class: e.target.value, subject: '', teacher: '' })}><option value="">Select…</option>{(classes.data || []).map(c => <option key={c._id} value={c._id}>{c.department.code} · {c.name} {c.division}</option>)}</Select>
      <Select label="Subject" value={f.subject} onChange={e => setF({ ...f, subject: e.target.value })} disabled={!f.class}><option value="">Select…</option>{subOpts.map(s => <option key={s._id} value={s._id}>{s.code} · {s.name}</option>)}</Select>
      <Select label="Teacher" value={f.teacher} onChange={e => setF({ ...f, teacher: e.target.value })} disabled={!f.class}><option value="">Select…</option>{tOpts.map(t => <option key={t._id} value={t._id}>{t.name}</option>)}</Select><Btn type="submit" loading={busy}>Assign</Btn>
      <div className="md:col-span-4"><Notice type={msg?.t} onClose={() => setMsg(null)}>{msg?.m}</Notice></div></form></Card>
    <Card><Async state={st}>{rows => <DataTable rows={rows} searchText={r => `${r.teacher.name} ${r.subject.code} ${r.class.name}`} columns={[{ key: 't', header: 'Teacher', render: r => r.teacher.name }, { key: 's', header: 'Subject', render: r => `${r.subject.code} · ${r.subject.name}` }, { key: 'c', header: 'Class', render: r => `${r.class.name} ${r.class.division}` }, { key: 'x', header: '', render: r => <button aria-label="Remove assignment" onClick={() => del(r._id)}><Trash2 className="h-4 w-4 text-red-700" /></button> }]} />}</Async></Card></>;
}

export function AuditPage() {
  const [page, setPage] = useState(1); const st = useAsync(() => api.get('/audit', { params: { page } }).then(r => r.data), [page]);
  return <><PageHeader title="Audit log" subtitle="Important administrative actions" /><Card><Async state={st}>{d => <><DataTable pageSize={30} rows={d.data} columns={[{ key: 'at', header: 'When', render: r => fmtDateTime(r.createdAt) }, { key: 'actor', header: 'Who', render: r => r.actor?.name || 'System' }, { key: 'action', header: 'Action' }, { key: 'entity', header: 'Entity' }]} />
    <div className="mt-3 flex items-center justify-end gap-2 text-sm"><Btn variant="ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Btn><span>Page {page}</span><Btn variant="ghost" disabled={page * 30 >= d.total} onClick={() => setPage(page + 1)}>Next</Btn></div></>}</Async></Card></>;
}
