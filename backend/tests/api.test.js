process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-test-secret-test-secret';
process.env.AUTH_RATE_LIMIT = '10000';
delete process.env.AI_API_KEY;

const mongoose = require('mongoose');
const request = require('supertest');
const ExcelJS = require('exceljs');
const { MongoMemoryServer } = require('mongodb-memory-server');

let mongod, app, PW;
const tokens = {};
const api = () => request(app);
const as = (email, method, url) => { if (!tokens[email]) throw new Error('no token for ' + email); return api()[method](url).set('Authorization', 'Bearer ' + tokens[email]); };
const M = n => require('../src/models/' + n);

async function xlsx(rows) { const wb = new ExcelJS.Workbook(); const ws = wb.addWorksheet('s'); rows.forEach(r => ws.addRow(r)); return Buffer.from(await wb.xlsx.writeBuffer()); }

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  process.env.MONGO_URI = mongod.getUri('stgs_test');
  await mongoose.connect(process.env.MONGO_URI);
  const { seed, PASSWORD } = require('../src/scripts/seed'); PW = PASSWORD;
  await seed();
  app = require('../src/app');
  for (const u of await M('User').find()) tokens[u.email] = (await api().post('/api/auth/login').send({ email: u.email, password: PW })).body.token;
  tokens['fresh@sbjain.edu'] = 'pending';
});
afterAll(async () => { await mongoose.disconnect(); await mongod.stop(); });

describe('MongoDB + seed', () => {
  test('connects and seed is repeatable (no duplicates)', async () => {
    expect(mongoose.connection.readyState).toBe(1);
    const before = await M('User').countDocuments(); const att = await M('Attendance').countDocuments();
    await require('../src/scripts/seed').seed();
    expect(await M('User').countDocuments()).toBe(before);
    expect(await M('Attendance').countDocuments()).toBe(att);
  });
});

describe('Authentication', () => {
  test('unauthenticated users cannot access protected routes', async () => {
    for (const u of ['/api/students', '/api/dashboard', '/api/leaves', '/api/reports/leaves', '/api/users', '/api/marks/class']) expect((await api().get(u)).status).toBe(401);
  });
  test('wrong password and mismatched role are rejected', async () => {
    expect((await api().post('/api/auth/login').send({ email: 'cse.tg@sbjain.edu', password: 'nope' })).status).toBe(401);
    expect((await api().post('/api/auth/login').send({ email: 'cse.tg@sbjain.edu', password: PW, role: 'admin' })).status).toBe(401);
  });
  test('all six roles can log in and get their own dashboard', async () => {
    const who = { admin: 'collegeadmin@sbjain.edu', dept_admin: 'cse.hod@sbjain.edu', class_incharge: 'cse.incharge@sbjain.edu', tg: 'cse.tg@sbjain.edu', subject_teacher: 'cse.teacher@sbjain.edu', student: 'cse.student01@sbjain.edu' };
    for (const [role, email] of Object.entries(who)) {
      const r = await api().post('/api/auth/login').send({ email, password: PW, role });
      expect(r.status).toBe(200); expect(r.body.user.role).toBe(role);
      const d = await as(email, 'get', '/api/dashboard'); expect(d.status).toBe(200); expect(d.body.role).toBe(role); expect(d.body.data.kpis).toBeDefined();
    }
  });
  test('role in request body cannot elevate privileges', async () => {
    const r = await (as('cse.student01@sbjain.edu', 'post', '/api/users')).send({ name: 'Evil', email: 'evil@x.com', password: 'password123', role: 'admin' });
    expect(r.status).toBe(403);
  });
});

