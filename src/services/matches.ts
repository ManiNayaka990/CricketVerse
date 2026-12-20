import { supabase } from '../lib/supabase';
import { fetchAll, fetchPage, rpc, unwrap } from './common';
import type { BattingRow, BowlingRow, InningsRow, MatchOverview, Page } from '../types';
import type { Delivery } from '../utils/cricket';

/* eslint-disable @typescript-eslint/no-explicit-any */
export interface MatchFilters {
  formatId?: string; tournamentId?: string; seasonId?: string; teamId?: string; venueId?: string;
  status?: string; from?: string; to?: string;
}

export function listMatches(f: MatchFilters, page: number, pageSize = 10): Promise<Page<MatchOverview>> {
  let q: any = supabase.from('match_overview').select('*', { count: 'exact' }).order('match_date', { ascending: false }).order('match_id', { ascending: false });
  if (f.formatId) q = q.eq('format_id', f.formatId);
  if (f.tournamentId) q = q.eq('tournament_id', f.tournamentId);
  if (f.seasonId) q = q.eq('season_id', f.seasonId);
  if (f.teamId) q = q.contains('team_ids', [Number(f.teamId)]);
  if (f.venueId) q = q.eq('venue_id', f.venueId);
  if (f.status) q = q.eq('status', f.status);
  if (f.from) q = q.gte('match_date', f.from);
  if (f.to) q = q.lte('match_date', f.to);
  return fetchPage<MatchOverview>(q, page, pageSize);
}

export const getMatch = (id: number) =>
  unwrap<MatchOverview | null>(supabase.from('match_overview').select('*').eq('match_id', id).maybeSingle());

export const getLiveMatches = () =>
  unwrap<MatchOverview[]>(supabase.from('match_overview').select('*').eq('status', 'Live').order('match_date', { ascending: false }));

export const getRecentMatches = (limit = 6) =>
  unwrap<MatchOverview[]>(supabase.from('match_overview').select('*').order('match_date', { ascending: false }).order('match_id', { ascending: false }).limit(limit));

export interface MatchBundle {
  match: MatchOverview;
  innings: InningsRow[];
  batting: BattingRow[];
  bowling: BowlingRow[];
  deliveries: Delivery[];
  fow: { innings_id: number; wicket_no: number; player_id: number; score: number; overs: string; dismissal_type: string | null }[];
  names: Record<number, string>;
}

export async function getMatchBundle(matchId: number): Promise<MatchBundle | null> {
  const match = await getMatch(matchId);
  if (!match) return null;
  const innings = await unwrap<InningsRow[]>(supabase.from('innings').select('*').eq('match_id', matchId).order('innings_number'));
  const ids = innings.map((i) => i.innings_id);
  let batting: BattingRow[] = [], bowling: BowlingRow[] = [], deliveries: Delivery[] = [], fow: MatchBundle['fow'] = [];
  if (ids.length) {
    [batting, bowling, deliveries, fow] = await Promise.all([
      unwrap<BattingRow[]>(supabase.from('batting_performances').select('*').in('innings_id', ids).order('batting_performance_id')),
      unwrap<BowlingRow[]>(supabase.from('bowling_performances').select('*').in('innings_id', ids).order('bowling_performance_id')),
      fetchAll<Delivery>(() => supabase.from('deliveries').select('*').in('innings_id', ids).order('innings_id').order('sequence_no')),
      unwrap<MatchBundle['fow']>(supabase.from('fall_of_wickets').select('*').in('innings_id', ids).order('wicket_no')),
    ]);
  }
  const pids = new Set<number>();
  batting.forEach((b) => pids.add(b.player_id));
  bowling.forEach((b) => pids.add(b.player_id));
  deliveries.forEach((d) => { pids.add(d.striker_id); pids.add(d.non_striker_id); pids.add(d.bowler_id); if (d.fielder_id) pids.add(d.fielder_id); if (d.dismissed_player_id) pids.add(d.dismissed_player_id); });
  const names: Record<number, string> = {};
  if (pids.size) {
    const rows = await unwrap<{ player_id: number; full_name: string }[]>(supabase.from('players').select('player_id, full_name').in('player_id', [...pids]));
    rows.forEach((r) => { names[r.player_id] = r.full_name; });
  }
  return { match, innings, batting, bowling, deliveries, fow, names };
}

/** Squad of a team on a given date, derived from player_team_history. */
export async function getSquad(teamId: number, onDate: string) {
  const rows = await unwrap<any[]>(
    supabase.from('player_team_history').select('player:players(player_id, full_name, playing_role)')
      .eq('team_id', teamId).lte('start_date', onDate).or(`end_date.is.null,end_date.gte.${onDate}`),
  );
  return rows.map((r) => r.player as { player_id: number; full_name: string; playing_role: string }).sort((a, b) => a.full_name.localeCompare(b.full_name));
}

export const createMatch = (a: {
  seasonId: number | null; formatId: number; venueId: number | null; matchNumber: number | null; date: string; time: string | null;
  teamIds: number[]; tossWinner: number | null; tossDecision: string | null;
}) => rpc<number>('create_match', {
  p_season_id: a.seasonId, p_format_id: a.formatId, p_venue_id: a.venueId, p_match_number: a.matchNumber, p_match_date: a.date,
  p_start_time: a.time, p_team_ids: a.teamIds, p_toss_winner_team_id: a.tossWinner, p_toss_decision: a.tossDecision,
});
export const setMatchResult = (a: { matchId: number; status: string; resultType: string | null; winner: number | null; summary: string | null }) =>
  rpc('set_match_result', { p_match_id: a.matchId, p_status: a.status, p_result_type: a.resultType, p_winner_team_id: a.winner, p_summary: a.summary });
export const createInnings = (matchId: number, battingTeamId: number, n: number) =>
  rpc<number>('create_innings', { p_match_id: matchId, p_batting_team_id: battingTeamId, p_innings_number: n });
