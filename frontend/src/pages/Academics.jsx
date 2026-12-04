import { useEffect, useState } from 'react';
import { Download, Upload } from 'lucide-react';
import api, { download, errMsg } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { Async, Badge, Btn, Card, DataTable, Input, Notice, PageHeader, Select, pctTone, toISODate, useAsync } from '../components/ui';

export const useAssignments = () => useAsync(() => api.get('/assignments').then(r => r.data.data), []);
const asgLabel = a => `${a.subject.code} · ${a.class.name} ${a.class.division}`;

function AssignmentPicker({ value, onChange }) {
  const st = useAsync(() => api.get('/assignments').then(r => r.data.data), []);
  useEffect(() => { if (!value && st.data?.length) onChange(st.data[0]); }, [st.data]); // eslint-disable-line
  return <Async state={st}>{list => !list.length ? <Notice type="warn">You have no assigned subjects/classes yet. Ask your Department Admin.</Notice> :
    <Select label="Subject & class" value={value?._id || ''} onChange={e => onChange(list.find(a => a._id === e.target.value))}>{list.map(a => <option key={a._id} value={a._id}>{asgLabel(a)}</option>)}</Select>}</Async>;
}

function TeacherAttendance() {
  const [a, setA] = useState(null); const [date, setDate] = useState(toISODate(new Date())); const [session, setSession] = useState(1);
  const [rows, setRows] = useState([]); const [msg, setMsg] = useState(null); const [busy, setBusy] = useState(false); const [marked, setMarked] = useState(false);
  const load = async () => { if (!a) return; setMsg(null); try { const r = await api.get('/attendance/roster', { params: { classId: a.class._id, subjectId: a.subject._id, date, session } }); setRows(r.data.data.map(x => ({ ...x, status: x.status || 'present' }))); setMarked(r.data.alreadyMarked); } catch (e) { setRows([]); setMsg({ t: 'error', m: errMsg(e) }); } };
  useEffect(() => { load(); }, [a, date, session]); // eslint-disable-line
  const save = async () => { setBusy(true); setMsg(null); try { const r = await api.post('/attendance', { classId: a.class._id, subjectId: a.subject._id, date, session: +session, records: rows.map(x => ({ studentId: x.studentId, status: x.status })) }); setMsg({ t: 'success', m: `Saved: ${r.data.created} new, ${r.data.edited} edited, ${r.data.unchanged} unchanged.` }); setMarked(true); } catch (e) { setMsg({ t: 'error', m: errMsg(e) }); } finally { setBusy(false); } };
  const setAll = s => setRows(rows.map(r => ({ ...r, status: s })));
  const counts = rows.reduce((m, r) => ((m[r.status] = (m[r.status] || 0) + 1), m), {});
  return <Card><div className="grid gap-3 md:grid-cols-3"><AssignmentPicker value={a} onChange={setA} /><Input label="Date" type="date" max={toISODate(new Date())} value={date} onChange={e => setDate(e.target.value)} /><Input label="Session / period" type="number" min="1" value={session} onChange={e => setSession(e.target.value)} /></div>
    <div className="mt-4 space-y-3"><Notice type={msg?.t}>{msg?.m}</Notice>{marked && <Notice type="warn">Attendance for this session is already saved. Changes will be recorded in the edit history.</Notice>}
      {rows.length > 0 && <><div className="flex flex-wrap items-center gap-2"><Btn variant="ghost" onClick={() => setAll('present')}>All present</Btn><Btn variant="ghost" onClick={() => setAll('absent')}>All absent</Btn><span className="text-sm text-brown/70">Present {counts.present || 0} · Absent {counts.absent || 0} · Late {counts.late || 0}</span></div>
        <DataTable pageSize={50} rows={rows} columns={[{ key: 'usn', header: 'USN' }, { key: 'name', header: 'Name' }, { key: 'status', header: 'Status', render: r => <div className="flex gap-1" role="radiogroup" aria-label={`Status for ${r.name}`}>{['present', 'absent', 'late'].map(s => <button key={s} type="button" role="radio" aria-checked={r.status === s} onClick={() => setRows(rows.map(x => (x.studentId === r.studentId ? { ...x, status: s } : x)))} className={`rounded-lg px-3 py-1 text-xs font-semibold capitalize ${r.status === s ? (s === 'present' ? 'bg-emerald-600 text-white' : s === 'absent' ? 'bg-red-600 text-white' : 'bg-gold text-navy') : 'bg-cream text-brown'}`}>{s}</button>)}</div> }]} />
        <Btn loading={busy} onClick={save}>Save attendance</Btn></>}</div></Card>;
}

