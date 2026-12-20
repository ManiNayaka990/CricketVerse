import { supabase } from '../lib/supabase';
import { fetchAll, unwrap } from './common';
import type { Country, Format, Option, Season, Team, Tournament, Venue } from '../types';

export const getCountries = () => unwrap<Country[]>(supabase.from('countries').select('*').order('country_name'));
export const getFormats = () => unwrap<Format[]>(supabase.from('cricket_formats').select('*').order('format_id'));
export const getTeamsAll = () => fetchAll<Team>(() => supabase.from('teams').select('*').order('team_name'));
export const getVenuesAll = () => fetchAll<Venue>(() => supabase.from('venues').select('*').order('venue_name'));
export const getTournamentsAll = () => unwrap<Tournament[]>(supabase.from('tournaments').select('*').order('tournament_name'));
export const getSeasonsAll = () => unwrap<Season[]>(supabase.from('tournament_seasons').select('*').order('season_id', { ascending: false }));
export const getPlayersLite = () =>
  fetchAll<{ player_id: number; full_name: string; playing_role: string }>(() => supabase.from('players').select('player_id, full_name, playing_role').order('full_name'));

export const opts = <T,>(rows: T[] | undefined, value: (r: T) => string | number, label: (r: T) => string): Option[] =>
  (rows ?? []).map((r) => ({ value: value(r), label: label(r) }));
