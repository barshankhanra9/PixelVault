import React from 'react';
import { ArrowLeft, Share2, Sparkles } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useShare } from '../context/ShareContext';
import { TOOLS_CATALOG, ToolId, getToolById, getToolByPath } from '../types/tools';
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
    'text-emerald-600 dark:text-emerald-400 border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20',
  amber:
    'text-amber-600 dark:text-amber-400 border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20',
  rose: 'text-rose-600 dark:text-rose-400 border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20',
  violet:
    'text-violet-600 dark:text-violet-400 border-violet-500/30 bg-violet-500/10 hover:bg-violet-500/20',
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
    TOOLS_CATALOG.find((t) => t.title === title) ??
    null;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-start gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to tools"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A2A] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors active:scale-95 shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <h1 className="font-display font-bold text-lg sm:text-2xl text-slate-900 dark:text-white leading-tight">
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
            className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131A2A] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-all active:scale-95 whitespace-nowrap shrink-0"
          >
            <Share2 className="w-4 h-4 text-emerald-500 shrink-0" />
            <span>{t.header.shareTool}</span>
          </button>

          {onLoadSample && (
            <button
              type="button"
              onClick={onLoadSample}
              disabled={loadingSample}
              className={`min-h-[44px] px-4 py-2 rounded-xl border text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all active:scale-95 whitespace-nowrap shrink-0 disabled:opacity-60 ${ACCENT_RING[accentColor]}`}
            >
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>{loadingSample ? 'Generating Sample…' : sampleLabel}</span>
            </button>
          )}
        </div>
      </div>

      {children}

      {resolvedMeta && <ToolFaqCard tool={resolvedMeta} accentColor={accentColor} />}
    </div>
  );
};
