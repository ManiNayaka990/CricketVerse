import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { getMatchBundle, MatchBundle } from '../../services/matches';
import { useAsync } from '../../hooks/useAsync';
import { Binding, useRealtime } from '../../hooks/useRealtime';
import { AsyncView, Badge, EmptyState, Tabs } from '../common/ui';
import { ballLabel, computeScoringState, Delivery, oversFromBalls, runRate } from '../../utils/cricket';
import { dateFmt, num } from '../../utils/format';
import type { BattingRow } from '../../types';

function dismissalText(row: BattingRow, ds: Delivery[], names: Record<number, string>): string {
  if (!row.is_out) return 'not out';
  const d = ds.find((x) => !x.voided && x.is_wicket && x.dismissed_player_id === row.player_id);
  if (!d) return row.dismissal_type ?? 'out';
  const b = names[d.bowler_id] ?? '?';
  const f = d.fielder_id ? names[d.fielder_id] ?? '?' : null;
  switch (d.dismissal_type) {
    case 'bowled': return `b ${b}`;
    case 'caught': return `c ${f} b ${b}`;
    case 'caught and bowled': return `c & b ${b}`;
    case 'lbw': return `lbw b ${b}`;
    case 'stumped': return `st ${f} b ${b}`;
    case 'run out': return f ? `run out (${f})` : 'run out';
    case 'hit wicket': return `hit wicket b ${b}`;
    default: return d.dismissal_type ?? 'out';
  }
}

const chip = (d: Delivery) =>
  d.is_wicket ? 'bg-red-600 text-white' : d.batter_runs === 6 ? 'bg-violet-600 text-white' : d.batter_runs === 4 && d.is_boundary ? 'bg-emerald-600 text-white'
  : d.extra_type ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40' : 'bg-navy-700 text-slate-200';

