import { supabase } from '../lib/supabase';
import type { Page } from '../types';

export const PAGE_SIZE = 12;

/* eslint-disable @typescript-eslint/no-explicit-any */
export async function unwrap<T = any>(p: PromiseLike<{ data: any; error: any }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw error;
  return data as T;
}

/** Runs a count-enabled query builder for one page of results (database pagination). */
export async function fetchPage<T>(query: any, page: number, pageSize = PAGE_SIZE): Promise<Page<T>> {
  const from = (page - 1) * pageSize;
  const { data, error, count } = await query.range(from, from + pageSize - 1);
  if (error) throw error;
  return { rows: (data ?? []) as T[], total: count ?? 0 };
}

/** Loads every row in 1000-row chunks (PostgREST caps each response). Use only for bounded data sets. */
export async function fetchAll<T>(make: () => any, chunk = 1000, maxRows = 20000): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; from < maxRows; from += chunk) {
    const { data, error } = await make().range(from, from + chunk - 1);
    if (error) throw error;
    out.push(...((data ?? []) as T[]));
    if (!data || data.length < chunk) break;
  }
  return out;
}

export const rpc = async <T = any>(fn: string, args?: Record<string, unknown>): Promise<T> => unwrap<T>(supabase.rpc(fn, args));
