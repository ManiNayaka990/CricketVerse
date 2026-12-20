import { useEffect, useRef } from 'react';
import { supabase } from '../lib/supabase';

export interface Binding { table: string; filter?: string; event?: '*' | 'INSERT' | 'UPDATE' | 'DELETE' }

/**
 * Subscribes to Postgres changes (Supabase Realtime). Changes only arrive after the database COMMITS,
 * so failed scoring transactions never reach viewers. Events are debounced into a single refresh.
 * The channel is removed on unmount (or when the bindings change), preventing duplicate subscriptions.
 */
export function useRealtime(channelName: string, bindings: Binding[], onChange: () => void, enabled = true) {
  const cb = useRef(onChange);
  cb.current = onChange;
  const key = JSON.stringify(bindings);

  useEffect(() => {
    if (!enabled || bindings.length === 0) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const fire = () => { clearTimeout(timer); timer = setTimeout(() => cb.current(), 250); };
    let channel = supabase.channel(`${channelName}:${Math.random().toString(36).slice(2, 8)}`);
    for (const b of bindings) {
      channel = channel.on(
        'postgres_changes' as never,
        { event: b.event ?? '*', schema: 'public', table: b.table, ...(b.filter ? { filter: b.filter } : {}) } as never,
        fire as never,
      );
    }
    channel.subscribe();
    return () => { clearTimeout(timer); void supabase.removeChannel(channel); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channelName, key, enabled]);
}
