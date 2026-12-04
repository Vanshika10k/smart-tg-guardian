# Smart TG Guardian System (STGS)

College management and Teacher Guardian platform for **S.B. Jain Institute** - React + Vite + Tailwind frontend, Node/Express/Mongoose backend, MongoDB.

Six roles, each with its own dashboard and server-enforced permissions: **College Admin, Department Admin, Class In-charge, Teacher Guardian (TG), Subject Teacher, Student.**

## Features
- JWT login (bcrypt, rate-limited), role always resolved from the database, never from the request
- Admin: users, departments, academic years, classes/divisions, subjects (configurable max marks), teacher assignments, student registration, TG assignment, audit log
- Subject teacher: attendance (duplicate-proof, edits keep history), marks (CA1/CA2/TA/End Sem, validated against maxima), Excel import with row-level error reports
- Class in-charge: class overview, leave approve/reject with remarks, low-attendance + struggling students, class announcements
- TG: only assigned students, mentoring sessions, private notes, follow-ups, explainable at-risk indicators
- Student: own dashboard, attendance, marks breakdown, timetable, leave, mentoring history, portfolio
- Reports (JSON preview / Excel / PDF) with the same access rules as the data
- Optional AI assistant (summary, risk explanation, TG agenda, improvement tips, class/department insights) - off unless `AI_API_KEY` is set; clearly labelled AI-generated

## Prerequisites
Node.js 18+ (20 recommended) and a MongoDB database (Atlas or local).

## Setup (Windows PowerShell)
```powershell
cd smart-tg-guardian
npm run install:all

# Backend config
copy backend\.env.example backend\.env
notepad backend\.env      # put your Atlas password in MONGO_URI and set JWT_SECRET

# Generate a strong JWT secret:
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"

npm run seed              # demo data (safe to run repeatedly)

# Terminal 1
npm run dev:backend       # http://localhost:5000/api/health
# Terminal 2
npm run dev:frontend      # http://localhost:5173
```
(macOS/Linux: same commands, use `cp` instead of `copy`.)

### MongoDB Atlas
1. Create a free cluster, a database user, and under **Network Access** allow your IP.
2. Copy the connection string into `backend/.env`:
   `MONGO_URI=mongodb+srv://kharwadevanshika_db_user:<YOUR_PASSWORD>@cluster0.koepa9d.mongodb.net/smart_tg_guardian?retryWrites=true&w=majority`
3. Never commit `.env`. The password is never in the code.

### Environment variables (`backend/.env`)
| Name | Purpose |
|---|---|
| `PORT` | API port (5000) |
| `MONGO_URI` | MongoDB connection string |
| `JWT_SECRET` | Long random secret (required) |
| `JWT_EXPIRES_IN` | Token lifetime, default `8h` |
| `FRONTEND_URL` | Allowed CORS origin (`http://localhost:5173`) |
| `AI_API_KEY`, `AI_MODEL` | Optional - enables AI features |
| `RISK_ATTENDANCE_MIN`, `RISK_PASS_PERCENT`, `RISK_DECLINE_DROP`, `RISK_REPEATED_FAILURES` | Optional at-risk rule thresholds (75 / 40 / 20 / 2) |

## Demo logins
Password for **all** demo accounts: `Demo@12345` (change with `SEED_PASSWORD` before seeding).

| Role | Email |
|---|---|
| College Admin | collegeadmin@sbjain.edu |
| Department Admin | cse.hod@sbjain.edu, ece.hod@sbjain.edu |
| Class In-charge | cse.incharge@sbjain.edu (Sem 5), cse.incharge2@sbjain.edu (Sem 3), ece.incharge@sbjain.edu, ece.incharge2@sbjain.edu |
| Teacher Guardian | cse.tg@sbjain.edu, cse.tg2@sbjain.edu, ece.tg@sbjain.edu, ece.tg2@sbjain.edu |
| Subject Teacher | cse.teacher@sbjain.edu, cse.teacher2@sbjain.edu, cse.teacher3@sbjain.edu (same for `ece.`) |
| Student | cse.student01@sbjain.edu ... cse.student15@sbjain.edu, ece.student16@sbjain.edu ... ece.student30@sbjain.edu |

Seed: 2 departments, 4 classes, 6 subjects, 30 students, 500 attendance records, 50 marks records, leaves, mentoring sessions, announcements, timetable. Every 4th student has low attendance and every 5th shows declining marks so the at-risk views have something to show.

Students created through the app or Excel import get their **USN (uppercase) as the initial password** - ask them to change it under *Account & password*.

## Excel import format
Student sheet columns (existing college format is supported): `Sr. No.`, `USN Number`, `Name of Students`, `Email Id`, `Contact No.`, `Name of TG (Contact No.)`. Download templates from the app. Duplicates (in file or database) are reported with the Excel row number and never overwritten.

## Commands
| Command | What it does |
|---|---|
| `npm run seed` | Seed / re-seed demo data |
| `npm run test:backend` | 25 API tests (uses `mongodb-memory-server`, downloads a MongoDB binary on first run) |
| `npm run build:frontend` | Production build to `frontend/dist` |
| `npm --prefix frontend run test:smoke` | Renders every page for every role against a running backend (see TEST_REPORT.md) |

## Folder structure
```
backend/src/{config,controllers*,middleware,models,routes,services,utils,scripts}, backend/tests
frontend/src/{components,context,dashboards,layouts,pages,services,utils}, frontend/tests
```
*Route handlers live in `routes/` (thin Express routers) with shared logic in `services/`; there is no separate `controllers/` layer.

## API overview (all under `/api`, all except `/auth/login` need a Bearer token)
`auth` (login, me, change-password) - `users` - `departments` (+academic-years) - `classes` - `subjects` - `assignments` - `students` - `attendance` (roster, summary, class) - `marks` (class, student) - `leaves` (+decision) - `mentoring` - `announcements` - `timetable` - `notifications` - `portfolio` - `dashboard` - `reports/:type` - `import-export` (templates, imports, export) - `ai` - `audit`

## Troubleshooting
- **`MONGO_URI is not set` / cannot connect**: check `backend/.env`; for Atlas, whitelist your IP and URL-encode special characters in the password.
- **CORS error in browser**: `FRONTEND_URL` must exactly match the frontend origin.
- **429 Too many requests on login**: the login limiter allows 30 attempts / 15 min per IP.
- **AI buttons say not configured**: set `AI_API_KEY` in `backend/.env` and restart.
