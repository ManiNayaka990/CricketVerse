import { FormEvent, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AsyncView, Avatar, Badge, Button, EmptyState, Field, PageHeader, Select, StatCard, TextInput } from '../components/common/ui';
import { ChartCard, axisProps, tooltipStyle } from '../components/common/ChartCard';
import { useAsync } from '../hooks/useAsync';
import { useCountdown } from '../hooks/useCountdown';
import { useRealtime } from '../hooks/useRealtime';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { getCampaign, getDistribution, getMyValuation, getParticipationTrend, submitValuation, updateValuation } from '../services/campaigns';
import { supabase } from '../lib/supabase';
import { getTeamsAll, opts } from '../services/reference';
import { dateTimeFmt, money } from '../utils/format';
import { toUserMessage } from '../utils/errors';

export default function CampaignDetails() {
  const id = Number(useParams().id);
  const { canSubmitValuation, role } = useAuth();
  const toast = useToast();
  const campaign = useAsync(() => getCampaign(id), [id]);
  const mine = useAsync(() => getMyValuation(id), [id]);
  const dist = useAsync(() => getDistribution(id), [id]);
  const trend = useAsync(() => getParticipationTrend(id), [id]);
  const teams = useAsync(getTeamsAll, []);
  const reloadAll = () => { campaign.reload(); mine.reload(); dist.reload(); trend.reload(); };
  useRealtime(`campaign-${id}`, [{ table: 'campaign_events', filter: `campaign_id=eq.${id}` }, { table: 'auction_campaigns', filter: `campaign_id=eq.${id}` }], reloadAll);

  const c = campaign.data;
  const left = useCountdown(c?.status === 'Active' ? c.end_time : undefined);
  const closing = useRef(false);
  useEffect(() => {   // when the countdown hits zero, ask the database to close the campaign
    if (c?.status === 'Active' && left.done && !closing.current) {
      closing.current = true;
      void supabase.rpc('close_expired_campaigns').then(() => reloadAll());
    }
    // eslint-disable-next-line
  }, [left.done, c?.status]);

  const [amount, setAmount] = useState('');
  const [team, setTeam] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (mine.data) { setAmount(String(mine.data.bid_amount)); setTeam(mine.data.team_id ? String(mine.data.team_id) : ''); } }, [mine.data]);

  const open = c?.status === 'Active' && !left.done;
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!c || busy) return;
    const n = Number(amount);
    if (!amount || Number.isNaN(n)) { setError('Enter a valuation amount.'); return; }
    if (n < c.minimum_valuation || n > c.maximum_valuation) { setError(`The valuation must be between ${money(c.minimum_valuation)} and ${money(c.maximum_valuation)}.`); return; }
    setBusy(true); setError(null);
    try {
      const teamId = team ? Number(team) : null;
      if (mine.data) await updateValuation(id, n, teamId); else await submitValuation(id, n, teamId);
      toast.success(mine.data ? 'Your valuation was updated.' : 'Your valuation was submitted.');
      reloadAll();
    } catch (err) { const m = toUserMessage(err, 'Could not save your valuation.'); setError(m); toast.error(m); }
    finally { setBusy(false); }
  };

  return (
    <AsyncView state={campaign}>{(cp) => !cp ? <EmptyState title="Campaign not found" /> : (
      <div className="space-y-5">
        <PageHeader title={cp.campaign_title} subtitle="Informational community valuation poll" actions={<Link to="/community" className="btn-ghost">All campaigns</Link>} />
        <div className="card flex flex-col gap-4 sm:flex-row sm:items-center">
          <Avatar name={cp.player_name} src={cp.profile_image} size="h-16 w-16" />
          <div className="flex-1"><Link to={`/players/${cp.player_id}`} className="text-lg font-semibold text-white hover:underline">{cp.player_name}</Link>
            <p className="text-sm text-slate-400">{cp.country_name} · {cp.playing_role}</p>{cp.description && <p className="mt-2 text-sm text-slate-300">{cp.description}</p>}</div>
          <div className="space-y-1 text-sm sm:text-right"><Badge text={cp.status} />
            {cp.status === 'Active' && <p className="text-2xl font-semibold tabular-nums text-emerald-400" aria-live="off">{left.text}</p>}
            <p className="text-xs text-slate-500">{dateTimeFmt(cp.start_time)} to {dateTimeFmt(cp.end_time)}</p></div>
        </div>

        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-6">
          <StatCard label="Participants" value={cp.participants} /><StatCard label="Average" value={money(cp.avg_valuation)} tone="blue" />
          <StatCard label="Median" value={money(cp.median_valuation)} tone="blue" /><StatCard label="Lowest" value={money(cp.min_bid)} tone="amber" />
          <StatCard label="Highest" value={money(cp.max_bid)} tone="rose" /><StatCard label="Allowed range" value={<span className="text-base">{money(cp.minimum_valuation)} - {money(cp.maximum_valuation)}</span>} />
        </div>

        <div className="card">
          <h2 className="mb-3 text-base font-semibold text-white">{mine.data ? 'Your valuation' : 'Submit your valuation'}</h2>
          {!canSubmitValuation ? <p className="text-sm text-amber-300">Your account has the "{role}" role, which is read-only. Valuations can only be submitted by standard users.</p>
            : !open ? <p className="text-sm text-slate-400">{cp.status === 'Scheduled' ? 'This campaign has not started yet.' : 'This campaign is closed. New valuations are not accepted.'}{mine.data && ` Your final valuation: ${money(mine.data.bid_amount)}.`}</p> : (
            <form onSubmit={submit} className="grid gap-3 sm:grid-cols-3" noValidate>
              <Field label="Valuation" hint={`Between ${money(cp.minimum_valuation)} and ${money(cp.maximum_valuation)}`}><TextInput type="number" inputMode="decimal" min={cp.minimum_valuation} max={cp.maximum_valuation} step="1000" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
              <Field label="Franchise of interest (optional)" hint="Only franchise teams can be selected"><Select value={team} onChange={(e) => setTeam(e.target.value)} placeholder="None" options={opts((teams.data ?? []).filter((t) => t.team_type === 'Franchise'), (t) => t.team_id, (t) => t.team_name)} /></Field>
              <div className="flex items-end"><Button type="submit" loading={busy} className="w-full">{mine.data ? 'Update valuation' : 'Submit valuation'}</Button></div>
              {error && <p className="text-sm text-red-400 sm:col-span-3" role="alert">{error}</p>}
              {mine.data && <p className="text-xs text-slate-500 sm:col-span-3">Submitted {dateTimeFmt(mine.data.bid_time)}{mine.data.updated_at !== mine.data.bid_time ? `, last updated ${dateTimeFmt(mine.data.updated_at)}` : ''}. You can change it until the campaign closes.</p>}
            </form>)}
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <ChartCard title={cp.status === 'Closed' ? 'Final valuation distribution' : 'Valuation distribution'} empty={!(dist.data ?? []).some((d) => d.bid_count > 0)}>
            <ResponsiveContainer><BarChart data={(dist.data ?? []).map((d) => ({ range: `${Math.round(d.range_start / 1000)}k-${Math.round(d.range_end / 1000)}k`, count: d.bid_count }))}>
              <CartesianGrid stroke="#1b2b52" vertical={false} /><XAxis dataKey="range" {...axisProps} /><YAxis allowDecimals={false} {...axisProps} /><Tooltip {...tooltipStyle} /><Bar dataKey="count" name="Valuations" fill="#10b981" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></ChartCard>
          <ChartCard title="Participation trend" subtitle="Cumulative participants by day" empty={!(trend.data ?? []).length}>
            <ResponsiveContainer><LineChart data={trend.data ?? []}><CartesianGrid stroke="#1b2b52" vertical={false} /><XAxis dataKey="day" {...axisProps} /><YAxis allowDecimals={false} {...axisProps} /><Tooltip {...tooltipStyle} />
              <Line type="monotone" dataKey="cumulative" name="Participants" stroke="#38bdf8" strokeWidth={2} dot /></LineChart></ResponsiveContainer></ChartCard>
        </div>
        <p className="text-xs text-slate-500">Individual valuations are private. Only aggregate figures are shown.</p>
      </div>)}</AsyncView>
  );
}
