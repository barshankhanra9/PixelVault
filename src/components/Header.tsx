import React from 'react';
import { motion } from 'motion/react';
import { Clock, Moon, Share2, ShieldCheck, Sun } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useRecentVault } from '../context/RecentVaultContext';
import { useSupport } from '../context/SupportContext';
import { AppLang } from '../i18n/translations';
import { NavTab } from '../types/tools';
import { PWAInstallButton } from './PWAInstallButton';
import { WarmCoffeeIcon } from './WarmCoffeeIcon';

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

const TRANSITION_EASE = [0.22, 1, 0.36, 1] as const;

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
  const { openSupportModal } = useSupport();

  const navItems: { id: NavTab; label: string; href: string }[] = [
    { id: 'all', label: t.nav.allTools, href: '/' },
    { id: 'exam-presets', label: t.nav.examPresets, href: '/exam-presets' },
    { id: 'privacy', label: t.nav.privacyInfo, href: '/privacy' },
  ];

  return (
    <header className="sticky top-0 z-30 h-[54px] md:h-[58px] border-b border-[#E2E8F0] dark:border-white/[0.08] bg-white/85 dark:bg-[#090D16]/85 backdrop-blur-md">
      <div className="max-w-6xl mx-auto h-full px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4">
        {/* Brand + Subtle Offline Trust Marker */}
        <div className="flex items-center gap-2.5 min-w-0 shrink-0">
          <a
            href="/"
            onClick={(e) => {
              if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                e.preventDefault();
                onGoHome();
              }
            }}
            className="flex items-center gap-2 text-left group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded-lg py-1 whitespace-nowrap shrink-0 active:scale-[0.98] transition-transform"
          >
            <svg
              width="26"
              height="26"
              viewBox="0 0 512 512"
              fill="none"
              aria-hidden="true"
              className="w-6 h-6 sm:w-7 sm:h-7 shrink-0 rounded-lg shadow-xs"
            >
              <rect width="512" height="512" rx="112" fill="#090D16" />
              <rect
                x="24"
                y="24"
                width="464"
                height="464"
                rx="92"
                fill="#111623"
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
                fill="#090D16"
                stroke="#F8FAFC"
                strokeWidth="12"
              />
              <circle cx="256" cy="256" r="14" fill="#10B981" />
            </svg>
            <span className="font-display font-bold text-base sm:text-lg tracking-[-0.025em] text-slate-900 dark:text-white">
              PixelVault
            </span>
          </a>

          <span className="hidden xl:inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap shrink-0">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
            <span>{t.header.offlineBadge}</span>
          </span>
        </div>

        {/* Desktop Nav Links with Sliding Active Pill */}
        <nav className="hidden md:flex items-center gap-1" aria-label="Main navigation">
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
                className={`relative px-3 py-1.5 rounded-lg text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'text-slate-900 dark:text-white font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="header-nav-pill"
                    transition={{ duration: 0.24, ease: TRANSITION_EASE }}
                    className="absolute inset-0 rounded-lg bg-slate-100 dark:bg-[#182032] border border-[#E2E8F0] dark:border-white/[0.08]"
                  />
                )}
                <span className="relative z-10">{item.label}</span>
              </a>
            );
          })}
        </nav>

        {/* Minimal Actions */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Compact Language Selector with Sliding Active Pill */}
          <div
            role="group"
            aria-label="Language selector"
            className="inline-flex items-center rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#111623] p-0.5 shrink-0"
          >
            {LANG_OPTIONS.map((opt) => {
              const selected = lang === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setLang(opt.id)}
                  aria-pressed={selected}
                  className={`relative min-h-[30px] sm:min-h-[32px] px-2 rounded-[9px] text-[11px] font-semibold transition-colors whitespace-nowrap ${
                    selected
                      ? 'text-slate-900 dark:text-slate-950'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {selected && (
                    <motion.span
                      layoutId="header-lang-pill"
                      transition={{ duration: 0.22, ease: TRANSITION_EASE }}
                      className="absolute inset-0 rounded-[9px] bg-white dark:bg-emerald-500 shadow-xs"
                    />
                  )}
                  <span className="relative z-10">{opt.label}</span>
                </button>
              );
            })}
          </div>

          {/* History Clock */}
          <button
            type="button"
            onClick={openDrawer}
            aria-label={t.header.historyTitle}
            title={t.header.historyTitle}
            className="relative min-h-[38px] min-w-[38px] sm:min-h-[40px] sm:min-w-[40px] flex items-center justify-center rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-white dark:bg-[#111623] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#182032] transition-all active:scale-[0.98] shrink-0"
          >
            <Clock className="w-4 h-4" strokeWidth={1.75} />
            {recentCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-emerald-500 text-slate-950 font-mono text-[10px] font-bold leading-none flex items-center justify-center tabular-nums">
                {recentCount}
              </span>
            )}
          </button>

          {/* Support Icon Button */}
          <button
            type="button"
            onClick={openSupportModal}
            aria-label="Support PixelVault"
            title="Support PixelVault"
            className="group relative inline-flex items-center justify-center rounded-full p-[1.25px] bg-gradient-to-br from-amber-400/85 via-rose-400/80 to-amber-500/85 hover:from-amber-400 hover:via-rose-400 hover:to-amber-400 shadow-xs hover:shadow-[0_0_16px_-3px_rgba(245,158,11,0.45)] transition-all duration-200 active:scale-[0.96] shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
          >
            <span className="w-[36px] h-[36px] sm:w-[38px] sm:h-[38px] rounded-full bg-white/95 dark:bg-[#111623] group-hover:bg-amber-50/90 dark:group-hover:bg-[#182032] flex items-center justify-center transition-colors">
              <WarmCoffeeIcon className="w-[20px] h-[20px] sm:w-[21px] sm:h-[21px] shrink-0" />
            </span>
          </button>

          <div className="hidden lg:block">
            <PWAInstallButton variant="compact" />
          </div>

          <button
            type="button"
            onClick={onShareApp}
            aria-label={t.header.shareApp}
            className="min-h-[38px] min-w-[38px] sm:min-h-[40px] sm:px-3 flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs sm:text-sm transition-all active:scale-[0.98] whitespace-nowrap shrink-0"
          >
            <Share2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" strokeWidth={1.75} />
            <span className="hidden sm:inline">{t.header.shareApp}</span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? t.header.switchToLight : t.header.switchToDark}
            className="min-h-[38px] min-w-[38px] sm:min-h-[40px] sm:min-w-[40px] flex items-center justify-center rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-white dark:bg-[#111623] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#182032] transition-all active:scale-[0.98] shrink-0"
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4" strokeWidth={1.75} />
            ) : (
              <Moon className="w-4 h-4" strokeWidth={1.75} />
            )}
          </button>
        </div>
      </div>
    </header>
  );
};
