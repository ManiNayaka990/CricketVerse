import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Trash2 } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { unwrap } from '../../services/common';
import { createMatch, listMatches } from '../../services/matches';
import { getFormats, getSeasonsAll, getTeamsAll, getTournamentsAll, getVenuesAll, opts } from '../../services/reference';
import { useAsync } from '../../hooks/useAsync';
import { useToast } from '../../contexts/ToastContext';
import { toUserMessage } from '../../utils/errors';
import { dateFmt } from '../../utils/format';
import { AsyncView, Badge, Button, Field, Select, TextInput } from '../common/ui';
import { ConfirmDialog, Modal } from '../common/Modal';
import { Pagination } from '../common/Pagination';
import { MATCH_STATUSES } from '../../utils/constants';
import { ResultButton } from './ScoringPanel';

export function MatchAdmin() {
  const toast = useToast();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const list = useAsync(() => listMatches({ status }, page, 10), [page, status]);
  useEffect(() => setPage(1), [status]);

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <h2 className="text-base font-semibold text-white">Matches</h2>
        <div className="flex items-end gap-2"><div className="w-44"><Select value={status} onChange={(e) => setStatus(e.target.value)} placeholder="All statuses" options={MATCH_STATUSES} aria-label="Status filter" /></div>
          <Button onClick={() => setOpen(true)}><Plus className="h-4 w-4" />Create match</Button></div></div>
      <AsyncView state={list} isEmpty={(d) => d.rows.length === 0} emptyTitle="No matches found">{(d) => (<>
        <div className="table-wrap"><table className="tbl"><thead><tr><th>Date</th><th>Match</th><th>Tournament</th><th>Format</th><th>Status</th><th className="text-right">Actions</th></tr></thead><tbody>
          {d.rows.map((m) => (
            <tr key={m.match_id}><td className="whitespace-nowrap">{dateFmt(m.match_date)}</td>
              <td><Link className="hover:underline" to={`/matches/${m.match_id}`}>{m.teams.map((t) => t.short_name).join(' v ')}</Link>{m.match_number ? <span className="text-slate-500"> · #{m.match_number}</span> : null}</td>
              <td>{m.tournament_name ?? '-'}</td><td>{m.format_name}</td><td><Badge text={m.status} /></td>
              <td className="whitespace-nowrap text-right"><Link className="btn-ghost px-2" to={`/admin?tab=scoring&match=${m.match_id}`}>Score</Link>
                <ResultButton m={m} onDone={list.reload} />
                <button className="btn-ghost px-2 text-red-400" aria-label="Delete match" onClick={() => setDeleting(m.match_id)}><Trash2 className="h-4 w-4" /></button></td></tr>))}</tbody></table></div>
        <Pagination page={page} pageSize={10} total={d.total} onPage={setPage} /></>)}</AsyncView>
      <CreateMatch open={open} onClose={() => setOpen(false)} onCreated={() => { setOpen(false); list.reload(); }} />
      <ConfirmDialog open={deleting !== null} danger loading={busy} title="Delete this match?" confirmText="Delete"
        message={<><p>Only matches without innings or scoring can be deleted.</p><p className="mt-2 text-slate-400">If scoring or history exists, the database refuses the deletion and nothing changes.</p></>}
        onCancel={() => setDeleting(null)}
        onConfirm={async () => {
          setBusy(true);
          try { await unwrap(supabase.from('matches').delete().eq('match_id', deleting!)); toast.success('Match deleted.'); list.reload(); }
          catch (e) { toast.error(toUserMessage(e, 'Could not delete the match.')); } finally { setBusy(false); setDeleting(null); }
        }} />
    </div>
  );
}

