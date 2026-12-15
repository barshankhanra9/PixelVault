import React from 'react';
import { FileText, GraduationCap, LayoutGrid, Shield } from 'lucide-react';
import { NavTab } from '../types/tools';

interface BottomNavProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
}

export const BottomNav: React.FC<BottomNavProps> = ({ activeTab, onSelectTab }) => {
  const tabs: { id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'all', label: 'All Tools', icon: LayoutGrid },
    { id: 'exam', label: 'Exam Kit', icon: GraduationCap },
    { id: 'pdf', label: 'PDF Suite', icon: FileText },
    { id: 'privacy', label: 'Privacy', icon: Shield },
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
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors active:scale-95 ${
                isActive
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[11px] font-medium tracking-tight whitespace-nowrap">
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
