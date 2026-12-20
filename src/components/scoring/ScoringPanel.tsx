import { useEffect, useMemo, useState } from 'react';
import { Undo2, ArrowLeftRight, Flag, Check } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { unwrap } from '../../services/common';
import { createInnings, getMatchBundle, getSquad, setMatchResult } from '../../services/matches';
import { endInnings, recordDelivery, voidLastDelivery } from '../../services/scoring';
import { useAsync } from '../../hooks/useAsync';
import { useRealtime } from '../../hooks/useRealtime';
import { useToast } from '../../contexts/ToastContext';
import { toUserMessage } from '../../utils/errors';
import { ballLabel, computeScoringState, DISMISSALS } from '../../utils/cricket';
import { AsyncView, Badge, Button, EmptyState, Field, Select, TextInput } from '../common/ui';
import { ConfirmDialog, Modal } from '../common/Modal';
import { RESULT_TYPES } from '../../utils/constants';
import type { MatchOverview } from '../../types';

const EXTRA_OPTIONS = [
  { value: '', label: 'No extra' }, { value: 'wide', label: 'Wide' }, { value: 'noball', label: 'No-ball' },
  { value: 'bye', label: 'Bye' }, { value: 'legbye', label: 'Leg-bye' },
];
const ALLOWED: Record<string, string[]> = {
  '': [...DISMISSALS], wide: ['stumped', 'run out', 'hit wicket'], noball: ['run out', 'obstructing the field', 'handled the ball', 'hit the ball twice'],
  bye: ['run out', 'obstructing the field', 'handled the ball'], legbye: ['run out', 'obstructing the field', 'handled the ball'],
};
const STRIKER_ONLY = ['bowled', 'caught', 'lbw', 'stumped', 'hit wicket', 'caught and bowled'];

export function ScoringPanel({ initialMatchId }: { initialMatchId?: number }) {
  const toast = useToast();
  const scorable = useAsync(() => unwrap<MatchOverview[]>(supabase.from('match_overview').select('*').in('status', ['Scheduled', 'Live']).order('match_date', { ascending: false }).limit(100)), []);
  const [matchId, setMatchId] = useState<string>(initialMatchId ? String(initialMatchId) : '');
  useEffect(() => { if (!matchId && scorable.data?.length) setMatchId(String(scorable.data[0].match_id)); }, [scorable.data, matchId]);

  const bundle = useAsync(() => (matchId ? getMatchBundle(Number(matchId)) : Promise.resolve(null)), [matchId]);
  useRealtime(`scoring-${matchId}`, matchId ? [{ table: 'innings', filter: `match_id=eq.${matchId}` }, { table: 'matches', filter: `match_id=eq.${matchId}` }] : [], bundle.reload, !!matchId);

  return (
    <div className="space-y-4">
      <div className="card max-w-xl"><Field label="Match to score">
        <Select value={matchId} onChange={(e) => setMatchId(e.target.value)} placeholder="Choose a scheduled or live match"
          options={(scorable.data ?? []).map((m) => ({ value: m.match_id, label: `${m.teams.map((t) => t.short_name).join(' v ')} · ${m.format_name} · ${m.match_date} · ${m.status}` }))} /></Field>
        {scorable.data && scorable.data.length === 0 && <p className="mt-2 text-sm text-slate-400">There are no scheduled or live matches. Create one in the Matches tab.</p>}</div>
      {matchId && (
        <AsyncView state={bundle}>{(b) => !b ? <EmptyState title="Match not found" /> : <Scorer key={matchId} b={b} reload={bundle.reload} onMatchesChanged={scorable.reload} />}</AsyncView>)}
    </div>
  );
}

