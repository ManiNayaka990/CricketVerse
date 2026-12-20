import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AsyncView, Badge, PageHeader } from '../components/common/ui';
import { MatchScorecard } from '../components/matches/MatchScorecard';
import { useAsync } from '../hooks/useAsync';
import { useRealtime } from '../hooks/useRealtime';
import { useAuth } from '../contexts/AuthContext';
import { getLiveMatches } from '../services/matches';
import { scoreLine } from '../utils/format';

export default function LiveCentre() {
  const { isAdmin } = useAuth();
  const live = useAsync(getLiveMatches, []);
  const [selected, setSelected] = useState<number | null>(null);
  useRealtime('live-list', [{ table: 'matches' }, { table: 'innings' }], live.reload);

  return (
    <div>
      <PageHeader title="Live Centre" subtitle="Scores update automatically without refreshing" actions={isAdmin && <Link to="/admin?tab=scoring" className="btn-secondary">Scoring console</Link>} />
      <AsyncView state={live} isEmpty={(d) => d.length === 0} emptyTitle="No live matches right now" emptyHint="Matches appear here as soon as the first ball is recorded.">{(ms) => {
        const current = ms.find((m) => m.match_id === selected) ?? ms[0];
        return (
          <div className="space-y-4">
            <div className="flex gap-2 overflow-x-auto pb-1">{ms.map((m) => (
              <button key={m.match_id} onClick={() => setSelected(m.match_id)}
                className={`min-w-[14rem] rounded-lg border px-3 py-2 text-left text-sm transition ${current.match_id === m.match_id ? 'border-emerald-500 bg-emerald-600/10' : 'border-navy-700 bg-navy-900 hover:bg-navy-800'}`}>
                <div className="mb-1 flex items-center justify-between"><span className="text-xs text-slate-400">{m.format_name}</span><Badge text="Live" /></div>
                {scoreLine(m).map((l) => <p key={l.team} className="flex justify-between"><span>{l.team}</span><span className="tabular-nums text-slate-300">{l.score || '-'}</span></p>)}
              </button>))}</div>
            <MatchScorecard key={current.match_id} matchId={current.match_id} live />
          </div>);
      }}</AsyncView>
    </div>
  );
}