describe('Data isolation', () => {
  let s1, other, eceStudent, tg2Student;
  beforeAll(async () => {
    const U = M('User'), S = M('Student');
    s1 = await S.findOne({ user: (await U.findOne({ email: 'cse.student01@sbjain.edu' }))._id });
    other = await S.findOne({ usn: '1SB26CSE02' });
    eceStudent = await S.findOne({ usn: '1SB26ECE11' });
    const tg1 = await U.findOne({ email: 'cse.tg@sbjain.edu' });
    tg2Student = await S.findOne({ tg: { $ne: tg1._id }, department: s1.department });
  });
  test('student sees own profile but never another student', async () => {
    expect((await as('cse.student01@sbjain.edu', 'get', '/api/students/me')).body.data.usn).toBe('1SB26CSE01');
    for (const u of [`/api/students/${other.id}`, `/api/marks/student/${other.id}`, `/api/attendance/summary/${other.id}`])
      expect((await as('cse.student01@sbjain.edu', 'get', u)).status).toBe(403);
    const pf = await as('cse.student01@sbjain.edu', 'get', `/api/portfolio?studentId=${other.id}`); expect(pf.status).toBe(200); pf.body.data.forEach(x => expect(String(x.student)).toBe(s1.id));
    expect((await as('cse.student01@sbjain.edu', 'get', `/api/students/${s1.id}`)).status).toBe(200);
    expect((await as('cse.student01@sbjain.edu', 'get', '/api/students')).status).toBe(403);
  });
  test('TG only sees own assigned students', async () => {
    const list = await as('cse.tg@sbjain.edu', 'get', '/api/students?limit=200');
    const tg1 = await M('User').findOne({ email: 'cse.tg@sbjain.edu' });
    expect(list.body.data.length).toBeGreaterThan(0);
    list.body.data.forEach(s => expect(String(s.tg._id)).toBe(String(tg1._id)));
    for (const u of [`/api/students/${tg2Student.id}`, `/api/marks/student/${tg2Student.id}`, `/api/attendance/summary/${tg2Student.id}`]) expect((await as('cse.tg@sbjain.edu', 'get', u)).status).toBe(403);
    expect((await as('cse.tg@sbjain.edu', 'post', '/api/mentoring')).status).toBe(400); // validated body
    const sched = await (as('cse.tg@sbjain.edu', 'post', '/api/mentoring')).send({ studentId: tg2Student.id, scheduledAt: '2026-12-30T10:00:00Z' });
    expect(sched.status).toBe(403);
  });
  test('department admin cannot access another department', async () => {
    const list = await as('cse.hod@sbjain.edu', 'get', '/api/students?limit=200');
    list.body.data.forEach(s => expect(String(s.class.name)).toMatch(/^CSE/));
    expect((await as('cse.hod@sbjain.edu', 'get', `/api/students/${eceStudent.id}`)).status).toBe(403);
    const ece = await M('Department').findOne({ code: 'ECE' }); const ay = await M('AcademicYear').findOne();
    const r = await (as('cse.hod@sbjain.edu', 'post', '/api/classes')).send({ name: 'ECE Sem 7', division: 'A', semester: 7, department: ece.id, academicYear: ay.id });
    expect(r.status).toBe(403);
    expect((await as('cse.hod@sbjain.edu', 'get', '/api/reports/institution')).status).toBe(403);
  });
  test('class in-charge only accesses own class', async () => {
    const list = await as('cse.incharge@sbjain.edu', 'get', '/api/students?limit=200');
    list.body.data.forEach(s => expect(s.class.name).toBe('CSE Sem 5'));
    expect((await as('cse.incharge@sbjain.edu', 'get', `/api/students/${eceStudent.id}`)).status).toBe(403);
    const sem3 = await M('Class').findOne({ name: 'CSE Sem 3' });
    expect((await as('cse.incharge@sbjain.edu', 'get', `/api/attendance/class/${sem3.id}`)).status).toBe(403);
    expect((await as('cse.incharge@sbjain.edu', 'get', `/api/reports/attendance?classId=${sem3.id}`)).status).toBe(403);
  });
});

