import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { Loader2, Lock, Share2, ShieldCheck } from 'lucide-react';
import { BottomNav } from './components/BottomNav';
import { Header } from './components/Header';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PrivacyAboutView } from './components/PrivacyAboutView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ShareModal } from './components/ShareModal';
import { ToolCard } from './components/ToolCard';
import { ShareProvider, useShare } from './context/ShareContext';
import { NavTab, TOOLS_CATALOG, ToolId, getToolById, getToolByPath } from './types/tools';
import { applyRouteSeo } from './utils/seo';

const SmartCompressorTool = lazy(() => import('./tools/SmartCompressorTool'));
const ExamKitTool = lazy(() => import('./tools/ExamKitTool'));
const ImagesToPdfTool = lazy(() => import('./tools/ImagesToPdfTool'));
const MergeSplitPdfTool = lazy(() => import('./tools/MergeSplitPdfTool'));
const PdfCompressorTool = lazy(() => import('./tools/PdfCompressorTool'));
const PdfToImagesTool = lazy(() => import('./tools/PdfToImagesTool'));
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
    if (tab === 'exam') {
      setActiveTool('exam-kit');
      pushPath(getToolById('exam-kit').path);
    } else if (tab === 'privacy') {
      setActiveTool(null);
      pushPath('/privacy');
    } else {
      setActiveTool(null);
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

  const visibleTools =
    activeTab === 'pdf'
      ? TOOLS_CATALOG.filter((t) => t.tab === 'pdf')
      : TOOLS_CATALOG;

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
                  {activeTool === 'images-to-pdf' && (
                    <ImagesToPdfTool onBack={handleBackFromTool} />
                  )}
                  {activeTool === 'merge-split-pdf' && (
                    <MergeSplitPdfTool onBack={handleBackFromTool} />
                  )}
                  {activeTool === 'pdf-compressor' && (
                    <PdfCompressorTool onBack={handleBackFromTool} />
                  )}
                  {activeTool === 'pdf-to-images' && (
                    <PdfToImagesTool onBack={handleBackFromTool} />
                  )}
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
                {/* Compact Hero Intro */}
                <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                  <div className="space-y-1.5 max-w-2xl">
                    <h1 className="font-display font-extrabold text-2xl sm:text-3xl tracking-tight text-slate-900 dark:text-white text-balance">
                      {activeTab === 'pdf'
                        ? 'Offline PDF Suite'
                        : 'Private Image & PDF Tools, Right on Your Device'}
                    </h1>
                    <p className="text-sm text-slate-600 dark:text-slate-400">
                      {activeTab === 'pdf'
                        ? 'Compress oversized PDFs, convert PDF pages to JPG/PNG, merge documents, or build size-capped PDFs locally.'
                        : 'Compress to exact KB, format Indian exam photos & signatures, edit or compress PDFs, and strip EXIF metadata with zero uploads.'}
                    </p>
                  </div>
                  <div className="sm:hidden">
                    <PWAInstallButton variant="compact" />
                  </div>
                </section>

                {/* 2-Column Mobile / 3-Column Desktop Bento Grid */}
                <section aria-label="PixelVault tools">
                  <div
                    className={`grid gap-3 sm:gap-4 ${
                      activeTab === 'pdf'
                        ? 'grid-cols-1 sm:grid-cols-2'
                        : 'grid-cols-2 lg:grid-cols-3'
                    }`}
                  >
                    {visibleTools.map((tool, index) => (
                      <ToolCard
                        key={tool.id}
                        tool={tool}
                        featured={activeTab === 'all' && index === 0}
                        fullWidthMobile={
                          activeTab === 'all' && index === visibleTools.length - 1
                        }
                        onOpen={handleOpenTool}
                      />
                    ))}
                  </div>
                </section>

                {/* Compact Local Trust Strip */}
                <section className="rounded-2xl bg-white dark:bg-[#131A2A] border border-slate-200/90 dark:border-slate-800/90 px-4 py-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                    <Lock className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>
                      Files never leave your browser memory. Queued sequentially for smooth performance on budget phones.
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
              <span>PixelVault · 100% Client-Side Processing</span>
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
