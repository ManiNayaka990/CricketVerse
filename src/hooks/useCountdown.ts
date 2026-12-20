import { useEffect, useState } from 'react';
import { timeRemaining } from '../utils/format';

export function useCountdown(end: string | undefined) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!end) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [end]);
  return end ? timeRemaining(end, now) : { done: true, text: '-' };
}
