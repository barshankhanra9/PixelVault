import React from 'react';
import { Clock, Moon, Share2, ShieldCheck, Sun } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useRecentVault } from '../context/RecentVaultContext';
import { AppLang } from '../i18n/translations';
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

const LANG_OPTIONS: { id: AppLang; label: string }[] = [
  { id: 'en', label: 'EN' },
  { id: 'hi', label: 'हिं' },
  { id: 'bn', label: 'বাং' },
];

export const Header: React.FC<HeaderProps> = ({
  theme,
  onToggleTheme,
  activeTab,
  onSelectTab,
  onGoHome,
  onShareApp,
}) => {
  const { lang, setLang, t } = useLanguage();
  const { count: recentCount, openDrawer } = useRecentVault();

  const navItems: { id: NavTab; label: string; href: string }[] = [
    { id: 'all', label: t.nav.allTools, href: '/' },
    { id: 'exam-presets', label: t.nav.examPresets, href: '/exam-presets' },
    { id: 'recent', label: t.nav.recent, href: '/recent' },
    { id: 'privacy', label: t.nav.privacyInfo, href: '/privacy' },
  ];

  return (
    <header className="sticky top-0 z-30 h-[52px] md:h-14 border-b border-slate-200/80 dark:border-slate-800/80 bg-white/85 dark:bg-[#0B0F19]/85 backdrop-blur-md">
      <div className="max-w-6xl mx-auto h-full px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4">
        {/* Brand + Subtle Offline Trust Marker */}
        <div className="flex items-center gap-2 min-w-0 shrink-0">
          <a
            href="/"
            onClick={(e) => {
              if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                e.preventDefault();
                onGoHome();
              }
            }}
            className="flex items-center gap-2 text-left group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded-lg py-1 whitespace-nowrap shrink-0"
          >
            <svg
              width="26"
              height="26"
              viewBox="0 0 512 512"
              fill="none"
              aria-hidden="true"
              className="w-6 h-6 sm:w-7 sm:h-7 shrink-0 rounded-lg shadow-sm"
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

          <span className="hidden xl:inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap shrink-0">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            <span>{t.header.offlineBadge}</span>
          </span>
        </div>

        {/* Desktop Nav Links (4 Clean Tabs) */}
        <nav className="hidden md:flex items-center gap-5 lg:gap-6" aria-label="Main navigation">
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

        {/* Minimal Actions: Language Pill + History Clock + Share + Theme */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Compact Language Pill ("EN | हिं | বাং") */}
          <div
            role="group"
            aria-label="Language selector"
            className="inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-[#131A2A] p-0.5 shrink-0"
          >
            {LANG_OPTIONS.map((opt) => {
              const selected = lang === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setLang(opt.id)}
                  aria-pressed={selected}
                  className={`min-h-[32px] sm:min-h-[34px] px-1.5 sm:px-2 rounded-[9px] text-[11px] font-semibold transition-colors whitespace-nowrap ${
                    selected
                      ? 'bg-white dark:bg-emerald-500 text-slate-900 dark:text-slate-950 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* Subtle History Clock Icon with small badge count */}
          <button
            type="button"
            onClick={openDrawer}
            aria-label={t.header.historyTitle}
            title={t.header.historyTitle}
            className="relative min-h-[38px] min-w-[38px] sm:min-h-[42px] sm:min-w-[42px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-[#131A2A] text-slate-700 dark:text-slate-200 hover:bg-slate-200/80 dark:hover:bg-slate-800 transition-colors active:scale-95 shrink-0"
          >
            <Clock className="w-4 h-4" />
            {recentCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-emerald-500 text-slate-950 font-mono text-[10px] font-bold leading-none flex items-center justify-center tabular-nums">
                {recentCount}
              </span>
            )}
          </button>

          <div className="hidden lg:block">
            <PWAInstallButton variant="compact" />
          </div>

          <button
            type="button"
            onClick={onShareApp}
            aria-label={t.header.shareApp}
            className="min-h-[38px] min-w-[38px] sm:min-h-[42px] sm:px-3 flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs sm:text-sm transition-colors active:scale-95 whitespace-nowrap shrink-0"
          >
            <Share2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span className="hidden sm:inline">{t.header.shareApp}</span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? t.header.switchToLight : t.header.switchToDark}
            className="min-h-[38px] min-w-[38px] sm:min-h-[42px] sm:min-w-[42px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-[#131A2A] text-slate-700 dark:text-slate-200 hover:bg-slate-200/80 dark:hover:bg-slate-800 transition-colors active:scale-95 shrink-0"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </header>
  );
};
