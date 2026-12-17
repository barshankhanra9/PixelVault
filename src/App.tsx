import React, { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { Loader2, Lock, Search, Share2, ShieldCheck, X } from 'lucide-react';
import { BottomNav } from './components/BottomNav';
import { ExamPresetsView } from './components/ExamPresetsView';
import { Header } from './components/Header';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PrivacyAboutView } from './components/PrivacyAboutView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { PwaUpdateToast } from './components/PwaUpdateToast';
import { RecentFilesDrawer, RecentFilesView } from './components/RecentFilesView';
import { ShareModal } from './components/ShareModal';
import { SupportBannerCard } from './components/SupportBannerCard';
import { SupportModal } from './components/SupportModal';
import { ToolCard } from './components/ToolCard';
import { LanguageProvider, useLanguage } from './context/LanguageContext';
import { RecentVaultProvider } from './context/RecentVaultContext';
import { ShareProvider, useShare } from './context/ShareContext';
import { SupportProvider } from './context/SupportContext';
import { ExamPortalPreset } from './data/examPresets';
import {
  HomeFilterId,
  NavTab,
  TOOLS_CATALOG,
  ToolId,
  getToolById,
  getToolByPath,
} from './types/tools';
import { applyRouteSeo } from './utils/seo';

const SmartCompressorTool = lazy(() => import('./tools/SmartCompressorTool'));
const BgRemoverTool = lazy(() => import('./tools/BgRemoverTool'));
const ExamKitTool = lazy(() => import('./tools/ExamKitTool'));
const DocScannerTool = lazy(() => import('./tools/DocScannerTool'));
const IdCardMergerTool = lazy(() => import('./tools/IdCardMergerTool'));
const ImagesToPdfTool = lazy(() => import('./tools/ImagesToPdfTool'));
const MergeSplitPdfTool = lazy(() => import('./tools/MergeSplitPdfTool'));
const OrganizePdfTool = lazy(() => import('./tools/OrganizePdfTool'));
const PdfCompressorTool = lazy(() => import('./tools/PdfCompressorTool'));
const PdfToImagesTool = lazy(() => import('./tools/PdfToImagesTool'));
const PdfPasswordTool = lazy(() => import('./tools/PdfPasswordTool'));
const SignPdfTool = lazy(() => import('./tools/SignPdfTool'));
const PdfStampTool = lazy(() => import('./tools/PdfStampTool'));
const QrStudioTool = lazy(() => import('./tools/QrStudioTool'));
const SocialCropperTool = lazy(() => import('./tools/SocialCropperTool'));
const WatermarkPrivacyTool = lazy(() => import('./tools/WatermarkPrivacyTool'));
const BlurRedactTool = lazy(() => import('./tools/BlurRedactTool'));
const BulkRenamerTool = lazy(() => import('./tools/BulkRenamerTool'));

function ToolLoadingFallback() {
  return (
    <div className="rounded-2xl bg-white dark:bg-[#111623] border border-[#E2E8F0] dark:border-white/[0.08] shadow-sm dark:shadow-none p-10 flex flex-col items-center justify-center gap-3 text-center">
      <Loader2 className="w-6 h-6 text-emerald-500 animate-spin" />
      <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
        Loading local tool module…
      </p>
    </div>
  );
}

const TRANSITION_EASE = [0.22, 1, 0.36, 1] as const;

function resolveRouteState(
  pathname: string,
  searchStr = ''
): { tab: NavTab; tool: ToolId | null; portalId: string | null } {
  const clean = pathname.replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(searchStr);
  const portalId = params.get('portal');

  const matchedTool = getToolByPath(clean);
  if (matchedTool) {
    return { tab: 'all', tool: matchedTool.id, portalId };
  }
  if (clean === '/exam-presets') {
    return { tab: 'exam-presets', tool: null, portalId: null };
  }
  if (clean === '/recent') {
    return { tab: 'recent', tool: null, portalId: null };
  }
  if (clean === '/privacy') {
    return { tab: 'privacy', tool: null, portalId: null };
  }
  return { tab: 'all', tool: null, portalId: null };
}

