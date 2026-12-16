import React from 'react';
import { motion } from 'motion/react';
import { CheckCircle2, Share2 } from 'lucide-react';
import { useShare } from '../context/ShareContext';
import { ToolId, getToolByPath } from '../types/tools';

interface CompletionBadgeProps {
  title: string;
  subtitle?: string;
  toolId?: ToolId;
}

export const CompletionBadge: React.FC<CompletionBadgeProps> = ({ title, subtitle, toolId }) => {
  const { openShareForTool } = useShare();

  const resolvedToolId =
    toolId ??
    (typeof window !== 'undefined' ? getToolByPath(window.location.pathname)?.id : undefined) ??
    null;

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.96, y: 6 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
      className="inline-flex flex-wrap items-center gap-2.5"
    >
      <div className="inline-flex items-center gap-2.5 rounded-xl border border-emerald-500/35 bg-emerald-500/12 px-3.5 py-2 text-emerald-700 dark:text-emerald-300">
        <motion.div
          initial={{ scale: 0.5, rotate: -15 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
          className="shrink-0"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-500" />
        </motion.div>
        <div className="min-w-0">
          <div className="text-xs sm:text-sm font-semibold leading-tight">{title}</div>
          {subtitle && (
            <div className="text-[11px] font-mono opacity-85 tabular-nums mt-0.5">{subtitle}</div>
          )}
        </div>
      </div>

      <button
        type="button"
        onClick={() => openShareForTool(resolvedToolId)}
        className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F19] hover:bg-emerald-500/10 hover:border-emerald-500/40 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 transition-all active:scale-95 whitespace-nowrap shrink-0"
      >
        <Share2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
        <span>Share This Tool</span>
      </button>
    </motion.div>
  );
};