function StudentAttendance() {
  const st = useAsync(async () => { const id = (await api.get('/students/me')).data.data._id; return (await api.get(`/attendance/summary/${id}`)).data; }, []);
  return <Async state={st}>{d => <Card title={`Overall attendance: ${d.overall ?? 'n/a'}${d.overall != null ? '%' : ''}`}><DataTable rows={d.data} empty="No attendance recorded yet." columns={[{ key: 'code', header: 'Code' }, { key: 'subject', header: 'Subject' }, { key: 'present', header: 'Attended', render: r => `${r.present} / ${r.total}` }, { key: 'percentage', header: 'Percentage', render: r => <Badge tone={pctTone(r.percentage)}>{r.percentage}%</Badge> }]} /></Card>}</Async>;
}

function ClassAttendance() {
  const classes = useAsync(() => api.get('/classes').then(r => r.data.data), []); const [cid, setCid] = useState('');
  useEffect(() => { if (!cid && classes.data?.length) setCid(classes.data[0]._id); }, [classes.data]); // eslint-disable-line
  const st = useAsync(() => (cid ? api.get(`/attendance/class/${cid}`).then(r => r.data.data) : Promise.resolve([])), [cid]);
  return <Card><div className="mb-4 max-w-xs"><Select label="Class" value={cid} onChange={e => setCid(e.target.value)}>{(classes.data || []).map(c => <option key={c._id} value={c._id}>{c.department.code} · {c.name} {c.division}</option>)}</Select></div>
    <Async state={st}>{rows => <DataTable rows={rows} searchText={r => `${r.usn} ${r.name}`} columns={[{ key: 'usn', header: 'USN', sortable: true }, { key: 'name', header: 'Name' }, { key: 'attendance', header: 'Attendance', sortable: true, sortValue: r => r.attendance ?? -1, render: r => <Badge tone={pctTone(r.attendance)}>{r.attendance ?? 'n/a'}{r.attendance != null && '%'}</Badge> }, { key: 'low', header: 'Status', render: r => (r.low ? <Badge tone="red">Low attendance</Badge> : '–') }]} />}</Async></Card>;
}

export function AttendancePage() {
  const { user } = useAuth();
  return <><PageHeader title="Attendance" subtitle={user.role === 'subject_teacher' ? 'Mark or edit attendance for your assigned classes' : undefined} />
    {user.role === 'subject_teacher' ? <TeacherAttendance /> : user.role === 'student' ? <StudentAttendance /> : <ClassAttendance />}</>;
}

// ---------------- Marks ----------------
function MarksGrid({ classId, subjectId, editable }) {
  const st = useAsync(() => api.get('/marks/class', { params: { classId, subjectId } }).then(r => r.data), [classId, subjectId]);
  const [rows, setRows] = useState([]); const [msg, setMsg] = useState(null); const [busy, setBusy] = useState(false);
  useEffect(() => { if (st.data) setRows(st.data.data); }, [st.data]);
  if (st.loading) return <Async state={st}>{() => null}</Async>; if (st.error) return <Notice>{st.error}</Notice>;
  const max = st.data.maxMarks; const K = ['ca1', 'ca2', 'ta', 'endSem']; const L = { ca1: 'CA1', ca2: 'CA2', ta: 'TA', endSem: 'End Sem' };
  const set = (id, k, v) => setRows(rows.map(r => (r.studentId === id ? { ...r, [k]: v === '' ? null : Number(v) } : r)));
  const calc = r => { let t = 0, m = 0; K.forEach(k => { if (r[k] != null) { t += r[k]; m += max[k]; } }); return [t, m, m ? ((100 * t) / m).toFixed(1) : '–']; };
  const invalid = r => K.some(k => r[k] != null && (r[k] < 0 || r[k] > max[k] || Number.isNaN(r[k])));
  const save = async () => { if (rows.some(invalid)) return setMsg({ t: 'error', m: 'Fix marks outside the allowed range first.' }); setBusy(true); setMsg(null);
    try { const r = await api.post('/marks', { classId, subjectId, records: rows.map(r => ({ studentId: r.studentId, ca1: r.ca1, ca2: r.ca2, ta: r.ta, endSem: r.endSem })) }); setMsg({ t: 'success', m: `Saved marks for ${r.data.saved} students.` }); st.reload(); } catch (e) { setMsg({ t: 'error', m: errMsg(e) }); } finally { setBusy(false); } };
  return <div className="space-y-3"><Notice type={msg?.t}>{msg?.m}</Notice><p className="text-sm text-brown/70">Maximum marks: {K.map(k => `${L[k]} ${max[k]}`).join(' · ')}</p>
    <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b border-brown/10"><th className="px-2 py-2">USN</th><th className="px-2">Name</th>{K.map(k => <th key={k} className="px-2">{L[k]} /{max[k]}</th>)}<th className="px-2">Total</th><th className="px-2">%</th></tr></thead>
      <tbody>{rows.map(r => { const [t, m, p] = calc(r); return <tr key={r.studentId} className="border-b border-brown/5"><td className="px-2 py-2">{r.usn}</td><td className="px-2">{r.name}</td>
        {K.map(k => <td key={k} className="px-2">{editable ? <input aria-label={`${L[k]} for ${r.name}`} type="number" min="0" max={max[k]} step="0.5" value={r[k] ?? ''} onChange={e => set(r.studentId, k, e.target.value)} className={`inp !w-20 !py-1 ${r[k] != null && (r[k] > max[k] || r[k] < 0) ? '!border-red-500' : ''}`} /> : r[k] ?? '–'}</td>)}<td className="px-2">{m ? `${t}/${m}` : '–'}</td><td className="px-2">{p}</td></tr>; })}</tbody></table></div>
    {editable && <Btn loading={busy} onClick={save}>Save marks</Btn>}</div>;
}

