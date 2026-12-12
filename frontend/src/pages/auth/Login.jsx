import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import AuthShell from './AuthShell';
import PasswordInput from './PasswordInput';
import FormField from '../../components/common/FormField';
import { useAuth } from '../../context/AuthContext';
import { getErrorMessage } from '../../services/api';
import { cn } from '../../utils/format';
import { ShieldCheck } from 'lucide-react';

// Demo admin login shown below the form. Vercel/.env variables override these defaults.
// These must match ADMIN_EMAIL / ADMIN_PASSWORD on the backend (Render).
const DEMO_ADMIN = {
  email: import.meta.env.VITE_DEMO_ADMIN_EMAIL || 'admin@skillbridge.app',
  password: import.meta.env.VITE_DEMO_ADMIN_PASSWORD || 'ChangeMe@123',
};

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!/^\S+@\S+\.\S+$/.test(form.email)) errs.email = 'Please enter a valid email';
    if (!form.password) errs.password = 'Password is required';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      const user = await login(form.email.trim(), form.password);
      toast.success(`Welcome back, ${user.name.split(' ')[0]}!`);
      const from = location.state?.from?.pathname;
      navigate(user.role === 'admin' ? (from?.startsWith('/admin') ? from : '/admin') : from && !from.startsWith('/admin') ? from : '/dashboard', { replace: true });
    } catch (err) {
      setErrors({ form: getErrorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell title="Welcome back" subtitle="Log in to continue your learning journey.">
      <form onSubmit={submit} className="space-y-4" noValidate>
        {errors.form && <div className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700 ring-1 ring-rose-100">{errors.form}</div>}
        <FormField label="Email" error={errors.email}>
          <input type="email" autoComplete="email" className={cn('input', errors.email && 'input-error')} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="you@example.com" />
        </FormField>
        <FormField label="Password" error={errors.password}>
          <PasswordInput autoComplete="current-password" error={errors.password} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="••••••••" />
        </FormField>
        <div className="flex justify-end">
          <Link to="/forgot-password" className="text-sm font-medium text-brand-600 hover:text-brand-800">Forgot password?</Link>
        </div>
        <button className="btn-primary w-full py-3" disabled={busy}>{busy ? 'Logging in…' : 'Log in'}</button>
      </form>
      <p className="mt-6 text-center text-sm text-navy-500">
        New to SkillBridge? <Link to="/register" className="font-semibold text-brand-600 hover:text-brand-800">Create an account</Link>
      </p>
      <div className="mt-6 rounded-xl border border-dashed border-navy-200 bg-navy-50 p-4 text-sm">
        <p className="mb-2 flex items-center gap-1.5 font-semibold text-navy-800"><ShieldCheck size={16} className="text-brand-600" /> Admin demo login</p>
        <dl className="space-y-1 text-navy-600">
          <div className="flex flex-wrap gap-x-2"><dt className="w-20 text-navy-500">Email</dt><dd className="break-all font-mono text-navy-900">{DEMO_ADMIN.email}</dd></div>
          <div className="flex flex-wrap gap-x-2"><dt className="w-20 text-navy-500">Password</dt><dd className="font-mono text-navy-900">{DEMO_ADMIN.password}</dd></div>
        </dl>
        <button type="button" className="btn-secondary btn-sm mt-3 w-full" onClick={() => { setForm({ email: DEMO_ADMIN.email, password: DEMO_ADMIN.password }); setErrors({}); }}>
          Use admin login
        </button>
      </div>
    </AuthShell>
  );
}
