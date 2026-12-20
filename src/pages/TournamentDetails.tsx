import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AsyncView, Badge, EmptyState, Field, KeyValue, PageHeader, Select } from '../components/common/ui';
import { MatchCard } from '../components/matches/MatchCard';
import { useAsync } from '../hooks/useAsync';
import { getSeasons, getStandings, getTopBatters, getTopBowlers, getTournament, getTournamentMatches } from '../services/tournaments';
import { dateFmt, num } from '../utils/format';

export default function TournamentDetails() {
  const id = Number(useParams().id);
  const [seasonId, setSeasonId] = useState<number | null>(null);
  const tournament = useAsync(() => getTournament(id), [id]);
  const seasons = useAsync(() => getSeasons(id), [id]);
  const sid = seasonId ?? seasons.data?.[0]?.season_id ?? null;
  const matches = useAsync(() => getTournamentMatches(id, sid), [id, sid]);
  const standings = useAsync(() => (sid ? getStandings(sid) : Promise.resolve([])), [sid]);
  const batters = useAsync(() => getTopBatters(id, sid), [id, sid]);
  const bowlers = useAsync(() => getTopBowlers(id, sid), [id, sid]);

  return (
    <AsyncView state={tournament}>{(t) => !t ? <EmptyState title="Tournament not found" /> : (
      <div className="space-y-5">
        <PageHeader title={t.tournament_name} />
        <div className="card space-y-3"><KeyValue items={[['Type', t.tournament_type], ['Format', t.format?.format_name], ['Country', t.country?.country_name ?? 'Multiple']]} />{t.description && <p className="text-sm text-slate-300">{t.description}</p>}</div>

        <AsyncView state={seasons} isEmpty={(d) => d.length === 0} emptyTitle="No seasons created yet">{(ss) => (
          <>
            <div className="card flex flex-wrap items-end gap-4"><div className="w-56"><Field label="Season"><Select value={String(sid ?? '')} onChange={(e) => setSeasonId(Number(e.target.value))} options={ss.map((s) => ({ value: s.season_id, label: s.season_name }))} /></Field></div>
              {ss.filter((s) => s.season_id === sid).map((s) => <div key={s.season_id} className="flex items-center gap-3 text-sm text-slate-300"><Badge text={s.status} /><span>{dateFmt(s.start_date)} - {dateFmt(s.end_date)}</span></div>)}</div>

            <div className="card"><h3 className="mb-2 text-sm font-semibold text-white">Points table</h3>
              <AsyncView state={standings} isEmpty={(d) => d.length === 0} emptyTitle="No teams in this season yet">{(rows) => {
                const included = rows[0]?.matches_included ?? 0; const total = rows[0]?.matches_total ?? 0;
                const any = rows.some((r) => r.matches_included > 0);
                return !any ? <EmptyState title="No completed, verified results yet" hint="The table is calculated only from completed matches with a recorded result." /> : (
                  <>
                    <div className="table-wrap"><table className="tbl"><thead><tr><th>#</th><th>Team</th><th className="text-right">P</th><th className="text-right">W</th><th className="text-right">L</th><th className="text-right">T</th><th className="text-right">D</th><th className="text-right">NR</th><th className="text-right">NRR</th><th className="text-right">Pts</th></tr></thead><tbody>
                      {rows.map((r, i) => <tr key={r.team_id}><td>{i + 1}</td><td><Link className="hover:underline" to={`/teams/${r.team_id}`}>{r.team_name}</Link></td><td className="text-right tabular-nums">{r.played}</td><td className="text-right tabular-nums">{r.won}</td><td className="text-right tabular-nums">{r.lost}</td><td className="text-right tabular-nums">{r.tied}</td><td className="text-right tabular-nums">{r.drawn}</td><td className="text-right tabular-nums">{r.no_result}</td><td className="text-right tabular-nums">{r.net_run_rate === null ? '-' : num(r.net_run_rate, 3)}</td><td className="text-right font-semibold tabular-nums">{r.points}</td></tr>)}</tbody></table></div>
                    <p className="mt-2 text-xs text-slate-500">Based on {Math.max(...rows.map((r) => r.matches_included), included)} of {total} matches with verified results. Limited-overs: 2 pts win, 1 pt tie/no result. Multi-day: 12 / 6 / 4.</p>
                  </>);
              }}</AsyncView></div>

            <div className="grid gap-4 lg:grid-cols-2">
              <div className="card"><h3 className="mb-2 text-sm font-semibold text-white">Top run scorers</h3>
                <AsyncView state={batters} isEmpty={(d) => d.length === 0}>{(d) => <ul className="divide-y divide-navy-700 text-sm">{d.map((r) => <li key={r.player_id} className="flex justify-between py-1.5"><Link className="hover:underline" to={`/players/${r.player_id}`}>{r.player_name}</Link><span className="tabular-nums">{r.runs} <span className="text-slate-500">({r.innings} inns)</span></span></li>)}</ul>}</AsyncView></div>
              <div className="card"><h3 className="mb-2 text-sm font-semibold text-white">Top wicket takers</h3>
                <AsyncView state={bowlers} isEmpty={(d) => d.length === 0}>{(d) => <ul className="divide-y divide-navy-700 text-sm">{d.map((r) => <li key={r.player_id} className="flex justify-between py-1.5"><Link className="hover:underline" to={`/players/${r.player_id}`}>{r.player_name}</Link><span className="tabular-nums">{r.wickets} <span className="text-slate-500">({r.runs_conceded} runs)</span></span></li>)}</ul>}</AsyncView></div>
            </div>

            <section><h2 className="mb-2 text-base font-semibold text-white">Matches & results</h2>
              <AsyncView state={matches} isEmpty={(d) => d.length === 0} emptyTitle="No matches in this season">{(d) => (
                <><p className="mb-2 text-xs text-slate-500">Participating teams: {Array.from(new Map(d.flatMap((m) => m.teams).map((t) => [t.team_id, t.team_name])).values()).join(', ')}</p>
                  <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{d.map((m) => <MatchCard key={m.match_id} m={m} />)}</div></>)}</AsyncView></section>
          </>)}</AsyncView>
      </div>)}</AsyncView>
  );
}