function Scorer({ b, reload, onMatchesChanged }: { b: NonNullable<Awaited<ReturnType<typeof getMatchBundle>>>; reload: () => void; onMatchesChanged: () => void }) {
  const m = b.match;
  const current = [...b.innings].reverse().find((i) => i.innings_status !== 'Completed') ?? null;
  const open = m.status === 'Scheduled' || m.status === 'Live';

  return (
    <div className="space-y-4">
      <div className="card flex flex-wrap items-center justify-between gap-2">
        <div><p className="font-medium text-white">{m.teams.map((t) => t.team_name).join(' v ')}</p><p className="text-xs text-slate-400">{m.format_name} · {m.match_date}{m.max_overs ? ` · ${m.max_overs} overs` : ' · multi-day'}</p></div>
        <div className="flex items-center gap-2"><Badge text={m.status} />
          <ResultButton m={m} onDone={() => { reload(); onMatchesChanged(); }} /></div>
      </div>
      {!open && <p className="card text-sm text-amber-300">This match is {m.status.toLowerCase()}. Scoring is disabled. {m.status === 'Completed' && 'Use "Undo last ball" below only for corrections.'}</p>}
      {open && !current && <NewInnings b={b} onDone={() => { reload(); onMatchesChanged(); }} />}
      {current && open && <BallEntry b={b} inningsId={current.innings_id} reload={() => { reload(); onMatchesChanged(); }} />}
      {!open && b.innings.length > 0 && <UndoOnly b={b} reload={() => { reload(); onMatchesChanged(); }} />}
      {b.innings.length > 0 && <p className="text-xs text-slate-500">Innings recorded: {b.innings.map((i) => `#${i.innings_number} ${i.total_runs}/${i.wickets} (${i.innings_status})`).join(' · ')}</p>}
    </div>
  );
}

function NewInnings({ b, onDone }: { b: Props['b']; onDone: () => void }) {
  const toast = useToast();
  const m = b.match;
  const next = b.innings.length + 1;
  const maxInnings = m.max_overs ? 2 : 4;
  const tossBat = m.toss_winner_team_id ? (m.toss_decision === 'bat' ? m.toss_winner_team_id : m.teams.find((t) => t.team_id !== m.toss_winner_team_id)?.team_id) : m.teams[0]?.team_id;
  const lastBat = b.innings[b.innings.length - 1]?.batting_team_id;
  const suggested = next === 1 ? tossBat : m.max_overs ? m.teams.find((t) => t.team_id !== lastBat)?.team_id : (next % 2 === 1 ? tossBat : m.teams.find((t) => t.team_id !== tossBat)?.team_id);
  const [team, setTeam] = useState(String(suggested ?? ''));
  const [busy, setBusy] = useState(false);
  if (next > maxInnings) return <p className="card text-sm text-slate-300">All {maxInnings} innings of this format have been created. Set the match result with "Complete match".</p>;
  return (
    <div className="card max-w-xl space-y-3"><h3 className="text-sm font-semibold text-white">Start innings {next}</h3>
      <Field label="Batting team"><Select value={team} onChange={(e) => setTeam(e.target.value)} options={m.teams.map((t) => ({ value: t.team_id, label: t.team_name }))} /></Field>
      <Button loading={busy} disabled={!team} onClick={async () => {
        setBusy(true);
        try { await createInnings(m.match_id, Number(team), next); toast.success(`Innings ${next} created.`); onDone(); }
        catch (e) { toast.error(toUserMessage(e, 'Could not create the innings.')); } finally { setBusy(false); }
      }}>Create innings</Button></div>
  );
}
type Props = { b: NonNullable<Awaited<ReturnType<typeof getMatchBundle>>> };

