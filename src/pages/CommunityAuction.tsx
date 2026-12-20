import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Gavel, Users } from 'lucide-react';
import { AsyncView, Avatar, Badge, Field, PageHeader, Select, Tabs } from '../components/common/ui';
import { Pagination } from '../components/common/Pagination';
import { useAsync } from '../hooks/useAsync';
import { useCountdown } from '../hooks/useCountdown';
import { useRealtime } from '../hooks/useRealtime';
import { useAuth } from '../contexts/AuthContext';
import { listCampaigns } from '../services/campaigns';
import { dateFmt, money } from '../utils/format';
import type { CampaignSummary } from '../types';

function Card({ c }: { c: CampaignSummary }) {
  const left = useCountdown(c.status === 'Active' ? c.end_time : undefined);
  return (
    <Link to={`/community/${c.campaign_id}`} className="card block transition hover:border-emerald-600/60">
      <div className="mb-3 flex items-start justify-between gap-2"><div className="flex items-center gap-3"><Avatar name={c.player_name} src={c.profile_image} />
        <div><p className="font-medium text-white">{c.player_name}</p><p className="text-xs text-slate-400">{c.country_name} · {c.playing_role}</p></div></div><Badge text={c.status} /></div>
      <p className="text-sm text-slate-200">{c.campaign_title}</p>
      <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-slate-400">
        <span className="inline-flex items-center gap-1"><Users className="h-3.5 w-3.5" />{c.participants} participants</span>
        <span>Avg: <b className="text-slate-200">{money(c.avg_valuation)}</b></span>
        <span>Range: {money(c.minimum_valuation)} - {money(c.maximum_valuation)}</span>
        <span className="text-emerald-400">{c.status === 'Active' ? left.text : c.status === 'Scheduled' ? `Starts ${dateFmt(c.start_time)}` : `Ended ${dateFmt(c.end_time)}`}</span>
      </div>
    </Link>
  );
}

export default function CommunityAuction() {
  const { isAdmin, canSubmitValuation } = useAuth();
  const [status, setStatus] = useState('Active');
  const [page, setPage] = useState(1);
  const state = useAsync(() => listCampaigns({ status: status || undefined }, page), [status, page]);
  useEffect(() => setPage(1), [status]);
  useRealtime('campaign-list', [{ table: 'campaign_events' }, { table: 'auction_campaigns' }], state.reload);

  return (
    <div>
      <PageHeader title="Community Auction" subtitle="Seven-day community player valuation polls" actions={isAdmin && <Link to="/admin?tab=campaigns" className="btn-secondary">Manage campaigns</Link>} />
      <div className="card mb-4 text-sm text-slate-300"><Gavel className="mr-2 inline h-4 w-4 text-emerald-400" />
        These campaigns are an informational community poll about estimated player value. Nothing is bought, sold or signed, and no money or purse is involved.
        {!canSubmitValuation && <span className="ml-1 text-amber-300">Your viewer account is read-only, so you cannot submit valuations.</span>}</div>
      <Tabs value={status} onChange={setStatus} tabs={[{ id: 'Active', label: 'Active' }, { id: 'Scheduled', label: 'Scheduled' }, { id: 'Closed', label: 'Closed' }, { id: 'Cancelled', label: 'Cancelled' }, { id: '', label: 'All' }]} />
      <AsyncView state={state} isEmpty={(d) => d.rows.length === 0} emptyTitle="No campaigns in this category">{(d) => (
        <>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{d.rows.map((c) => <Card key={c.campaign_id} c={c} />)}</div>
          <Pagination page={page} pageSize={9} total={d.total} onPage={setPage} />
        </>)}</AsyncView>
    </div>
  );
}
