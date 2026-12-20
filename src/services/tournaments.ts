import { supabase } from '../lib/supabase';
import { fetchPage, PAGE_SIZE, rpc, unwrap } from './common';
import { escapeLike } from '../utils/format';
import type { MatchOverview, Page, Season, Tournament } from '../types';

/* eslint-disable @typescript-eslint/no-explicit-any */
export function listTournaments(f: { search?: string; type?: string; formatId?: string }, page: number): Promise<Page<Tournament>> {
  let q: any = supabase.from('tournaments').select('*, format:cricket_formats(format_name), country:countries(country_name)', { count: 'exact' }).order('tournament_name');
  const s = f.search ? escapeLike(f.search) : '';
  if (s) q = q.ilike('tournament_name', `%${s}%`);
  if (f.type) q = q.eq('tournament_type', f.type);
  if (f.formatId) q = q.eq('format_id', f.formatId);
  return fetchPage<Tournament>(q, page, PAGE_SIZE);
}
export const getTournament = (id: number) =>
  unwrap<Tournament | null>(supabase.from('tournaments').select('*, format:cricket_formats(format_name), country:countries(country_name)').eq('tournament_id', id).maybeSingle());
export const getSeasons = (tournamentId: number) =>
  unwrap<Season[]>(supabase.from('tournament_seasons').select('*').eq('tournament_id', tournamentId).order('start_date', { ascending: false }));
export const getTournamentMatches = (tournamentId: number, seasonId?: number | null) => {
  let q: any = supabase.from('match_overview').select('*').eq('tournament_id', tournamentId).order('match_date', { ascending: false }).limit(200);
  if (seasonId) q = q.eq('season_id', seasonId);
  return unwrap<MatchOverview[]>(q);
};
export const getStandings = (seasonId: number) => rpc<any[]>('tournament_standings', { p_season_id: seasonId });
export const getTopBatters = (tid: number, sid: number | null) => rpc<any[]>('tournament_top_batters', { p_tournament_id: tid, p_season_id: sid });
export const getTopBowlers = (tid: number, sid: number | null) => rpc<any[]>('tournament_top_bowlers', { p_tournament_id: tid, p_season_id: sid });
