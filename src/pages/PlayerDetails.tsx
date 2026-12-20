import { Link, useParams } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AsyncView, Avatar, Badge, EmptyState, KeyValue, PageHeader, StatCard } from '../components/common/ui';
import { ChartCard, axisProps, tooltipStyle } from '../components/common/ChartCard';
import { useAsync } from '../hooks/useAsync';
import { useAuth } from '../contexts/AuthContext';
import { getCareerStats, getPlayer, getPlayerHistory, getPlayerPerformances } from '../services/players';
import { age, dateFmt, num } from '../utils/format';

export default function PlayerDetails() {
  const id = Number(useParams().id);
  const { isAdmin } = useAuth();
  const player = useAsync(() => getPlayer(id), [id]);
  const history = useAsync(() => getPlayerHistory(id), [id]);
  const stats = useAsync(() => getCareerStats(id), [id]);
  const perf = useAsync(() => getPlayerPerformances(id), [id]);

  return (
    <AsyncView state={player}>{(p) => !p ? <EmptyState title="Player not found" /> : (
      <div className="space-y-5">
        <PageHeader title={p.full_name} actions={isAdmin && <Link to="/admin?tab=players" className="btn-secondary">Edit in Admin Console</Link>} />
        <div className="card flex flex-col gap-4 sm:flex-row">
          <Avatar name={p.full_name} src={p.profile_image} size="h-20 w-20 text-lg" />
          <div className="flex-1"><KeyValue items={[['Country', p.country?.country_name], ['Role', p.playing_role], ['Batting', p.batting_style], ['Bowling', p.bowling_style], ['Age', age(p.date_of_birth)], ['Status', p.is_active ? <Badge text="Active" /> : <Badge text="Inactive" />]]} /></div>
        </div>

        <AsyncView state={stats}>{(s) => (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <StatCard label="Matches" value={s.matches} /><StatCard label="Runs" value={s.batting?.runs ?? 0} tone="blue" />
              <StatCard label="Wickets" value={s.bowling?.wickets ?? 0} tone="amber" /><StatCard label="Catches" value={s.fielding?.catches ?? 0} tone="rose" />
            </div>
            <div className="grid gap-4 lg:grid-cols-3">
              <div className="card"><h3 className="mb-2 text-sm font-semibold text-white">Batting</h3>
                {!s.batting ? <EmptyState title="No batting record yet" /> : <KeyValue items={[['Innings', s.batting.innings], ['Runs', s.batting.runs], ['Highest', s.batting.highest_score], ['Average', num(s.batting.average)], ['Strike rate', num(s.batting.strike_rate)], ['Not outs', s.batting.not_outs], ['4s', s.batting.fours], ['6s', s.batting.sixes], ['100s / 50s', `${s.batting.hundreds} / ${s.batting.fifties}`]]} />}</div>
              <div className="card"><h3 className="mb-2 text-sm font-semibold text-white">Bowling</h3>
                {!s.bowling ? <EmptyState title="No bowling record yet" /> : <KeyValue items={[['Innings', s.bowling.innings], ['Overs', s.bowling.overs], ['Wickets', s.bowling.wickets], ['Runs', s.bowling.runs_conceded], ['Economy', num(s.bowling.economy)], ['Average', num(s.bowling.bowling_average)], ['Best', s.bowling.best_bowling], ['Maidens', s.bowling.maidens], ['5-wkt hauls', s.bowling.five_wicket_hauls]]} />}</div>
              <div className="card"><h3 className="mb-2 text-sm font-semibold text-white">Fielding</h3>
                <KeyValue items={[['Catches', s.fielding?.catches ?? 0], ['Stumpings', s.fielding?.stumpings ?? 0], ['Run outs', s.fielding?.run_outs ?? 0]]} />
                <p className="mt-3 text-xs text-slate-500">Statistics are calculated only from recorded matches.</p></div>
            </div>
          </div>)}</AsyncView>

        <AsyncView state={perf}>{(d) => (
          <div className="grid gap-4 lg:grid-cols-2">
            <ChartCard title="Runs per innings" empty={d.batting.length === 0}><ResponsiveContainer><BarChart data={d.batting.map((r, i) => ({ n: `${dateFmt(r.date)} #${i + 1}`, runs: r.runs }))}>
              <CartesianGrid stroke="#1b2b52" vertical={false} /><XAxis dataKey="n" hide /><YAxis {...axisProps} /><Tooltip {...tooltipStyle} /><Bar dataKey="runs" fill="#10b981" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></ChartCard>
            <ChartCard title="Wickets per innings" empty={d.bowling.length === 0}><ResponsiveContainer><BarChart data={d.bowling.map((r, i) => ({ n: `${dateFmt(r.date)} #${i + 1}`, wickets: r.wickets }))}>
              <CartesianGrid stroke="#1b2b52" vertical={false} /><XAxis dataKey="n" hide /><YAxis allowDecimals={false} {...axisProps} /><Tooltip {...tooltipStyle} /><Bar dataKey="wickets" fill="#38bdf8" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></ChartCard>
            <div className="card lg:col-span-2"><h3 className="mb-2 text-sm font-semibold text-white">Match appearances</h3>
              {d.batting.length + d.bowling.length === 0 ? <EmptyState title="No recorded appearances" /> : (
                <div className="table-wrap"><table className="tbl"><thead><tr><th>Date</th><th>Batting</th><th>Bowling</th><th /></tr></thead><tbody>
                  {Array.from(new Set([...d.batting, ...d.bowling].map((r) => r.match_id))).map((mid) => {
                    const b = d.batting.find((r) => r.match_id === mid); const w = d.bowling.find((r) => r.match_id === mid);
                    return <tr key={mid}><td>{dateFmt((b ?? w)!.date)}</td><td>{b ? `${b.runs}${b.is_out ? '' : '*'} (${b.balls_faced})` : '-'}</td><td>{w ? `${w.wickets}/${w.runs_conceded}` : '-'}</td><td><Link className="text-emerald-400 hover:underline" to={`/matches/${mid}`}>Scorecard</Link></td></tr>;
                  })}</tbody></table></div>)}</div>
          </div>)}</AsyncView>

        <div className="card"><h3 className="mb-2 text-sm font-semibold text-white">Team history</h3>
          <AsyncView state={history} isEmpty={(d) => d.length === 0} emptyTitle="No team history recorded">{(d) => (
            <div className="table-wrap"><table className="tbl"><thead><tr><th>Team</th><th>Type</th><th>From</th><th>To</th></tr></thead><tbody>
              {d.map((h) => <tr key={h.history_id}><td><Link className="hover:underline" to={`/teams/${h.team.team_id}`}>{h.team.team_name}</Link></td><td>{h.competition_type}</td><td>{dateFmt(h.start_date)}</td><td>{h.end_date ? dateFmt(h.end_date) : 'Present'}</td></tr>)}</tbody></table></div>)}</AsyncView></div>
      </div>)}</AsyncView>
  );
}
