import { MatchOverview } from '../types';
import { oversFromBalls } from './cricket';

const currency = (import.meta.env.VITE_VALUATION_CURRENCY as string | undefined) ?? 'USD';

export const money = (n: number | null | undefined): string =>
  n === null || n === undefined ? '-' : new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: 0 }).format(Number(n));

export const num = (n: number | null | undefined, digits = 2): string =>
  n === null || n === undefined ? '-' : Number(n).toFixed(digits);

export const dateFmt = (d: string | null | undefined): string =>
  d ? new Date(d.length <= 10 ? d + 'T00:00:00' : d).toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' }) : '-';

export const dateTimeFmt = (d: string | null | undefined): string =>
  d ? new Date(d).toLocaleString(undefined, { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '-';

export const age = (dob: string | null): string => {
  if (!dob) return '-';
  const diff = Date.now() - new Date(dob).getTime();
  return String(Math.floor(diff / (365.25 * 24 * 3600 * 1000)));
};

export function scoreLine(m: MatchOverview): { team: string; score: string }[] {
  return m.teams.map((t) => {
    const inns = m.innings.filter((i) => i.batting_team_id === t.team_id);
    const score = inns.length
      ? inns.map((i) => `${i.total_runs}/${i.wickets} (${oversFromBalls(i.legal_balls)})`).join(' & ')
      : '';
    return { team: t.short_name, score };
  });
}

export function escapeLike(s: string): string {
  return s.replace(/[%_,()]/g, ' ').trim();
}

export function timeRemaining(end: string, now = Date.now()): { done: boolean; text: string } {
  const ms = new Date(end).getTime() - now;
  if (ms <= 0) return { done: true, text: 'Ended' };
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return { done: false, text: `${d}d ${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m ${String(sec).padStart(2, '0')}s` };
}
