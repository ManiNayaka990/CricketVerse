import { ReactNode } from 'react';
import { EmptyState } from './ui';

export const CHART_COLORS = ['#10b981', '#38bdf8', '#f59e0b', '#a78bfa', '#fb7185', '#2dd4bf', '#facc15', '#60a5fa'];
export const axisProps = { stroke: '#64748b', fontSize: 11, tickLine: false } as const;
export const tooltipStyle = { contentStyle: { background: '#0c1530', border: '1px solid #243a73', borderRadius: 8, color: '#e2e8f0' }, labelStyle: { color: '#94a3b8' } } as const;

export function ChartCard({ title, subtitle, empty, children, height = 260 }: { title: string; subtitle?: string; empty?: boolean; children: ReactNode; height?: number }) {
  return (
    <div className="card">
      <div className="mb-2"><h3 className="text-sm font-semibold text-white">{title}</h3>{subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}</div>
      {empty ? <EmptyState title="No data for this chart yet" /> : <div style={{ height }}>{children}</div>}
    </div>
  );
}
