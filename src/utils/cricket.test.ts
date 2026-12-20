// Run with: npm run test:utils
import assert from 'node:assert/strict';
import { computeScoringState, fallOfWickets, oversFromBalls, runsRan, ballLabel, Delivery } from './cricket';

let seq = 0;
const mk = (o: Partial<Delivery>): Delivery => {
  seq += 1;
  const base: Delivery = {
    delivery_id: seq, innings_id: 1, sequence_no: seq, over_number: 0, ball_number: 1, is_legal: true,
    striker_id: 1, non_striker_id: 2, bowler_id: 100, batter_runs: 0, extra_runs: 0, extra_type: null,
    total_runs: 0, is_boundary: false, is_wicket: false, dismissed_player_id: null, dismissal_type: null,
    fielder_id: null, voided: false,
  };
  const d = { ...base, ...o };
  d.total_runs = d.batter_runs + d.extra_runs;
  d.is_legal = !['wide', 'noball'].includes(d.extra_type ?? '');
  return d;
};
const reset = () => { seq = 0; };
const test = (name: string, fn: () => void) => { reset(); fn(); console.log('ok  -', name); };

test('overs notation', () => {
  assert.equal(oversFromBalls(0), '0.0');
  assert.equal(oversFromBalls(23), '3.5');
  assert.equal(oversFromBalls(120), '20.0');
});

test('odd runs rotate strike, even runs do not', () => {
  const st = computeScoringState([mk({ batter_runs: 1 })]);
  assert.equal(st.striker, 2); assert.equal(st.nonStriker, 1);
  reset();
  const st2 = computeScoringState([mk({ batter_runs: 2 })]);
  assert.equal(st2.striker, 1);
});

test('boundaries do not rotate strike', () => {
  const st = computeScoringState([mk({ batter_runs: 4, is_boundary: true })]);
  assert.equal(st.striker, 1);
  assert.equal(runsRan(mk({ batter_runs: 6, is_boundary: true })), 0);
});

test('strike changes at the end of a completed over (legal balls only)', () => {
  const ds: Delivery[] = [];
  for (let b = 0; b < 6; b++) ds.push(mk({ over_number: 0, ball_number: b + 1 }));
  const st = computeScoringState(ds);
  assert.equal(st.legalBalls, 6);
  assert.equal(st.striker, 2); assert.equal(st.nonStriker, 1);
  assert.equal(st.currentOver, 1);
  assert.equal(st.cannotBowl, 100);
  assert.equal(st.mustBowler, null);
});

test('wides and no-balls are not legal balls and do not complete an over', () => {
  const ds = [mk({ extra_type: 'wide', extra_runs: 1 }), mk({ extra_type: 'noball', extra_runs: 1 }),
              mk({ ball_number: 1 }), mk({ ball_number: 2 }), mk({ ball_number: 3 }), mk({ ball_number: 4 }), mk({ ball_number: 5 })];
  const st = computeScoringState(ds);
  assert.equal(st.legalBalls, 5);
  assert.equal(st.overs, '0.5');
  assert.equal(st.total, 2);
  assert.equal(st.mustBowler, 100);
});

test('wide with extra run ran rotates strike', () => {
  const st = computeScoringState([mk({ extra_type: 'wide', extra_runs: 2 })]);
  assert.equal(st.striker, 2);
});

test('byes rotate on odd, leg-bye 4 does not', () => {
  assert.equal(computeScoringState([mk({ extra_type: 'bye', extra_runs: 1 })]).striker, 2);
  reset();
  assert.equal(computeScoringState([mk({ extra_type: 'legbye', extra_runs: 4 })]).striker, 1);
});

test('wicket empties the dismissed batter slot', () => {
  const st = computeScoringState([mk({ is_wicket: true, dismissed_player_id: 1, dismissal_type: 'bowled' })]);
  assert.equal(st.striker, null); assert.equal(st.nonStriker, 2);
  assert.equal(st.wickets, 1); assert.deepEqual(st.dismissed, [1]);
});

test('run out of the non-striker after one run', () => {
  const st = computeScoringState([mk({ batter_runs: 1, is_wicket: true, dismissed_player_id: 2, dismissal_type: 'run out' })]);
  // after one run the batters crossed: player 2 is now the striker and is out
  assert.equal(st.striker, null); assert.equal(st.nonStriker, 1);
});

test('voided deliveries are ignored but still advance the sequence number', () => {
  const a = mk({ batter_runs: 4, is_boundary: true });
  const b = mk({ batter_runs: 6, is_boundary: true, voided: true });
  const st = computeScoringState([a, b]);
  assert.equal(st.total, 4); assert.equal(st.nextSequence, 3); assert.equal(st.legalBalls, 1);
});

test('fall of wickets', () => {
  const ds = [mk({ batter_runs: 4, is_boundary: true }), mk({ is_wicket: true, dismissed_player_id: 1, dismissal_type: 'bowled' }),
              mk({ striker_id: 3, batter_runs: 1 }), mk({ striker_id: 2, non_striker_id: 3, is_wicket: true, dismissed_player_id: 2, dismissal_type: 'lbw' })];
  const f = fallOfWickets(ds);
  assert.equal(f.length, 2);
  assert.deepEqual([f[0].score, f[0].overs], [4, '0.2']);
  assert.deepEqual([f[1].score, f[1].overs], [5, '0.4']);
});

test('ball labels', () => {
  assert.equal(ballLabel(mk({ extra_type: 'wide', extra_runs: 1 })), 'Wd');
  assert.equal(ballLabel(mk({ batter_runs: 4, is_boundary: true })), '4');
  assert.equal(ballLabel(mk({ is_wicket: true, dismissed_player_id: 1, dismissal_type: 'lbw' })), 'W');
  assert.equal(ballLabel(mk({ extra_type: 'legbye', extra_runs: 2 })), '2lb');
});
console.log('All cricket utility tests passed');
