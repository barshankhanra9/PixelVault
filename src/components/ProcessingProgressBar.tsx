import React from 'react';
import { Loader2 } from 'lucide-react';

interface ProcessingProgressBarProps {
  percent: number;
  stage: string;
  accentColor?: 'emerald' | 'amber' | 'rose' | 'violet';
  detail?: string;
}

const ACCENT_BAR: Record<NonNullable<ProcessingProgressBarProps['accentColor']>, string> = {
  emerald: 'bg-emerald-500',
  amber: 'bg-amber-500',
  rose: 'bg-rose-500',
  violet: 'bg-violet-500',
};

const ACCENT_ICON: Record<NonNullable<ProcessingProgressBarProps['accentColor']>, string> = {
  emerald: 'text-emerald-500',
  amber: 'text-amber-500',
  rose: 'text-rose-500',
  violet: 'text-violet-500',
};

export const ProcessingProgressBar: React.FC<ProcessingProgressBarProps> = ({
  percent,
  stage,
  accentColor = 'emerald',
  detail,
}) => {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));

  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={clamped}
      className="rounded-2xl bg-white dark:bg-[#111623] border border-[#E2E8F0] dark:border-white/[0.08] shadow-sm dark:shadow-none p-4 flex items-center gap-3.5"
    >
      <Loader2 className={`w-5 h-5 animate-spin shrink-0 ${ACCENT_ICON[accentColor]}`} />
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2 text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-100">
          <span className="truncate">{stage}</span>
          <span className="font-mono font-bold tabular-nums shrink-0">{clamped}%</span>
        </div>
        <div className="mt-2 h-2 w-full rounded-full bg-slate-200 dark:bg-[#182032] overflow-hidden">
          <div
            className={`h-full rounded-full transition-[width] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] pv-progress-shimmer ${ACCENT_BAR[accentColor]}`}
            style={{ width: `${clamped}%` }}
          />
        </div>
        {detail && (
          <p className="mt-1.5 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 truncate">
            {detail}
          </p>
        )}
      </div>
    </div>
  );
};
