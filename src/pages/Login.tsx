import { FormEvent, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { Button, Field, TextInput } from '../components/common/ui';

export function AuthShell({ title, children, footer }: { title: string; children: React.ReactNode; footer: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="mb-6 flex items-center justify-center gap-2">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 font-bold text-white">CV</div>
          <span className="text-2xl font-semibold text-white">CricketVerse</span>
        </div>
        <div className="card space-y-4 p-6"><h1 className="text-lg font-semibold text-white">{title}</h1>{children}</div>
        <p className="mt-4 text-center text-sm text-slate-400">{footer}</p>
      </div>
    </div>
  );
}

export default function Login() {
  const { signIn, session, loading } = useAuth();
  const navigate = useNavigate();
  const loc = useLocation() as { state?: { from?: string } };
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!loading && session) return <Navigate to="/" replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!/^\S+@\S+\.\S+$/.test(email)) { setError('Enter a valid email address.'); return; }
    if (!password) { setError('Enter your password.'); return; }
    setBusy(true); setError(null);
    const err = await signIn(email, password);
    setBusy(false);
    if (err) setError(err); else navigate(loc.state?.from ?? '/', { replace: true });
  };

  return (
    <AuthShell title="Sign in" footer={<>New to CricketVerse? <Link to="/register" className="text-emerald-400 hover:underline">Create an account</Link></>}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field label="Email"><TextInput type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" /></Field>
        <Field label="Password"><TextInput type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        {error && <p className="rounded-lg border border-red-700 bg-red-950/60 px-3 py-2 text-sm text-red-200" role="alert">{error}</p>}
        <Button type="submit" loading={busy} className="w-full">Sign in</Button>
      </form>
    </AuthShell>
  );
}
