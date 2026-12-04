import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import AppLayout from './layouts/AppLayout';
import Login from './pages/Login';
import Dashboard from './dashboards/dashboards';
import { StudentsPage, StudentDetail } from './pages/Students';
import { AttendancePage, ImportStudents, MarksPage, TeacherImport } from './pages/Academics';
import { AnnouncementsPage, LeavesPage, MentoringPage, PortfolioPage, ReportsPage, TimetablePage } from './pages/Workflow';
import { AssignmentsPage, AuditPage, ClassesPage, DepartmentsPage, SubjectsPage, UsersPage } from './pages/Admin';
import Account from './pages/Account';
import { Spinner } from './components/ui';

function Guard({ roles, children }) {
  const { user } = useAuth();
  return roles.includes(user.role) ? children : <Navigate to="/" replace />;
}
function Private() {
  const { user, loading } = useAuth();
  if (loading) return <Spinner label="Checking your session…" />;
  return user ? <AppLayout /> : <Navigate to="/login" replace />;
}
const G = (roles, el) => <Guard roles={roles}>{el}</Guard>;
const STAFF = ['admin', 'dept_admin', 'class_incharge', 'tg', 'subject_teacher'];

export default function App() {
  return <Routes>
    <Route path="/login" element={<Login />} />
    <Route element={<Private />}>
      <Route index element={<Dashboard />} />
      <Route path="students" element={G(STAFF, <StudentsPage />)} />
      <Route path="students/:id" element={G(STAFF, <StudentDetail />)} />
      <Route path="profile" element={G(['student'], <StudentDetail me />)} />
      <Route path="attendance" element={<AttendancePage />} />
      <Route path="marks" element={G(['subject_teacher', 'class_incharge', 'dept_admin', 'admin', 'student'], <MarksPage />)} />
      <Route path="import" element={G(['subject_teacher'], <TeacherImport />)} />
      <Route path="import-students" element={G(['admin', 'dept_admin'], <ImportStudents />)} />
      <Route path="leaves" element={G(['student', 'class_incharge', 'dept_admin', 'admin'], <LeavesPage />)} />
      <Route path="mentoring" element={G(['tg', 'student'], <MentoringPage />)} />
      <Route path="announcements" element={<AnnouncementsPage />} />
      <Route path="timetable" element={<TimetablePage />} />
      <Route path="portfolio" element={G(['student'], <PortfolioPage />)} />
      <Route path="reports" element={G(STAFF, <ReportsPage />)} />
      <Route path="users" element={G(['admin', 'dept_admin'], <UsersPage />)} />
      <Route path="departments" element={G(['admin'], <DepartmentsPage />)} />
      <Route path="classes" element={G(['admin', 'dept_admin'], <ClassesPage />)} />
      <Route path="subjects" element={G(['admin', 'dept_admin'], <SubjectsPage />)} />
      <Route path="assignments" element={G(['admin', 'dept_admin'], <AssignmentsPage />)} />
      <Route path="audit" element={G(['admin'], <AuditPage />)} />
      <Route path="account" element={<Account />} />
    </Route>
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes>;
}