function CreateMatch({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: () => void }) {
  const toast = useToast();
  const formats = useAsync(getFormats, []); const seasons = useAsync(getSeasonsAll, []); const tournaments = useAsync(getTournamentsAll, []);
  const teams = useAsync(getTeamsAll, []); const venues = useAsync(getVenuesAll, []);
  const empty = { season: '', format: '', venue: '', number: '', date: '', time: '', t1: '', t2: '', toss: '', decision: '' };
  const [f, setF] = useState(empty);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setF(empty); setErr(null); } /* eslint-disable-next-line */ }, [open]);
  const set = (k: keyof typeof empty) => (e: React.ChangeEvent<HTMLSelectElement | HTMLInputElement>) => setF((s) => ({ ...s, [k]: e.target.value }));
  const tour = (id: number) => tournaments.data?.find((t) => t.tournament_id === id);
  const chosenSeason = seasons.data?.find((s) => String(s.season_id) === f.season);
  const tType = chosenSeason ? tour(chosenSeason.tournament_id)?.tournament_type : undefined;
  const teamOpts = (teams.data ?? []).filter((t) => !tType || t.team_type === tType);

  const onSeason = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const s = seasons.data?.find((x) => String(x.season_id) === e.target.value);
    setF((st) => ({ ...st, season: e.target.value, format: s ? String(tour(s.tournament_id)?.format_id ?? st.format) : st.format, t1: '', t2: '' }));
  };

  const submit = async () => {
    if (busy) return;
    if (!f.format) return setErr('Choose a format.');
    if (!f.date) return setErr('Choose a match date.');
    if (!f.t1 || !f.t2) return setErr('Choose both teams.');
    if (f.t1 === f.t2) return setErr('The two teams must be different.');
    if (f.toss && !f.decision) return setErr('Choose the toss decision.');
    setBusy(true); setErr(null);
    try {
      await createMatch({ seasonId: f.season ? Number(f.season) : null, formatId: Number(f.format), venueId: f.venue ? Number(f.venue) : null,
        matchNumber: f.number ? Number(f.number) : null, date: f.date, time: f.time || null, teamIds: [Number(f.t1), Number(f.t2)],
        tossWinner: f.toss ? Number(f.toss) : null, tossDecision: f.toss ? f.decision : null });
      toast.success('Match created.'); onCreated();
    } catch (e) { const m = toUserMessage(e, 'Could not create the match.'); setErr(m); toast.error(m); } finally { setBusy(false); }
  };

  return (
    <Modal open={open} onClose={onClose} title="Create match" wide>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Tournament season (optional)"><Select value={f.season} onChange={onSeason} placeholder="Bilateral / none" options={(seasons.data ?? []).map((s) => ({ value: s.season_id, label: `${tour(s.tournament_id)?.tournament_name ?? ''} ${s.season_name}` }))} /></Field>
        <Field label="Format *"><Select value={f.format} onChange={set('format')} placeholder="Select..." disabled={!!f.season} options={opts(formats.data, (x) => x.format_id, (x) => x.format_name)} /></Field>
        <Field label="Team 1 *"><Select value={f.t1} onChange={set('t1')} placeholder="Select..." options={opts(teamOpts, (t) => t.team_id, (t) => t.team_name)} /></Field>
        <Field label="Team 2 *"><Select value={f.t2} onChange={set('t2')} placeholder="Select..." options={opts(teamOpts, (t) => t.team_id, (t) => t.team_name)} /></Field>
        <Field label="Venue"><Select value={f.venue} onChange={set('venue')} placeholder="Not set" options={opts(venues.data, (v) => v.venue_id, (v) => `${v.venue_name}, ${v.city}`)} /></Field>
        <Field label="Match number"><TextInput type="number" min={1} value={f.number} onChange={set('number')} /></Field>
        <Field label="Date *"><TextInput type="date" value={f.date} onChange={set('date')} /></Field>
        <Field label="Start time"><TextInput type="time" value={f.time} onChange={set('time')} /></Field>
        <Field label="Toss winner"><Select value={f.toss} onChange={set('toss')} placeholder="Not yet" options={[f.t1, f.t2].filter(Boolean).map((id) => ({ value: id, label: teams.data?.find((t) => String(t.team_id) === id)?.team_name ?? id }))} /></Field>
        <Field label="Toss decision"><Select value={f.decision} onChange={set('decision')} placeholder="-" disabled={!f.toss} options={[{ value: 'bat', label: 'Chose to bat' }, { value: 'field', label: 'Chose to field' }]} /></Field>
      </div>
      {err && <p className="mt-3 text-sm text-red-400" role="alert">{err}</p>}
      <p className="mt-3 text-xs text-slate-500">The database checks that the tournament format and team types are compatible.</p>
      <div className="mt-4 flex justify-end gap-2"><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button loading={busy} onClick={submit}>Create match</Button></div>
    </Modal>
  );
}
