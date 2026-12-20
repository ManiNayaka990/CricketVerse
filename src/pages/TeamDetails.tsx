import { Link, useParams } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AsyncView, Badge, EmptyState, KeyValue, PageHeader, StatCard, TeamLogo } from '../components/common/ui';
import { ChartCard, axisProps, tooltipStyle } from '../components/common/ChartCard';
import { MatchCard } from '../components/matches/MatchCard';
import { useAsync } from '../hooks/useAsync';
import { useAuth } from '../contexts/AuthContext';
import { getTeam, getTeamMatches, getTeamRoster, getTeamStats } from '../services/teams';
import { dateFmt, num } from '../utils/format';

export default function TeamDetails() {
  const id = Number(useParams().id);
  const { isAdmin } = useAuth();
  const team = useAsync(() => getTeam(id), [id]);
  const stats = useAsync(() => getTeamStats(id), [id]);
  const roster = useAsync(() => getTeamRoster(id), [id]);
  const matches = useAsync(() => getTeamMatches(id), [id]);

  return (
    <AsyncView state={team}>{(t) => !t ? <EmptyState title="Team not found" /> : (
      <div className="space-y-5">
        <PageHeader title={t.team_name} actions={isAdmin && <Link to="/admin?tab=squads" className="btn-secondary">Manage squad</Link>} />
        <div className="card flex items-center gap-4"><TeamLogo name={t.team_name} src={t.logo_url} size="h-16 w-16" />
          <KeyValue items={[['Short name', t.short_name], ['Type', <Badge key="b" text={t.team_type} />], ['Country', t.country?.country_name]]} /></div>

        <AsyncView state={stats}>{(s) => !s ? null : (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-7">
            <StatCard label="Played" value={s.matches_played} /><StatCard label="Wins" value={s.wins} /><StatCard label="Losses" value={s.losses} tone="rose" />
            <StatCard label="Draws" value={s.draws} tone="blue" /><StatCard label="Ties" value={s.ties} tone="blue" /><StatCard label="No result" value={s.no_results} tone="amber" />
            <StatCard label="Win %" value={s.win_percentage === null ? '-' : `${num(s.win_percentage, 1)}%`} /></div>)}</AsyncView>

        <AsyncView state={matches}>{(ms) => {
          const runs = [...ms].filter((m) => m.innings.some((i) => i.batting_team_id === id)).reverse()
            .map((m) => ({ d: dateFmt(m.match_date), runs: m.innings.filter((i) => i.batting_team_id === id).reduce((a, i) => a + i.total_runs, 0) }));
          const tours = Array.from(new Map(ms.filter((m) => m.tournament_id).map((m) => [`${m.tournament_id}-${m.season_id}`, m])).values());
          return (
            <div className="space-y-5">
              <div className="grid gap-4 lg:grid-cols-2">
                <ChartCard title="Runs scored per match" empty={runs.length === 0}><ResponsiveContainer><BarChart data={runs}><CartesianGrid stroke="#1b2b52" vertical={false} /><XAxis dataKey="d" {...axisProps} /><YAxis {...axisProps} /><Tooltip {...tooltipStyle} /><Bar dataKey="runs" fill="#10b981" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></ChartCard>
                <div className="card"><h3 className="mb-2 text-sm font-semibold text-white">Tournament participation</h3>
                  {tours.length === 0 ? <EmptyState title="No tournament matches" /> : <ul className="space-y-1 text-sm">{tours.map((m) => <li key={`${m.tournament_id}-${m.season_id}`}><Link className="hover:underline" to={`/tournaments/${m.tournament_id}`}>{m.tournament_name} <span className="text-slate-500">{m.season_name}</span></Link></li>)}</ul>}</div>
              </div>
              <section><h2 className="mb-2 text-base font-semibold text-white">Recent results</h2>
                {ms.length === 0 ? <EmptyState title="No matches recorded" /> : <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{ms.slice(0, 6).map((m) => <MatchCard key={m.match_id} m={m} />)}</div>}</section>
            </div>);
        }}</AsyncView>

        <div className="card"><h3 className="mb-2 text-sm font-semibold text-white">Players (recorded team history)</h3>
          <AsyncView state={roster} isEmpty={(d) => d.length === 0} emptyTitle="No players recorded for this team">{(d) => (
            <div className="table-wrap"><table className="tbl"><thead><tr><th>Player</th><th>Role</th><th>From</th><th>To</th></tr></thead><tbody>
              {d.map((r) => <tr key={r.history_id}><td><Link className="hover:underline" to={`/players/${r.player.player_id}`}>{r.player.full_name}</Link></td><td>{r.player.playing_role}</td><td>{dateFmt(r.start_date)}</td><td>{r.end_date ? dateFmt(r.end_date) : 'Present'}</td></tr>)}</tbody></table></div>)}</AsyncView></div>
      </div>)}</AsyncView>
  );
}
