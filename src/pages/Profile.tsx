import { FormEvent, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AsyncView, Badge, Button, Field, KeyValue, PageHeader, TextInput } from '../components/common/ui';
import { useAsync } from '../hooks/useAsync';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { getMyParticipation } from '../services/campaigns';
import { updateOwnName } from '../services/admin';
import { toUserMessage } from '../utils/errors';
import { dateTimeFmt, money } from '../utils/format';

export default function Profile() {
  const { profile, user, refreshProfile } = useAuth();
  const toast = useToast();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { if (profile) setName(profile.full_name); }, [profile]);
  const part = useAsync(() => (user ? getMyParticipation(user.id) : Promise.resolve([])), [user?.id]);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (name.trim().length < 2) { setErr('Enter your full name.'); return; }
    setBusy(true); setErr(null);
    try { await updateOwnName(user!.id, name); await refreshProfile(); toast.success('Profile updated.'); }
    catch (e2) { toast.error(toUserMessage(e2, 'Could not update your profile.')); }
    finally { setBusy(false); }
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Profile" />
      <div className="card"><KeyValue items={[['Name', profile?.full_name], ['Email', user?.email], ['Role', profile ? <Badge key="r" text={profile.role} /> : '-'], ['Member since', dateTimeFmt(profile?.created_at)], ['Last sign-in', dateTimeFmt(user?.last_sign_in_at)]]} />
        <p className="mt-3 text-xs text-slate-500">Your role can only be changed by an administrator.</p></div>
      <form onSubmit={save} className="card max-w-md space-y-3" noValidate><h2 className="text-base font-semibold text-white">Edit profile</h2>
        <Field label="Full name" error={err}><TextInput value={name} onChange={(e) => setName(e.target.value)} maxLength={80} /></Field><Button type="submit" loading={busy}>Save changes</Button></form>
      <div className="card"><h2 className="mb-2 text-base font-semibold text-white">My community valuations</h2>
        <AsyncView state={part} isEmpty={(d) => d.length === 0} emptyTitle="You have not submitted any valuations yet">{(rows) => (
          <div className="table-wrap"><table className="tbl"><thead><tr><th>Player</th><th>Campaign</th><th className="text-right">My valuation</th><th>Status</th><th>Updated</th></tr></thead><tbody>
            {rows.map((r, i) => <tr key={i}><td>{r.campaign?.player?.full_name}</td><td><Link className="hover:underline" to={`/community/${r.campaign?.campaign_id}`}>{r.campaign?.campaign_title}</Link></td><td className="text-right tabular-nums">{money(r.bid_amount)}</td><td><Badge text={r.campaign?.status} /></td><td>{dateTimeFmt(r.updated_at)}</td></tr>)}</tbody></table></div>)}</AsyncView></div>
    </div>
  );
}