function PixelVaultShell() {
  const { openShareForTool } = useShare();
  const { t } = useLanguage();

  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    if (typeof window === 'undefined') return 'dark';
    try {
      return localStorage.getItem('pixelvault_theme') === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });

  const initialRoute =
    typeof window !== 'undefined'
      ? resolveRouteState(window.location.pathname, window.location.search)
      : { tab: 'all' as NavTab, tool: null as ToolId | null, portalId: null as string | null };

  const [activeTab, setActiveTab] = useState<NavTab>(initialRoute.tab);
  const [activeTool, setActiveTool] = useState<ToolId | null>(initialRoute.tool);
  const [selectedPortalId, setSelectedPortalId] = useState<string | null>(initialRoute.portalId);
  const [homeFilter, setHomeFilter] = useState<HomeFilterId>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const homeFilters: { id: HomeFilterId; label: string }[] = useMemo(
    () => [
      { id: 'all', label: t.filters.all },
      { id: 'popular', label: t.filters.popular },
      { id: 'exam', label: t.filters.exam },
      { id: 'pdf', label: t.filters.pdf },
      { id: 'image-qr', label: t.filters.imageQr },
    ],
    [t]
  );

  const heroTrustMarkers = useMemo(
    () => [t.hero.trustSpeed, t.hero.trustZeroUploads, t.hero.trustOfflinePwa],
    [t]
  );

  const syncSeoForState = useCallback((tool: ToolId | null, tab: NavTab) => {
    if (tool) {
      applyRouteSeo(getToolById(tool).path);
    } else if (tab === 'exam-presets') {
      applyRouteSeo('/exam-presets');
    } else if (tab === 'privacy') {
      applyRouteSeo('/privacy');
    } else {
      applyRouteSeo('/');
    }
  }, []);

  useEffect(() => {
    syncSeoForState(activeTool, activeTab);
  }, [activeTool, activeTab, syncSeoForState]);

  useEffect(() => {
    const handlePopState = () => {
      const next = resolveRouteState(window.location.pathname, window.location.search);
      setActiveTab(next.tab);
      setActiveTool(next.tool);
      setSelectedPortalId(next.portalId);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (theme === 'dark') {
      root.classList.add('dark');
      if (metaTheme) metaTheme.setAttribute('content', '#090D16');
    } else {
      root.classList.remove('dark');
      if (metaTheme) metaTheme.setAttribute('content', '#F8FAFC');
    }
    try {
      localStorage.setItem('pixelvault_theme', theme);
    } catch {
      // ignore storage quota errors
    }
  }, [theme]);

  const pushPath = (targetPath: string) => {
    if (typeof window !== 'undefined') {
      const currentFull = `${window.location.pathname}${window.location.search}`;
      if (currentFull !== targetPath) {
        window.history.pushState({}, '', targetPath);
      }
    }
  };

  const handleToggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const handleSelectTab = (tab: NavTab) => {
    setActiveTab(tab);
    setActiveTool(null);
    setSearchQuery('');
    if (tab === 'exam-presets') {
      pushPath('/exam-presets');
    } else if (tab === 'recent') {
      pushPath('/recent');
    } else if (tab === 'privacy') {
      pushPath('/privacy');
    } else {
      setHomeFilter('all');
      pushPath('/');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenTool = (id: ToolId) => {
    const meta = getToolById(id);
    setActiveTool(id);
    setActiveTab('all');
    if (id !== 'exam-kit') {
      setSelectedPortalId(null);
    }
    pushPath(meta.path);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleUseExamPreset = (preset: ExamPortalPreset) => {
    setSelectedPortalId(preset.id);
    setActiveTool('exam-kit');
    setActiveTab('all');
    pushPath(`/exam-photo-resizer?portal=${encodeURIComponent(preset.id)}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleBackFromTool = () => {
    setActiveTool(null);
    setActiveTab('all');
    pushPath('/');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const visibleTools = useMemo(() => {
    const baseList =
      homeFilter === 'all'
        ? TOOLS_CATALOG
        : TOOLS_CATALOG.filter((tItem) => tItem.filterGroups.includes(homeFilter));

    const q = searchQuery.trim().toLowerCase();
    if (!q) return baseList;

    return baseList.filter((tool) => {
      const localized = t.tools[tool.id];
      const haystack = [
        tool.title,
        tool.shortTitle,
        tool.description,
        tool.metaLabel,
        tool.categoryLabel,
        localized?.title ?? '',
        localized?.description ?? '',
        ...tool.searchKeywords,
      ]
        .join(' ')
        .toLowerCase();
      return q.split(/\s+/).every((token) => haystack.includes(token));
    });
  }, [homeFilter, searchQuery, t]);

  const viewKey = activeTool ? `tool-${activeTool}` : `tab-${activeTab}`;

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen flex flex-col bg-[#F8FAFC] dark:bg-[#090D16] text-slate-900 dark:text-slate-100 transition-colors duration-200">
        <Header
          theme={theme}
          onToggleTheme={handleToggleTheme}
          activeTab={activeTab}
          onSelectTab={handleSelectTab}
          onGoHome={() => {
            setActiveTool(null);
            setActiveTab('all');
            setHomeFilter('all');
            setSearchQuery('');
            pushPath('/');
          }}
          onShareApp={() => openShareForTool(activeTool)}
        />

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-6 sm:pt-8 pb-24 md:pb-14">
          <AnimatePresence mode="wait" initial={false}>
            {activeTool ? (
              <motion.div
                key={viewKey}
                initial={{ opacity: 0, y: 10, scale: 0.992 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.992 }}
                transition={{ duration: 0.22, ease: TRANSITION_EASE }}
              >
                <Suspense fallback={<ToolLoadingFallback />}>
                  {activeTool === 'compressor' && (
                    <SmartCompressorTool onBack={handleBackFromTool} />
                  )}
                  {activeTool === 'bg-remover' && (
                    <BgRemoverTool onBack={handleBackFromTool} />
                  )}
                  {activeTool === 'exam-kit' && (
                    <ExamKitTool
                      onBack={handleBackFromTool}
                      portalPresetId={selectedPortalId}
                      onSelectPortal={(id) => {
                        setSelectedPortalId(id);
                        pushPath(
                          id
                            ? `/exam-photo-resizer?portal=${encodeURIComponent(id)}`
                            : '/exam-photo-resizer'
                        );
                      }}
                      onOpenPresets={() => handleSelectTab('exam-presets')}
                      onClearPortal={() => {
                        setSelectedPortalId(null);
                        pushPath('/exam-photo-resizer');
                      }}
                    />
                  )}
                  {activeTool === 'doc-scanner' && (
                    <DocScannerTool onBack={handleBackFromTool} />
                  )}
                  {activeTool === 'id-card-merger' && (
                    <IdCardMergerTool onBack={handleBackFromTool} />
                  )}
                  {activeTool === 'images-to-pdf' && (
                    <ImagesToPdfTool onBack={handleBackFromTool} />
                  )}
                  {activeTool === 'merge-split-pdf' && (
                    <MergeSplitPdfTool onBack={handleBackFromTool} />
                  )}
                  {activeTool === 'organize-pdf' && (
                    <OrganizePdfTool onBack={handleBackFromTool} />
                  )}
                  {activeTool === 'pdf-compressor' && (
                    <PdfCompressorTool onBack={handleBackFromTool} />
                  )}
                  {activeTool === 'pdf-to-images' && (
                    <PdfToImagesTool onBack={handleBackFromTool} />
                  )}
                  {activeTool === 'pdf-password' && (
                    <PdfPasswordTool onBack={handleBackFromTool} />
                  )}
                  {activeTool === 'sign-pdf' && <SignPdfTool onBack={handleBackFromTool} />}
                  {activeTool === 'pdf-stamp' && <PdfStampTool onBack={handleBackFromTool} />}
                  {activeTool === 'qr-studio' && <QrStudioTool onBack={handleBackFromTool} />}
                  {activeTool === 'social-cropper' && (
                    <SocialCropperTool onBack={handleBackFromTool} />
                  )}
                  {activeTool === 'watermark-privacy' && (
                    <WatermarkPrivacyTool onBack={handleBackFromTool} />
                  )}
                  {activeTool === 'blur-redact' && (
                    <BlurRedactTool onBack={handleBackFromTool} />
                  )}
                  {activeTool === 'bulk-renamer' && (
                    <BulkRenamerTool onBack={handleBackFromTool} />
                  )}
                </Suspense>
              </motion.div>
            ) : activeTab === 'exam-presets' ? (
              <motion.div
                key={viewKey}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18, ease: TRANSITION_EASE }}
              >
                <ExamPresetsView onUsePreset={handleUseExamPreset} />
              </motion.div>
            ) : activeTab === 'recent' ? (
              <motion.div
                key={viewKey}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18, ease: TRANSITION_EASE }}
              >
                <RecentFilesView onBrowseTools={() => handleSelectTab('all')} />
              </motion.div>
            ) : activeTab === 'privacy' ? (
              <motion.div
                key={viewKey}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18, ease: TRANSITION_EASE }}
              >
                <PrivacyAboutView />
              </motion.div>
            ) : (
              <motion.div
                key={viewKey}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.22, ease: TRANSITION_EASE }}
                className="space-y-6 sm:space-y-7"
              >
                {/* Streamlined Flagship Hero */}
                <section className="rounded-2xl border border-[#E2E8F0] dark:border-white/[0.08] bg-white dark:bg-[#111623] px-5 py-6 sm:px-7 sm:py-7 shadow-sm dark:shadow-none">
                  <div className="space-y-5">
                    <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
                      <div className="space-y-2 max-w-2xl">
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400">
                          {heroTrustMarkers.map((label, idx) => (
                            <React.Fragment key={label}>
                              {idx > 0 && (
                                <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                                  ·
                                </span>
                              )}
                              <span className="whitespace-nowrap">{label}</span>
                            </React.Fragment>
                          ))}
                        </div>

                        <h1 className="font-display font-extrabold text-2xl sm:text-[2rem] tracking-[-0.025em] leading-[1.15] text-slate-900 dark:text-white text-balance">
                          {t.hero.title}
                        </h1>
                        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-xl">
                          {t.hero.subtitle}
                        </p>
                      </div>

                      <div className="sm:hidden">
                        <PWAInstallButton variant="compact" />
                      </div>
                    </div>

                    {/* Integrated Search + Sliding Filter Tabs */}
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-1">
                      <div className="relative w-full lg:max-w-sm">
                        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="search"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder={t.hero.searchPlaceholder}
                          aria-label={t.hero.searchPlaceholder}
                          className="w-full min-h-[42px] rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] pl-10 pr-9 py-2 text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/70 transition-shadow"
                        />
                        {searchQuery && (
                          <button
                            type="button"
                            onClick={() => setSearchQuery('')}
                            aria-label="Clear search"
                            className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      <div
                        role="tablist"
                        aria-label="Filter tools by category"
                        className="inline-flex items-center gap-1 rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] p-1 overflow-x-auto no-scrollbar max-w-full"
                      >
                        {homeFilters.map((chip) => {
                          const selected = homeFilter === chip.id;
                          return (
                            <button
                              key={chip.id}
                              type="button"
                              role="tab"
                              aria-selected={selected}
                              onClick={() => setHomeFilter(chip.id)}
                              className={`relative min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors active:scale-[0.98] shrink-0 ${
                                selected
                                  ? 'text-slate-950'
                                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                              }`}
                            >
                              {selected && (
                                <motion.span
                                  layoutId="home-filter-pill"
                                  transition={{ duration: 0.24, ease: TRANSITION_EASE }}
                                  className="absolute inset-0 rounded-lg bg-emerald-500 shadow-xs"
                                />
                              )}
                              <span className="relative z-10">{chip.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </section>

                {/* Balanced 2-Column Mobile / 3-Column Desktop Bento Grid */}
                <section aria-label="PixelVault tools">
                  {visibleTools.length > 0 ? (
                    <div className="grid grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-4">
                      {visibleTools.map((tool) => (
                        <ToolCard key={tool.id} tool={tool} onOpen={handleOpenTool} />
                      ))}
                    </div>
                  ) : (
                    <div className="rounded-2xl bg-white dark:bg-[#111623] border border-[#E2E8F0] dark:border-white/[0.08] shadow-sm dark:shadow-none p-8 text-center space-y-3">
                      <p className="font-display font-bold text-base text-slate-900 dark:text-white">
                        {t.hero.noMatches} &ldquo;{searchQuery}&rdquo;
                      </p>
                      <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                        {t.hero.noMatchesHint}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery('');
                          setHomeFilter('all');
                        }}
                        className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs sm:text-sm transition-all active:scale-[0.98]"
                      >
                        {t.hero.resetFilters}
                      </button>
                    </div>
                  )}
                </section>

                {/* Compact Local Trust Strip */}
                <section className="rounded-2xl bg-white dark:bg-[#111623] border border-[#E2E8F0] dark:border-white/[0.08] shadow-sm dark:shadow-none px-4 py-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                    <Lock className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>{t.hero.trustStrip}</span>
                  </div>
                  <a
                    href="/privacy"
                    onClick={(e) => {
                      if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                        e.preventDefault();
                        handleSelectTab('privacy');
                      }
                    }}
                    className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline whitespace-nowrap self-start sm:self-center active:scale-[0.98] transition-transform"
                  >
                    {t.hero.howPrivacyWorks}
                  </a>
                </section>

                {/* Support PixelVault Footer Banner Card */}
                <SupportBannerCard />
              </motion.div>
            )}
          </AnimatePresence>
        </main>

        {/* Quiet Footer */}
        <footer className="border-t border-[#E2E8F0] dark:border-white/[0.08] py-5 mb-[60px] md:mb-0">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
              <span>{t.hero.footerText}</span>
            </div>
            <button
              type="button"
              onClick={() => openShareForTool(activeTool)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-white dark:bg-[#111623] px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#182032] hover:border-slate-300 dark:hover:border-white/[0.16] transition-all active:scale-[0.98]"
            >
              <Share2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              <span>{activeTool ? t.header.shareTool : t.header.shareApp}</span>
            </button>
          </div>
        </footer>

        <BottomNav activeTab={activeTab} onSelectTab={handleSelectTab} />
        <RecentFilesDrawer onBrowseTools={() => handleSelectTab('all')} />
        <PwaUpdateToast />
        <OfflineIndicator />
        <ShareModal />
        <SupportModal onShareClick={() => openShareForTool(activeTool)} />
      </div>
    </MotionConfig>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <RecentVaultProvider>
        <ShareProvider>
          <SupportProvider>
            <PixelVaultShell />
          </SupportProvider>
        </ShareProvider>
      </RecentVaultProvider>
    </LanguageProvider>
  );
}
