import React from 'react';
import { useSupport } from '../context/SupportContext';
import { WarmCoffeeIcon } from './WarmCoffeeIcon';

export const SupportBannerCard: React.FC = () => {
  const { openSupportModal } = useSupport();

  return (
    <section aria-label="Support PixelVault" className="pt-2">
      <div className="rounded-2xl p-[1px] bg-gradient-to-r from-amber-400/45 via-rose-400/35 to-amber-400/45 dark:from-amber-400/25 dark:via-rose-400/20 dark:to-amber-400/25 shadow-sm dark:shadow-none transition-all duration-200 hover:from-amber-400/75 hover:via-rose-400/65 hover:to-amber-400/75 hover:shadow-[0_10px_30px_-12px_rgba(245,158,11,0.22)]">
        <button
          type="button"
          onClick={openSupportModal}
          className="group relative w-full text-left rounded-[15px] bg-gradient-to-r from-amber-50/60 via-white to-white dark:from-[#161926] dark:via-[#111623] dark:to-[#111623] hover:from-amber-50/90 hover:via-amber-50/20 hover:to-white dark:hover:from-[#1B1F30] dark:hover:via-[#141A29] dark:hover:to-[#111623] px-5 py-4.5 sm:px-6 sm:py-5 flex items-center gap-4 transition-all duration-200 active:scale-[0.995] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 overflow-hidden"
        >
          <div className="relative w-12 h-12 rounded-2xl p-[1px] bg-gradient-to-br from-amber-400/60 via-rose-400/50 to-amber-500/60 shrink-0 shadow-xs">
            <div className="w-full h-full rounded-[15px] bg-white dark:bg-[#0E1320] flex items-center justify-center">
              <WarmCoffeeIcon className="w-6 h-6 transition-transform duration-200 group-hover:scale-105" />
            </div>
          </div>

          <div className="min-w-0 flex-1 space-y-1">
            <h2 className="font-display font-bold text-sm sm:text-[15px] text-slate-900 dark:text-white leading-snug tracking-[-0.015em]">
              Support PixelVault • Keep It 100% Free &amp; Ad-Light
            </h2>
            <p className="text-xs sm:text-[13px] text-slate-600 dark:text-slate-400 leading-relaxed max-w-2xl">
              Zero ads, zero paywalls, and zero server uploads — tap here if these offline tools saved you time today.
            </p>
          </div>
        </button>
      </div>
    </section>
  );
};
