const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const { notFound, errorHandler } = require('./middleware/error');

const app = express();
app.use(cors({ origin: process.env.FRONTEND_URL || 'http://localhost:5173' }));
app.use(express.json({ limit: '1mb' }));
app.set('trust proxy', 1);
if (process.env.NODE_ENV !== 'test') app.use(morgan('dev'));

app.get('/api/health', (_req, res) => res.json({ success: true, status: 'ok' }));
app.use('/api/auth', require('./routes/auth'));
const routes = { students: 'students', users: 'users', departments: 'departments', classes: 'classes', subjects: 'subjects', assignments: 'assignments',
  attendance: 'attendance', marks: 'marks', leaves: 'leaves', mentoring: 'mentoring', announcements: 'announcements', timetable: 'timetable',
  notifications: 'notifications', portfolio: 'portfolio', dashboard: 'dashboard', reports: 'reports', 'import-export': 'importExport', ai: 'ai', audit: 'audit' };
for (const [path, file] of Object.entries(routes)) app.use('/api/' + path, require('./routes/' + file));

app.use(notFound);
app.use(errorHandler);
module.exports = app;