describe('Attendance + marks (subject teacher)', () => {
  let cls, sub, unassigned, studs;
  beforeAll(async () => {
    cls = await M('Class').findOne({ name: 'CSE Sem 5' });
    sub = await M('Subject').findOne({ code: 'CSE501' }); // taught by cse.teacher
    unassigned = await M('Subject').findOne({ code: 'CSE502' }); // taught by cse.teacher2
    studs = await M('Student').find({ class: cls._id }).sort('usn');
  });
  const body = (subject, status) => ({ classId: cls.id, subjectId: subject.id, date: '2026-12-01', session: 1, records: studs.map(s => ({ studentId: s.id, status })) });

  test('teacher cannot touch unassigned subject', async () => {
    expect((await (as('cse.teacher@sbjain.edu', 'post', '/api/attendance')).send(body(unassigned, 'present'))).status).toBe(403);
    expect((await (as('cse.teacher@sbjain.edu', 'post', '/api/marks')).send({ classId: cls.id, subjectId: unassigned.id, records: [{ studentId: studs[0].id, ca1: 5 }] })).status).toBe(403);
    expect((await as('cse.teacher@sbjain.edu', 'get', `/api/marks/class?classId=${cls.id}&subjectId=${unassigned.id}`)).status).toBe(403);
  });
  test('only subject teachers mark attendance', async () => {
    expect((await (as('cse.incharge@sbjain.edu', 'post', '/api/attendance')).send(body(sub, 'present'))).status).toBe(403);
  });
  test('create, no-duplicate resubmit, and audited edit', async () => {
    const r1 = await (as('cse.teacher@sbjain.edu', 'post', '/api/attendance')).send(body(sub, 'present'));
    expect(r1.body.created).toBe(studs.length);
    const r2 = await (as('cse.teacher@sbjain.edu', 'post', '/api/attendance')).send(body(sub, 'present'));
    expect(r2.body.created).toBe(0); expect(r2.body.unchanged).toBe(studs.length);
    const r3 = await (as('cse.teacher@sbjain.edu', 'post', '/api/attendance')).send(body(sub, 'absent'));
    expect(r3.body.edited).toBe(studs.length);
    expect(await M('Attendance').countDocuments({ subject: sub._id, date: new Date('2026-12-01') })).toBe(studs.length);
    const a = await M('Attendance').findOne({ subject: sub._id, date: new Date('2026-12-01') });
    expect(a.history.length).toBe(1); expect(a.history[0].status).toBe('present'); expect(a.status).toBe('absent');
  });
  test('rejects students from another class', async () => {
    const foreign = await M('Student').findOne({ usn: '1SB26ECE11' });
    const r = await (as('cse.teacher@sbjain.edu', 'post', '/api/attendance')).send({ classId: cls.id, subjectId: sub.id, date: '2026-12-02', records: [{ studentId: foreign.id, status: 'present' }] });
    expect(r.status).toBe(400);
  });
  test('marks above the maximum are rejected and nothing is saved', async () => {
    const r = await (as('cse.teacher@sbjain.edu', 'post', '/api/marks')).send({ classId: cls.id, subjectId: sub.id, records: [{ studentId: studs[0].id, ca1: 5 }, { studentId: studs[1].id, ca1: 999 }] });
    expect(r.status).toBe(400); expect(r.body.errors[0].message).toMatch(/exceeds maximum 20/);
    expect((await M('Marks').findOne({ student: studs[0]._id, subject: sub._id })).ca1).not.toBe(5);
  });
  test('valid marks save, include End Sem, and show up for the student', async () => {
    const r = await (as('cse.teacher@sbjain.edu', 'post', '/api/marks')).send({ classId: cls.id, subjectId: sub.id, records: [{ studentId: studs[0].id, ca1: 18, ca2: 17, ta: 9, endSem: 45 }] });
    expect(r.status).toBe(201);
    const st = await M('Student').findById(studs[0]._id).populate('user');
    const mine = await as(st.user.email, 'get', `/api/marks/student/${st.id}`);
    const row = mine.body.data.find(x => x.code === 'CSE501'); expect(row.total).toBe(89); expect(row.max).toBe(100); expect(row.percent).toBe(89);
  });
});