function BallEntry({ b, inningsId, reload }: { b: Props['b']; inningsId: number; reload: () => void }) {
  const toast = useToast();
  const m = b.match;
  const inn = b.innings.find((i) => i.innings_id === inningsId)!;
  const ds = useMemo(() => b.deliveries.filter((d) => d.innings_id === inningsId), [b.deliveries, inningsId]);
  const st = useMemo(() => computeScoringState(ds), [ds]);
  const batSquad = useAsync(() => getSquad(inn.batting_team_id, m.match_date), [inn.batting_team_id, m.match_date]);
  const bowlSquad = useAsync(() => getSquad(inn.bowling_team_id, m.match_date), [inn.bowling_team_id, m.match_date]);
  const teamName = (id: number) => m.teams.find((t) => t.team_id === id)?.team_name ?? '';

  const [striker, setStriker] = useState(''); const [non, setNon] = useState(''); const [bowler, setBowler] = useState('');
  const [runs, setRuns] = useState(0); const [extra, setExtra] = useState(''); const [extraRuns, setExtraRuns] = useState(0);
  const [wicket, setWicket] = useState(false); const [dismissed, setDismissed] = useState(''); const [dType, setDType] = useState('bowled'); const [fielder, setFielder] = useState('');
  const [allRun, setAllRun] = useState(false);
  const [busy, setBusy] = useState(false);
  const [undoOpen, setUndoOpen] = useState(false); const [reason, setReason] = useState(''); const [endOpen, setEndOpen] = useState(false);

  // after every recorded ball, reset the entry form and pre-fill from the computed state
  useEffect(() => {
    setRuns(0); setExtra(''); setExtraRuns(0); setWicket(false); setDismissed(''); setFielder(''); setAllRun(false); setDType('bowled');
    setStriker(st.striker ? String(st.striker) : ''); setNon(st.nonStriker ? String(st.nonStriker) : '');
    setBowler((prev) => (st.mustBowler ? String(st.mustBowler) : prev && Number(prev) !== st.cannotBowl ? prev : ''));
    // eslint-disable-next-line
  }, [st.nextSequence, inningsId]);
  useEffect(() => { // keep a valid dismissed batter selected
    if (!wicket) return;
    if (STRIKER_ONLY.includes(dType)) setDismissed(striker); else if (!dismissed || ![striker, non].includes(dismissed)) setDismissed(striker);
    // eslint-disable-next-line
  }, [wicket, dType, striker, non]);

  const pick = (e: string) => {
    setExtra(e); setWicket(false);
    if (e === 'wide' || e === 'bye' || e === 'legbye') { setExtraRuns(1); setRuns(0); } else if (e === 'noball') setExtraRuns(1); else setExtraRuns(0);
  };
  const batters = (batSquad.data ?? []).filter((p) => !st.dismissed.includes(p.player_id));
  const bowlers = (bowlSquad.data ?? []).filter((p) => (st.mustBowler ? p.player_id === st.mustBowler : p.player_id !== st.cannotBowl));
  const nameOf = (id: string) => b.names[Number(id)] ?? batSquad.data?.find((p) => String(p.player_id) === id)?.full_name ?? bowlSquad.data?.find((p) => String(p.player_id) === id)?.full_name ?? '';
  const needsFielder = wicket && ['caught', 'stumped'].includes(dType);
  const ready = striker && non && bowler && striker !== non && (!wicket || dismissed) && (!needsFielder || fielder);
  const dTypes = ALLOWED[extra] ?? ALLOWED[''];
  const summary = `${nameOf(bowler) || '?'} to ${nameOf(striker) || '?'}: ${wicket ? `OUT (${dType})` : extra ? `${extra} ${extraRuns}${runs ? ` + ${runs} off the bat` : ''}` : runs === 0 ? 'dot ball' : `${runs} run${runs > 1 ? 's' : ''}`}`;

  const submit = async () => {
    if (!ready || busy) return;
    setBusy(true);
    try {
      const res = await recordDelivery({
        inningsId, expectedSequence: st.nextSequence, strikerId: Number(striker), nonStrikerId: Number(non), bowlerId: Number(bowler),
        batterRuns: runs, extraType: extra || null, extraRuns: extra ? extraRuns : 0, isWicket: wicket,
        dismissedPlayerId: wicket ? Number(dismissed) : null, dismissalType: wicket ? dType : null, fielderId: needsFielder || (wicket && dType === 'run out' && fielder) ? Number(fielder) : null, allRun,
      });
      toast.success(`Recorded. ${res.total_runs}/${res.wickets}${res.innings_status === 'Completed' ? ' - innings complete' : ''}`);
      reload();
    } catch (e) { toast.error(toUserMessage(e, 'The ball was not recorded. Nothing was changed.')); reload(); }
    finally { setBusy(false); }
  };

  const doUndo = async () => {
    setBusy(true);
    try { await voidLastDelivery(inningsId, reason); toast.success('Last ball removed and the scorecard was rebuilt.'); setUndoOpen(false); setReason(''); reload(); }
    catch (e) { toast.error(toUserMessage(e, 'Could not undo the last ball.')); } finally { setBusy(false); }
  };
  const doEnd = async () => {
    setBusy(true);
    try { await endInnings(inningsId); toast.success('Innings ended.'); setEndOpen(false); reload(); }
    catch (e) { toast.error(toUserMessage(e, 'Could not end the innings.')); } finally { setBusy(false); }
  };

  const squadMissing = batSquad.data && bowlSquad.data && (batSquad.data.length < 2 || bowlSquad.data.length < 2);
  const chips = ds.filter((d) => !d.voided).slice(-12);

  return (
    <div className="space-y-4">
      <div className="card"><div className="flex flex-wrap items-end justify-between gap-2">
        <div><p className="text-xs text-slate-400">Innings {inn.innings_number} · {teamName(inn.batting_team_id)} batting</p>
          <p className="text-3xl font-semibold tabular-nums text-white">{inn.total_runs}/{inn.wickets} <span className="text-base font-normal text-slate-400">({st.overs} ov)</span></p></div>
        <div className="flex flex-wrap gap-2"><Button variant="secondary" onClick={() => { setStriker(non); setNon(striker); }}><ArrowLeftRight className="h-4 w-4" />Swap strike</Button>
          <Button variant="secondary" disabled={ds.filter((d) => !d.voided).length === 0} onClick={() => setUndoOpen(true)}><Undo2 className="h-4 w-4" />Undo last ball</Button>
          <Button variant="secondary" disabled={inn.innings_status === 'Not Started'} onClick={() => setEndOpen(true)}><Flag className="h-4 w-4" />End innings</Button></div></div>
        <div className="mt-3 flex flex-wrap gap-1.5">{chips.length === 0 ? <span className="text-sm text-slate-500">No balls yet</span> : chips.map((d) => (
          <span key={d.delivery_id} className={`inline-flex h-7 min-w-[1.75rem] items-center justify-center rounded-full px-1.5 text-xs font-semibold ${d.is_wicket ? 'bg-red-600' : d.is_boundary ? 'bg-emerald-600' : d.extra_type ? 'bg-amber-500/25 text-amber-300' : 'bg-navy-700'}`}>{ballLabel(d)}</span>))}</div>
        <p className="mt-2 text-xs text-slate-500">Next: over {st.currentOver + 1}, legal ball {(st.legalBalls % 6) + 1}. {st.mustBowler ? 'The current bowler must finish the over.' : st.cannotBowl ? `${b.names[st.cannotBowl]} cannot bowl this over.` : ''}</p></div>

      {squadMissing && <p className="card text-sm text-amber-300">A squad for {teamName(inn.batting_team_id)} or {teamName(inn.bowling_team_id)} has fewer than 2 players on {m.match_date}. Add players in Admin Console - Squads (team history) first.</p>}

      <div className="card space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Striker"><Select value={striker} onChange={(e) => setStriker(e.target.value)} placeholder="Choose" options={batters.filter((p) => String(p.player_id) !== non).map((p) => ({ value: p.player_id, label: p.full_name }))} /></Field>
          <Field label="Non-striker"><Select value={non} onChange={(e) => setNon(e.target.value)} placeholder="Choose" options={batters.filter((p) => String(p.player_id) !== striker).map((p) => ({ value: p.player_id, label: p.full_name }))} /></Field>
          <Field label="Bowler"><Select value={bowler} onChange={(e) => setBowler(e.target.value)} placeholder="Choose" options={bowlers.filter((p) => ![striker, non].includes(String(p.player_id))).map((p) => ({ value: p.player_id, label: p.full_name }))} /></Field>
        </div>
        <div><span className="label">Runs off the bat</span><div className="flex flex-wrap gap-2">{[0, 1, 2, 3, 4, 5, 6].map((r) => (
          <button key={r} disabled={['wide', 'bye', 'legbye'].includes(extra) || wicket && dType !== 'run out'} onClick={() => setRuns(r)}
            className={`h-10 w-10 rounded-lg border text-sm font-semibold transition disabled:opacity-40 ${runs === r ? 'border-emerald-500 bg-emerald-600 text-white' : 'border-navy-600 bg-navy-800 hover:bg-navy-700'}`}>{r}</button>))}</div>
          {(runs === 4) && <label className="mt-2 flex items-center gap-2 text-xs text-slate-400"><input type="checkbox" checked={allRun} onChange={(e) => setAllRun(e.target.checked)} />All four were run (not a boundary)</label>}</div>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Extra"><Select value={extra} onChange={(e) => pick(e.target.value)} options={EXTRA_OPTIONS} /></Field>
          {extra && extra !== 'noball' && <Field label={extra === 'wide' ? 'Wide runs (incl. penalty)' : 'Runs'}><TextInput type="number" min={1} max={extra === 'wide' ? 6 : 5} value={extraRuns} onChange={(e) => setExtraRuns(Number(e.target.value))} /></Field>}
          {extra === 'noball' && <p className="self-end pb-2 text-xs text-slate-400">No-ball adds 1 penalty run. Byes off a no-ball are not supported; use a correction note.</p>}
        </div>
        <div><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={wicket} onChange={(e) => { setWicket(e.target.checked); if (!ALLOWED[extra].includes(dType)) setDType(ALLOWED[extra][0]); }} />Wicket</label>
          {wicket && (
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <Field label="Dismissal"><Select value={dType} onChange={(e) => setDType(e.target.value)} options={dTypes.map((d) => ({ value: d, label: d }))} /></Field>
              <Field label="Dismissed batter"><Select value={dismissed} onChange={(e) => setDismissed(e.target.value)} disabled={STRIKER_ONLY.includes(dType)} options={[striker, non].filter(Boolean).map((id) => ({ value: id, label: nameOf(id) }))} /></Field>
              {(needsFielder || dType === 'run out') && <Field label={dType === 'run out' ? 'Fielder (optional)' : 'Fielder'}><Select value={fielder} onChange={(e) => setFielder(e.target.value)} placeholder="Choose" options={(bowlSquad.data ?? []).map((p) => ({ value: p.player_id, label: p.full_name }))} /></Field>}
            </div>)}</div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-navy-700 pt-3">
          <p className="text-sm text-slate-300"><Check className="mr-1 inline h-4 w-4 text-emerald-400" />{summary}</p>
          <Button loading={busy} disabled={!ready} onClick={submit}>Record ball</Button></div>
        <p className="text-xs text-slate-500">After a wicket, choose the incoming batter in the empty slot. If the batters crossed before a run out, use "Swap strike". Complex incidents (penalty runs, retirements, substitute fielders) are not modelled: record them with Undo/correction and a note in the match result.</p>
      </div>

      <ConfirmDialog open={endOpen} title="End this innings?" message={<p>This marks the innings as completed (for example a declaration or a forced end). It can be reversed only by undoing the last ball.</p>} confirmText="End innings" loading={busy} onConfirm={doEnd} onCancel={() => setEndOpen(false)} />
      <Modal open={undoOpen} title="Undo the last ball" onClose={() => setUndoOpen(false)}>
        <p className="mb-3 text-sm text-slate-300">The last delivery is voided (kept in the audit trail) and all totals are rebuilt from the remaining balls.</p>
        <Field label="Reason (required)"><TextInput value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Wrong batter selected" /></Field>
        <div className="mt-4 flex justify-end gap-2"><Button variant="secondary" onClick={() => setUndoOpen(false)}>Cancel</Button><Button variant="danger" loading={busy} disabled={reason.trim().length < 5} onClick={doUndo}>Undo ball</Button></div></Modal>
    </div>
  );
}

