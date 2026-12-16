import React from 'react';
import { Moon, Share2, ShieldCheck, Sun } from 'lucide-react';
import { NavTab } from '../types/tools';
import { PWAInstallButton } from './PWAInstallButton';

interface HeaderProps {
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onGoHome: () => void;
  onShareApp: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  theme,
  onToggleTheme,
  activeTab,
  onSelectTab,
  onGoHome,
  onShareApp,
}) => {
  const navItems: { id: NavTab; label: string; href: string }[] = [
    { id: 'all', label: 'All Tools', href: '/' },
    { id: 'exam', label: 'Exam Kit', href: '/exam-photo-resizer' },
    { id: 'pdf', label: 'PDF Suite', href: '/' },
    { id: 'privacy', label: 'Privacy', href: '/privacy' },
  ];

  return (
    <header className="sticky top-0 z-30 h-[52px] md:h-14 border-b border-slate-200/80 dark:border-slate-800/80 bg-white/85 dark:bg-[#0B0F19]/85 backdrop-blur-md">
      <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-3 sm:gap-6">
        {/* Brand + Trust Marker */}
        <div className="flex items-center gap-2.5 min-w-0">
          <a
            href="/"
            onClick={(e) => {
              if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                e.preventDefault();
                onGoHome();
              }
            }}
            className="flex items-center gap-2.5 text-left group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded-lg py-1 whitespace-nowrap shrink-0"
          >
            <svg
              width="28"
              height="28"
              viewBox="0 0 512 512"
              fill="none"
              aria-hidden="true"
              className="w-7 h-7 shrink-0 rounded-lg shadow-sm"
            >
              <rect width="512" height="512" rx="112" fill="#0B0F19" />
              <rect
                x="24"
                y="24"
                width="464"
                height="464"
                rx="92"
                fill="#131A2A"
                stroke="#334155"
                strokeWidth="12"
              />
              <rect x="112" y="112" width="128" height="128" rx="24" fill="#10B981" />
              <rect x="272" y="112" width="128" height="128" rx="24" fill="#F59E0B" />
              <rect x="112" y="272" width="128" height="128" rx="24" fill="#F43F5E" />
              <rect x="272" y="272" width="128" height="128" rx="24" fill="#8B5CF6" />
              <rect
                x="212"
                y="212"
                width="88"
                height="88"
                rx="20"
                fill="#0B0F19"
                stroke="#F8FAFC"
                strokeWidth="12"
              />
              <circle cx="256" cy="256" r="14" fill="#10B981" />
            </svg>
            <span className="font-display font-bold text-base sm:text-lg tracking-tight text-slate-900 dark:text-white">
              PixelVault
            </span>
          </a>

          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 border border-emerald-500/25 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300 whitespace-nowrap shrink-0">
            <ShieldCheck className="w-3 h-3 shrink-0" />
            <span className="hidden xs:inline sm:inline">100% Offline &amp; Private</span>
            <span className="xs:hidden sm:hidden">Offline</span>
          </span>
        </div>

        {/* Desktop Nav Links */}
        <nav className="hidden md:flex items-center gap-6" aria-label="Main navigation">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <a
                key={item.id}
                href={item.href}
                onClick={(e) => {
                  if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                    e.preventDefault();
                    onSelectTab(item.id);
                  }
                }}
                className={`text-sm font-medium transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 ${
                  active
                    ? 'text-emerald-600 dark:text-emerald-400 border-emerald-500'
                    : 'text-slate-600 dark:text-slate-400 border-transparent hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {item.label}
              </a>
            );
          })}
        </nav>

        {/* Actions */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden sm:block">
            <PWAInstallButton variant="compact" />
          </div>
          <button
            type="button"
            onClick={onShareApp}
            aria-label="Share App"
            className="min-h-[40px] sm:min-h-[44px] px-3 sm:px-3.5 flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs sm:text-sm transition-colors active:scale-95 whitespace-nowrap shrink-0"
          >
            <Share2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span>Share App</span>
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="min-h-[40px] min-w-[40px] sm:min-h-[44px] sm:min-w-[44px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-[#131A2A] text-slate-700 dark:text-slate-200 hover:bg-slate-200/80 dark:hover:bg-slate-800 transition-colors active:scale-95"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </header>
  );
};
