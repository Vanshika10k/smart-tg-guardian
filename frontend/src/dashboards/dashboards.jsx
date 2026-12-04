import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Cell, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AlertTriangle, BookOpen, CalendarClock, CheckSquare, ClipboardList, FileText, GraduationCap, Layers, School, ShieldAlert, Upload, UserCheck, Users } from 'lucide-react';
import api from '../services/api';
import { Async, Badge, Card, DataTable, Empty, Kpi, PageHeader, fmtDate, fmtDateTime, pctTone, statusTone, useAsync } from '../components/ui';
import { useAuth } from '../context/AuthContext';

const C = { olive: '#737B43', gold: '#D69A52', navy: '#26364A', brown: '#594333', deep: '#35463D' };
const Chart = ({ data, x = 'name', bars, unit = '%', max = 100 }) => !data?.length ? <Empty>No data recorded yet.</Empty> : (
  <div className="h-64"><ResponsiveContainer width="100%" height="100%"><BarChart data={data} margin={{ left: -15 }}><CartesianGrid strokeDasharray="3 3" stroke="#59433322" /><XAxis dataKey={x} tick={{ fontSize: 11 }} /><YAxis domain={max ? [0, max] : undefined} tick={{ fontSize: 11 }} /><Tooltip formatter={v => v + unit} />{bars.length > 1 && <Legend />}
    {bars.map(([k, color, name]) => <Bar key={k} dataKey={k} name={name} fill={color} radius={[6, 6, 0, 0]} />)}</BarChart></ResponsiveContainer></div>);
const Quick = ({ items }) => <Card title="Quick actions"><div className="flex flex-wrap gap-2">{items.map(([l, to, I]) => <Link key={to} to={to} className="btn btn-ghost"><I className="h-4 w-4" />{l}</Link>)}</div></Card>;
const Notices = ({ items }) => <Card title="Recent notices" action={<Link to="/announcements" className="text-xs text-olive underline">View all</Link>}>{!items?.length ? <Empty>No announcements.</Empty> : <ul className="space-y-3">{items.map(n => <li key={n._id}><p className="font-medium">{n.title}</p><p className="line-clamp-2 text-xs text-brown/70">{n.body}</p><p className="text-[11px] text-brown/50">{n.author?.name} · {fmtDate(n.createdAt)}</p></li>)}</ul>}</Card>;
const RiskTable = ({ rows, title = 'Students needing attention' }) => <Card title={title}>{!rows?.length ? <Empty>No at-risk indicators right now.</Empty> :
  <DataTable pageSize={5} rows={rows} columns={[{ key: 'name', header: 'Student', render: r => <Link className="font-medium text-deepolive underline" to={`/students/${r.studentId}`}>{r.name}</Link> }, { key: 'attendance', header: 'Attendance', render: r => <Badge tone={pctTone(r.attendance)}>{r.attendance ?? 'n/a'}{r.attendance != null && '%'}</Badge> }, { key: 'flags', header: 'Why flagged', render: r => <ul className="space-y-0.5 text-xs">{r.flags.map(f => <li key={f.code + f.message}>• {f.message}</li>)}</ul> }]} />}</Card>;

function AdminDash({ d, role }) {
  const k = d.kpis;
  return <>
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Kpi label="Students" value={k.students} icon={GraduationCap} /><Kpi label="Subject teachers" value={k.teachers} icon={Users} tone="navy" /><Kpi label="Teacher guardians" value={k.tgs} icon={UserCheck} />
      <Kpi label="Classes" value={k.classes} icon={School} tone="gold" />{role === 'admin' && <Kpi label="Departments" value={k.departments} icon={Layers} tone="navy" />}
      <Kpi label="At-risk students" value={k.atRisk} icon={ShieldAlert} tone="red" /><Kpi label="Pending leave requests" value={k.pendingLeaves} icon={FileText} tone="gold" /></div>
    <div className="mt-6 grid gap-6 lg:grid-cols-2"><Card title="Attendance by class"><Chart data={d.attendanceByClass} bars={[['percentage', C.olive, 'Attendance %']]} /></Card><Card title="Average marks by class"><Chart data={d.marksByClass} bars={[['average', C.gold, 'Average %']]} /></Card></div>
    <div className="mt-6 grid gap-6 lg:grid-cols-3"><div className="lg:col-span-2"><RiskTable rows={d.atRisk} /></div><Notices items={d.notices} /></div>
    {role === 'admin' && <Card className="mt-6" title="Recent administrative activity">{!d.recentActivity?.length ? <Empty>No activity yet.</Empty> : <ul className="divide-y divide-brown/10 text-sm">{d.recentActivity.map(a => <li key={a._id} className="flex justify-between py-2"><span><b>{a.actor?.name || 'System'}</b> · {a.action}</span><span className="text-xs text-brown/60">{fmtDateTime(a.createdAt)}</span></li>)}</ul>}</Card>}
    <div className="mt-6"><Quick items={role === 'admin' ? [['Add user', '/users', Users], ['Import students', '/import-students', Upload], ['Assignments', '/assignments', School], ['Reports', '/reports', FileText]] : [['Assign teachers', '/assignments', School], ['Students', '/students', GraduationCap], ['Reports', '/reports', FileText]]} /></div></>;
}

