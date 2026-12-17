import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { RefreshCw, X } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import {
  applyPwaUpdate,
  dismissPwaUpdate,
  subscribePwaUpdate,
} from '../utils/pwaUpdater';

const TRANSITION_EASE = [0.22, 1, 0.36, 1] as const;

export const PwaUpdateToast: React.FC = () => {
  const { t } = useLanguage();
  const [needRefresh, setNeedRefresh] = useState(false);
  const [updating, setUpdating] = useState(false);

  useEffect(() => {
    return subscribePwaUpdate(setNeedRefresh);
  }, []);

  const handleRefresh = async () => {
    setUpdating(true);
    await applyPwaUpdate();
  };

  return (
    <AnimatePresence>
      {needRefresh && (
        <motion.div
          role="status"
          aria-live="polite"
          initial={{ opacity: 0, y: 16, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 12, scale: 0.97 }}
          transition={{ duration: 0.22, ease: TRANSITION_EASE }}
          className="fixed bottom-20 md:bottom-5 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-1.5rem)] max-w-md"
        >
          <div className="rounded-2xl border border-emerald-500/35 bg-slate-900 dark:bg-[#111623] text-white shadow-2xl px-3.5 py-2.5 flex items-center justify-between gap-2.5">
            <button
              type="button"
              onClick={handleRefresh}
              disabled={updating}
              className="flex-1 min-w-0 flex items-center gap-2 text-left text-xs sm:text-sm font-medium text-slate-100 hover:text-emerald-300 transition-colors"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 text-emerald-400 shrink-0 ${
                  updating ? 'animate-spin' : ''
                }`}
              />
              <span className="truncate">{t.pwaToast.message}</span>
            </button>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleRefresh}
                disabled={updating}
                className="min-h-[32px] px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs whitespace-nowrap transition-colors active:scale-95"
              >
                {t.pwaToast.refresh}
              </button>
              <button
                type="button"
                onClick={dismissPwaUpdate}
                aria-label="Dismiss update notification"
                className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
