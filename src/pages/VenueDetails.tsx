import { Link, useParams } from 'react-router-dom';
import { AsyncView, EmptyState, KeyValue, PageHeader, StatCard } from '../components/common/ui';
import { MatchCard } from '../components/matches/MatchCard';
import { useAsync } from '../hooks/useAsync';
import { getVenue, getVenueMatches } from '../services/venues';

export default function VenueDetails() {
  const id = Number(useParams().id);
  const venue = useAsync(() => getVenue(id), [id]);
  const matches = useAsync(() => getVenueMatches(id), [id]);
  return (
    <AsyncView state={venue}>{(v) => !v ? <EmptyState title="Venue not found" /> : (
      <div className="space-y-5">
        <PageHeader title={v.venue_name} subtitle={`${v.city}, ${v.country?.country_name ?? ''}`} />
        <div className="card"><KeyValue items={[['City', v.city], ['Country', v.country?.country_name], ['Capacity', v.capacity?.toLocaleString()], ['Established', v.established_year]]} /></div>
        <AsyncView state={matches}>{(ms) => {
          const done = ms.filter((m) => m.status === 'Completed');
          const formats = [...new Set(ms.map((m) => m.format_name))];
          const teams = new Map(ms.flatMap((m) => m.teams).map((t) => [t.team_id, t.team_name]));
          return (
            <>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4"><StatCard label="Matches" value={ms.length} /><StatCard label="Completed" value={done.length} tone="blue" /><StatCard label="Formats hosted" value={formats.length} tone="amber" /><StatCard label="Teams" value={teams.size} tone="rose" /></div>
              <div className="card text-sm text-slate-300"><p><span className="text-slate-500">Formats:</span> {formats.join(', ') || '-'}</p>
                <p className="mt-1"><span className="text-slate-500">Teams that played here:</span> {[...teams.entries()].map(([tid, n], i) => <span key={tid}>{i > 0 && ', '}<Link className="hover:underline" to={`/teams/${tid}`}>{n}</Link></span>)}{teams.size === 0 && '-'}</p></div>
              <section><h2 className="mb-2 text-base font-semibold text-white">Matches at this venue</h2>
                {ms.length === 0 ? <EmptyState title="No matches recorded here yet" /> : <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{ms.map((m) => <MatchCard key={m.match_id} m={m} />)}</div>}</section>
            </>);
        }}</AsyncView>
      </div>)}</AsyncView>
  );
}