export function MatchScorecard({ matchId, live = false, onData }: { matchId: number; live?: boolean; onData?: (b: MatchBundle) => void }) {
  const state = useAsync(() => getMatchBundle(matchId), [matchId]);
  const bundle = state.data;
  const [tab, setTab] = useState<string>('');

  const bindings = useMemo<Binding[]>(() => {
    const b: Binding[] = [{ table: 'matches', filter: `match_id=eq.${matchId}` }, { table: 'innings', filter: `match_id=eq.${matchId}` }];
    bundle?.innings.forEach((i) => b.push({ table: 'deliveries', filter: `innings_id=eq.${i.innings_id}` }));
    return b;
  }, [matchId, bundle?.innings.map((i) => i.innings_id).join(',')]);
  useRealtime(`match-${matchId}`, bindings, state.reload, live || bundle?.match.status === 'Live');

  useEffect(() => { if (bundle) onData?.(bundle); /* eslint-disable-next-line */ }, [bundle]);
  useEffect(() => {
    if (bundle && bundle.innings.length && !bundle.innings.some((i) => String(i.innings_id) === tab)) {
      const active = bundle.innings.find((i) => i.innings_status === 'In Progress') ?? bundle.innings[bundle.innings.length - 1];
      setTab(String(active.innings_id));
    }
  }, [bundle, tab]);

  return (
    <AsyncView state={state}>
      {(b) => {
        if (!b) return <EmptyState title="Match not found" />;
        const m = b.match;
        const teamName = (id: number) => m.teams.find((t) => t.team_id === id)?.team_name ?? 'Team';
        const inn = b.innings.find((i) => String(i.innings_id) === tab);
        const ds = inn ? b.deliveries.filter((d) => d.innings_id === inn.innings_id) : [];
        const st = computeScoringState(ds);
        const first = b.innings.find((i) => i.innings_number === 1);
        const target = m.max_overs && inn?.innings_number === 2 && first ? first.total_runs + 1 : null;
        const ballsLeft = m.max_overs && inn ? m.max_overs * 6 - inn.legal_balls : null;
        const rows = inn ? b.batting.filter((x) => x.innings_id === inn.innings_id) : [];
        const order = new Map<number, number>();
        ds.filter((d) => !d.voided).forEach((d, i) => { [d.striker_id, d.non_striker_id].forEach((p) => { if (!order.has(p)) order.set(p, i * 2 + (p === d.striker_id ? 0 : 1)); }); });
        const batters = [...rows].sort((x, y) => (order.get(x.player_id) ?? 999) - (order.get(y.player_id) ?? 999));
        const bowlers = inn ? b.bowling.filter((x) => x.innings_id === inn.innings_id) : [];
        const fows = inn ? b.fow.filter((f) => f.innings_id === inn.innings_id) : [];
        const batStat = (id: number | null) => rows.find((r) => r.player_id === id);
        const bowlerNow = st.lastDelivery ? b.bowling.find((x) => x.innings_id === inn?.innings_id && x.player_id === st.lastDelivery!.bowler_id) : undefined;

        return (
          <div className="space-y-4">
            <div className="card">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-slate-400">{m.tournament_name ?? 'Bilateral'} {m.season_name ? `· ${m.season_name}` : ''}{m.match_number ? ` · Match ${m.match_number}` : ''} · {m.format_name}</p>
                <Badge text={m.status} />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {m.teams.map((t) => {
                  const is = b.innings.filter((i) => i.batting_team_id === t.team_id);
                  return (
                    <div key={t.team_id} className="rounded-lg bg-navy-800 p-3">
                      <Link to={`/teams/${t.team_id}`} className={`text-sm hover:underline ${m.winner_team_id === t.team_id ? 'font-semibold text-white' : 'text-slate-200'}`}>{t.team_name}</Link>
                      <p className="text-xl font-semibold tabular-nums text-white">{is.length ? is.map((i) => `${i.total_runs}/${i.wickets}`).join(' & ') : '-'}
                        <span className="ml-2 text-sm font-normal text-slate-400">{is.length ? `(${oversFromBalls(is[is.length - 1].legal_balls)} ov)` : ''}</span></p>
                    </div>
                  );
                })}
              </div>
              <div className="mt-3 space-y-1 text-sm text-slate-400">
                {m.result_summary && <p className="font-medium text-emerald-400">{m.result_summary}</p>}
                <p>{dateFmt(m.match_date)}{m.venue_name ? ` · ` : ''}{m.venue_id ? <Link className="hover:underline" to={`/venues/${m.venue_id}`}>{m.venue_name}{m.city ? `, ${m.city}` : ''}</Link> : null}</p>
                {m.toss_winner_team_id && <p>Toss: {teamName(m.toss_winner_team_id)} chose to {m.toss_decision}</p>}
              </div>
            </div>

            {b.innings.length === 0 ? <div className="card"><EmptyState title="Scoring has not started" hint="The scorecard will appear when the first ball is recorded." /></div> : (
              <>
                <Tabs value={tab} onChange={setTab} tabs={b.innings.map((i) => ({ id: String(i.innings_id), label: `${teamName(i.batting_team_id)} (${i.innings_number}${['st', 'nd', 'rd', 'th'][Math.min(i.innings_number, 4) - 1]} inns)` }))} />
                {inn && (
                  <div className="space-y-4">
                    <div className="card">
                      <div className="flex flex-wrap items-end justify-between gap-3">
                        <p className="text-3xl font-semibold tabular-nums text-white">{inn.total_runs}/{inn.wickets} <span className="text-base font-normal text-slate-400">({oversFromBalls(inn.legal_balls)} ov)</span></p>
                        <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-slate-300">
                          <span>CRR <b className="text-white">{num(runRate(inn.total_runs, inn.legal_balls))}</b></span>
                          {target !== null && inn.innings_status !== 'Completed' && ballsLeft !== null && ballsLeft > 0 && (<>
                            <span>Target <b className="text-white">{target}</b></span>
                            <span>Need <b className="text-white">{Math.max(0, target - inn.total_runs)}</b> from <b className="text-white">{ballsLeft}</b> balls</span>
                            <span>RRR <b className="text-white">{num(runRate(Math.max(0, target - inn.total_runs), ballsLeft))}</b></span></>)}
                          <Badge text={inn.innings_status} tone={inn.innings_status === 'In Progress' ? 'Live' : 'Completed'} />
                        </div>
                      </div>
                      {inn.innings_status === 'In Progress' && (
                        <div className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
                          <div className="rounded-lg bg-navy-800 p-3"><p className="label">At the crease</p>
                            {[st.striker, st.nonStriker].map((p, i) => p ? (
                              <p key={p} className="flex justify-between"><span>{b.names[p]}{i === 0 ? ' *' : ''}</span><span className="tabular-nums text-slate-300">{batStat(p)?.runs ?? 0} ({batStat(p)?.balls_faced ?? 0})</span></p>) : <p key={i} className="text-slate-500">New batter due</p>)}</div>
                          <div className="rounded-lg bg-navy-800 p-3"><p className="label">Bowler</p>
                            {st.lastDelivery ? <p className="flex justify-between"><span>{b.names[st.lastDelivery.bowler_id]}</span>
                              <span className="tabular-nums text-slate-300">{oversFromBalls(bowlerNow?.legal_balls ?? 0)}-{bowlerNow?.maidens ?? 0}-{bowlerNow?.runs_conceded ?? 0}-{bowlerNow?.wickets ?? 0}</span></p> : <p className="text-slate-500">-</p>}</div>
                        </div>
                      )}
                      {ds.length > 0 && (
                        <div className="mt-3"><p className="label">Recent deliveries</p>
                          <div className="flex flex-wrap gap-1.5">{ds.filter((d) => !d.voided).slice(-12).map((d) => (
                            <span key={d.delivery_id} title={`${d.over_number}.${d.ball_number}`} className={`inline-flex h-7 min-w-[1.75rem] items-center justify-center rounded-full px-1.5 text-xs font-semibold ${chip(d)}`}>{ballLabel(d)}</span>))}</div></div>
                      )}
                    </div>

                    <div className="table-wrap"><table className="tbl">
                      <thead><tr><th>Batter</th><th>Dismissal</th><th className="text-right">R</th><th className="text-right">B</th><th className="text-right">4s</th><th className="text-right">6s</th><th className="text-right">SR</th></tr></thead>
                      <tbody>{batters.map((r) => (
                        <tr key={r.player_id}><td className="font-medium text-white">{b.names[r.player_id]}</td><td className="text-slate-400">{dismissalText(r, ds, b.names)}</td>
                          <td className="text-right font-semibold tabular-nums">{r.runs}</td><td className="text-right tabular-nums">{r.balls_faced}</td>
                          <td className="text-right tabular-nums">{r.fours}</td><td className="text-right tabular-nums">{r.sixes}</td>
                          <td className="text-right tabular-nums">{r.balls_faced ? num((r.runs * 100) / r.balls_faced) : '-'}</td></tr>))}
                        <tr className="bg-navy-800/50"><td>Extras</td><td colSpan={6}>{inn.extras}</td></tr>
                        <tr className="bg-navy-800/50 font-semibold"><td>Total</td><td colSpan={6}>{inn.total_runs}/{inn.wickets} ({oversFromBalls(inn.legal_balls)} overs)</td></tr></tbody></table></div>

                    {fows.length > 0 && <div className="card text-sm"><p className="label">Fall of wickets</p>
                      <p className="text-slate-300">{fows.map((f) => `${f.score}-${f.wicket_no} (${b.names[f.player_id]}, ${f.overs} ov)`).join(', ')}</p></div>}

                    <div className="table-wrap"><table className="tbl">
                      <thead><tr><th>Bowler</th><th className="text-right">O</th><th className="text-right">M</th><th className="text-right">R</th><th className="text-right">W</th><th className="text-right">Econ</th><th className="text-right">Wd</th><th className="text-right">Nb</th></tr></thead>
                      <tbody>{bowlers.map((r) => (
                        <tr key={r.player_id}><td className="font-medium text-white">{b.names[r.player_id]}</td><td className="text-right tabular-nums">{oversFromBalls(r.legal_balls)}</td>
                          <td className="text-right tabular-nums">{r.maidens}</td><td className="text-right tabular-nums">{r.runs_conceded}</td><td className="text-right font-semibold tabular-nums">{r.wickets}</td>
                          <td className="text-right tabular-nums">{r.legal_balls ? num((r.runs_conceded * 6) / r.legal_balls) : '-'}</td>
                          <td className="text-right tabular-nums">{r.wides}</td><td className="text-right tabular-nums">{r.no_balls}</td></tr>))}</tbody></table></div>

                    <div className="card"><p className="label">Ball-by-ball commentary</p>
                      {ds.filter((d) => !d.voided).length === 0 ? <EmptyState title="No deliveries yet" /> : (
                        <ul className="max-h-96 divide-y divide-navy-700 overflow-y-auto text-sm">
                          {[...ds].filter((d) => !d.voided).reverse().map((d) => (
                            <li key={d.delivery_id} className="flex items-start gap-3 py-1.5">
                              <span className="w-12 shrink-0 tabular-nums text-slate-500">{d.over_number}.{d.ball_number}{d.is_legal ? '' : '*'}</span>
                              <span className={`inline-flex h-6 min-w-[1.5rem] shrink-0 items-center justify-center rounded-full px-1 text-xs font-semibold ${chip(d)}`}>{ballLabel(d)}</span>
                              <span className="text-slate-300">{b.names[d.bowler_id]} to {b.names[d.striker_id]}: {describe(d, b.names)}</span>
                            </li>))}</ul>)}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        );
      }}
    </AsyncView>
  );
}

function describe(d: Delivery, names: Record<number, string>): string {
  if (d.is_wicket) return `OUT! ${names[d.dismissed_player_id ?? 0] ?? ''} ${d.dismissal_type}${d.total_runs ? `, ${d.total_runs} run(s)` : ''}`;
  switch (d.extra_type) {
    case 'wide': return `wide, ${d.extra_runs} run(s)`;
    case 'noball': return `no-ball${d.batter_runs ? `, ${d.batter_runs} off the bat` : ''}`;
    case 'bye': return `${d.extra_runs} bye(s)`;
    case 'legbye': return `${d.extra_runs} leg-bye(s)`;
    default: return d.batter_runs === 0 ? 'no run' : d.batter_runs === 4 && d.is_boundary ? 'FOUR' : d.batter_runs === 6 ? 'SIX' : `${d.batter_runs} run${d.batter_runs > 1 ? 's' : ''}`;
  }
}