function UndoOnly({ b, reload }: { b: Props['b']; reload: () => void }) {
  const toast = useToast();
  const last = [...b.innings].reverse().find((i) => b.deliveries.some((d) => d.innings_id === i.innings_id && !d.voided));
  const [open, setOpen] = useState(false); const [reason, setReason] = useState(''); const [busy, setBusy] = useState(false);
  if (!last) return null;
  return (<>
    <Button variant="secondary" onClick={() => setOpen(true)}><Undo2 className="h-4 w-4" />Undo last ball (correction)</Button>
    <Modal open={open} title="Undo the last ball" onClose={() => setOpen(false)}>
      <Field label="Reason (required)"><TextInput value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
      <div className="mt-4 flex justify-end gap-2"><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
        <Button variant="danger" loading={busy} disabled={reason.trim().length < 5} onClick={async () => {
          setBusy(true);
          try { await voidLastDelivery(last.innings_id, reason); toast.success('Last ball removed.'); setOpen(false); setReason(''); reload(); }
          catch (e) { toast.error(toUserMessage(e, 'Could not undo the last ball.')); } finally { setBusy(false); }
        }}>Undo ball</Button></div></Modal></>);
}

export function ResultButton({ m, onDone }: { m: Pick<MatchOverview, 'match_id' | 'teams' | 'status' | 'result_type' | 'winner_team_id' | 'result_summary'>; onDone: () => void }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState(m.status); const [type, setType] = useState(m.result_type ?? 'Win'); const [winner, setWinner] = useState(String(m.winner_team_id ?? ''));
  const [summary, setSummary] = useState(m.result_summary ?? ''); const [busy, setBusy] = useState(false);
  return (<>
    <Button variant="secondary" onClick={() => { setStatus(m.status); setOpen(true); }}>Result / status</Button>
    <Modal open={open} title="Match status and result" onClose={() => setOpen(false)}>
      <div className="space-y-3">
        <Field label="Status"><Select value={status} onChange={(e) => setStatus(e.target.value)} options={['Scheduled', 'Live', 'Completed', 'Abandoned', 'Postponed'].map((s) => ({ value: s, label: s }))} /></Field>
        {status === 'Completed' && (<>
          <Field label="Result type"><Select value={type} onChange={(e) => setType(e.target.value)} options={RESULT_TYPES} /></Field>
          {type === 'Win' && <Field label="Winner"><Select value={winner} onChange={(e) => setWinner(e.target.value)} placeholder="Choose" options={m.teams.map((t) => ({ value: t.team_id, label: t.team_name }))} /></Field>}</>)}
        {(status === 'Completed' || status === 'Abandoned') && <Field label="Result summary"><TextInput value={summary} onChange={(e) => setSummary(e.target.value)} placeholder="e.g. India won by 5 wickets" /></Field>}
        <p className="text-xs text-slate-500">Limited-overs results are set automatically when the second innings ends. Use this for Tests, abandoned or interrupted matches.</p>
        <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
          <Button loading={busy} onClick={async () => {
            setBusy(true);
            try { await setMatchResult({ matchId: m.match_id, status, resultType: status === 'Completed' ? type : null, winner: status === 'Completed' && type === 'Win' ? Number(winner) : null, summary: summary || null });
              toast.success('Match updated.'); setOpen(false); onDone(); }
            catch (e) { toast.error(toUserMessage(e, 'Could not update the match.')); } finally { setBusy(false); }
          }}>Save</Button></div></div></Modal></>);
}
