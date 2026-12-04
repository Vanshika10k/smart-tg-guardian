import { useState } from 'react';
import api, { errMsg } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { ROLE_LABEL } from '../utils/roles';
import { Btn, Card, Input, Notice, PageHeader } from '../components/ui';

export default function Account() {
  const { user } = useAuth(); const [f, setF] = useState({ currentPassword: '', newPassword: '', confirm: '' }); const [msg, setMsg] = useState(null); const [busy, setBusy] = useState(false);
  const submit = async e => {
    e.preventDefault();
    if (f.newPassword.length < 8) return setMsg({ t: 'error', m: 'New password must be at least 8 characters' });
    if (f.newPassword !== f.confirm) return setMsg({ t: 'error', m: 'Passwords do not match' });
    setBusy(true);
    try { await api.post('/auth/change-password', { currentPassword: f.currentPassword, newPassword: f.newPassword }); setMsg({ t: 'success', m: 'Password updated.' }); setF({ currentPassword: '', newPassword: '', confirm: '' }); } catch (ex) { setMsg({ t: 'error', m: errMsg(ex) }); } finally { setBusy(false); }
  };
  return <><PageHeader title="Account" subtitle={`${user.name} · ${ROLE_LABEL[user.role]} · ${user.email}`} />
    <Card title="Change password" className="max-w-md"><form onSubmit={submit} className="space-y-3"><Notice type={msg?.t}>{msg?.m}</Notice>
      <Input label="Current password" type="password" autoComplete="current-password" value={f.currentPassword} onChange={e => setF({ ...f, currentPassword: e.target.value })} required />
      <Input label="New password" type="password" autoComplete="new-password" value={f.newPassword} onChange={e => setF({ ...f, newPassword: e.target.value })} required />
      <Input label="Confirm new password" type="password" autoComplete="new-password" value={f.confirm} onChange={e => setF({ ...f, confirm: e.target.value })} required /><Btn type="submit" loading={busy}>Update password</Btn></form></Card></>;
}
