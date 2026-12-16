import React, { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { Loader2, Lock, Search, Share2, ShieldCheck, X } from 'lucide-react';
import { BottomNav } from './components/BottomNav';
import { Header } from './components/Header';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PrivacyAboutView } from './components/PrivacyAboutView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ShareModal } from './components/ShareModal';
import { ToolCard } from './components/ToolCard';
import { ShareProvider, useShare } from './context/ShareContext';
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
const ExamKitTool = lazy(() => import('./tools/ExamKitTool'));
const DocScannerTool = lazy(() => import('./tools/DocScannerTool'));
const IdCardMergerTool = lazy(() => import('./tools/IdCardMergerTool'));
const ImagesToPdfTool = lazy(() => import('./tools/ImagesToPdfTool'));
const MergeSplitPdfTool = lazy(() => import('./tools/MergeSplitPdfTool'));
const OrganizePdfTool = lazy(() => import('./tools/OrganizePdfTool'));
const PdfCompressorTool = lazy(() => import('./tools/PdfCompressorTool'));
const PdfToImagesTool = lazy(() => import('./tools/PdfToImagesTool'));
const QrStudioTool = lazy(() => import('./tools/QrStudioTool'));
const SocialCropperTool = lazy(() => import('./tools/SocialCropperTool'));
const WatermarkPrivacyTool = lazy(() => import('./tools/WatermarkPrivacyTool'));

function ToolLoadingFallback() {
  return (
    <div className="rounded-2xl bg-white dark:bg-[#131A2A] border border-slate-200 dark:border-slate-800 p-10 flex flex-col items-center justify-center gap-3 text-center">
      <Loader2 className="w-6 h-6 text-emerald-500 animate-spin" />
      <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
        Loading local tool module…
      </p>
    </div>
  );
}

const TRANSITION_EASE = [0.16, 1, 0.3, 1] as const;

const HOME_FILTERS: { id: HomeFilterId; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'popular', label: 'Popular' },
  { id: 'exam', label: 'Exam Kit' },
  { id: 'pdf', label: 'PDF Suite' },
  { id: 'image-qr', label: 'Image & QR' },
];

const HERO_TRUST_PILLS = [
  '⚡ < 1.5s Local Speed',
  '🔒 Zero Server Uploads',
  '📱 Offline PWA',
];

function resolveRouteState(pathname: string): { tab: NavTab; tool: ToolId | null } {
  const clean = pathname.replace(/\/+$/, '') || '/';
  const matchedTool = getToolByPath(clean);
  if (matchedTool) {
    const tab: NavTab =
      matchedTool.id === 'exam-kit'
        ? 'exam'
        : matchedTool.tab === 'pdf'
        ? 'pdf'
        : 'all';
    return { tab, tool: matchedTool.id };
  }
  if (clean === '/privacy') {
    return { tab: 'privacy', tool: null };
  }
  return { tab: 'all', tool: null };
}

