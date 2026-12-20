import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AsyncView, EmptyState, Field, PageHeader, Select, StatCard, Tabs, TextInput } from '../components/common/ui';
import { ChartCard, CHART_COLORS, axisProps, tooltipStyle } from '../components/common/ChartCard';
import { useAsync } from '../hooks/useAsync';
import { AnalyticsFilters, battingInnings, bowlingInnings, community, matchBreakdown, playerLeaders, teamDemand, teamDemandOverview, teamStats, valuationTrend } from '../services/analytics';
import { getCountries, getFormats, getPlayersLite, getSeasonsAll, getTeamsAll, getTournamentsAll, opts } from '../services/reference';
import { money, num } from '../utils/format';
import { ROLES } from '../utils/constants';

const grid = <><CartesianGrid stroke="#1b2b52" vertical={false} /></>;

export default function Analytics() {
  const [tab, setTab] = useState('players');
  const [f, setF] = useState<AnalyticsFilters>({});
  const [cf, setCf] = useState({ role: '', countryId: '' });
  const [demandTeam, setDemandTeam] = useState('');
  const key = JSON.stringify(f);
  const formats = useAsync(getFormats, []); const tournaments = useAsync(getTournamentsAll, []); const seasons = useAsync(getSeasonsAll, []);
  const teams = useAsync(getTeamsAll, []); const players = useAsync(getPlayersLite, []); const countries = useAsync(getCountries, []);
  const set = (k: keyof AnalyticsFilters) => (e: React.ChangeEvent<HTMLSelectElement | HTMLInputElement>) =>
    setF((s) => ({ ...s, [k]: e.target.value, ...(k === 'tournamentId' ? { seasonId: '' } : {}) }));
  const seasonOpts = (seasons.data ?? []).filter((s) => !f.tournamentId || String(s.tournament_id) === f.tournamentId);

  const leaders = useAsync(() => playerLeaders(f), [key]);
  const hs = useAsync(() => battingInnings(f, 8), [key]);
  const bf = useAsync(() => bowlingInnings(f, 8), [key]);
  const tstats = useAsync(() => teamStats(f), [key]);
  const mb = useAsync(() => matchBreakdown(f), [key]);
  const comm = useAsync(() => community({ from: f.from, to: f.to, role: cf.role, countryId: cf.countryId, playerId: f.playerId }), [key, cf.role, cf.countryId]);
  const overview = useAsync(teamDemandOverview, []);
  const demand = useAsync(() => (demandTeam ? teamDemand(Number(demandTeam)) : Promise.resolve([])), [demandTeam]);
  const vtrend = useAsync(() => valuationTrend(f.playerId ? Number(f.playerId) : null), [f.playerId]);

  const pl = leaders.data ?? [];
  const topRuns = [...pl].sort((a, b) => b.runs - a.runs).filter((r) => r.runs > 0).slice(0, 8);
  const topWkts = [...pl].sort((a, b) => b.wickets - a.wickets).filter((r) => r.wickets > 0).slice(0, 8);
  const avgs = [...pl].filter((r) => r.batting_average !== null).sort((a, b) => b.batting_average - a.batting_average).slice(0, 8);
  const econ = [...pl].filter((r) => r.economy !== null && r.bowl_balls >= 12).sort((a, b) => a.economy - b.economy).slice(0, 8);
  const cd = comm.data;

  return (
    <div>
      <PageHeader title="Analytics" subtitle="Every chart below is calculated by the database using your filters" />
      <div className="card mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="From"><TextInput type="date" value={f.from ?? ''} onChange={set('from')} /></Field>
        <Field label="To"><TextInput type="date" value={f.to ?? ''} onChange={set('to')} /></Field>
        <Field label="Format"><Select value={f.formatId ?? ''} onChange={set('formatId')} placeholder="All" options={opts(formats.data, (x) => x.format_id, (x) => x.format_name)} /></Field>
        <Field label="Tournament"><Select value={f.tournamentId ?? ''} onChange={set('tournamentId')} placeholder="All" options={opts(tournaments.data, (x) => x.tournament_id, (x) => x.tournament_name)} /></Field>
        <Field label="Season"><Select value={f.seasonId ?? ''} onChange={set('seasonId')} placeholder="All" options={opts(seasonOpts, (x) => x.season_id, (x) => x.season_name)} /></Field>
        <Field label="Team"><Select value={f.teamId ?? ''} onChange={set('teamId')} placeholder="All" options={opts(teams.data, (x) => x.team_id, (x) => x.team_name)} /></Field>
        <Field label="Player"><Select value={f.playerId ?? ''} onChange={set('playerId')} placeholder="All" options={opts(players.data, (x) => x.player_id, (x) => x.full_name)} /></Field>
        <div className="flex items-end"><button className="btn-secondary w-full" onClick={() => setF({})}>Clear filters</button></div>
      </div>
      <Tabs value={tab} onChange={setTab} tabs={[{ id: 'players', label: 'Players' }, { id: 'teams', label: 'Teams' }, { id: 'matches', label: 'Matches' }, { id: 'community', label: 'Community' }, { id: 'demand', label: 'Franchise demand' }]} />

      {tab === 'players' && (
        <div className="space-y-4"><AsyncView state={leaders}>{() => (
          <div className="grid gap-4 lg:grid-cols-2">
            <ChartCard title="Top run scorers" empty={!topRuns.length}><ResponsiveContainer><BarChart data={topRuns}>{grid}<XAxis dataKey="player_name" {...axisProps} interval={0} angle={-20} textAnchor="end" height={60} /><YAxis {...axisProps} /><Tooltip {...tooltipStyle} /><Bar dataKey="runs" fill="#10b981" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></ChartCard>
            <ChartCard title="Top wicket takers" empty={!topWkts.length}><ResponsiveContainer><BarChart data={topWkts}>{grid}<XAxis dataKey="player_name" {...axisProps} interval={0} angle={-20} textAnchor="end" height={60} /><YAxis allowDecimals={false} {...axisProps} /><Tooltip {...tooltipStyle} /><Bar dataKey="wickets" fill="#38bdf8" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></ChartCard>
            <ChartCard title="Batting averages" empty={!avgs.length}><ResponsiveContainer><BarChart data={avgs}>{grid}<XAxis dataKey="player_name" {...axisProps} interval={0} angle={-20} textAnchor="end" height={60} /><YAxis {...axisProps} /><Tooltip {...tooltipStyle} /><Bar dataKey="batting_average" name="Average" fill="#a78bfa" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></ChartCard>
            <ChartCard title="Best economy rates" subtitle="Minimum 2 overs bowled" empty={!econ.length}><ResponsiveContainer><BarChart data={econ}>{grid}<XAxis dataKey="player_name" {...axisProps} interval={0} angle={-20} textAnchor="end" height={60} /><YAxis {...axisProps} /><Tooltip {...tooltipStyle} /><Bar dataKey="economy" name="Economy" fill="#f59e0b" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></ChartCard>
            <div className="card lg:col-span-2"><h3 className="mb-2 text-sm font-semibold text-white">Batting and bowling table</h3>
              {pl.length === 0 ? <EmptyState title="No performances match these filters" /> : <div className="table-wrap"><table className="tbl"><thead><tr><th>Player</th><th className="text-right">Runs</th><th className="text-right">Avg</th><th className="text-right">SR</th><th className="text-right">Wkts</th><th className="text-right">Econ</th><th className="text-right">Bowl avg</th></tr></thead><tbody>
                {[...pl].sort((a, b) => b.runs - a.runs).slice(0, 20).map((r) => <tr key={r.player_id}><td>{r.player_name}</td><td className="text-right tabular-nums">{r.runs}</td><td className="text-right tabular-nums">{num(r.batting_average)}</td><td className="text-right tabular-nums">{num(r.strike_rate)}</td><td className="text-right tabular-nums">{r.wickets}</td><td className="text-right tabular-nums">{num(r.economy)}</td><td className="text-right tabular-nums">{num(r.bowling_average)}</td></tr>)}</tbody></table></div>}</div>
            <div className="card"><h3 className="mb-2 text-sm font-semibold text-white">Highest individual scores</h3><AsyncView state={hs} isEmpty={(d) => d.length === 0}>{(d) => <ul className="divide-y divide-navy-700 text-sm">{d.map((r, i) => <li key={i} className="flex justify-between py-1.5"><span>{r.player_name} <span className="text-slate-500">({r.team})</span></span><span className="tabular-nums">{r.runs}{r.is_out ? '' : '*'} ({r.balls_faced})</span></li>)}</ul>}</AsyncView></div>
            <div className="card"><h3 className="mb-2 text-sm font-semibold text-white">Best bowling figures</h3><AsyncView state={bf} isEmpty={(d) => d.length === 0}>{(d) => <ul className="divide-y divide-navy-700 text-sm">{d.map((r, i) => <li key={i} className="flex justify-between py-1.5"><span>{r.player_name} <span className="text-slate-500">({r.team})</span></span><span className="tabular-nums">{r.wickets}/{r.runs_conceded}</span></li>)}</ul>}</AsyncView></div>
          </div>)}</AsyncView></div>)}

      {tab === 'teams' && (
        <AsyncView state={tstats} isEmpty={(d) => d.length === 0} emptyTitle="No team results match these filters">{(d) => (
          <div className="space-y-4"><div className="grid gap-4 lg:grid-cols-2">
            <ChartCard title="Wins, losses and draws"><ResponsiveContainer><BarChart data={d}>{grid}<XAxis dataKey="short_name" {...axisProps} /><YAxis allowDecimals={false} {...axisProps} /><Tooltip {...tooltipStyle} /><Legend /><Bar dataKey="wins" fill="#10b981" name="Wins" /><Bar dataKey="losses" fill="#fb7185" name="Losses" /><Bar dataKey="draws" fill="#38bdf8" name="Draws" /></BarChart></ResponsiveContainer></ChartCard>
            <ChartCard title="Runs scored and wickets taken"><ResponsiveContainer><BarChart data={d}>{grid}<XAxis dataKey="short_name" {...axisProps} /><YAxis {...axisProps} /><Tooltip {...tooltipStyle} /><Legend /><Bar dataKey="runs_scored" fill="#f59e0b" name="Runs scored" /><Bar dataKey="wickets_taken" fill="#a78bfa" name="Wickets taken" /></BarChart></ResponsiveContainer></ChartCard></div>
            <div className="table-wrap"><table className="tbl"><thead><tr><th>Team</th><th className="text-right">P</th><th className="text-right">W</th><th className="text-right">L</th><th className="text-right">D</th><th className="text-right">T</th><th className="text-right">NR</th><th className="text-right">Win %</th><th className="text-right">Runs</th><th className="text-right">Wkts</th></tr></thead><tbody>
              {d.map((r) => <tr key={r.team_id}><td>{r.team_name}</td><td className="text-right tabular-nums">{r.matches}</td><td className="text-right tabular-nums">{r.wins}</td><td className="text-right tabular-nums">{r.losses}</td><td className="text-right tabular-nums">{r.draws}</td><td className="text-right tabular-nums">{r.ties}</td><td className="text-right tabular-nums">{r.no_results}</td><td className="text-right tabular-nums">{num(r.win_pct, 1)}</td><td className="text-right tabular-nums">{r.runs_scored}</td><td className="text-right tabular-nums">{r.wickets_taken}</td></tr>)}</tbody></table></div></div>)}</AsyncView>)}

      {tab === 'matches' && (
        <AsyncView state={mb}>{(d) => (
          <div className="grid gap-4 lg:grid-cols-2">
            <ChartCard title="Matches by format" empty={!d.by_format.length}><ResponsiveContainer><PieChart><Pie data={d.by_format} dataKey="count" nameKey="name" outerRadius={90} label>{d.by_format.map((_: unknown, i: number) => <Cell key={i} fill={CHART_COLORS[i % 8]} />)}</Pie><Tooltip {...tooltipStyle} /><Legend /></PieChart></ResponsiveContainer></ChartCard>
            <ChartCard title="Matches by status" empty={!d.by_status.length}><ResponsiveContainer><BarChart data={d.by_status}>{grid}<XAxis dataKey="name" {...axisProps} /><YAxis allowDecimals={false} {...axisProps} /><Tooltip {...tooltipStyle} /><Bar dataKey="count" fill="#38bdf8" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></ChartCard>
            <ChartCard title="Matches by tournament" empty={!d.by_tournament.length}><ResponsiveContainer><BarChart data={d.by_tournament} layout="vertical" margin={{ left: 60 }}><CartesianGrid stroke="#1b2b52" horizontal={false} /><XAxis type="number" allowDecimals={false} {...axisProps} /><YAxis type="category" dataKey="name" width={150} {...axisProps} /><Tooltip {...tooltipStyle} /><Bar dataKey="count" fill="#10b981" radius={[0, 4, 4, 0]} /></BarChart></ResponsiveContainer></ChartCard>
            <ChartCard title="Matches by venue" empty={!d.by_venue.length}><ResponsiveContainer><BarChart data={d.by_venue} layout="vertical" margin={{ left: 60 }}><CartesianGrid stroke="#1b2b52" horizontal={false} /><XAxis type="number" allowDecimals={false} {...axisProps} /><YAxis type="category" dataKey="name" width={150} {...axisProps} /><Tooltip {...tooltipStyle} /><Bar dataKey="count" fill="#f59e0b" radius={[0, 4, 4, 0]} /></BarChart></ResponsiveContainer></ChartCard>
            <div className="lg:col-span-2"><ChartCard title="Results by season" empty={!d.results_by_season.length}><ResponsiveContainer><BarChart data={d.results_by_season}>{grid}<XAxis dataKey="name" {...axisProps} /><YAxis allowDecimals={false} {...axisProps} /><Tooltip {...tooltipStyle} /><Legend /><Bar dataKey="wins" stackId="a" fill="#10b981" name="Decided" /><Bar dataKey="ties" stackId="a" fill="#38bdf8" name="Ties" /><Bar dataKey="draws" stackId="a" fill="#a78bfa" name="Draws" /><Bar dataKey="no_results" stackId="a" fill="#f59e0b" name="No result" /></BarChart></ResponsiveContainer></ChartCard></div>
          </div>)}</AsyncView>)}

      {tab === 'community' && (
        <div className="space-y-4">
          <div className="card grid gap-3 sm:grid-cols-2"><Field label="Player role"><Select value={cf.role} onChange={(e) => setCf((s) => ({ ...s, role: e.target.value }))} placeholder="All roles" options={ROLES} /></Field>
            <Field label="Player country"><Select value={cf.countryId} onChange={(e) => setCf((s) => ({ ...s, countryId: e.target.value }))} placeholder="All countries" options={opts(countries.data, (c) => c.country_id, (c) => c.country_name)} /></Field>
            <p className="text-xs text-slate-500 sm:col-span-2">Date range, and player filters above also apply (campaign start date).</p></div>
          <AsyncView state={comm}>{() => cd && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4"><StatCard label="Active campaigns" value={cd.active_campaigns} /><StatCard label="Closed campaigns" value={cd.closed_campaigns} tone="blue" /><StatCard label="Participants" value={cd.total_participants} tone="amber" /><StatCard label="Valuations" value={cd.total_valuations} tone="rose" /></div>
              <div className="grid gap-4 lg:grid-cols-2">
                <ChartCard title="Most-valued players" subtitle="Average valuation" empty={!cd.most_valued.length}><ResponsiveContainer><BarChart data={cd.most_valued} layout="vertical" margin={{ left: 40 }}><CartesianGrid stroke="#1b2b52" horizontal={false} /><XAxis type="number" {...axisProps} /><YAxis type="category" dataKey="player_name" width={120} {...axisProps} /><Tooltip {...tooltipStyle} formatter={(v: number) => money(v)} /><Bar dataKey="avg_valuation" name="Average" fill="#10b981" radius={[0, 4, 4, 0]} /></BarChart></ResponsiveContainer></ChartCard>
                <ChartCard title="Demand by role" subtitle="Number of valuations" empty={!cd.by_role.length}><ResponsiveContainer><PieChart><Pie data={cd.by_role} dataKey="valuations" nameKey="name" outerRadius={90} label>{cd.by_role.map((_: unknown, i: number) => <Cell key={i} fill={CHART_COLORS[i % 8]} />)}</Pie><Tooltip {...tooltipStyle} /><Legend /></PieChart></ResponsiveContainer></ChartCard>
                <ChartCard title="Campaign participation" empty={!cd.campaigns.length}><ResponsiveContainer><BarChart data={cd.campaigns}>{grid}<XAxis dataKey="player_name" {...axisProps} /><YAxis allowDecimals={false} {...axisProps} /><Tooltip {...tooltipStyle} /><Bar dataKey="participants" fill="#a78bfa" name="Participants" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></ChartCard>
                <ChartCard title="Average valuation comparison" empty={!cd.campaigns.length}><ResponsiveContainer><BarChart data={cd.campaigns}>{grid}<XAxis dataKey="player_name" {...axisProps} /><YAxis {...axisProps} /><Tooltip {...tooltipStyle} formatter={(v: number) => money(v)} /><Legend /><Bar dataKey="avg_valuation" fill="#10b981" name="Average" /><Bar dataKey="median_valuation" fill="#38bdf8" name="Median" /></BarChart></ResponsiveContainer></ChartCard>
                <ChartCard title="Valuation range per campaign" subtitle="Lowest and highest submitted" empty={!cd.campaigns.length}><ResponsiveContainer><BarChart data={cd.campaigns}>{grid}<XAxis dataKey="player_name" {...axisProps} /><YAxis {...axisProps} /><Tooltip {...tooltipStyle} formatter={(v: number) => money(v)} /><Legend /><Bar dataKey="min_valuation" fill="#f59e0b" name="Lowest" /><Bar dataKey="max_valuation" fill="#fb7185" name="Highest" /></BarChart></ResponsiveContainer></ChartCard>
                <ChartCard title="Valuation trend over time" subtitle="Daily average of submitted valuations" empty={!cd.trend.length}><ResponsiveContainer><LineChart data={cd.trend}>{grid}<XAxis dataKey="day" {...axisProps} /><YAxis {...axisProps} /><Tooltip {...tooltipStyle} formatter={(v: number) => money(v)} /><Line type="monotone" dataKey="avg_valuation" name="Average" stroke="#10b981" strokeWidth={2} dot /></LineChart></ResponsiveContainer></ChartCard>
              </div></div>)}</AsyncView>
        </div>)}

      {tab === 'demand' && (
        <div className="space-y-4">
          <p className="card text-sm text-slate-300">Demand is shown only for users who explicitly selected a franchise of interest when submitting a valuation. It describes community interest, not purchases or signings.</p>
          <div className="grid gap-4 lg:grid-cols-2">
            <ChartCard title="Interested participants by franchise" empty={!(overview.data ?? []).length}><ResponsiveContainer><BarChart data={overview.data ?? []}>{grid}<XAxis dataKey="short_name" {...axisProps} /><YAxis allowDecimals={false} {...axisProps} /><Tooltip {...tooltipStyle} /><Bar dataKey="interested" name="Interested users" fill="#a78bfa" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></ChartCard>
            <ChartCard title="Valuation trend" subtitle={f.playerId ? 'Selected player' : 'All players'} empty={!(vtrend.data ?? []).length}><ResponsiveContainer><LineChart data={vtrend.data ?? []}>{grid}<XAxis dataKey="day" {...axisProps} /><YAxis {...axisProps} /><Tooltip {...tooltipStyle} formatter={(v: number) => money(v)} /><Line type="monotone" dataKey="avg_valuation" stroke="#38bdf8" strokeWidth={2} dot /></LineChart></ResponsiveContainer></ChartCard>
          </div>
          <div className="card"><div className="mb-3 max-w-sm"><Field label="Franchise"><Select value={demandTeam} onChange={(e) => setDemandTeam(e.target.value)} placeholder="Choose a franchise" options={opts((teams.data ?? []).filter((t) => t.team_type === 'Franchise'), (t) => t.team_id, (t) => t.team_name)} /></Field></div>
            {!demandTeam ? <EmptyState title="Select a franchise to see player interest" /> : (
              <AsyncView state={demand} isEmpty={(d) => d.length === 0} emptyTitle="No participants have selected this franchise yet">{(d) => (
                <div className="space-y-4"><div className="h-64"><ResponsiveContainer><BarChart data={d}>{grid}<XAxis dataKey="player_name" {...axisProps} /><YAxis allowDecimals={false} {...axisProps} /><Tooltip {...tooltipStyle} /><Bar dataKey="interested" name="Interested" fill="#10b981" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div>
                  <div className="table-wrap"><table className="tbl"><thead><tr><th>Player</th><th>Role</th><th className="text-right">Interested</th><th className="text-right">Average</th><th className="text-right">Lowest</th><th className="text-right">Highest</th></tr></thead><tbody>
                    {d.map((r) => <tr key={r.player_id}><td>{r.player_name}</td><td>{r.playing_role}</td><td className="text-right tabular-nums">{r.interested}</td><td className="text-right tabular-nums">{money(r.avg_valuation)}</td><td className="text-right tabular-nums">{money(r.min_valuation)}</td><td className="text-right tabular-nums">{money(r.max_valuation)}</td></tr>)}</tbody></table></div></div>)}</AsyncView>)}</div>
        </div>)}
    </div>
  );
}
