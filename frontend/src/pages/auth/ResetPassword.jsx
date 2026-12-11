import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import AuthShell from './AuthShell';
import PasswordInput, { StrengthMeter, validatePassword } from './PasswordInput';
import FormField from '../../components/common/FormField';
import api, { getErrorMessage } from '../../services/api';
import { useAuth } from '../../context/AuthContext';

export default function ResetPassword() {
  const { token } = useParams();
  const navigate = useNavigate();
  const { saveSession } = useAuth();
  const [form, setForm] = useState({ password: '', confirmPassword: '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    const errs = {};
    const pw = validatePassword(form.password);
    if (pw) errs.password = pw;
    if (form.password !== form.confirmPassword) errs.confirmPassword = 'Passwords do not match';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      const { data } = await api.post(`/auth/reset-password/${token}`, form);
      saveSession(data.token, data.user);
      toast.success('Password updated — you are now logged in.');
      navigate(data.user.role === 'admin' ? '/admin' : '/dashboard', { replace: true });
    } catch (err) {
      setErrors({ form: getErrorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell title="Choose a new password" subtitle="Make it strong and unique.">
      <form onSubmit={submit} className="space-y-4" noValidate>
        {errors.form && (
          <div className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700 ring-1 ring-rose-100">
            {errors.form} <Link to="/forgot-password" className="font-semibold underline">Request a new link</Link>
          </div>
        )}
        <FormField label="New password" error={errors.password}>
          <PasswordInput error={errors.password} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} autoComplete="new-password" />
          <StrengthMeter password={form.password} />
        </FormField>
        <FormField label="Confirm new password" error={errors.confirmPassword}>
          <PasswordInput error={errors.confirmPassword} value={form.confirmPassword} onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })} autoComplete="new-password" />
        </FormField>
        <button className="btn-primary w-full py-3" disabled={busy}>{busy ? 'Updating…' : 'Update password'}</button>
      </form>
    </AuthShell>
  );
}