function StaffMarksViewer() {
  const classes = useAsync(() => api.get('/classes').then(r => r.data.data), []); const [cid, setCid] = useState(''); const [sid, setSid] = useState('');
  const subs = useAsync(() => api.get('/subjects').then(r => r.data.data), []);
  useEffect(() => { if (!cid && classes.data?.length) setCid(classes.data[0]._id); }, [classes.data]); // eslint-disable-line
  const cls = classes.data?.find(c => c._id === cid);
  const options = (subs.data || []).filter(s => !cls || String(s.department._id || s.department) === String(cls.department._id) && (!s.semester || s.semester === cls.semester));
  useEffect(() => { if (options.length && !options.find(o => o._id === sid)) setSid(options[0]._id); else if (!options.length) setSid(''); }, [cid, subs.data]); // eslint-disable-line
  return <Card><div className="mb-4 grid gap-3 md:grid-cols-2"><Select label="Class" value={cid} onChange={e => setCid(e.target.value)}>{(classes.data || []).map(c => <option key={c._id} value={c._id}>{c.department.code} · {c.name} {c.division}</option>)}</Select>
    <Select label="Subject" value={sid} onChange={e => setSid(e.target.value)}>{options.map(s => <option key={s._id} value={s._id}>{s.code} · {s.name}</option>)}</Select></div>{cid && sid ? <MarksGrid classId={cid} subjectId={sid} editable={false} key={cid + sid} /> : <Notice type="warn">No subjects found for this class.</Notice>}</Card>;
}

function StudentMarks() {
  const st = useAsync(async () => { const id = (await api.get('/students/me')).data.data._id; return (await api.get(`/marks/student/${id}`)).data.data; }, []);
  return <Async state={st}>{rows => <Card title="Assessment breakdown"><DataTable rows={rows} empty="No marks published yet." columns={[{ key: 'code', header: 'Code' }, { key: 'subject', header: 'Subject' }, ...['ca1', 'ca2', 'ta', 'endSem'].map((k, i) => ({ key: k, header: ['CA1', 'CA2', 'TA', 'End Sem'][i], render: r => (r[k] == null ? '–' : `${r[k]}/${r.maxMarks[k]}`) })), { key: 'total', header: 'Total', render: r => `${r.total}/${r.max}` }, { key: 'percent', header: '%', render: r => <Badge tone={r.percent < 40 ? 'red' : 'green'}>{r.percent}%</Badge> }]} /></Card>}</Async>;
}

export function MarksPage() {
  const { user } = useAuth(); const [a, setA] = useState(null);
  return <><PageHeader title="Marks" subtitle={user.role === 'subject_teacher' ? 'CA1, CA2, TA and End Semester for your assigned subjects' : undefined} />
    {user.role === 'student' ? <StudentMarks /> : user.role === 'subject_teacher' ? <Card><div className="mb-4 max-w-md"><AssignmentPicker value={a} onChange={setA} /></div>{a && <MarksGrid key={a._id} classId={a.class._id} subjectId={a.subject._id} editable />}</Card> : <StaffMarksViewer />}</>;
}

