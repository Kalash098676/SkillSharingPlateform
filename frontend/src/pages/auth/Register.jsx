import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Camera } from 'lucide-react';
import AuthShell from './AuthShell';
import PasswordInput, { StrengthMeter, validatePassword } from './PasswordInput';
import FormField from '../../components/common/FormField';
import { useAuth } from '../../context/AuthContext';
import { getErrorMessage, getFieldErrors } from '../../services/api';
import { cn } from '../../utils/format';

const MAX_IMG = 2 * 1024 * 1024;

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '', confirmPassword: '' });
  const [image, setImage] = useState(null);
  const [preview, setPreview] = useState('');
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const pickImage = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) return setErrors({ ...errors, image: 'Use a JPG, PNG, WEBP or GIF image' });
    if (file.size > MAX_IMG) return setErrors({ ...errors, image: 'Image must be smaller than 2 MB' });
    setErrors({ ...errors, image: '' });
    setImage(file);
    setPreview(URL.createObjectURL(file));
  };

  const validate = () => {
    const errs = {};
    if (form.name.trim().length < 2) errs.name = 'Please enter your full name';
    if (!/^\S+@\S+\.\S+$/.test(form.email)) errs.email = 'Please enter a valid email';
    const pw = validatePassword(form.password);
    if (pw) errs.password = pw;
    if (form.confirmPassword !== form.password) errs.confirmPassword = 'Passwords do not match';
    return errs;
  };

  const submit = async (e) => {
    e.preventDefault();
    const errs = validate();
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => fd.append(k, k === 'name' || k === 'email' ? v.trim() : v));
      if (image) fd.append('profileImage', image);
      await register(fd);
      toast.success('Welcome to SkillBridge! Let’s set up your skills.');
      navigate('/profile?onboarding=1', { replace: true });
    } catch (err) {
      setErrors({ ...getFieldErrors(err), form: getErrorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell title="Create your account" subtitle="Join the community and start exchanging skills today.">
      <form onSubmit={submit} className="space-y-4" noValidate>
        {errors.form && <div className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700 ring-1 ring-rose-100">{errors.form}</div>}
        <div className="flex items-center gap-4">
          <label className="group relative grid h-20 w-20 shrink-0 cursor-pointer place-items-center overflow-hidden rounded-full bg-lavender-100 ring-2 ring-surface transition hover:ring-brand-300">
            {preview ? <img src={preview} alt="Preview" className="h-full w-full object-cover" /> : <Camera className="text-brand-500" size={24} />}
            <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="hidden" onChange={pickImage} />
          </label>
          <div className="text-sm">
            <p className="font-medium text-navy-700">Profile photo <span className="font-normal text-navy-400">(optional)</span></p>
            <p className="text-xs text-navy-400">JPG, PNG or WEBP, up to 2 MB</p>
            {errors.image && <p className="field-error">{errors.image}</p>}
          </div>
        </div>
        <FormField label="Full name" error={errors.name} required>
          <input className={cn('input', errors.name && 'input-error')} autoComplete="name" value={form.name} onChange={set('name')} placeholder="Jane Doe" maxLength={60} />
        </FormField>
        <FormField label="Email" error={errors.email} required>
          <input type="email" autoComplete="email" className={cn('input', errors.email && 'input-error')} value={form.email} onChange={set('email')} placeholder="you@example.com" />
        </FormField>
        <FormField label="Password" error={errors.password} required>
          <PasswordInput autoComplete="new-password" error={errors.password} value={form.password} onChange={set('password')} placeholder="At least 8 characters" />
          <StrengthMeter password={form.password} />
        </FormField>
        <FormField label="Confirm password" error={errors.confirmPassword} required>
          <PasswordInput autoComplete="new-password" error={errors.confirmPassword} value={form.confirmPassword} onChange={set('confirmPassword')} placeholder="Repeat your password" />
        </FormField>
        <button className="btn-primary w-full py-3" disabled={busy}>{busy ? 'Creating account…' : 'Create account'}</button>
      </form>
      <p className="mt-6 text-center text-sm text-navy-500">
        Already have an account? <Link to="/login" className="font-semibold text-brand-600 hover:text-brand-800">Log in</Link>
      </p>
    </AuthShell>
  );
}
