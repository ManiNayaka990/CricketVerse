import { Link, useParams } from 'react-router-dom';
import { PageHeader } from '../components/common/ui';
import { MatchScorecard } from '../components/matches/MatchScorecard';
import { useAuth } from '../contexts/AuthContext';

export default function MatchDetails() {
  const id = Number(useParams().id);
  const { isAdmin } = useAuth();
  return (
    <div>
      <PageHeader title="Match centre" subtitle="Scorecard, bowling figures and ball-by-ball commentary"
        actions={<>{isAdmin && <Link to={`/admin?tab=scoring&match=${id}`} className="btn-secondary">Open scoring console</Link>}<Link to="/matches" className="btn-ghost">All matches</Link></>} />
      <MatchScorecard matchId={id} />
    </div>
  );
}