function InchargeDash({ d }) {
  const k = d.kpis;
  return <>
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><Kpi label="Class strength" value={k.classStrength} icon={GraduationCap} /><Kpi label="Pending leave requests" value={k.pendingLeaves} icon={FileText} tone="gold" /><Kpi label="Low attendance" value={k.lowAttendance} icon={AlertTriangle} tone="red" /><Kpi label="At-risk students" value={k.atRisk} icon={ShieldAlert} tone="red" /></div>
    <div className="mt-6 grid gap-6 lg:grid-cols-2"><Card title="Pending leave applications" action={<Link to="/leaves" className="text-xs text-olive underline">Review all</Link>}>{!d.pendingLeaves.length ? <Empty>No pending applications.</Empty> : <ul className="divide-y divide-brown/10 text-sm">{d.pendingLeaves.map(l => <li key={l._id} className="py-2"><p className="font-medium">{l.student?.user?.name}</p><p className="text-xs text-brown/70">{fmtDate(l.fromDate)} → {fmtDate(l.toDate)} · {l.reason}</p></li>)}</ul>}</Card>
      <Card title="Low attendance students">{!d.lowAttendance.length ? <Empty>Everyone is above the threshold.</Empty> : <DataTable pageSize={5} rows={d.lowAttendance} columns={[{ key: 'name', header: 'Student', render: r => <Link className="underline" to={`/students/${r.studentId}`}>{r.name}</Link> }, { key: 'usn', header: 'USN' }, { key: 'attendance', header: 'Attendance', render: r => <Badge tone="red">{r.attendance}%</Badge> }]} />}</Card></div>
    <div className="mt-6 grid gap-6 lg:grid-cols-2"><Card title="Attendance by class"><Chart data={d.attendanceByClass} bars={[['percentage', C.olive, 'Attendance %']]} /></Card><Card title="Average marks by class"><Chart data={d.marksByClass} bars={[['average', C.gold, 'Average %']]} /></Card></div>
    <div className="mt-6 grid gap-6 lg:grid-cols-3"><div className="lg:col-span-2"><RiskTable rows={d.atRisk} title="Academically struggling students" /></div><Notices items={d.notices} /></div></>;
}

function TgDash({ d }) {
  const k = d.kpis;
  return <>
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><Kpi label="Assigned students" value={k.assigned} icon={GraduationCap} /><Kpi label="At-risk students" value={k.atRisk} icon={ShieldAlert} tone="red" /><Kpi label="Upcoming meetings" value={k.upcomingMeetings} icon={CalendarClock} tone="navy" /><Kpi label="Pending follow-ups" value={k.pendingFollowUps} icon={ClipboardList} tone="gold" hint={`${k.completedSessions} sessions completed`} /></div>
    <div className="mt-6 grid gap-6 lg:grid-cols-2"><Card title="Upcoming meetings" action={<Link to="/mentoring" className="text-xs text-olive underline">Manage</Link>}>{!d.upcoming.length ? <Empty>No meetings scheduled.</Empty> : <ul className="divide-y divide-brown/10 text-sm">{d.upcoming.map(s => <li key={s._id} className="py-2"><p className="font-medium">{s.student?.user?.name}</p><p className="text-xs text-brown/70">{fmtDateTime(s.scheduledAt)} · {s.agenda || 'No agenda yet'}</p></li>)}</ul>}</Card>
      <Card title="Pending follow-ups">{!d.pendingFollowUps.length ? <Empty>No open follow-ups.</Empty> : <ul className="divide-y divide-brown/10 text-sm">{d.pendingFollowUps.map((f, i) => <li key={i} className="py-2"><p className="font-medium">{f.action}</p><p className="text-xs text-brown/70">{f.student}{f.due ? ` · due ${fmtDate(f.due)}` : ''}</p></li>)}</ul>}</Card></div>
    <div className="mt-6 grid gap-6 lg:grid-cols-2"><Card title="Mentee attendance distribution"><Chart data={d.attendanceDistribution} bars={[['students', C.navy, 'Students']]} unit="" max={null} /></Card><Notices items={d.notices} /></div>
    <div className="mt-6"><RiskTable rows={d.atRisk} title="At-risk mentees" /></div></>;
}

