import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { createCampaign, listCampaigns, setCampaignStatus } from '../../services/campaigns';
import { getPlayersLite, opts } from '../../services/reference';
import { useAsync } from '../../hooks/useAsync';
import { useToast } from '../../contexts/ToastContext';
import { toUserMessage } from '../../utils/errors';
import { dateTimeFmt, money } from '../../utils/format';
import { AsyncView, Badge, Button, Field, Select, TextArea, TextInput } from '../common/ui';
import { ConfirmDialog, Modal } from '../common/Modal';
import { Pagination } from '../common/Pagination';
import type { CampaignSummary } from '../../types';

export function CampaignAdmin() {
  const toast = useToast();
  const [page, setPage] = useState(1);
  const list = useAsync(() => listCampaigns({}, page, 10), [page]);
  const players = useAsync(getPlayersLite, []);
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ player: '', title: '', desc: '', min: '', max: '', start: '' });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [action, setAction] = useState<{ c: CampaignSummary; status: 'Closed' | 'Cancelled' } | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLSelectElement | HTMLInputElement | HTMLTextAreaElement>) => setF((s) => ({ ...s, [k]: e.target.value }));

  const create = async () => {
    if (busy) return;
    const min = Number(f.min), max = Number(f.max);
    if (!f.player) return setErr('Choose a player.');
    if (f.title.trim().length < 3) return setErr('Enter a title of at least 3 characters.');
    if (!(min > 0) || !(max > min)) return setErr('Enter a positive minimum and a larger maximum valuation.');
    setBusy(true); setErr(null);
    try {
      await createCampaign({ playerId: Number(f.player), title: f.title, description: f.desc, min, max, start: f.start ? new Date(f.start).toISOString() : null });
      toast.success('Campaign created. It runs for exactly seven days.'); setOpen(false); setF({ player: '', title: '', desc: '', min: '', max: '', start: '' }); list.reload();
    } catch (e) { const m = toUserMessage(e, 'Could not create the campaign.'); setErr(m); toast.error(m); } finally { setBusy(false); }
  };

  return (
    <div>
      <div className="mb-3 flex items-center justify-between"><h2 className="text-base font-semibold text-white">Community valuation campaigns</h2><Button onClick={() => setOpen(true)}><Plus className="h-4 w-4" />Create campaign</Button></div>
      <AsyncView state={list} isEmpty={(d) => d.rows.length === 0} emptyTitle="No campaigns yet">{(d) => (<>
        <div className="table-wrap"><table className="tbl"><thead><tr><th>Player</th><th>Campaign</th><th>Status</th><th>Ends</th><th className="text-right">Participants</th><th className="text-right">Average</th><th className="text-right">Actions</th></tr></thead><tbody>
          {d.rows.map((c) => (
            <tr key={c.campaign_id}><td><Link className="hover:underline" to={`/community/${c.campaign_id}`}>{c.player_name}</Link></td><td>{c.campaign_title}</td><td><Badge text={c.status} /></td><td className="whitespace-nowrap">{dateTimeFmt(c.end_time)}</td>
              <td className="text-right tabular-nums">{c.participants}</td><td className="text-right tabular-nums">{money(c.avg_valuation)}</td>
              <td className="whitespace-nowrap text-right">{(c.status === 'Active') && <button className="btn-ghost px-2" onClick={() => setAction({ c, status: 'Closed' })}>Close now</button>}
                {(c.status === 'Active' || c.status === 'Scheduled') && <button className="btn-ghost px-2 text-red-400" onClick={() => setAction({ c, status: 'Cancelled' })}>Cancel</button>}</td></tr>))}</tbody></table></div>
        <Pagination page={page} pageSize={10} total={d.total} onPage={setPage} /></>)}</AsyncView>

      <Modal open={open} onClose={() => setOpen(false)} title="Create a seven-day campaign">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2"><Field label="Player *"><Select value={f.player} onChange={set('player')} placeholder="Select..." options={opts(players.data, (p) => p.player_id, (p) => `${p.full_name} (${p.playing_role})`)} /></Field></div>
          <div className="sm:col-span-2"><Field label="Title *"><TextInput value={f.title} onChange={set('title')} maxLength={120} /></Field></div>
          <div className="sm:col-span-2"><Field label="Description"><TextArea value={f.desc} onChange={set('desc')} maxLength={500} /></Field></div>
          <Field label="Minimum valuation *"><TextInput type="number" min={1} value={f.min} onChange={set('min')} /></Field>
          <Field label="Maximum valuation *"><TextInput type="number" min={1} value={f.max} onChange={set('max')} /></Field>
          <div className="sm:col-span-2"><Field label="Start (optional)" hint="Leave empty to start now. The campaign always lasts exactly 7 days."><TextInput type="datetime-local" value={f.start} onChange={set('start')} /></Field></div>
        </div>
        {err && <p className="mt-3 text-sm text-red-400" role="alert">{err}</p>}
        <p className="mt-3 text-xs text-slate-500">Valuations are informational estimates. No purchases, contracts, purses or payments are created.</p>
        <div className="mt-4 flex justify-end gap-2"><Button variant="secondary" onClick={() => setOpen(false)} disabled={busy}>Cancel</Button><Button loading={busy} onClick={create}>Create campaign</Button></div>
      </Modal>
      <ConfirmDialog open={!!action} danger loading={busy} title={action?.status === 'Closed' ? 'Close campaign now?' : 'Cancel campaign?'} confirmText={action?.status === 'Closed' ? 'Close campaign' : 'Cancel campaign'}
        message={<p>{action?.status === 'Closed' ? 'No further valuations will be accepted. Results stay visible.' : 'The campaign is cancelled and no further valuations are accepted. This cannot be reversed.'}</p>}
        onCancel={() => setAction(null)}
        onConfirm={async () => {
          if (!action) return; setBusy(true);
          try { await setCampaignStatus(action.c.campaign_id, action.status); toast.success(`Campaign ${action.status.toLowerCase()}.`); list.reload(); }
          catch (e) { toast.error(toUserMessage(e, 'Could not change the campaign status.')); } finally { setBusy(false); setAction(null); }
        }} />
    </div>
  );
}
