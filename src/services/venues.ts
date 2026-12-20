import { supabase } from '../lib/supabase';
import { fetchPage, PAGE_SIZE, unwrap } from './common';
import { escapeLike } from '../utils/format';
import type { MatchOverview, Page, Venue } from '../types';

/* eslint-disable @typescript-eslint/no-explicit-any */
export function listVenues(f: { search?: string; countryId?: string }, page: number): Promise<Page<Venue>> {
  let q: any = supabase.from('venues').select('*, country:countries(country_name)', { count: 'exact' }).order('venue_name');
  const s = f.search ? escapeLike(f.search) : '';
  if (s) q = q.or(`venue_name.ilike.%${s}%,city.ilike.%${s}%`);
  if (f.countryId) q = q.eq('country_id', f.countryId);
  return fetchPage<Venue>(q, page, PAGE_SIZE);
}
export const getVenue = (id: number) =>
  unwrap<Venue | null>(supabase.from('venues').select('*, country:countries(country_name)').eq('venue_id', id).maybeSingle());
export const getVenueMatches = (id: number) =>
  unwrap<MatchOverview[]>(supabase.from('match_overview').select('*').eq('venue_id', id).order('match_date', { ascending: false }).limit(200));
