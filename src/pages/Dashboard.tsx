import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CalendarDays, Gavel, Radio, Shield, Trophy, Users } from 'lucide-react';
import { AsyncView, Badge, EmptyState, PageHeader, StatCard } from '../components/common/ui';
import { ChartCard, CHART_COLORS, axisProps, tooltipStyle } from '../components/common/ChartCard';
import { MatchCard } from '../components/matches/MatchCard';
import { useAsync } from '../hooks/useAsync';
import { useRealtime } from '../hooks/useRealtime';
import { battingInnings, bowlingInnings, dashboardSummary, matchBreakdown, teamComparison, topBatsmen, topBowlers } from '../services/analytics';
import { getActiveCampaigns } from '../services/campaigns';
import { getLiveMatches, getRecentMatches } from '../services/matches';
import { useCountdown } from '../hooks/useCountdown';
import { money, num, oversFromBallsSafe } from '../utils/dashboard';
import type { CampaignSummary } from '../types';

function CampaignRow({ c }: { c: CampaignSummary }) {
  const left = useCountdown(c.end_time);
  return (
    <Link to={`/community/${c.campaign_id}`} className="flex items-center justify-between gap-3 rounded-lg bg-navy-800 px-3 py-2 hover:bg-navy-700">
      <div className="min-w-0"><p className="truncate text-sm font-medium text-white">{c.player_name}</p><p className="truncate text-xs text-slate-400">{c.campaign_title}</p></div>
      <div className="text-right text-xs"><p className="text-slate-200">{c.participants} participants · avg {money(c.avg_valuation)}</p><p className="text-emerald-400">{left.text}</p></div>
    </Link>
  );
}

