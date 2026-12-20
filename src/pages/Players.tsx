import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search } from 'lucide-react';
import { AsyncView, Avatar, Badge, Field, PageHeader, Select } from '../components/common/ui';
import { Pagination } from '../components/common/Pagination';
import { useAsync } from '../hooks/useAsync';
import { useDebounce } from '../hooks/useDebounce';
import { useAuth } from '../contexts/AuthContext';
import { listPlayers, PlayerFilters } from '../services/players';
import { getCountries, getTeamsAll, opts } from '../services/reference';
import { PAGE_SIZE } from '../services/common';
import { BATTING_STYLES, BOWLING_STYLES, ROLES } from '../utils/constants';

export default function Players() {
  const { isAdmin } = useAuth();
  const [f, setF] = useState<PlayerFilters>({});
  const [page, setPage] = useState(1);
  const search = useDebounce(f.search ?? '');
  const countries = useAsync(getCountries, []);
  const teams = useAsync(getTeamsAll, []);
  const state = useAsync(() => listPlayers({ ...f, search }, page), [search, f.countryId, f.role, f.batting, f.bowling, f.teamId, page]);
  useEffect(() => setPage(1), [search, f.countryId, f.role, f.batting, f.bowling, f.teamId]);
  const set = (k: keyof PlayerFilters) => (e: React.ChangeEvent<HTMLSelectElement | HTMLInputElement>) => setF((s) => ({ ...s, [k]: e.target.value }));

  return (
    <div>
      <PageHeader title="Players" subtitle="Search the player directory" actions={isAdmin && <Link className="btn-secondary" to="/admin?tab=players">Manage players</Link>} />
      <div className="card mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
        <div className="lg:col-span-2"><Field label="Search"><div className="relative"><Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-500" />
          <input className="input pl-8" placeholder="Player name" value={f.search ?? ''} onChange={set('search')} /></div></Field></div>
        <Field label="Country"><Select value={f.countryId ?? ''} onChange={set('countryId')} placeholder="All" options={opts(countries.data, (c) => c.country_id, (c) => c.country_name)} /></Field>
        <Field label="Role"><Select value={f.role ?? ''} onChange={set('role')} placeholder="All" options={ROLES} /></Field>
        <Field label="Batting"><Select value={f.batting ?? ''} onChange={set('batting')} placeholder="All" options={BATTING_STYLES} /></Field>
        <Field label="Bowling"><Select value={f.bowling ?? ''} onChange={set('bowling')} placeholder="All" options={BOWLING_STYLES} /></Field>
        <div className="lg:col-span-2"><Field label="Team (ever played for)"><Select value={f.teamId ?? ''} onChange={set('teamId')} placeholder="All teams" options={opts(teams.data, (t) => t.team_id, (t) => t.team_name)} /></Field></div>
        <div className="flex items-end"><button className="btn-secondary w-full" onClick={() => setF({})}>Clear filters</button></div>
      </div>
      <AsyncView state={state} isEmpty={(d) => d.rows.length === 0} emptyTitle="No players match these filters">{(d) => (
        <>
          <div className="table-wrap"><table className="tbl"><thead><tr><th>Player</th><th>Country</th><th>Role</th><th>Batting</th><th>Bowling</th><th>Team</th></tr></thead>
            <tbody>{d.rows.map((p) => (
              <tr key={p.player_id}>
                <td><Link to={`/players/${p.player_id}`} className="flex items-center gap-3 font-medium text-white hover:underline"><Avatar name={p.full_name} src={p.profile_image} />{p.full_name}{!p.is_active && <Badge text="Inactive" />}</Link></td>
                <td>{p.country?.country_name}</td><td>{p.playing_role}</td><td>{p.batting_style ?? '-'}</td><td>{p.bowling_style ?? '-'}</td><td>{p.current_team ?? '-'}</td></tr>))}</tbody></table></div>
          <Pagination page={page} pageSize={PAGE_SIZE} total={d.total} onPage={setPage} />
        </>)}</AsyncView>
    </div>
  );
}
