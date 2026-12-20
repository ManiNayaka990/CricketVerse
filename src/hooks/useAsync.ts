import { useCallback, useEffect, useRef, useState } from 'react';
import { toUserMessage } from '../utils/errors';

export interface AsyncState<T> { data: T | undefined; loading: boolean; error: string | null; reload: () => void }

/** Runs `fn` whenever `deps` change. Stale responses are ignored. */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]): AsyncState<T> {
  const [data, setData] = useState<T | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const counter = useRef(0);
  const fnRef = useRef(fn);
  fnRef.current = fn;

  useEffect(() => {
    const id = ++counter.current;
    setLoading(true);
    fnRef.current()
      .then((d) => { if (id === counter.current) { setData(d); setError(null); } })
      .catch((e) => { if (id === counter.current) setError(toUserMessage(e, 'Could not load data.')); })
      .finally(() => { if (id === counter.current) setLoading(false); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { data, loading, error, reload };
}
