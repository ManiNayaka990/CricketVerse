import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { MapPin, Search } from 'lucide-react';
import { AsyncView, Field, PageHeader, Select } from '../components/common/ui';
import { Pagination } from '../components/common/Pagination';
import { useAsync } from '../hooks/useAsync';
import { useDebounce } from '../hooks/useDebounce';
import { useAuth } from '../contexts/AuthContext';
import { listVenues } from '../services/venues';
import { getCountries, opts } from '../services/reference';
import { PAGE_SIZE } from '../services/common';

export default function Venues() {
  const { isAdmin } = useAuth();
  const [search, setSearch] = useState(''); const [countryId, setCountryId] = useState(''); const [page, setPage] = useState(1);
  const d = useDebounce(search);
  const countries = useAsync(getCountries, []);
  const state = useAsync(() => listVenues({ search: d, countryId }, page), [d, countryId, page]);
  useEffect(() => setPage(1), [d, countryId]);
  return (
    <div>
      <PageHeader title="Venues" subtitle="Stadiums and grounds" actions={isAdmin && <Link className="btn-secondary" to="/admin?tab=venues">Manage venues</Link>} />
      <div className="card mb-4 grid gap-3 sm:grid-cols-2">
        <Field label="Search"><div className="relative"><Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-500" /><input className="input pl-8" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Venue or city" /></div></Field>
        <Field label="Country"><Select value={countryId} onChange={(e) => setCountryId(e.target.value)} placeholder="All countries" options={opts(countries.data, (c) => c.country_id, (c) => c.country_name)} /></Field>
      </div>
      <AsyncView state={state} isEmpty={(r) => r.rows.length === 0} emptyTitle="No venues found">{(r) => (
        <>
          <div className="table-wrap"><table className="tbl"><thead><tr><th>Venue</th><th>City</th><th>Country</th><th className="text-right">Capacity</th><th className="text-right">Established</th></tr></thead><tbody>
            {r.rows.map((v) => <tr key={v.venue_id}><td><Link className="inline-flex items-center gap-2 font-medium text-white hover:underline" to={`/venues/${v.venue_id}`}><MapPin className="h-4 w-4 text-emerald-400" />{v.venue_name}</Link></td><td>{v.city}</td><td>{v.country?.country_name}</td><td className="text-right tabular-nums">{v.capacity?.toLocaleString() ?? '-'}</td><td className="text-right tabular-nums">{v.established_year ?? '-'}</td></tr>)}</tbody></table></div>
          <Pagination page={page} pageSize={PAGE_SIZE} total={r.total} onPage={setPage} />
        </>)}</AsyncView>
    </div>
  );
}
