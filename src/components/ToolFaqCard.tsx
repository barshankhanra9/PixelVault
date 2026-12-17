import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronDown, HelpCircle } from 'lucide-react';
import { ToolMeta } from '../types/tools';

interface ToolFaqCardProps {
  tool: ToolMeta;
  accentColor: 'emerald' | 'amber' | 'rose' | 'violet';
}

const ACCENT_TEXT: Record<ToolFaqCardProps['accentColor'], string> = {
  emerald: 'text-emerald-600 dark:text-emerald-400',
  amber: 'text-amber-600 dark:text-amber-400',
  rose: 'text-rose-600 dark:text-rose-400',
  violet: 'text-violet-600 dark:text-violet-400',
};

const TRANSITION_EASE = [0.22, 1, 0.36, 1] as const;

export const ToolFaqCard: React.FC<ToolFaqCardProps> = ({ tool, accentColor }) => {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <section
      aria-label={`How to use ${tool.title} and frequently asked questions`}
      className="rounded-2xl bg-white dark:bg-[#111623] border border-[#E2E8F0] dark:border-white/[0.08] shadow-sm dark:shadow-none overflow-hidden"
    >
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        className="w-full min-h-[52px] px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50/80 dark:hover:bg-[#182032] transition-colors"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <HelpCircle className={`w-4 h-4 shrink-0 ${ACCENT_TEXT[accentColor]}`} strokeWidth={1.75} />
          <div className="min-w-0">
            <h2 className="font-display font-bold text-sm sm:text-base text-slate-900 dark:text-white truncate">
              How to Use &amp; FAQ — {tool.shortTitle}
            </h2>
            <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
              {tool.metaLabel} · 100% private client-side guide
            </p>
          </div>
        </div>
        <ChevronDown
          strokeWidth={1.75}
          className={`w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: TRANSITION_EASE }}
            className="overflow-hidden"
          >
            <div className="px-4 sm:px-5 pb-5 pt-3 border-t border-[#E2E8F0] dark:border-white/[0.08] space-y-5">
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Quick Steps
                </h3>
                <ol className="space-y-2">
                  {tool.howToSteps.map((step, index) => (
                    <li
                      key={step}
                      className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed"
                    >
                      <span
                        className={`font-mono text-xs font-bold tabular-nums shrink-0 mt-0.5 ${ACCENT_TEXT[accentColor]}`}
                      >
                        0{index + 1}.
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </div>

              <div className="space-y-3 pt-3 border-t border-[#E2E8F0] dark:border-white/[0.08]">
                <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Frequently Asked Questions
                </h3>
                <div className="space-y-3">
                  {tool.faqs.map((faq) => (
                    <div key={faq.question} className="space-y-1">
                      <h4 className="font-display font-semibold text-xs sm:text-sm text-slate-900 dark:text-white">
                        {faq.question}
                      </h4>
                      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                        {faq.answer}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
};
