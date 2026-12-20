import { supabase } from '../lib/supabase';
import { fetchPage, rpc, unwrap } from './common';
import type { CampaignSummary, Page } from '../types';

/* eslint-disable @typescript-eslint/no-explicit-any */
export function listCampaigns(f: { status?: string; search?: string }, page: number, pageSize = 9): Promise<Page<CampaignSummary>> {
  let q: any = supabase.from('campaign_summaries').select('*', { count: 'exact' }).order('end_time', { ascending: false });
  if (f.status) q = q.eq('status', f.status);
  if (f.search) q = q.ilike('player_name', `%${f.search.replace(/[%_,()]/g, ' ').trim()}%`);
  return fetchPage<CampaignSummary>(q, page, pageSize);
}
export const getCampaign = (id: number) =>
  unwrap<CampaignSummary | null>(supabase.from('campaign_summaries').select('*').eq('campaign_id', id).maybeSingle());
export const getActiveCampaigns = (limit = 4) =>
  unwrap<CampaignSummary[]>(supabase.from('campaign_summaries').select('*').eq('status', 'Active').order('end_time').limit(limit));
export const getMyValuation = async (id: number) => (await rpc<any[]>('my_valuation', { p_campaign_id: id }))[0] as
  { bid_amount: number; bid_time: string; updated_at: string; team_id: number | null } | undefined;
export const getDistribution = (id: number) => rpc<{ bucket: number; range_start: number; range_end: number; bid_count: number }[]>('campaign_distribution', { p_campaign_id: id, p_buckets: 8 });
export const getParticipationTrend = (id: number) => rpc<{ day: string; new_participants: number; cumulative: number }[]>('campaign_participation_trend', { p_campaign_id: id });
export const submitValuation = (id: number, amount: number, teamId: number | null) => rpc('submit_valuation', { p_campaign_id: id, p_amount: amount, p_team_id: teamId });
export const updateValuation = (id: number, amount: number, teamId: number | null) => rpc('update_valuation', { p_campaign_id: id, p_amount: amount, p_team_id: teamId });
export const createCampaign = (a: { playerId: number; title: string; description: string; min: number; max: number; start: string | null }) =>
  rpc<number>('create_campaign', { p_player_id: a.playerId, p_title: a.title, p_description: a.description, p_min: a.min, p_max: a.max, p_start: a.start });
export const setCampaignStatus = (id: number, status: 'Closed' | 'Cancelled') => rpc('set_campaign_status', { p_campaign_id: id, p_status: status });
export const getMyParticipation = async (userId: string) =>
  unwrap<any[]>(supabase.from('auction_bids').select('bid_amount, bid_time, updated_at, campaign:auction_campaigns(campaign_id, campaign_title, status, player:players(full_name))').eq('user_id', userId).order('updated_at', { ascending: false }));
