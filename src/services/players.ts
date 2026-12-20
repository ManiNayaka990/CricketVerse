import { supabase } from '../lib/supabase';
import { fetchPage, PAGE_SIZE, rpc, unwrap } from './common';
import { escapeLike } from '../utils/format';
import type { Page, Player } from '../types';

export interface PlayerFilters { search?: string; countryId?: string; role?: string; batting?: string; bowling?: string; teamId?: string }

/* eslint-disable @typescript-eslint/no-explicit-any */
export async function listPlayers(f: PlayerFilters, page: number): Promise<Page<Player>> {
  let ids: number[] | null = null;
  if (f.teamId) {
    const rows = await unwrap<{ player_id: number }[]>(supabase.from('player_team_history').select('player_id').eq('team_id', f.teamId));
    ids = [...new Set(rows.map((r) => r.player_id))];
    if (!ids.length) return { rows: [], total: 0 };
  }
  let q: any = supabase.from('players').select('*, country:countries(country_name, country_code)', { count: 'exact' }).order('full_name');
  const s = f.search ? escapeLike(f.search) : '';
  if (s) q = q.ilike('full_name', `%${s}%`);
  if (f.countryId) q = q.eq('country_id', f.countryId);
  if (f.role) q = q.eq('playing_role', f.role);
  if (f.batting) q = q.eq('batting_style', f.batting);
  if (f.bowling) q = q.eq('bowling_style', f.bowling);
  if (ids) q = q.in('player_id', ids);
  const res = await fetchPage<Player>(q, page, PAGE_SIZE);
  if (res.rows.length) {
    const hist = await unwrap<any[]>(
      supabase.from('player_team_history').select('player_id, start_date, end_date, team:teams(team_name, team_type)')
        .in('player_id', res.rows.map((r) => r.player_id)).order('start_date', { ascending: false }),
    );
    for (const p of res.rows) {
      const mine = hist.filter((h) => h.player_id === p.player_id);
      const current = mine.filter((h) => !h.end_date);
      const pick = current.find((h) => h.team?.team_type === 'International') ?? current[0] ?? mine[0];
      p.current_team = pick?.team?.team_name ?? null;
    }
  }
  return res;
}

export const getPlayer = (id: number) =>
  unwrap<Player | null>(supabase.from('players').select('*, country:countries(country_name, country_code)').eq('player_id', id).maybeSingle());

export const getPlayerHistory = (id: number) =>
  unwrap<any[]>(supabase.from('player_team_history').select('*, team:teams(team_id, team_name, short_name, team_type)').eq('player_id', id).order('start_date', { ascending: false }));

export const getCareerStats = (id: number) => rpc<{ batting: any; bowling: any; fielding: any; matches: number }>('player_career_stats', { p_player_id: id });

export async function getPlayerPerformances(id: number) {
  const [bat, bowl] = await Promise.all([
    unwrap<any[]>(supabase.from('batting_performances').select('runs, balls_faced, fours, sixes, is_out, innings:innings(match:matches(match_id, match_date))').eq('player_id', id)),
    unwrap<any[]>(supabase.from('bowling_performances').select('wickets, runs_conceded, legal_balls, innings:innings(match:matches(match_id, match_date))').eq('player_id', id)),
  ]);
  const byDate = (a: any, b: any) => (a.date as string).localeCompare(b.date);
  return {
    batting: bat.map((r) => ({ ...r, date: r.innings?.match?.match_date as string, match_id: r.innings?.match?.match_id as number })).sort(byDate),
    bowling: bowl.map((r) => ({ ...r, date: r.innings?.match?.match_date as string, match_id: r.innings?.match?.match_id as number })).sort(byDate),
  };
}
