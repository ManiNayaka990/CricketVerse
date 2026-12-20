import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, Trophy } from 'lucide-react';
import { AsyncView, Badge, Field, PageHeader, Select } from '../components/common/ui';
import { Pagination } from '../components/common/Pagination';
import { useAsync } from '../hooks/useAsync';
import { useDebounce } from '../hooks/useDebounce';
import { useAuth } from '../contexts/AuthContext';
import { listTournaments } from '../services/tournaments';
import { getFormats, getSeasonsAll, opts } from '../services/reference';
import { PAGE_SIZE } from '../services/common';
import { TEAM_TYPES } from '../utils/constants';

export default function Tournaments() {
  const { isAdmin } = useAuth();
  const [search, setSearch] = useState(''); const [type, setType] = useState(''); const [formatId, setFormatId] = useState(''); const [page, setPage] = useState(1);
  const d = useDebounce(search);
  const formats = useAsync(getFormats, []); const seasons = useAsync(getSeasonsAll, []);
  const state = useAsync(() => listTournaments({ search: d, type, formatId }, page), [d, type, formatId, page]);
  useEffect(() => setPage(1), [d, type, formatId]);
  const statusOf = (tid: number) => {
    const ss = (seasons.data ?? []).filter((s) => s.tournament_id === tid);
    return ss.find((s) => s.status === 'Ongoing')?.status ?? ss[0]?.status ?? 'No seasons';
  };

  return (
    <div>
      <PageHeader title="Tournaments" subtitle="Competitions and their seasons" actions={isAdmin && <Link className="btn-secondary" to="/admin?tab=tournaments">Manage tournaments</Link>} />
      <div className="card mb-4 grid gap-3 sm:grid-cols-3">
        <Field label="Search"><div className="relative"><Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-500" /><input className="input pl-8" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Tournament name" /></div></Field>
        <Field label="Type"><Select value={type} onChange={(e) => setType(e.target.value)} placeholder="All" options={TEAM_TYPES} /></Field>
        <Field label="Format"><Select value={formatId} onChange={(e) => setFormatId(e.target.value)} placeholder="All" options={opts(formats.data, (f) => f.format_id, (f) => f.format_name)} /></Field>
      </div>
      <AsyncView state={state} isEmpty={(r) => r.rows.length === 0} emptyTitle="No tournaments found">{(r) => (
        <>
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">{r.rows.map((t) => (
            <Link key={t.tournament_id} to={`/tournaments/${t.tournament_id}`} className="card transition hover:border-emerald-600/60">
              <div className="mb-2 flex items-start justify-between gap-2"><Trophy className="h-5 w-5 text-amber-400" /><Badge text={statusOf(t.tournament_id)} /></div>
              <p className="font-medium text-white">{t.tournament_name}</p>
              <p className="mt-1 text-xs text-slate-400">{t.tournament_type} · {t.format?.format_name}{t.country ? ` · ${t.country.country_name}` : ''}</p>
            </Link>))}</div>
          <Pagination page={page} pageSize={PAGE_SIZE} total={r.total} onPage={setPage} />
        </>)}</AsyncView>
    </div>
  );
}