export default function Dashboard() {
  const summary = useAsync(dashboardSummary, []);
  const recent = useAsync(() => getRecentMatches(6), []);
  const live = useAsync(getLiveMatches, []);
  const batters = useAsync(() => topBatsmen(8), []);
  const bowlers = useAsync(() => topBowlers(8), []);
  const scores = useAsync(() => battingInnings({}, 5), []);
  const figures = useAsync(() => bowlingInnings({}, 5), []);
  const teams = useAsync(teamComparison, []);
  const formats = useAsync(() => matchBreakdown({}), []);
  const camps = useAsync(() => getActiveCampaigns(4), []);

  useRealtime('dashboard-live', [{ table: 'innings' }, { table: 'matches' }], () => { live.reload(); recent.reload(); summary.reload(); });
  useRealtime('dashboard-campaigns', [{ table: 'campaign_events' }, { table: 'auction_campaigns' }], () => { camps.reload(); summary.reload(); });

  const s = summary.data;
  return (
    <div className="space-y-6">
      <PageHeader title="Dashboard" subtitle="Live overview of the CricketVerse database" />
      <AsyncView state={summary}>{() => (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
          <StatCard label="Players" value={s?.players ?? 0} icon={<Users className="h-5 w-5" />} />
          <StatCard label="Teams" value={s?.teams ?? 0} icon={<Shield className="h-5 w-5" />} tone="blue" />
          <StatCard label="Matches" value={s?.matches ?? 0} icon={<CalendarDays className="h-5 w-5" />} tone="amber" />
          <StatCard label="Tournaments" value={s?.tournaments ?? 0} icon={<Trophy className="h-5 w-5" />} tone="blue" />
          <StatCard label="Live matches" value={s?.live_matches ?? 0} icon={<Radio className="h-5 w-5" />} tone="rose" />
          <StatCard label="Active campaigns" value={s?.active_campaigns ?? 0} icon={<Gavel className="h-5 w-5" />} />
        </div>)}</AsyncView>

      <section><h2 className="mb-2 text-base font-semibold text-white">Live now</h2>
        <AsyncView state={live} isEmpty={(d) => d.length === 0} emptyTitle="No live matches right now">{(d) => (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{d.map((m) => <MatchCard key={m.match_id} m={m} />)}</div>)}</AsyncView></section>

      <section><div className="mb-2 flex items-center justify-between"><h2 className="text-base font-semibold text-white">Recent matches</h2><Link to="/matches" className="text-sm text-emerald-400 hover:underline">All matches</Link></div>
        <AsyncView state={recent} isEmpty={(d) => d.length === 0} emptyTitle="No matches yet">{(d) => (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{d.map((m) => <MatchCard key={m.match_id} m={m} />)}</div>)}</AsyncView></section>

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard title="Runs by top batters" empty={!batters.data?.length}>
          <ResponsiveContainer><BarChart data={batters.data ?? []} layout="vertical" margin={{ left: 40 }}><CartesianGrid stroke="#1b2b52" horizontal={false} />
            <XAxis type="number" {...axisProps} /><YAxis type="category" dataKey="full_name" width={110} {...axisProps} /><Tooltip {...tooltipStyle} />
            <Bar dataKey="runs" fill="#10b981" radius={[0, 4, 4, 0]} /></BarChart></ResponsiveContainer></ChartCard>
        <ChartCard title="Wickets by top bowlers" empty={!bowlers.data?.length}>
          <ResponsiveContainer><BarChart data={bowlers.data ?? []} layout="vertical" margin={{ left: 40 }}><CartesianGrid stroke="#1b2b52" horizontal={false} />
            <XAxis type="number" allowDecimals={false} {...axisProps} /><YAxis type="category" dataKey="full_name" width={110} {...axisProps} /><Tooltip {...tooltipStyle} />
            <Bar dataKey="wickets" fill="#38bdf8" radius={[0, 4, 4, 0]} /></BarChart></ResponsiveContainer></ChartCard>
        <ChartCard title="Team performance" subtitle="Wins and losses in completed matches" empty={!teams.data?.length}>
          <ResponsiveContainer><BarChart data={teams.data ?? []}><CartesianGrid stroke="#1b2b52" vertical={false} /><XAxis dataKey="short_name" {...axisProps} />
            <YAxis allowDecimals={false} {...axisProps} /><Tooltip {...tooltipStyle} /><Legend />
            <Bar dataKey="wins" fill="#10b981" name="Wins" /><Bar dataKey="losses" fill="#fb7185" name="Losses" /></BarChart></ResponsiveContainer></ChartCard>
        <ChartCard title="Matches by format" empty={!formats.data?.by_format?.length}>
          <ResponsiveContainer><PieChart><Pie data={formats.data?.by_format ?? []} dataKey="count" nameKey="name" outerRadius={90} label>
            {(formats.data?.by_format ?? []).map((_: unknown, i: number) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}</Pie><Tooltip {...tooltipStyle} /><Legend /></PieChart></ResponsiveContainer></ChartCard>
        <ChartCard title="Community campaign participation" subtitle="Participants in active campaigns" empty={!camps.data?.length}>
          <ResponsiveContainer><BarChart data={camps.data ?? []}><CartesianGrid stroke="#1b2b52" vertical={false} /><XAxis dataKey="player_name" {...axisProps} />
            <YAxis allowDecimals={false} {...axisProps} /><Tooltip {...tooltipStyle} /><Bar dataKey="participants" fill="#a78bfa" name="Participants" /></BarChart></ResponsiveContainer></ChartCard>
        <div className="card"><div className="mb-2 flex items-center justify-between"><h3 className="text-sm font-semibold text-white">Active community campaigns</h3><Link to="/community" className="text-xs text-emerald-400 hover:underline">View all</Link></div>
          <AsyncView state={camps} isEmpty={(d) => d.length === 0} emptyTitle="No active campaigns">{(d) => <div className="space-y-2">{d.map((c) => <CampaignRow key={c.campaign_id} c={c} />)}</div>}</AsyncView></div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card"><h3 className="mb-2 text-sm font-semibold text-white">Top run scorers</h3>
          <AsyncView state={batters} isEmpty={(d) => d.length === 0}>{(d) => (
            <div className="table-wrap"><table className="tbl"><thead><tr><th>Player</th><th className="text-right">Runs</th><th className="text-right">Avg</th><th className="text-right">SR</th></tr></thead>
              <tbody>{d.slice(0, 5).map((r) => <tr key={r.player_id}><td><Link className="hover:underline" to={`/players/${r.player_id}`}>{r.full_name}</Link></td><td className="text-right font-semibold tabular-nums">{r.runs}</td><td className="text-right tabular-nums">{num(r.average)}</td><td className="text-right tabular-nums">{num(r.strike_rate)}</td></tr>)}</tbody></table></div>)}</AsyncView></div>
        <div className="card"><h3 className="mb-2 text-sm font-semibold text-white">Top wicket takers</h3>
          <AsyncView state={bowlers} isEmpty={(d) => d.length === 0}>{(d) => (
            <div className="table-wrap"><table className="tbl"><thead><tr><th>Player</th><th className="text-right">Wkts</th><th className="text-right">Econ</th><th className="text-right">Best</th></tr></thead>
              <tbody>{d.slice(0, 5).map((r) => <tr key={r.player_id}><td><Link className="hover:underline" to={`/players/${r.player_id}`}>{r.full_name}</Link></td><td className="text-right font-semibold tabular-nums">{r.wickets}</td><td className="text-right tabular-nums">{num(r.economy)}</td><td className="text-right tabular-nums">{r.best_bowling}</td></tr>)}</tbody></table></div>)}</AsyncView></div>
        <div className="card"><h3 className="mb-2 text-sm font-semibold text-white">Highest individual scores</h3>
          <AsyncView state={scores} isEmpty={(d) => d.length === 0}>{(d) => (
            <ul className="divide-y divide-navy-700 text-sm">{d.map((r, i) => <li key={i} className="flex justify-between py-1.5"><Link to={`/matches/${r.match_id}`} className="hover:underline">{r.player_name} <span className="text-slate-500">({r.team})</span></Link><span className="tabular-nums text-white">{r.runs}{r.is_out ? '' : '*'} <span className="text-slate-500">({r.balls_faced})</span></span></li>)}</ul>)}</AsyncView></div>
        <div className="card"><h3 className="mb-2 text-sm font-semibold text-white">Best bowling performances</h3>
          <AsyncView state={figures} isEmpty={(d) => d.length === 0}>{(d) => (
            <ul className="divide-y divide-navy-700 text-sm">{d.map((r, i) => <li key={i} className="flex justify-between py-1.5"><Link to={`/matches/${r.match_id}`} className="hover:underline">{r.player_name} <span className="text-slate-500">({r.team})</span></Link><span className="tabular-nums text-white">{r.wickets}/{r.runs_conceded} <span className="text-slate-500">({oversFromBallsSafe(r.legal_balls)} ov)</span></span></li>)}</ul>)}</AsyncView></div>
      </div>
      <p className="text-xs text-slate-500"><Badge text="Info" /> Community valuations are an informational poll. No players are bought, sold or signed through CricketVerse.</p>
    </div>
  );
}
