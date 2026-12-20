import { rpc, unwrap } from './common';
import { supabase } from '../lib/supabase';

/* eslint-disable @typescript-eslint/no-explicit-any */
export interface AnalyticsFilters { from?: string; to?: string; formatId?: string; tournamentId?: string; seasonId?: string; teamId?: string; playerId?: string }

const n = (v?: string) => (v ? Number(v) : null);
const base = (f: AnalyticsFilters) => ({
  p_from: f.from || null, p_to: f.to || null, p_format_id: n(f.formatId), p_tournament_id: n(f.tournamentId), p_season_id: n(f.seasonId),
});
export const playerLeaders = (f: AnalyticsFilters) => rpc<any[]>('analytics_player_leaders', { ...base(f), p_team_id: n(f.teamId), p_player_id: n(f.playerId) });
export const battingInnings = (f: AnalyticsFilters, limit = 10) => rpc<any[]>('analytics_batting_innings', { ...base(f), p_team_id: n(f.teamId), p_player_id: n(f.playerId), p_limit: limit });
export const bowlingInnings = (f: AnalyticsFilters, limit = 10) => rpc<any[]>('analytics_bowling_innings', { ...base(f), p_team_id: n(f.teamId), p_player_id: n(f.playerId), p_limit: limit });
export const teamStats = (f: AnalyticsFilters) => rpc<any[]>('analytics_team_stats', { ...base(f), p_team_id: n(f.teamId) });
export const matchBreakdown = (f: AnalyticsFilters) => rpc<any>('analytics_match_breakdown', { ...base(f), p_team_id: n(f.teamId) });
export const community = (f: { from?: string; to?: string; role?: string; countryId?: string; playerId?: string }) =>
  rpc<any>('analytics_community', { p_from: f.from || null, p_to: f.to || null, p_role: f.role || null, p_country_id: f.countryId ? Number(f.countryId) : null, p_player_id: f.playerId ? Number(f.playerId) : null });
export const teamDemand = (teamId: number) => rpc<any[]>('team_demand', { p_team_id: teamId });
export const teamDemandOverview = () => rpc<any[]>('team_demand_overview');
export const valuationTrend = (playerId: number | null) => rpc<any[]>('campaign_valuation_trend', { p_player_id: playerId });

export const dashboardSummary = () => rpc<Record<string, number>>('dashboard_summary');
export const topBatsmen = (limit = 8) => unwrap<any[]>(supabase.from('top_batsmen').select('*').order('runs', { ascending: false }).limit(limit));
export const topBowlers = (limit = 8) => unwrap<any[]>(supabase.from('top_bowlers').select('*').order('wickets', { ascending: false }).limit(limit));
export const teamComparison = () => unwrap<any[]>(supabase.from('team_match_stats').select('*').gt('matches_played', 0).order('wins', { ascending: false }).limit(8));