describe('Leave workflow', () => {
  test('student applies, correct in-charge decides, other in-charge cannot', async () => {
    const apply = await (as('cse.student01@sbjain.edu', 'post', '/api/leaves')).send({ fromDate: '2026-12-20', toDate: '2026-12-21', reason: 'Wedding in family' });
    expect(apply.status).toBe(201); const id = apply.body.data._id;
    expect((await (as('cse.incharge2@sbjain.edu', 'patch', `/api/leaves/${id}/decision`)).send({ status: 'approved' })).status).toBe(403); // CSE Sem 3 in-charge
    expect((await (as('ece.incharge@sbjain.edu', 'patch', `/api/leaves/${id}/decision`)).send({ status: 'approved' })).status).toBe(403);
    expect((await (as('cse.hod@sbjain.edu', 'patch', `/api/leaves/${id}/decision`)).send({ status: 'approved' })).status).toBe(403);
    expect((await (as('cse.student01@sbjain.edu', 'patch', `/api/leaves/${id}/decision`)).send({ status: 'approved' })).status).toBe(403);
    const ok = await (as('cse.incharge@sbjain.edu', 'patch', `/api/leaves/${id}/decision`)).send({ status: 'rejected', remarks: 'Exam week' });
    expect(ok.status).toBe(200);
    const mine = await as('cse.student01@sbjain.edu', 'get', '/api/leaves');
    const l = mine.body.data.find(x => x._id === id); expect(l.status).toBe('rejected'); expect(l.remarks).toBe('Exam week');
    expect((await (as('cse.incharge@sbjain.edu', 'patch', `/api/leaves/${id}/decision`)).send({ status: 'approved' })).status).toBe(409);
  });
  test('validates dates', async () => {
    expect((await (as('cse.student01@sbjain.edu', 'post', '/api/leaves')).send({ fromDate: '2026-12-22', toDate: '2026-12-20', reason: 'Backwards dates' })).status).toBe(400);
  });
});

describe('Admin workflows', () => {
  test('admin can create user, student, class assignment; non-admin cannot', async () => {
    const dept = await M('Department').findOne({ code: 'CSE' });
    const r = await (as('collegeadmin@sbjain.edu', 'post', '/api/users')).send({ name: 'New Teacher', email: 'new.teacher@sbjain.edu', password: 'Password@123', role: 'subject_teacher', department: dept.id });
    expect(r.status).toBe(201); expect(r.body.data.passwordHash).toBeUndefined();
    expect((await (as('collegeadmin@sbjain.edu', 'post', '/api/users')).send({ name: 'Dup', email: 'new.teacher@sbjain.edu', password: 'Password@123', role: 'subject_teacher', department: dept.id })).status).toBe(409);
    const cls = await M('Class').findOne({ name: 'CSE Sem 5' }); const tg = await M('User').findOne({ email: 'cse.tg@sbjain.edu' });
    const st = await (as('cse.hod@sbjain.edu', 'post', '/api/students')).send({ name: 'Fresh Student', email: 'fresh@sbjain.edu', usn: '1SB26CSE77', classId: cls.id, tgId: tg.id });
    expect(st.status).toBe(201);
    const l = await api().post('/api/auth/login').send({ email: 'fresh@sbjain.edu', password: '1SB26CSE77' }); expect(l.status).toBe(200);
    const eceTg = await M('User').findOne({ email: 'ece.tg@sbjain.edu' });
    expect((await (as('cse.hod@sbjain.edu', 'post', '/api/students')).send({ name: 'X Student', email: 'x@sbjain.edu', usn: '1SB26CSE78', classId: cls.id, tgId: eceTg.id })).status).toBe(400);
    expect((await as('cse.tg@sbjain.edu', 'get', '/api/users')).status).toBe(403);
    expect((await as('cse.tg@sbjain.edu', 'get', '/api/audit')).status).toBe(403);
    expect((await as('collegeadmin@sbjain.edu', 'get', '/api/audit')).body.data.length).toBeGreaterThan(0);
  });
  test('dept admin assigns subject teacher inside own department only', async () => {
    const t = await M('User').findOne({ email: 'cse.teacher@sbjain.edu' }), eceT = await M('User').findOne({ email: 'ece.teacher@sbjain.edu' });
    const c = await M('Class').findOne({ name: 'CSE Sem 3' }), s = await M('Subject').findOne({ code: 'CSE303' });
    expect((await (as('cse.hod@sbjain.edu', 'post', '/api/assignments')).send({ teacher: t.id, subject: s.id, class: c.id })).status).toBe(201);
    expect((await (as('ece.hod@sbjain.edu', 'post', '/api/assignments')).send({ teacher: eceT.id, subject: s.id, class: c.id })).status).toBe(403);
  });
});

