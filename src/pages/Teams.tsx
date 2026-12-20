import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search } from 'lucide-react';
import { AsyncView, Badge, Field, PageHeader, Select, TeamLogo } from '../components/common/ui';
import { Pagination } from '../components/common/Pagination';
import { useAsync } from '../hooks/useAsync';
import { useDebounce } from '../hooks/useDebounce';
import { useAuth } from '../contexts/AuthContext';
import { listTeams } from '../services/teams';
import { getCountries, opts } from '../services/reference';
import { PAGE_SIZE } from '../services/common';
import { TEAM_TYPES } from '../utils/constants';

export default function Teams() {
  const { isAdmin } = useAuth();
  const [search, setSearch] = useState('');
  const [type, setType] = useState('');
  const [countryId, setCountryId] = useState('');
  const [page, setPage] = useState(1);
  const dSearch = useDebounce(search);
  const countries = useAsync(getCountries, []);
  const state = useAsync(() => listTeams({ search: dSearch, type, countryId }, page), [dSearch, type, countryId, page]);
  useEffect(() => setPage(1), [dSearch, type, countryId]);

  return (
    <div>
      <PageHeader title="Teams" subtitle="International, domestic and franchise teams" actions={isAdmin && <Link className="btn-secondary" to="/admin?tab=teams">Manage teams</Link>} />
      <div className="card mb-4 grid gap-3 sm:grid-cols-3">
        <Field label="Search"><div className="relative"><Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-500" /><input className="input pl-8" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Team name" /></div></Field>
        <Field label="Team type"><Select value={type} onChange={(e) => setType(e.target.value)} placeholder="All types" options={TEAM_TYPES} /></Field>
        <Field label="Country"><Select value={countryId} onChange={(e) => setCountryId(e.target.value)} placeholder="All countries" options={opts(countries.data, (c) => c.country_id, (c) => c.country_name)} /></Field>
      </div>
      <AsyncView state={state} isEmpty={(d) => d.rows.length === 0} emptyTitle="No teams match these filters">{(d) => (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{d.rows.map((t) => (
            <Link key={t.team_id} to={`/teams/${t.team_id}`} className="card flex items-center gap-3 transition hover:border-emerald-600/60">
              <TeamLogo name={t.team_name} src={t.logo_url} size="h-12 w-12" />
              <div className="min-w-0"><p className="truncate font-medium text-white">{t.team_name}</p><p className="text-xs text-slate-400">{t.short_name} · {t.country?.country_name ?? '-'}</p></div>
              <span className="ml-auto"><Badge text={t.team_type} tone={t.team_type === 'International' ? 'user' : t.team_type === 'Franchise' ? 'admin' : 'viewer'} /></span>
            </Link>))}</div>
          <Pagination page={page} pageSize={PAGE_SIZE} total={d.total} onPage={setPage} />
        </>)}</AsyncView>
    </div>
  );
}
