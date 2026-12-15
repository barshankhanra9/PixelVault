import React from 'react';
import { motion } from 'motion/react';
import { CheckCircle2 } from 'lucide-react';

interface CompletionBadgeProps {
  title: string;
  subtitle?: string;
}

export const CompletionBadge: React.FC<CompletionBadgeProps> = ({ title, subtitle }) => {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.96, y: 6 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
      className="inline-flex items-center gap-2.5 rounded-xl border border-emerald-500/35 bg-emerald-500/12 px-3.5 py-2 text-emerald-700 dark:text-emerald-300"
    >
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
    </motion.div>
  );
};