function PixelVaultShell() {
  const { openShareForTool } = useShare();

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
      ? resolveRouteState(window.location.pathname)
      : { tab: 'all' as NavTab, tool: null as ToolId | null };

  const [activeTab, setActiveTab] = useState<NavTab>(initialRoute.tab);
  const [activeTool, setActiveTool] = useState<ToolId | null>(initialRoute.tool);
  const [homeFilter, setHomeFilter] = useState<HomeFilterId>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const syncSeoForState = useCallback((tool: ToolId | null, tab: NavTab) => {
    if (tool) {
      applyRouteSeo(getToolById(tool).path);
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
      const next = resolveRouteState(window.location.pathname);
      setActiveTab(next.tab);
      setActiveTool(next.tool);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (theme === 'dark') {
      root.classList.add('dark');
      if (metaTheme) metaTheme.setAttribute('content', '#0B0F19');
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
    if (typeof window !== 'undefined' && window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
  };

  const handleToggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const handleSelectTab = (tab: NavTab) => {
    setActiveTab(tab);
    setSearchQuery('');
    if (tab === 'exam') {
      setActiveTool('exam-kit');
      pushPath(getToolById('exam-kit').path);
    } else if (tab === 'privacy') {
      setActiveTool(null);
      pushPath('/privacy');
    } else {
      setActiveTool(null);
      setHomeFilter(tab === 'pdf' ? 'pdf' : 'all');
      pushPath('/');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenTool = (id: ToolId) => {
    const meta = getToolById(id);
    setActiveTool(id);
    if (id === 'exam-kit') {
      setActiveTab('exam');
    } else if (meta.tab === 'pdf') {
      setActiveTab('pdf');
    } else {
      setActiveTab('all');
    }
    pushPath(meta.path);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleBackFromTool = () => {
    setActiveTool(null);
    if (activeTab === 'exam') {
      setActiveTab('all');
    }
    pushPath('/');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const visibleTools = useMemo(() => {
    const baseList =
      activeTab === 'pdf'
        ? TOOLS_CATALOG.filter((t) => t.tab === 'pdf')
        : homeFilter === 'all'
        ? TOOLS_CATALOG
        : TOOLS_CATALOG.filter((t) => t.filterGroups.includes(homeFilter));

    const q = searchQuery.trim().toLowerCase();
    if (!q) return baseList;

    return baseList.filter((tool) => {
      const haystack = [
        tool.title,
        tool.shortTitle,
        tool.description,
        tool.metaLabel,
        tool.categoryLabel,
        ...tool.searchKeywords,
      ]
        .join(' ')
        .toLowerCase();
      return q.split(/\s+/).every((token) => haystack.includes(token));
    });
  }, [activeTab, homeFilter, searchQuery]);

  const viewKey = activeTool ? `tool-${activeTool}` : `tab-${activeTab}`;

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen flex flex-col bg-[#F8FAFC] dark:bg-[#0B0F19] text-slate-900 dark:text-slate-100 transition-colors duration-200">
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

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-5 sm:pt-7 pb-24 md:pb-12">
          <AnimatePresence mode="wait" initial={false}>
            {activeTool ? (
              <motion.div
                key={viewKey}
                initial={{ opacity: 0, y: 12, scale: 0.99 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -8, scale: 0.99 }}
                transition={{ duration: 0.18, ease: TRANSITION_EASE }}
              >
                <Suspense fallback={<ToolLoadingFallback />}>
                  {activeTool === 'compressor' && (
                    <SmartCompressorTool onBack={handleBackFromTool} />
                  )}
                  {activeTool === 'exam-kit' && <ExamKitTool onBack={handleBackFromTool} />}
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
                  {activeTool === 'qr-studio' && <QrStudioTool onBack={handleBackFromTool} />}
                  {activeTool === 'social-cropper' && (
                    <SocialCropperTool onBack={handleBackFromTool} />
                  )}
                  {activeTool === 'watermark-privacy' && (
                    <WatermarkPrivacyTool onBack={handleBackFromTool} />
                  )}
                </Suspense>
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
                transition={{ duration: 0.18, ease: TRANSITION_EASE }}
                className="space-y-6"
              >
                {/* Flagship Hero Section with Subtle Radial Emerald/Indigo Ambient Glow */}
                <section className="relative overflow-hidden rounded-3xl border border-slate-200/80 dark:border-slate-800/80 bg-white/80 dark:bg-[#101625]/90 px-4 py-6 sm:px-8 sm:py-8 shadow-sm">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -top-24 -left-20 w-80 h-80 rounded-full bg-emerald-500/15 dark:bg-emerald-500/18 blur-3xl"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -top-20 -right-16 w-80 h-80 rounded-full bg-indigo-500/15 dark:bg-indigo-500/20 blur-3xl"
                  />

                  <div className="relative space-y-5">
                    <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
                      <div className="space-y-2.5 max-w-2xl">
                        {/* 3-Pill Trust Strip */}
                        <div className="flex flex-wrap items-center gap-2">
                          {HERO_TRUST_PILLS.map((label) => (
                            <span
                              key={label}
                              className="inline-flex items-center px-2.5 py-1 rounded-full bg-slate-100/90 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 text-[11px] font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap"
                            >
                              {label}
                            </span>
                          ))}
                        </div>

                        <h1 className="font-display font-extrabold text-2xl sm:text-4xl tracking-tight text-slate-900 dark:text-white text-balance">
                          {activeTab === 'pdf'
                            ? 'Offline PDF Suite'
                            : 'Private Image, Exam & PDF Tools — Right on Your Device'}
                        </h1>
                        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-xl">
                          {activeTab === 'pdf'
                            ? 'Compress oversized PDFs, organize pages visually, merge documents, or convert certificates into size-capped PDFs locally.'
                            : 'Compress to exact KB, prep SSC/UPSC exam forms, scan crooked documents, merge ID cards, generate QR codes & edit PDFs with zero uploads.'}
                        </p>
                      </div>

                      <div className="sm:hidden">
                        <PWAInstallButton variant="compact" />
                      </div>
                    </div>

                    {/* Live Search Bar + Horizontal Category Filter Chips */}
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-1">
                      <div className="relative w-full md:max-w-md">
                        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="search"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Search tools... e.g. SSC 20KB, Merge PDF, QR"
                          aria-label="Search PixelVault tools"
                          className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/90 dark:bg-[#0B0F19]/90 pl-10 pr-9 py-2 text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-shadow"
                        />
                        {searchQuery && (
                          <button
                            type="button"
                            onClick={() => setSearchQuery('')}
                            aria-label="Clear search"
                            className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      {activeTab === 'all' && (
                        <div
                          role="tablist"
                          aria-label="Filter tools by category"
                          className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar"
                        >
                          {HOME_FILTERS.map((chip) => {
                            const selected = homeFilter === chip.id;
                            return (
                              <button
                                key={chip.id}
                                type="button"
                                role="tab"
                                aria-selected={selected}
                                onClick={() => setHomeFilter(chip.id)}
                                className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all active:scale-95 border ${
                                  selected
                                    ? 'bg-emerald-500 text-slate-950 border-emerald-500 shadow-sm'
                                    : 'bg-white dark:bg-[#0B0F19] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                                }`}
                              >
                                {chip.label}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                </section>

                {/* Balanced 2-Column Mobile / 3-Column Desktop Bento Grid */}
                <section aria-label="PixelVault tools">
                  {visibleTools.length > 0 ? (
                    <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
                      {visibleTools.map((tool) => (
                        <ToolCard key={tool.id} tool={tool} onOpen={handleOpenTool} />
                      ))}
                    </div>
                  ) : (
                    <div className="rounded-2xl bg-white dark:bg-[#131A2A] border border-slate-200 dark:border-slate-800 p-8 text-center space-y-3">
                      <p className="font-display font-bold text-base text-slate-900 dark:text-white">
                        No tools matched &ldquo;{searchQuery}&rdquo;
                      </p>
                      <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                        Try keywords like <span className="font-mono">20KB</span>,{' '}
                        <span className="font-mono">Aadhaar</span>,{' '}
                        <span className="font-mono">PDF</span>, or{' '}
                        <span className="font-mono">UPI QR</span>.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery('');
                          setHomeFilter('all');
                        }}
                        className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs sm:text-sm transition-all active:scale-95"
                      >
                        Reset Filters
                      </button>
                    </div>
                  )}
                </section>

                {/* Compact Local Trust Strip */}
                <section className="rounded-2xl bg-white dark:bg-[#131A2A] border border-slate-200/90 dark:border-slate-800/90 px-4 py-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                    <Lock className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>
                      Files never leave your browser memory. Every tool runs sequentially offline with manual processing confirmation.
                    </span>
                  </div>
                  <a
                    href="/privacy"
                    onClick={(e) => {
                      if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                        e.preventDefault();
                        handleSelectTab('privacy');
                      }
                    }}
                    className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline whitespace-nowrap self-start sm:self-center active:scale-95 transition-transform"
                  >
                    How privacy works →
                  </a>
                </section>
              </motion.div>
            )}
          </AnimatePresence>
        </main>

        {/* Quiet Footer */}
        <footer className="border-t border-slate-200/80 dark:border-slate-800/80 py-5 mb-[60px] md:mb-0">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
              <span>PixelVault · 12 Tools · 100% Client-Side Processing</span>
            </div>
            <button
              type="button"
              onClick={() => openShareForTool(activeTool)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A2A] px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-emerald-500/50 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors active:scale-95"
            >
              <Share2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              <span>{activeTool ? 'Share This Tool' : 'Share App'}</span>
            </button>
          </div>
        </footer>

        <BottomNav activeTab={activeTab} onSelectTab={handleSelectTab} />
        <OfflineIndicator />
        <ShareModal />
      </div>
    </MotionConfig>
  );
}

export default function App() {
  return (
    <ShareProvider>
      <PixelVaultShell />
    </ShareProvider>
  );
}
