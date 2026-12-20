import { supabase } from '../lib/supabase';
import { fetchPage, unwrap } from './common';
import type { Page } from '../types';

/* eslint-disable @typescript-eslint/no-explicit-any */
export const getActivity = (page: number): Promise<Page<any>> =>
  fetchPage<any>(supabase.from('admin_activity_log').select('*, admin:profiles(full_name)', { count: 'exact' }).order('created_at', { ascending: false }), page, 15);

export const countUsers = async () => {
  const { count, error } = await supabase.from('profiles').select('id', { count: 'exact', head: true });
  if (error) throw error;
  return count ?? 0;
};

export const updateOwnName = (id: string, name: string) => unwrap(supabase.from('profiles').update({ full_name: name.trim() }).eq('id', id));
