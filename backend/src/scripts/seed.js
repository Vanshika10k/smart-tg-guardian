// Repeatable demo data: every record is upserted by a natural key, so running it twice creates no duplicates.
// Run: npm run seed        (set SEED_PASSWORD to change the demo password)
require('dotenv').config();
const bcrypt = require('bcryptjs');
const connectDB = require('../config/db');
const M = n => require('../models/' + n);
const [User, Department, AcademicYear, Class, Subject, Student, TA, Attendance, Marks, Leave, Mentoring, Announcement, Timetable] =
  ['User', 'Department', 'AcademicYear', 'Class', 'Subject', 'Student', 'TeacherAssignment', 'Attendance', 'Marks', 'LeaveApplication', 'MentoringSession', 'Announcement', 'Timetable'].map(M);

const PASSWORD = process.env.SEED_PASSWORD || 'Demo@12345';
const DAYS = ['2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06', '2026-11-09', '2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13'].map(d => new Date(d + 'T00:00:00.000Z'));
const hash = (a, b, c) => ((a * 31 + b * 17 + c * 13) * 2654435761 >>> 0) % 100;

async function seed() {
  const pw = await bcrypt.hash(PASSWORD, 10);
  const user = (email, name, role, department) => User.findOneAndUpdate({ email }, { $set: { name, role, department, active: true }, $setOnInsert: { passwordHash: pw } }, { upsert: true, new: true });
  const ay = await AcademicYear.findOneAndUpdate({ label: '2026-27' }, { current: true }, { upsert: true, new: true });
  const admin = await user('collegeadmin@sbjain.edu', 'College Admin', 'admin');
  const DEPTS = [['CSE', 'Computer Science & Engineering'], ['ECE', 'Electronics & Communication']];
  const stats = { students: 0 };

  for (const [code, dname] of DEPTS) {
    const c = code.toLowerCase();
    const dept = await Department.findOneAndUpdate({ code }, { name: dname }, { upsert: true, new: true });
    await user(`${c}.hod@sbjain.edu`, `Dr. ${code} Head`, 'dept_admin', dept._id);
    const inch = [await user(`${c}.incharge@sbjain.edu`, `${code} Class In-charge (Sem 5)`, 'class_incharge', dept._id), await user(`${c}.incharge2@sbjain.edu`, `${code} Class In-charge (Sem 3)`, 'class_incharge', dept._id)];
    const tgs = [await user(`${c}.tg@sbjain.edu`, `${code} Teacher Guardian 1`, 'tg', dept._id), await user(`${c}.tg2@sbjain.edu`, `${code} Teacher Guardian 2`, 'tg', dept._id)];
    const teachers = [await user(`${c}.teacher@sbjain.edu`, `${code} Subject Teacher 1`, 'subject_teacher', dept._id), await user(`${c}.teacher2@sbjain.edu`, `${code} Subject Teacher 2`, 'subject_teacher', dept._id), await user(`${c}.teacher3@sbjain.edu`, `${code} Subject Teacher 3`, 'subject_teacher', dept._id)];
    const classes = [];
    for (const [i, [sem, n]] of [[5, 10], [3, 5]].entries()) classes.push({ sem, n, doc: await Class.findOneAndUpdate({ name: `${code} Sem ${sem}`, division: 'A', academicYear: ay._id, department: dept._id }, { semester: sem, inCharge: inch[i]._id }, { upsert: true, new: true }) });
    const subs = [];
    for (const [k, sem] of [[1, 5], [2, 5], [3, 3]]) subs.push(await Subject.findOneAndUpdate({ code: `${code}${sem}0${k}` }, { name: ['Machine Learning', 'Computer Networks', 'Data Structures'][k - 1] + (code === 'ECE' ? ' (ECE)' : ''), department: dept._id, semester: sem }, { upsert: true, new: true }));
    const plan = [[0, 0, 0], [1, 0, 1], [2, 1, 2]]; // [subject idx, class idx, teacher idx]
    for (const [si, ci, ti] of plan) await TA.findOneAndUpdate({ subject: subs[si]._id, class: classes[ci].doc._id }, { teacher: teachers[ti]._id }, { upsert: true });

    let idx = 0;
    for (const [ci, cl] of classes.entries()) {
      const mySubs = plan.filter(p => p[1] === ci).map(p => subs[p[0]]);
      for (let i = 1; i <= cl.n; i++) {
        idx++; const n = String(idx).padStart(2, '0');
        const u = await user(`${c}.student${n}@sbjain.edu`, `${code} Student ${n}`, 'student', dept._id);
        const st = await Student.findOneAndUpdate({ usn: `1SB26${code}${n}` }, { user: u._id, department: dept._id, class: cl.doc._id, academicYear: ay._id, tg: tgs[i % 2]._id, contactNo: `90000${String(idx).padStart(5, '0')}` }, { upsert: true, new: true });
        stats.students++;
        for (const [si, sub] of mySubs.entries()) {
          const teacher = teachers[plan.find(p => subs[p[0]].id === sub.id)[2]];
          const rate = idx % 4 === 0 ? 58 : 90; // every 4th student has low attendance
          for (const [di, d] of DAYS.entries()) await Attendance.updateOne({ student: st._id, subject: sub._id, date: d, session: 1 }, { $setOnInsert: { class: cl.doc._id, status: hash(idx, di, si) < rate ? 'present' : 'absent', markedBy: teacher._id } }, { upsert: true });
          const base = 35 + (idx * 13) % 55, decline = idx % 5 === 0;
          const mm = sub.maxMarks;
          await Marks.updateOne({ student: st._id, subject: sub._id }, { $setOnInsert: { class: cl.doc._id, enteredBy: teacher._id,
            ca1: Math.round(base * mm.ca1 / 100), ca2: Math.round((decline ? base * 0.5 : base) * mm.ca2 / 100), ta: Math.round(base * mm.ta / 100) } }, { upsert: true });
        }
        if (i === 1) {
          await Leave.updateOne({ student: st._id, fromDate: new Date('2026-12-07T00:00:00Z') }, { $setOnInsert: { class: cl.doc._id, toDate: new Date('2026-12-08T00:00:00Z'), reason: 'Family function (demo data)', status: 'pending' } }, { upsert: true });
          await Leave.updateOne({ student: st._id, fromDate: new Date('2026-11-16T00:00:00Z') }, { $setOnInsert: { class: cl.doc._id, toDate: new Date('2026-11-16T00:00:00Z'), reason: 'Medical appointment (demo data)', status: 'approved', remarks: 'Approved. Submit certificate.', decidedBy: inch[ci]._id, decidedAt: new Date('2026-11-15T00:00:00Z') } }, { upsert: true });
        }
        if (i <= 2) {
          await Mentoring.updateOne({ student: st._id, scheduledAt: new Date('2026-11-10T10:00:00Z') }, { $setOnInsert: { tg: tgs[i % 2]._id, agenda: 'Review CA1 results', remarks: 'Discussed study plan (demo data)', status: 'completed', followUps: [{ action: 'Revise unit 2 and share notes', due: new Date('2026-12-20T00:00:00Z'), done: false }] } }, { upsert: true });
          await Mentoring.updateOne({ student: st._id, scheduledAt: new Date('2026-12-18T10:00:00Z') }, { $setOnInsert: { tg: tgs[i % 2]._id, agenda: 'Mid-semester progress check', status: 'scheduled' } }, { upsert: true });
        }
      }
      for (const [di, [d, s, st, en]] of [[1, 0, '09:00', '10:00'], [2, 1, '10:00', '11:00'], [3, 0, '09:00', '10:00'], [4, 1, '11:00', '12:00'], [5, 0, '10:00', '11:00']].entries()) {
        const sub = mySubs[s % mySubs.length]; const t = teachers[plan.find(p => subs[p[0]].id === sub.id)[2]];
        await Timetable.updateOne({ class: cl.doc._id, day: d, startTime: st }, { $setOnInsert: { endTime: en, subject: sub._id, teacher: t._id, room: `R-${100 + di}` } }, { upsert: true });
      }
      await Announcement.updateOne({ title: `${cl.doc.name}: Mid-semester schedule`, scope: 'class' }, { $setOnInsert: { body: 'CA2 will begin next week. Check the timetable for details (demo data).', author: inch[ci]._id, class: cl.doc._id, department: dept._id } }, { upsert: true });
    }
    await Announcement.updateOne({ title: `${code}: Department seminar`, scope: 'department' }, { $setOnInsert: { body: 'Guest lecture on applied AI this Friday (demo data).', author: (await User.findOne({ email: `${c}.hod@sbjain.edu` }))._id, department: dept._id } }, { upsert: true });
  }
  await Announcement.updateOne({ title: 'Welcome to Smart TG Guardian System', scope: 'institution' }, { $setOnInsert: { body: 'Please check your dashboard regularly for notices.', author: admin._id } }, { upsert: true });
  return stats;
}
module.exports = { seed, PASSWORD };
if (require.main === module) connectDB().then(seed).then(s => { console.log(`Seed complete (${s.students} students). All demo accounts use password: ${PASSWORD}`); process.exit(0); }).catch(e => { console.error(e); process.exit(1); });
