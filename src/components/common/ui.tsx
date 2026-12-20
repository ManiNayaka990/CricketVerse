import { ReactNode, ButtonHTMLAttributes, InputHTMLAttributes, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react';
import { Loader2, AlertTriangle, Inbox } from 'lucide-react';
import type { Option } from '../../types';

export function Spinner({ className = '' }: { className?: string }) {
  return <Loader2 className={`h-5 w-5 animate-spin text-emerald-400 ${className}`} aria-label="Loading" />;
}
export function LoadingBlock({ text = 'Loading...' }: { text?: string }) {
  return <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-400"><Spinner />{text}</div>;
}
export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="card flex flex-col items-center gap-2 py-8 text-center">
      <AlertTriangle className="h-6 w-6 text-amber-400" />
      <p className="text-sm text-slate-300">{message}</p>
      {onRetry && <button className="btn-secondary" onClick={onRetry}>Try again</button>}
    </div>
  );
}
export function EmptyState({ title = 'Nothing to show yet', hint }: { title?: string; hint?: string }) {
  return (
    <div className="flex flex-col items-center gap-1 py-8 text-center text-slate-400">
      <Inbox className="h-6 w-6" /><p className="text-sm font-medium">{title}</p>{hint && <p className="text-xs">{hint}</p>}
    </div>
  );
}

/** Renders loading / error / empty / content for an async result. */
export function AsyncView<T>({ state, children, isEmpty, emptyTitle, emptyHint }: {
  state: { data: T | undefined; loading: boolean; error: string | null; reload: () => void };
  children: (data: T) => ReactNode; isEmpty?: (d: T) => boolean; emptyTitle?: string; emptyHint?: string;
}) {
  if (state.error) return <ErrorState message={state.error} onRetry={state.reload} />;
  if (state.loading && state.data === undefined) return <LoadingBlock />;
  if (state.data === undefined) return null;
  if (isEmpty?.(state.data)) return <EmptyState title={emptyTitle} hint={emptyHint} />;
  return <>{children(state.data)}</>;
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div><h1 className="text-xl font-semibold text-white sm:text-2xl">{title}</h1>{subtitle && <p className="mt-0.5 text-sm text-slate-400">{subtitle}</p>}</div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function StatCard({ label, value, icon, tone = 'emerald' }: { label: string; value: ReactNode; icon?: ReactNode; tone?: 'emerald' | 'blue' | 'amber' | 'rose' }) {
  const tones = { emerald: 'text-emerald-400 bg-emerald-500/10', blue: 'text-sky-400 bg-sky-500/10', amber: 'text-amber-400 bg-amber-500/10', rose: 'text-rose-400 bg-rose-500/10' };
  return (
    <div className="card flex items-center gap-3">
      {icon && <div className={`rounded-lg p-2.5 ${tones[tone]}`}>{icon}</div>}
      <div><p className="text-xs uppercase tracking-wide text-slate-400">{label}</p><p className="text-2xl font-semibold text-white">{value}</p></div>
    </div>
  );
}

const BADGE: Record<string, string> = {
  Live: 'bg-red-500/15 text-red-300 border-red-500/40', Active: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
  Completed: 'bg-slate-500/15 text-slate-300 border-slate-500/40', Closed: 'bg-slate-500/15 text-slate-300 border-slate-500/40',
  Scheduled: 'bg-sky-500/15 text-sky-300 border-sky-500/40', Upcoming: 'bg-sky-500/15 text-sky-300 border-sky-500/40',
  Ongoing: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40', Abandoned: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
  Postponed: 'bg-amber-500/15 text-amber-300 border-amber-500/40', Cancelled: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
  admin: 'bg-violet-500/15 text-violet-300 border-violet-500/40', user: 'bg-sky-500/15 text-sky-300 border-sky-500/40', viewer: 'bg-slate-500/15 text-slate-300 border-slate-500/40',
};
export function Badge({ text, tone }: { text: string; tone?: string }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium ${BADGE[tone ?? text] ?? 'bg-navy-700 text-slate-300 border-navy-600'}`}>
      {text === 'Live' && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-red-400" />}{text}
    </span>
  );
}

export function Button({ loading, children, className = '', variant = 'primary', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { loading?: boolean; variant?: 'primary' | 'secondary' | 'danger' | 'ghost' }) {
  const cls = { primary: 'btn-primary', secondary: 'btn-secondary', danger: 'btn-danger', ghost: 'btn-ghost' }[variant];
  return (
    <button {...rest} disabled={rest.disabled || loading} className={`${cls} ${className}`}>
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}{children}
    </button>
  );
}

export function Field({ label, error, hint, children }: { label: string; error?: string | null; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="label">{label}</span>{children}
      {hint && !error && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
      {error && <span className="mt-1 block text-xs text-red-400">{error}</span>}
    </label>
  );
}
export const TextInput = (p: InputHTMLAttributes<HTMLInputElement>) => <input {...p} className={`input ${p.className ?? ''}`} />;
export const TextArea = (p: TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea rows={3} {...p} className={`input ${p.className ?? ''}`} />;
export function Select({ options, placeholder, ...rest }: SelectHTMLAttributes<HTMLSelectElement> & { options: Option[]; placeholder?: string }) {
  return (
    <select {...rest} className={`input ${rest.className ?? ''}`}>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}

export function Tabs({ tabs, value, onChange }: { tabs: { id: string; label: string }[]; value: string; onChange: (id: string) => void }) {
  return (
    <div className="mb-4 flex gap-1 overflow-x-auto border-b border-navy-700" role="tablist">
      {tabs.map((t) => (
        <button key={t.id} role="tab" aria-selected={value === t.id} onClick={() => onChange(t.id)}
          className={`whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium transition ${value === t.id ? 'border-emerald-500 text-emerald-300' : 'border-transparent text-slate-400 hover:text-slate-200'}`}>
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function Avatar({ name, src, size = 'h-10 w-10' }: { name: string; src?: string | null; size?: string }) {
  const initials = name.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase();
  return src
    ? <img src={src} alt={name} className={`${size} rounded-full object-cover`} />
    : <div className={`${size} flex shrink-0 items-center justify-center rounded-full bg-navy-600 text-xs font-semibold text-emerald-300`}>{initials}</div>;
}

export function TeamLogo({ name, src, size = 'h-8 w-8' }: { name: string; src?: string | null; size?: string }) {
  return src ? <img src={src} alt={name} className={`${size} rounded object-contain`} /> : <Avatar name={name} size={size} />;
}

export function KeyValue({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
      {items.map(([k, v]) => (<div key={k}><dt className="text-xs uppercase tracking-wide text-slate-500">{k}</dt><dd className="text-sm text-slate-100">{v ?? '-'}</dd></div>))}
    </dl>
  );
}
