import React, { Suspense, lazy, useEffect, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { Heart, Loader2, Lock, ShieldCheck, X } from 'lucide-react';
import { BottomNav } from './components/BottomNav';
import { Header } from './components/Header';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PrivacyAboutView } from './components/PrivacyAboutView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ToolCard } from './components/ToolCard';
import { NavTab, TOOLS_CATALOG, ToolId } from './types/tools';

const SmartCompressorTool = lazy(() => import('./tools/SmartCompressorTool'));
const ExamKitTool = lazy(() => import('./tools/ExamKitTool'));
const ImagesToPdfTool = lazy(() => import('./tools/ImagesToPdfTool'));
const MergeSplitPdfTool = lazy(() => import('./tools/MergeSplitPdfTool'));
const SocialCropperTool = lazy(() => import('./tools/SocialCropperTool'));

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

export default function App() {
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    if (typeof window === 'undefined') return 'dark';
    try {
      return localStorage.getItem('pixelvault_theme') === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });

  const [activeTab, setActiveTab] = useState<NavTab>('all');
  const [activeTool, setActiveTool] = useState<ToolId | null>(null);
  const [showSupportModal, setShowSupportModal] = useState(false);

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

  const handleToggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const handleSelectTab = (tab: NavTab) => {
    setActiveTab(tab);
    if (tab === 'exam') {
      setActiveTool('exam-kit');
    } else {
      setActiveTool(null);
    }
  };

  const handleOpenTool = (id: ToolId) => {
    setActiveTool(id);
    if (id === 'exam-kit') {
      setActiveTab('exam');
    } else if (id === 'images-to-pdf' || id === 'merge-split-pdf') {
      setActiveTab('pdf');
    } else {
      setActiveTab('all');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleBackFromTool = () => {
    setActiveTool(null);
    if (activeTab === 'exam') {
      setActiveTab('all');
    }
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
          }}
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
                  {activeTool === 'compressor' && <SmartCompressorTool onBack={handleBackFromTool} />}
                  {activeTool === 'exam-kit' && <ExamKitTool onBack={handleBackFromTool} />}
                  {activeTool === 'images-to-pdf' && <ImagesToPdfTool onBack={handleBackFromTool} />}
                  {activeTool === 'merge-split-pdf' && <MergeSplitPdfTool onBack={handleBackFromTool} />}
                  {activeTool === 'social-cropper' && <SocialCropperTool onBack={handleBackFromTool} />}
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
                        ? 'Build size-capped PDFs from images, merge documents, or extract pages locally.'
                        : 'Compress to exact KB, format Indian exam photos & signatures, and edit PDFs with zero uploads.'}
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
                  <button
                    type="button"
                    onClick={() => setActiveTab('privacy')}
                    className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline whitespace-nowrap self-start sm:self-center active:scale-95 transition-transform"
                  >
                    How privacy works →
                  </button>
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
              onClick={() => setShowSupportModal(true)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors py-1 active:scale-95"
            >
              <Heart className="w-3.5 h-3.5 text-rose-500" />
              <span>Support PixelVault</span>
            </button>
          </div>
        </footer>

        <BottomNav activeTab={activeTab} onSelectTab={handleSelectTab} />
        <OfflineIndicator />

        {/* Support PixelVault Modal */}
        <AnimatePresence>
          {showSupportModal && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-4"
            >
              <motion.div
                initial={{ opacity: 0, y: 16, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 12, scale: 0.97 }}
                transition={{ duration: 0.18, ease: TRANSITION_EASE }}
                className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#131A2A] border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-4"
              >
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-2">
                    <Heart className="w-5 h-5 text-rose-500" />
                    <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                      Support PixelVault
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowSupportModal(false)}
                    aria-label="Close support dialog"
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-95 transition-transform"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  PixelVault is ad-free, tracker-free, and runs 100% on your device. Add it to your home screen or share it with friends applying for exams and jobs.
                </p>
                <div className="flex flex-col gap-2">
                  <PWAInstallButton variant="full" />
                  <button
                    type="button"
                    onClick={() => setShowSupportModal(false)}
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-95 transition-transform"
                  >
                    Close
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
