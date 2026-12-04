// Renders every page for every role against a RUNNING backend (see README: npm run test:e2e-smoke).
import { describe, expect, test, beforeAll } from 'vitest';
import { render, screen, waitFor, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import axios from 'axios';
import App from '../src/App';
import { AuthProvider } from '../src/context/AuthContext';
import { NAV } from '../src/utils/roles';

globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
const API = process.env.VITE_API_URL;
const USERS = { admin: 'collegeadmin@sbjain.edu', dept_admin: 'cse.hod@sbjain.edu', class_incharge: 'cse.incharge@sbjain.edu', tg: 'cse.tg@sbjain.edu', subject_teacher: 'cse.teacher@sbjain.edu', student: 'cse.student01@sbjain.edu' };
const EXTRA = { admin: ['/account'], student: ['/account'], dept_admin: ['/account'], class_incharge: ['/account'], tg: ['/account'], subject_teacher: ['/account'] };

async function open(role, path) {
  const r = await axios.post(`${API}/auth/login`, { email: USERS[role], password: 'Demo@12345', role });
  localStorage.setItem('stgs_token', r.data.token);
  render(<MemoryRouter initialEntries={[path]}><AuthProvider><App /></AuthProvider></MemoryRouter>);
  await waitFor(() => expect(screen.getAllByText('Dashboard').length).toBeGreaterThan(0), { timeout: 15000 });
  // wait for spinners to settle
  await waitFor(() => expect(screen.queryByText(/Loading…/)).toBeNull(), { timeout: 20000 });
  await new Promise(r => setTimeout(r, 200));
}

describe('login page', () => {
  test('renders required branding and validates', async () => {
    localStorage.clear();
    render(<MemoryRouter initialEntries={['/login']}><AuthProvider><App /></AuthProvider></MemoryRouter>);
    expect(await screen.findByText(/Smarter Education/)).toBeTruthy(); expect(screen.getByText('Smart Dashboard')).toBeTruthy(); expect(screen.getByText('Welcome Back')).toBeTruthy(); expect(screen.getByLabelText('Show password')).toBeTruthy();
    cleanup();
  });
});

for (const role of Object.keys(USERS)) {
  describe(role, () => {
    const paths = [...NAV[role].map(n => n[1]), ...EXTRA[role]];
    for (const p of paths) test(`page ${p} renders without errors`, async () => {
      await open(role, p);
      const alerts = screen.queryAllByRole('alert').map(a => a.textContent);
      expect(alerts).toEqual([]);
      expect(document.body.textContent).not.toMatch(/Something went wrong/);
      cleanup();
    });
  });
}
