// Pure cricket helpers shared by the scoring UI and the scorecards (unit tested in cricket.test.ts)

export interface Delivery {
  delivery_id: number;
  innings_id: number;
  sequence_no: number;
  over_number: number;
  ball_number: number;
  is_legal: boolean;
  striker_id: number;
  non_striker_id: number;
  bowler_id: number;
  batter_runs: number;
  extra_runs: number;
  extra_type: string | null;
  total_runs: number;
  is_boundary: boolean;
  is_wicket: boolean;
  dismissed_player_id: number | null;
  dismissal_type: string | null;
  fielder_id: number | null;
  voided: boolean;
}

export const oversFromBalls = (balls: number): string => `${Math.floor(balls / 6)}.${balls % 6}`;
export const runRate = (runs: number, balls: number): number => (balls > 0 ? (runs * 6) / balls : 0);

/** Runs the batters physically ran (used for strike rotation). Boundaries are not run. */
export function runsRan(d: Pick<Delivery, 'extra_type' | 'extra_runs' | 'batter_runs' | 'is_boundary'>): number {
  switch (d.extra_type) {
    case 'wide':
      return Math.max(0, d.extra_runs - 1);
    case 'bye':
    case 'legbye':
      return d.extra_runs >= 4 ? 0 : d.extra_runs;
    default:
      return d.is_boundary ? 0 : d.batter_runs;
  }
}

export interface ScoringState {
  legalBalls: number;
  overs: string;
  total: number;
  wickets: number;
  nextSequence: number;      // max(sequence_no) over ALL rows (including voided) + 1
  striker: number | null;
  nonStriker: number | null;
  currentOver: number;       // 0-based over about to be bowled / in progress
  mustBowler: number | null; // bowler who must continue the current over
  cannotBowl: number | null; // bowler of the previous over (no consecutive overs)
  dismissed: number[];
  lastDelivery: Delivery | null;
}

export function computeScoringState(all: Delivery[]): ScoringState {
  const sorted = [...all].sort((a, b) => a.sequence_no - b.sequence_no);
  const live = sorted.filter((d) => !d.voided);
  let s: number | null = null;
  let n: number | null = null;
  let legal = 0;
  let total = 0;
  let wickets = 0;
  const dismissed: number[] = [];
  for (const d of live) {
    s = d.striker_id;
    n = d.non_striker_id;
    if (runsRan(d) % 2 === 1) [s, n] = [n, s];
    if (d.is_legal) legal += 1;
    if (d.is_legal && legal % 6 === 0) [s, n] = [n, s];
    total += d.total_runs;
    if (d.is_wicket && d.dismissed_player_id !== null) {
      wickets += 1;
      dismissed.push(d.dismissed_player_id);
      if (s === d.dismissed_player_id) s = null;
      else if (n === d.dismissed_player_id) n = null;
    }
  }
  const currentOver = Math.floor(legal / 6);
  const inOver = live.filter((d) => d.over_number === currentOver);
  const before = live.filter((d) => d.over_number < currentOver);
  return {
    legalBalls: legal,
    overs: oversFromBalls(legal),
    total,
    wickets,
    nextSequence: (sorted.length ? sorted[sorted.length - 1].sequence_no : 0) + 1,
    striker: s,
    nonStriker: n,
    currentOver,
    mustBowler: inOver.length ? inOver[0].bowler_id : null,
    cannotBowl: !inOver.length && before.length ? before[before.length - 1].bowler_id : null,
    dismissed,
    lastDelivery: live.length ? live[live.length - 1] : null,
  };
}

export interface FallOfWicket { wicket: number; score: number; overs: string; playerId: number; dismissal: string | null }

export function fallOfWickets(all: Delivery[]): FallOfWicket[] {
  const live = [...all].filter((d) => !d.voided).sort((a, b) => a.sequence_no - b.sequence_no);
  const out: FallOfWicket[] = [];
  let score = 0, legal = 0, w = 0;
  for (const d of live) {
    score += d.total_runs;
    if (d.is_legal) legal += 1;
    if (d.is_wicket && d.dismissed_player_id !== null) {
      w += 1;
      out.push({ wicket: w, score, overs: oversFromBalls(legal), playerId: d.dismissed_player_id, dismissal: d.dismissal_type });
    }
  }
  return out;
}

/** Short label used in the ball-by-ball strip: 0, 1, 4, 6, W, Wd, Nb1, 2b, 1lb ... */
export function ballLabel(d: Delivery): string {
  if (d.is_wicket) return d.total_runs > 0 ? `W+${d.total_runs}` : 'W';
  switch (d.extra_type) {
    case 'wide': return d.extra_runs > 1 ? `${d.extra_runs}wd` : 'Wd';
    case 'noball': return d.batter_runs > 0 ? `Nb+${d.batter_runs}` : 'Nb';
    case 'bye': return `${d.extra_runs}b`;
    case 'legbye': return `${d.extra_runs}lb`;
    default: return String(d.batter_runs);
  }
}

export const DISMISSALS = [
  'bowled', 'caught', 'lbw', 'run out', 'stumped', 'hit wicket', 'caught and bowled',
  'obstructing the field', 'handled the ball', 'hit the ball twice',
] as const;
