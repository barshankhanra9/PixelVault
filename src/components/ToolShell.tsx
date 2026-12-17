import React from 'react';
import { ArrowLeft, Share2, Sparkles } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useShare } from '../context/ShareContext';
import { TOOLS_CATALOG, ToolId, getToolById, getToolByPath } from '../types/tools';
import { SupportBannerCard } from './SupportBannerCard';
import { ToolFaqCard } from './ToolFaqCard';

interface ToolShellProps {
  toolId?: ToolId;
  title: string;
  subtitle: string;
  accentColor: 'emerald' | 'amber' | 'rose' | 'violet';
  onBack: () => void;
  onLoadSample?: () => void;
  sampleLabel?: string;
  loadingSample?: boolean;
  children: React.ReactNode;
}

const ACCENT_RING: Record<ToolShellProps['accentColor'], string> = {
  emerald:
    'text-emerald-700 dark:text-emerald-300 border-emerald-500/25 bg-emerald-500/[0.12] hover:bg-emerald-500/[0.2]',
  amber:
    'text-amber-700 dark:text-amber-300 border-amber-500/25 bg-amber-500/[0.12] hover:bg-amber-500/[0.2]',
  rose: 'text-rose-700 dark:text-rose-300 border-rose-500/25 bg-rose-500/[0.12] hover:bg-rose-500/[0.2]',
  violet:
    'text-violet-700 dark:text-violet-300 border-violet-500/25 bg-violet-500/[0.12] hover:bg-violet-500/[0.2]',
};

export const ToolShell: React.FC<ToolShellProps> = ({
  toolId,
  title,
  subtitle,
  accentColor,
  onBack,
  onLoadSample,
  sampleLabel = 'Try Sample File',
  loadingSample = false,
  children,
}) => {
  const { openShareForTool } = useShare();
  const { t } = useLanguage();

  const resolvedMeta =
    (toolId ? getToolById(toolId) : null) ??
    (typeof window !== 'undefined' ? getToolByPath(window.location.pathname) : null) ??
    TOOLS_CATALOG.find((item) => item.title === title) ??
    null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E2E8F0] dark:border-white/[0.08]">
        <div className="flex items-start gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to tools"
            className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-white dark:bg-[#111623] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#182032] transition-all active:scale-[0.98] shrink-0 shadow-xs dark:shadow-none"
          >
            <ArrowLeft className="w-4 h-4" strokeWidth={1.75} />
          </button>
          <div className="min-w-0">
            <h1 className="font-display font-bold text-lg sm:text-2xl tracking-[-0.025em] text-slate-900 dark:text-white leading-tight">
              {title}
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-0.5">
              {subtitle}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => openShareForTool(resolvedMeta?.id ?? null)}
            className="min-h-[42px] px-3.5 py-2 rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-white dark:bg-[#111623] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#182032] text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] whitespace-nowrap shrink-0 shadow-xs dark:shadow-none"
          >
            <Share2 className="w-4 h-4 text-emerald-500 shrink-0" strokeWidth={1.75} />
            <span>{t.header.shareTool}</span>
          </button>

          {onLoadSample && (
            <button
              type="button"
              onClick={onLoadSample}
              disabled={loadingSample}
              className={`min-h-[42px] px-4 py-2 rounded-xl border text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98] whitespace-nowrap shrink-0 disabled:opacity-60 ${ACCENT_RING[accentColor]}`}
            >
              <Sparkles className="w-4 h-4 shrink-0" strokeWidth={1.75} />
              <span>{loadingSample ? 'Generating Sample…' : sampleLabel}</span>
            </button>
          )}
        </div>
      </div>

      {children}

      {resolvedMeta && <ToolFaqCard tool={resolvedMeta} accentColor={accentColor} />}

      <SupportBannerCard />
    </div>
  );
};