function TeacherDash({ d }) {
  const k = d.kpis;
  return <>
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><Kpi label="Assigned subject-classes" value={k.assignments} icon={BookOpen} /><Kpi label="Students taught" value={k.students} icon={GraduationCap} tone="navy" /><Kpi label="Attendance sessions marked" value={k.sessionsMarked} icon={CheckSquare} /><Kpi label="Marks records entered" value={k.marksEntered} icon={ClipboardList} tone="gold" /></div>
    <Card className="mt-6" title="My classes">{!d.assignments.length ? <Empty>No classes assigned yet. Ask your Department Admin.</Empty> : <DataTable rows={d.assignments} columns={[{ key: 'label', header: 'Subject / Class' }, { key: 'strength', header: 'Students' }, { key: 'sessionsMarked', header: 'Sessions' }, { key: 'attendance', header: 'Attendance', render: r => r.attendance == null ? '–' : <Badge tone={pctTone(r.attendance)}>{r.attendance}%</Badge> }, { key: 'marksEntered', header: 'Marks entered', render: r => `${r.marksEntered}/${r.strength}` }, { key: 'averageMarks', header: 'Avg marks', render: r => r.averageMarks == null ? '–' : r.averageMarks + '%' }]} />}</Card>
    <div className="mt-6 grid gap-6 lg:grid-cols-2"><Card title="Average marks by subject-class"><Chart data={d.assignments.filter(a => a.averageMarks != null)} x="label" bars={[['averageMarks', C.gold, 'Average %']]} /></Card><Card title="Attendance by subject-class"><Chart data={d.assignments.filter(a => a.attendance != null)} x="label" bars={[['attendance', C.olive, 'Attendance %']]} /></Card></div>
    <div className="mt-6 grid gap-6 lg:grid-cols-3"><div className="lg:col-span-2"><Quick items={[['Mark attendance', '/attendance', CheckSquare], ['Enter marks', '/marks', ClipboardList], ['Excel import', '/import', Upload]]} /></div><Notices items={d.notices} /></div></>;
}

function StudentDash({ d }) {
  const att = d.kpis.attendance;
  return <>
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><Kpi label="Overall attendance" value={att == null ? 'n/a' : att + '%'} icon={CheckSquare} tone={att != null && att < 75 ? 'red' : 'olive'} /><Kpi label="Subjects with marks" value={d.marks.length} icon={ClipboardList} tone="gold" /><Kpi label="Upcoming meetings" value={d.upcomingMeetings.length} icon={CalendarClock} tone="navy" /><Kpi label="Latest leave" value={d.leaves[0]?.status ?? 'none'} icon={FileText} /></div>
    <div className="mt-6 grid gap-6 lg:grid-cols-2"><Card title="Attendance by subject"><Chart data={d.attendanceBySubject} bars={[['percentage', C.olive, 'Attendance %']]} /></Card><Card title="Marks by subject (%)"><Chart data={d.marks} bars={[['percent', C.gold, 'Percent']]} /></Card></div>
    <div className="mt-6 grid gap-6 lg:grid-cols-3">
      <Card title="Today's timetable">{!d.todaysTimetable.length ? <Empty>No classes today.</Empty> : <ul className="space-y-2 text-sm">{d.todaysTimetable.map(t => <li key={t._id} className="flex justify-between"><span>{t.subject.code} · {t.subject.name}</span><span className="text-brown/60">{t.startTime}–{t.endTime}</span></li>)}</ul>}</Card>
      <Card title="My mentors"><dl className="space-y-3 text-sm"><div><dt className="text-xs text-brown/60">Teacher Guardian</dt><dd className="font-medium">{d.tg ? `${d.tg.name} (${d.tg.email})` : 'Not assigned yet'}</dd></div><div><dt className="text-xs text-brown/60">Class In-charge</dt><dd className="font-medium">{d.inCharge ? `${d.inCharge.name} (${d.inCharge.email})` : 'Not assigned yet'}</dd></div></dl></Card>
      <Notices items={d.notices} /></div>
    <div className="mt-6 grid gap-6 lg:grid-cols-2"><Card title="Upcoming TG meetings" action={<Link to="/mentoring" className="text-xs text-olive underline">All meetings</Link>}>{!d.upcomingMeetings.length ? <Empty>No meetings scheduled.</Empty> : <ul className="space-y-2 text-sm">{d.upcomingMeetings.map(m => <li key={m._id}><b>{fmtDateTime(m.scheduledAt)}</b> with {m.tg?.name}<p className="text-xs text-brown/70">{m.agenda}</p></li>)}</ul>}</Card>
      <Card title="Leave status" action={<Link to="/leaves" className="text-xs text-olive underline">Apply / history</Link>}>{!d.leaves.length ? <Empty>No leave applications.</Empty> : <ul className="space-y-2 text-sm">{d.leaves.map(l => <li key={l._id} className="flex items-center justify-between"><span>{fmtDate(l.fromDate)} → {fmtDate(l.toDate)}</span><Badge tone={statusTone(l.status)}>{l.status}</Badge></li>)}</ul>}</Card></div></>;
}

export default function Dashboard() {
  const { user } = useAuth();
  const st = useAsync(() => api.get('/dashboard').then(r => r.data), []);
  const titles = { admin: 'Institution overview', dept_admin: 'Department overview', class_incharge: 'Class overview', tg: 'Mentoring overview', subject_teacher: 'Teaching overview', student: `Welcome, ${user.name.split(' ')[0]}` };
  return <><PageHeader title={titles[user.role]} subtitle="Live figures from the database" />
    <Async state={st}>{r => ({ admin: <AdminDash d={r.data} role="admin" />, dept_admin: <AdminDash d={r.data} role="dept_admin" />, class_incharge: <InchargeDash d={r.data} />, tg: <TgDash d={r.data} />, subject_teacher: <TeacherDash d={r.data} />, student: <StudentDash d={r.data} /> })[r.role]}</Async></>;
}
