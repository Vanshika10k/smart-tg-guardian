# TEST REPORT

Run on a local MongoDB 8.3.7 (not Atlas). Node 20+.

## Backend - `npm run test:backend` - 25/25 passing
Includes: MongoDB connection + seed idempotency; unauthenticated access blocked on 6 routes; wrong password / mismatched role rejected; all six roles log in and get their own dashboard; role in request body cannot elevate; student cannot read another student (profile, marks, attendance); TG cannot read/schedule/AI another TG's student; Dept Admin cannot read, create classes in, or report on another department; Class In-charge limited to own class (students, attendance, reports); Subject Teacher blocked on unassigned subjects (attendance, marks, roster); attendance create / no-duplicate resubmit / audited edit; students from another class rejected; marks above maximum rejected with nothing saved; valid marks incl. End Sem appear for the student; leave workflow (only the class's in-charge can decide, other in-charges / dept admin / student get 403, double decision 409, date validation); admin user creation (duplicate email 409, password hash never returned); Dept Admin teacher assignment limited to own department; mentoring private notes hidden from student, other TG cannot edit; explainable risk flags; student Excel import (row numbers, duplicates, bad email, unknown TG warning, bad columns, wrong file type, other-department class 403); marks/attendance Excel import validation; templates, Excel/PDF reports and report access rules; AI returns 503 `configured:false` without a key while the rest of the app keeps working.

A real bug found by these tests and fixed: the password hash was returned by `POST /users`.

## Frontend
- `npm run build:frontend` - succeeds
- `npm --prefix frontend run test:smoke` - 60/60: login page content + every navigation page of every role renders against the live API with zero error alerts (Vitest + jsdom). To reproduce, start MongoDB + backend with `AUTH_RATE_LIMIT=100000 FRONTEND_URL=http://localhost:3000`, seed, then `VITE_API_URL=http://localhost:<port>/api npm run test:smoke`.

## Not tested
Live AI provider, MongoDB Atlas, real browsers (layout/responsiveness checked only by build + render), UI-driven form submissions, load/performance.
