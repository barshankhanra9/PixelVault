import React from 'react';
import { Clock, GraduationCap, LayoutGrid, Shield } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useRecentVault } from '../context/RecentVaultContext';
import { NavTab } from '../types/tools';

interface BottomNavProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
}

export const BottomNav: React.FC<BottomNavProps> = ({ activeTab, onSelectTab }) => {
  const { t } = useLanguage();
  const { count: recentCount } = useRecentVault();

  const tabs: {
    id: NavTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }[] = [
    { id: 'all', label: t.nav.allTools, icon: LayoutGrid },
    { id: 'exam-presets', label: t.nav.examPresets, icon: GraduationCap },
    { id: 'recent', label: t.nav.recent, icon: Clock, badge: recentCount },
    { id: 'privacy', label: t.nav.privacyInfo, icon: Shield },
  ];

  return (
    <nav
      aria-label="Mobile bottom navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200 dark:border-slate-800/90 bg-white/90 dark:bg-[#0B0F19]/92 backdrop-blur-md pb-safe"
    >
      <div className="grid grid-cols-4 h-[60px] items-center">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              className={`relative min-h-[44px] flex flex-col items-center justify-center gap-0.5 px-1 transition-colors active:scale-95 ${
                isActive
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <span className="relative inline-flex">
                <Icon className="w-5 h-5" />
                {typeof tab.badge === 'number' && tab.badge > 0 && (
                  <span className="absolute -top-1 -right-2 min-w-[14px] h-[14px] px-0.5 rounded-full bg-emerald-500 text-slate-950 font-mono text-[9px] font-bold leading-none flex items-center justify-center tabular-nums">
                    {tab.badge}
                  </span>
                )}
              </span>
              <span className="text-[11px] font-medium tracking-tight whitespace-nowrap truncate max-w-full">
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
