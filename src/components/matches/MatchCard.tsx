import { Link } from 'react-router-dom';
import { CalendarDays, MapPin } from 'lucide-react';
import type { MatchOverview } from '../../types';
import { Badge, TeamLogo } from '../common/ui';
import { dateFmt, scoreLine } from '../../utils/format';

export function MatchCard({ m }: { m: MatchOverview }) {
  const lines = scoreLine(m);
  return (
    <Link to={`/matches/${m.match_id}`} className="card block transition hover:border-emerald-600/60 hover:bg-navy-800/70">
      <div className="mb-2 flex items-center justify-between gap-2 text-xs text-slate-400">
        <span className="truncate">{m.tournament_name ?? 'Bilateral'}{m.match_number ? ` · Match ${m.match_number}` : ''} · {m.format_name}</span>
        <Badge text={m.status} />
      </div>
      <div className="space-y-2">
        {m.teams.map((t, i) => (
          <div key={t.team_id} className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2"><TeamLogo name={t.team_name} src={t.logo_url} size="h-7 w-7" />
              <span className={`truncate text-sm ${m.winner_team_id === t.team_id ? 'font-semibold text-white' : 'text-slate-200'}`}>{t.team_name}</span></div>
            <span className="whitespace-nowrap text-sm tabular-nums text-slate-300">{lines[i]?.score || (m.status === 'Scheduled' ? '' : '-')}</span>
          </div>
        ))}
      </div>
      {m.result_summary && <p className="mt-2 text-xs font-medium text-emerald-400">{m.result_summary}</p>}
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
        <span className="inline-flex items-center gap-1"><CalendarDays className="h-3.5 w-3.5" />{dateFmt(m.match_date)}</span>
        {m.venue_name && <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" />{m.venue_name}{m.city ? `, ${m.city}` : ''}</span>}
      </div>
    </Link>
  );
}