describe('Mentoring + risk', () => {
  test('TG schedules, records remarks; student cannot see private concerns', async () => {
    const tg = await M('User').findOne({ email: 'cse.tg@sbjain.edu' });
    const st = await M('Student').findOne({ tg: tg._id, usn: '1SB26CSE01' }) || await M('Student').findOne({ tg: tg._id });
    const sc = await (as('cse.tg@sbjain.edu', 'post', '/api/mentoring')).send({ studentId: st.id, scheduledAt: '2026-12-28T10:00:00Z', agenda: 'Check progress' });
    expect(sc.status).toBe(201);
    const up = await (as('cse.tg@sbjain.edu', 'patch', `/api/mentoring/${sc.body.data._id}`)).send({ status: 'completed', remarks: 'Good', concerns: 'PRIVATE-NOTE', followUps: [{ action: 'Submit assignment' }] });
    expect(up.status).toBe(200);
    expect((await (as('cse.tg2@sbjain.edu', 'patch', `/api/mentoring/${sc.body.data._id}`)).send({ remarks: 'hijack' })).status).toBe(404); // not found for non-owners
    const su = await M('User').findById(st.user);
    const view = await as(su.email, 'get', '/api/mentoring');
    expect(JSON.stringify(view.body)).not.toMatch(/PRIVATE-NOTE/); expect(JSON.stringify(view.body)).toMatch(/Submit assignment/);
  });
  test('explainable risk indicators come from real data', async () => {
    const list = await as('cse.incharge@sbjain.edu', 'get', '/api/students?risk=1&limit=50');
    const flagged = list.body.data.filter(s => s.risk.atRisk);
    expect(flagged.length).toBeGreaterThan(0);
    flagged.forEach(s => s.risk.flags.forEach(f => expect(f.message).toMatch(/\d/)));
  });
});

