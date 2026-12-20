import { rpc } from './common';

export interface DeliveryInput {
  inningsId: number; expectedSequence: number;
  strikerId: number; nonStrikerId: number; bowlerId: number;
  batterRuns: number; extraType: string | null; extraRuns: number;
  isWicket: boolean; dismissedPlayerId: number | null; dismissalType: string | null; fielderId: number | null; allRun: boolean;
}

/** One database transaction: validates, inserts the ball and rebuilds totals. Throws if anything is invalid. */
export const recordDelivery = (d: DeliveryInput) =>
  rpc<{ delivery_id: number; sequence_no: number; total_runs: number; wickets: number; legal_balls: number; innings_status: string }>('record_delivery', {
    p_innings_id: d.inningsId, p_expected_sequence: d.expectedSequence,
    p_striker_id: d.strikerId, p_non_striker_id: d.nonStrikerId, p_bowler_id: d.bowlerId,
    p_batter_runs: d.batterRuns, p_extra_type: d.extraType, p_extra_runs: d.extraRuns,
    p_is_wicket: d.isWicket, p_dismissed_player_id: d.dismissedPlayerId, p_dismissal_type: d.dismissalType,
    p_fielder_id: d.fielderId, p_all_run: d.allRun,
  });
export const voidLastDelivery = (inningsId: number, reason: string) => rpc('void_last_delivery', { p_innings_id: inningsId, p_reason: reason });
export const endInnings = (inningsId: number) => rpc('end_innings', { p_innings_id: inningsId });
