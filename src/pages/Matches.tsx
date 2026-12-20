import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AsyncView, Field, PageHeader, Select, TextInput } from '../components/common/ui';
import { Pagination } from '../components/common/Pagination';
import { MatchCard } from '../components/matches/MatchCard';
import { useAsync } from '../hooks/useAsync';
import { useAuth } from '../contexts/AuthContext';
import { listMatches, MatchFilters } from '../services/matches';
import { getFormats, getSeasonsAll, getTeamsAll, getTournamentsAll, getVenuesAll, opts } from '../services/reference';
import { MATCH_STATUSES } from '../utils/constants';

export default function Matches() {
  const { isAdmin } = useAuth();
  const [f, setF] = useState<MatchFilters>({});
  const [page, setPage] = useState(1);
  const formats = useAsync(getFormats, []); const tournaments = useAsync(getTournamentsAll, []);
  const seasons = useAsync(getSeasonsAll, []); const teams = useAsync(getTeamsAll, []); const venues = useAsync(getVenuesAll, []);
  const state = useAsync(() => listMatches(f, page), [JSON.stringify(f), page]);
  useEffect(() => setPage(1), [JSON.stringify(f)]);
  const set = (k: keyof MatchFilters) => (e: React.ChangeEvent<HTMLSelectElement | HTMLInputElement>) =>
    setF((s) => ({ ...s, [k]: e.target.value, ...(k === 'tournamentId' ? { seasonId: '' } : {}) }));
  const seasonOpts = (seasons.data ?? []).filter((s) => !f.tournamentId || String(s.tournament_id) === f.tournamentId);

  return (
    <div>
      <PageHeader title="Matches" subtitle="Results, fixtures and scorecards" actions={isAdmin && <Link className="btn-secondary" to="/admin?tab=matches">Manage matches</Link>} />
      <div className="card mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Format"><Select value={f.formatId ?? ''} onChange={set('formatId')} placeholder="All" options={opts(formats.data, (x) => x.format_id, (x) => x.format_name)} /></Field>
        <Field label="Tournament"><Select value={f.tournamentId ?? ''} onChange={set('tournamentId')} placeholder="All" options={opts(tournaments.data, (x) => x.tournament_id, (x) => x.tournament_name)} /></Field>
        <Field label="Season"><Select value={f.seasonId ?? ''} onChange={set('seasonId')} placeholder="All" options={opts(seasonOpts, (x) => x.season_id, (x) => x.season_name)} /></Field>
        <Field label="Team"><Select value={f.teamId ?? ''} onChange={set('teamId')} placeholder="All" options={opts(teams.data, (x) => x.team_id, (x) => x.team_name)} /></Field>
        <Field label="Venue"><Select value={f.venueId ?? ''} onChange={set('venueId')} placeholder="All" options={opts(venues.data, (x) => x.venue_id, (x) => `${x.venue_name}, ${x.city}`)} /></Field>
        <Field label="Status"><Select value={f.status ?? ''} onChange={set('status')} placeholder="All" options={MATCH_STATUSES} /></Field>
        <Field label="From"><TextInput type="date" value={f.from ?? ''} onChange={set('from')} /></Field>
        <Field label="To"><TextInput type="date" value={f.to ?? ''} onChange={set('to')} /></Field>
        <div className="sm:col-span-2 lg:col-span-4"><button className="btn-secondary" onClick={() => setF({})}>Clear filters</button></div>
      </div>
      <AsyncView state={state} isEmpty={(d) => d.rows.length === 0} emptyTitle="No matches match these filters">{(d) => (
        <>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{d.rows.map((m) => <MatchCard key={m.match_id} m={m} />)}</div>
          <Pagination page={page} pageSize={10} total={d.total} onPage={setPage} />
        </>)}</AsyncView>
    </div>
  );
}
