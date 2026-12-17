import React from 'react';
import { motion } from 'motion/react';
import { GraduationCap, LayoutGrid, Shield } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { NavTab } from '../types/tools';

interface BottomNavProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
}

const TRANSITION_EASE = [0.22, 1, 0.36, 1] as const;

export const BottomNav: React.FC<BottomNavProps> = ({ activeTab, onSelectTab }) => {
  const { t } = useLanguage();

  const tabs: {
    id: NavTab;
    label: string;
    icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
    badge?: number;
  }[] = [
    { id: 'all', label: t.nav.allTools, icon: LayoutGrid },
    { id: 'exam-presets', label: t.nav.examPresets, icon: GraduationCap },
    { id: 'privacy', label: t.nav.privacyInfo, icon: Shield },
  ];

  return (
    <nav
      aria-label="Mobile bottom navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-[#E2E8F0] dark:border-white/[0.08] bg-white/92 dark:bg-[#090D16]/92 backdrop-blur-md pb-safe"
    >
      <div className="grid grid-cols-3 h-[60px] items-center px-2 gap-1">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              className={`relative min-h-[44px] rounded-xl flex flex-col items-center justify-center gap-0.5 px-1 transition-colors active:scale-[0.98] ${
                isActive
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="bottom-nav-pill"
                  transition={{ duration: 0.24, ease: TRANSITION_EASE }}
                  className="absolute inset-x-2 inset-y-1 rounded-xl bg-emerald-500/[0.1] dark:bg-emerald-500/[0.12] border border-emerald-500/20"
                />
              )}
              <span className="relative z-10 inline-flex">
                <Icon className="w-5 h-5" strokeWidth={1.75} />
                {typeof tab.badge === 'number' && tab.badge > 0 && (
                  <span className="absolute -top-1 -right-2 min-w-[14px] h-[14px] px-0.5 rounded-full bg-emerald-500 text-slate-950 font-mono text-[9px] font-bold leading-none flex items-center justify-center tabular-nums">
                    {tab.badge}
                  </span>
                )}
              </span>
              <span className="relative z-10 text-[11px] font-medium tracking-tight whitespace-nowrap truncate max-w-full">
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
