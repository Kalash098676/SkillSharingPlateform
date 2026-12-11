import { useState } from 'react';
import toast from 'react-hot-toast';
import { KeyRound, LogOut, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import api, { getErrorMessage, TOKEN_KEY } from '../../services/api';
import PageHeader from '../../components/common/PageHeader';
import FormField from '../../components/common/FormField';
import PasswordInput, { StrengthMeter, validatePassword } from '../auth/PasswordInput';
import ConfirmationModal from '../../components/common/ConfirmationModal';
import { formatDate } from '../../utils/format';
import AppearanceCard from '../../components/common/AppearanceCard';

export function ChangePasswordCard() {
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!form.currentPassword) errs.currentPassword = 'Enter your current password';
    const pw = validatePassword(form.newPassword);
    if (pw) errs.newPassword = pw;
    if (form.newPassword !== form.confirm) errs.confirm = 'Passwords do not match';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      const { data } = await api.put('/auth/change-password', { currentPassword: form.currentPassword, newPassword: form.newPassword });
      localStorage.setItem(TOKEN_KEY, data.token); // old tokens are invalidated server-side
      setForm({ currentPassword: '', newPassword: '', confirm: '' });
      toast.success('Password changed');
    } catch (err) {
      setErrors({ form: getErrorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="card space-y-4 p-6" noValidate>
      <h2 className="section-title flex items-center gap-2"><KeyRound size={16} /> Change password</h2>
      {errors.form && <div className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{errors.form}</div>}
      <FormField label="Current password" error={errors.currentPassword}>
        <PasswordInput autoComplete="current-password" error={errors.currentPassword} value={form.currentPassword} onChange={(e) => setForm({ ...form, currentPassword: e.target.value })} />
      </FormField>
      <FormField label="New password" error={errors.newPassword}>
        <PasswordInput autoComplete="new-password" error={errors.newPassword} value={form.newPassword} onChange={(e) => setForm({ ...form, newPassword: e.target.value })} />
        <StrengthMeter password={form.newPassword} />
      </FormField>
      <FormField label="Confirm new password" error={errors.confirm}>
        <PasswordInput autoComplete="new-password" error={errors.confirm} value={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.value })} />
      </FormField>
      <div className="flex justify-end"><button className="btn-primary" disabled={busy}>{busy ? 'Updating…' : 'Update password'}</button></div>
    </form>
  );
}

export default function Settings() {
  const { user, logout } = useAuth();
  const [confirmLogout, setConfirmLogout] = useState(false);
  return (
    <div className="max-w-3xl">
      <PageHeader title="Account settings" subtitle="Manage your login, security and appearance." />
      <div className="space-y-6">
        <div className="card p-6">
          <h2 className="section-title flex items-center gap-2"><ShieldCheck size={16} /> Account</h2>
          <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-3">
            <div><dt className="text-xs text-navy-400">Email</dt><dd className="font-medium">{user.email}</dd></div>
            <div><dt className="text-xs text-navy-400">Role</dt><dd className="font-medium capitalize">{user.role}</dd></div>
            <div><dt className="text-xs text-navy-400">Member since</dt><dd className="font-medium">{formatDate(user.createdAt)}</dd></div>
          </dl>
        </div>
        <AppearanceCard />
        <ChangePasswordCard />
        <div className="card flex items-center justify-between p-6">
          <div>
            <h2 className="section-title">Log out</h2>
            <p className="text-sm text-navy-500">End your session on this device.</p>
          </div>
          <button className="btn-secondary" onClick={() => setConfirmLogout(true)}><LogOut size={16} /> Log out</button>
        </div>
      </div>
      <ConfirmationModal open={confirmLogout} onClose={() => setConfirmLogout(false)} onConfirm={logout} title="Log out?" message="You'll need to log in again to access your dashboard." confirmText="Log out" />
    </div>
  );
}
