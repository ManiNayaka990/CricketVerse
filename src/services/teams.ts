import { supabase } from '../lib/supabase';
import { fetchPage, PAGE_SIZE, unwrap } from './common';
import { escapeLike } from '../utils/format';
import type { MatchOverview, Page, Team } from '../types';

/* eslint-disable @typescript-eslint/no-explicit-any */
export interface TeamFilters { search?: string; type?: string; countryId?: string }

export function listTeams(f: TeamFilters, page: number): Promise<Page<Team>> {
  let q: any = supabase.from('teams').select('*, country:countries(country_name)', { count: 'exact' }).order('team_name');
  const s = f.search ? escapeLike(f.search) : '';
  if (s) q = q.or(`team_name.ilike.%${s}%,short_name.ilike.%${s}%`);
  if (f.type) q = q.eq('team_type', f.type);
  if (f.countryId) q = q.eq('country_id', f.countryId);
  return fetchPage<Team>(q, page, PAGE_SIZE);
}

export const getTeam = (id: number) =>
  unwrap<Team | null>(supabase.from('teams').select('*, country:countries(country_name)').eq('team_id', id).maybeSingle());

export const getTeamStats = (id: number) =>
  unwrap<any | null>(supabase.from('team_performance_summary').select('*').eq('team_id', id).maybeSingle());

export const getTeamRoster = (id: number) =>
  unwrap<any[]>(supabase.from('player_team_history').select('history_id, start_date, end_date, competition_type, player:players(player_id, full_name, playing_role, batting_style, bowling_style)').eq('team_id', id).order('start_date', { ascending: false }));

export const getTeamMatches = (id: number, limit = 30) =>
  unwrap<MatchOverview[]>(supabase.from('match_overview').select('*').contains('team_ids', [id]).order('match_date', { ascending: false }).limit(limit));
