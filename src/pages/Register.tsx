import { FormEvent, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { Button, Field, TextInput } from '../components/common/ui';
import { AuthShell } from './Login';

export function validatePassword(pw: string): string | null {
  if (pw.length < 10) return 'Use at least 10 characters.';
  if (!/[a-z]/.test(pw) || !/[A-Z]/.test(pw)) return 'Include both upper-case and lower-case letters.';
  if (!/\d/.test(pw)) return 'Include at least one number.';
  return null;
}

export default function Register() {
  const { signUp, session, loading } = useAuth();
  const navigate = useNavigate();
  const [f, setF] = useState({ name: '', email: '', password: '', confirm: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!loading && session) return <Navigate to="/" replace />;
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF((s) => ({ ...s, [k]: e.target.value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const err: Record<string, string> = {};
    if (f.name.trim().length < 2) err.name = 'Enter your full name.';
    if (!/^\S+@\S+\.\S+$/.test(f.email)) err.email = 'Enter a valid email address.';
    const pw = validatePassword(f.password); if (pw) err.password = pw;
    if (f.password !== f.confirm) err.confirm = 'Passwords do not match.';
    setErrors(err); setFormError(null);
    if (Object.keys(err).length) return;
    setBusy(true);
    const res = await signUp(f.name, f.email, f.password);
    setBusy(false);
    if (res.error) { setFormError(res.error); return; }
    if (res.needsConfirmation) setNotice('Account created. Check your email to confirm your address, then sign in.');
    else navigate('/', { replace: true });
  };

  return (
    <AuthShell title="Create your account" footer={<>Already registered? <Link to="/login" className="text-emerald-400 hover:underline">Sign in</Link></>}>
      {notice ? <p className="rounded-lg border border-emerald-700 bg-emerald-950/60 px-3 py-2 text-sm text-emerald-100">{notice}</p> : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          <Field label="Full name" error={errors.name}><TextInput value={f.name} onChange={set('name')} autoComplete="name" /></Field>
          <Field label="Email" error={errors.email}><TextInput type="email" value={f.email} onChange={set('email')} autoComplete="email" /></Field>
          <Field label="Password" error={errors.password} hint="10+ characters with upper-case, lower-case and a number."><TextInput type="password" value={f.password} onChange={set('password')} autoComplete="new-password" /></Field>
          <Field label="Confirm password" error={errors.confirm}><TextInput type="password" value={f.confirm} onChange={set('confirm')} autoComplete="new-password" /></Field>
          {formError && <p className="rounded-lg border border-red-700 bg-red-950/60 px-3 py-2 text-sm text-red-200" role="alert">{formError}</p>}
          <Button type="submit" loading={busy} className="w-full">Create account</Button>
          <p className="text-xs text-slate-500">New accounts always start with the standard user role.</p>
        </form>
      )}
    </AuthShell>
  );
}