// ---------------- Excel import (teacher) ----------------
function ImportResult({ r }) {
  if (!r) return null;
  return <div className="mt-4 space-y-3"><Notice type={r.errors?.length && !r.summary.saved && !r.summary.created ? 'error' : 'success'}>Rows read: {r.summary.totalRows}. {Object.entries(r.summary).filter(([k]) => k !== 'totalRows' && k !== 'note').map(([k, v]) => `${k}: ${v}`).join(' · ')}. {r.summary.note}</Notice>
    {r.errors?.length > 0 && <Card title={`Rows with problems (${r.errors.length})`}><DataTable pageSize={10} rows={r.errors} columns={[{ key: 'row', header: 'Excel row' }, { key: 'message', header: 'Problem' }]} /></Card>}
    {r.warnings?.length > 0 && <Card title={`Warnings (${r.warnings.length})`}><DataTable pageSize={10} rows={r.warnings} columns={[{ key: 'row', header: 'Excel row' }, { key: 'message', header: 'Note' }]} /></Card>}</div>;
}
async function upload(url, file, fields) { const fd = new FormData(); Object.entries(fields).forEach(([k, v]) => fd.append(k, v)); fd.append('file', file); try { return (await api.post(url, fd)).data; } catch (e) { if (e.response?.data?.errors && e.response.data.summary) return e.response.data; throw e; } }

export function TeacherImport() {
  const [a, setA] = useState(null); const [type, setType] = useState('attendance'); const [file, setFile] = useState(null); const [date, setDate] = useState(toISODate(new Date())); const [session, setSession] = useState(1); const [over, setOver] = useState(false);
  const [res, setRes] = useState(null); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const go = async () => { if (!file) return setErr('Choose a .xlsx file first'); setBusy(true); setErr(''); setRes(null);
    try { setRes(await upload(`/import-export/${type}`, file, type === 'attendance' ? { classId: a.class._id, subjectId: a.subject._id, date, session } : { classId: a.class._id, subjectId: a.subject._id, overwrite: over })); } catch (e) { setErr(errMsg(e)); } finally { setBusy(false); } };
  return <><PageHeader title="Excel import" subtitle="Upload attendance or marks using the downloadable templates" />
    <Card><div className="grid gap-3 md:grid-cols-2"><AssignmentPicker value={a} onChange={setA} /><Select label="What are you importing?" value={type} onChange={e => { setType(e.target.value); setRes(null); }}><option value="attendance">Attendance</option><option value="marks">Marks</option></Select>
      {type === 'attendance' && <><Input label="Date" type="date" value={date} onChange={e => setDate(e.target.value)} /><Input label="Session" type="number" min="1" value={session} onChange={e => setSession(e.target.value)} /></>}
      {type === 'marks' && <label className="flex items-center gap-2 text-sm md:col-span-2"><input type="checkbox" checked={over} onChange={e => setOver(e.target.checked)} />Allow overwriting marks that already exist (otherwise conflicting rows are rejected)</label>}
      <Input label="Excel file (.xlsx)" type="file" accept=".xlsx" onChange={e => setFile(e.target.files[0])} /></div>
      <div className="mt-4 flex flex-wrap gap-2"><Btn variant="ghost" onClick={() => download(`/import-export/template/${type}`, {}, `${type}-template.xlsx`).catch(e => setErr(errMsg(e)))}><Download className="h-4 w-4" />Download template</Btn><Btn loading={busy} disabled={!a} onClick={go}><Upload className="h-4 w-4" />Import</Btn></div>
      <div className="mt-3"><Notice>{err}</Notice></div><ImportResult r={res} /></Card></>;
}

export function ImportStudents() {
  const classes = useAsync(() => api.get('/classes').then(r => r.data.data), []); const [cid, setCid] = useState(''); const [file, setFile] = useState(null); const [res, setRes] = useState(null); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const go = async () => { if (!cid) return setErr('Select a class'); if (!file) return setErr('Choose a .xlsx file first'); setBusy(true); setErr(''); setRes(null); try { setRes(await upload('/import-export/students', file, { classId: cid })); } catch (e) { setErr(errMsg(e)); } finally { setBusy(false); } };
  return <><PageHeader title="Import students" subtitle="Bulk-register students from Excel. Existing students are never overwritten." />
    <Card><div className="grid gap-3 md:grid-cols-2"><Select label="Class" value={cid} onChange={e => setCid(e.target.value)}><option value="">Select…</option>{(classes.data || []).map(c => <option key={c._id} value={c._id}>{c.department.code} · {c.name} {c.division}</option>)}</Select><Input label="Excel file (.xlsx)" type="file" accept=".xlsx" onChange={e => setFile(e.target.files[0])} hint="Columns: Sr. No., USN Number, Name of Students, Email Id, Contact No., Name of TG (Contact No.)" /></div>
      <div className="mt-4 flex gap-2"><Btn variant="ghost" onClick={() => download('/import-export/template/students', {}, 'students-template.xlsx').catch(e => setErr(errMsg(e)))}><Download className="h-4 w-4" />Download template</Btn><Btn loading={busy} onClick={go}><Upload className="h-4 w-4" />Import</Btn></div>
      <div className="mt-3"><Notice>{err}</Notice></div><ImportResult r={res} /></Card></>;
}
