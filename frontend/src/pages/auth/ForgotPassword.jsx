import { useState } from 'react';
import { Link } from 'react-router-dom';
import { MailCheck } from 'lucide-react';
import AuthShell from './AuthShell';
import FormField from '../../components/common/FormField';
import api, { getErrorMessage } from '../../services/api';
import { cn } from '../../utils/format';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(null);

  const submit = async (e) => {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email)) return setError('Please enter a valid email');
    setBusy(true);
    setError('');
    try {
      const { data } = await api.post('/auth/forgot-password', { email: email.trim() });
      setSent(data);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell title="Forgot your password?" subtitle="Enter your email and we'll send you a reset link.">
      {sent ? (
        <div className="card p-6 text-center">
          <MailCheck className="mx-auto text-emerald-500" size={36} />
          <p className="mt-3 text-sm text-navy-600">{sent.message}</p>
          {sent.devResetUrl && (
            <div className="mt-4 rounded-xl bg-amber-50 p-3 text-left text-xs text-amber-800 ring-1 ring-amber-100">
              <b>Development mode:</b> email isn't configured, so here's your reset link:
              <Link to={new URL(sent.devResetUrl).pathname} className="mt-1 block break-all font-medium text-brand-700 underline">{sent.devResetUrl}</Link>
            </div>
          )}
          <Link to="/login" className="btn-secondary mt-5">Back to login</Link>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          <FormField label="Email" error={error}>
            <input type="email" className={cn('input', error && 'input-error')} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
          </FormField>
          <button className="btn-primary w-full py-3" disabled={busy}>{busy ? 'Sending…' : 'Send reset link'}</button>
          <p className="text-center text-sm text-navy-500"><Link to="/login" className="font-semibold text-brand-600">Back to login</Link></p>
        </form>
      )}
    </AuthShell>
  );
}