describe('Excel import / export / reports', () => {
  test('student import reports row numbers, duplicates and does not overwrite', async () => {
    const cls = await M('Class').findOne({ name: 'CSE Sem 3' });
    const buf = await xlsx([
      ['Sr. No.', 'USN Number', 'Name of Students', 'Email Id', 'Contact No.', 'Name of TG (Contact No.)'],
      [1, '1SB26CSE201', 'Import One', 'import.one@sbjain.edu', '9111111111', 'CSE Teacher Guardian 1 (9000000000)'],
      [2, '1SB26CSE201', 'Dup In File', 'dup.file@sbjain.edu', '', ''],
      [3, '1SB26CSE01', 'Existing Usn', 'someone@sbjain.edu', '', ''],
      [4, '1SB26CSE203', 'Bad Email', 'not-an-email', '', ''],
      [5, '1SB26CSE204', 'Unknown TG', 'unk.tg@sbjain.edu', '', 'Nobody (1)'],
    ]);
    const r = await (as('cse.hod@sbjain.edu', 'post', '/api/import-export/students')).field('classId', cls.id).attach('file', buf, 'students.xlsx');
    expect(r.status).toBe(200); expect(r.body.summary.created).toBe(2); expect(r.body.summary.skipped).toBe(3);
    // Excel row 1 is the header, so data rows are 2-6
    expect(r.body.errors.map(e => e.row).sort()).toEqual([3, 4, 5]);
    expect(r.body.errors.find(e => e.row === 3).message).toMatch(/Duplicate/);
    expect(r.body.errors.find(e => e.row === 4).message).toMatch(/Already exists/);
    expect(r.body.errors.find(e => e.row === 5).message).toMatch(/Invalid email/);
    expect(r.body.warnings.length).toBe(1);
    expect((await M('Student').findOne({ usn: '1SB26CSE01' })).contactNo).toBeDefined();
    const bad = await (as('cse.hod@sbjain.edu', 'post', '/api/import-export/students')).field('classId', cls.id).attach('file', await xlsx([['Foo', 'Bar'], [1, 2]]), 'x.xlsx');
    expect(bad.status).toBe(400); expect(bad.body.message).toMatch(/Missing required column/);
    expect((await (as('cse.hod@sbjain.edu', 'post', '/api/import-export/students')).field('classId', cls.id).attach('file', Buffer.from('x'), 'x.txt')).status).toBe(400);
    const eceCls = await M('Class').findOne({ name: 'ECE Sem 3' });
    expect((await (as('cse.hod@sbjain.edu', 'post', '/api/import-export/students')).field('classId', eceCls.id).attach('file', buf, 's.xlsx')).status).toBe(403);
  });
  test('marks import validates ranges with row numbers; attendance import validates status', async () => {
    const cls = await M('Class').findOne({ name: 'CSE Sem 5' }), sub = await M('Subject').findOne({ code: 'CSE502' });
    const bad = await xlsx([['USN', 'CA1', 'CA2', 'TA', 'End Semester'], ['1SB26CSE02', 10, 10, 5, ''], ['1SB26CSE03', 99, 10, 5, ''], ['1SB26CSE04', 'abc', '', '', ''], ['NOPE', 1, 1, 1, 1]]);
    const r = await (as('cse.teacher2@sbjain.edu', 'post', '/api/import-export/marks')).field('classId', cls.id).field('subjectId', sub.id).attach('file', bad, 'm.xlsx');
    expect(r.status).toBe(400); const rows = r.body.errors.map(e => e.row); expect(rows).toEqual(expect.arrayContaining([3, 4, 5]));
    const noPerm = await (as('cse.teacher@sbjain.edu', 'post', '/api/import-export/marks')).field('classId', cls.id).field('subjectId', sub.id).attach('file', bad, 'm.xlsx');
    expect(noPerm.status).toBe(403);
    const att = await xlsx([['USN', 'Status (P/A/L)'], ['1SB26CSE02', 'P'], ['1SB26CSE03', 'Z'], ['1SB26CSE02', 'A']]);
    const a = await (as('cse.teacher2@sbjain.edu', 'post', '/api/import-export/attendance')).field('classId', cls.id).field('subjectId', sub.id).field('date', '2026-12-03').attach('file', att, 'a.xlsx');
    expect(a.status).toBe(200); expect(a.body.summary.created).toBe(1); expect(a.body.errors.map(e => e.row).sort()).toEqual([3, 4]);
  });
  test('templates download, reports enforce access', async () => {
    const t = await as('cse.teacher@sbjain.edu', 'get', '/api/import-export/template/marks'); expect(t.status).toBe(200); expect(t.headers['content-type']).toMatch(/spreadsheetml/);
    const cls = await M('Class').findOne({ name: 'CSE Sem 5' }), sub = await M('Subject').findOne({ code: 'CSE501' });
    const x = await as('collegeadmin@sbjain.edu', 'get', `/api/reports/marks?classId=${cls.id}&subjectId=${sub.id}&format=xlsx`); expect(x.status).toBe(200); expect(x.headers['content-type']).toMatch(/spreadsheetml/);
    const p = await as('collegeadmin@sbjain.edu', 'get', '/api/reports/institution?format=pdf'); expect(p.status).toBe(200); expect(p.headers['content-type']).toBe('application/pdf');
    expect((await as('cse.student01@sbjain.edu', 'get', '/api/reports/leaves')).status).toBe(403);
    expect((await as('cse.tg@sbjain.edu', 'get', `/api/reports/marks?classId=${cls.id}&subjectId=${sub.id}`)).status).toBe(403);
    expect((await as('cse.teacher2@sbjain.edu', 'get', `/api/reports/marks?classId=${cls.id}&subjectId=${sub.id}`)).status).toBe(403);
    const other = await M('Student').findOne({ usn: '1SB26CSE02' });
    expect((await as('cse.student01@sbjain.edu', 'get', `/api/reports/student?studentId=${other.id}`)).status).toBe(403);
    const ex = await as('cse.tg@sbjain.edu', 'get', '/api/import-export/export/students?format=json');
    expect(ex.status).toBe(200); expect(ex.body.data.length).toBeGreaterThan(0);
  });
});

describe('AI', () => {
  test('fails gracefully without API key; non-AI features still work', async () => {
    const tg = await M('User').findOne({ email: 'cse.tg@sbjain.edu' }); const st = await M('Student').findOne({ tg: tg._id });
    const r = await (as('cse.tg@sbjain.edu', 'post', '/api/ai/student/summary')).send({ studentId: st.id });
    expect(r.status).toBe(503); expect(r.body.configured).toBe(false); expect(r.body.message).toMatch(/AI_API_KEY/);
    expect((await as('cse.tg@sbjain.edu', 'get', '/api/ai/status')).body.configured).toBe(false);
    expect((await as('cse.tg@sbjain.edu', 'get', '/api/dashboard')).status).toBe(200);
    const other = await M('Student').findOne({ tg: { $ne: tg._id } });
    expect((await (as('cse.tg@sbjain.edu', 'post', '/api/ai/student/summary')).send({ studentId: other.id })).status).toBe(403);
  });
});
