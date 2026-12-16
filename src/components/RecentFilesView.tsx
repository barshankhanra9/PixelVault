import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Clock,
  Download,
  FileArchive,
  FileImage,
  FileText,
  Lock,
  Trash2,
  X,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useRecentVault } from '../context/RecentVaultContext';
import { downloadBlob, formatBytes } from '../utils/fileUtils';
import { MAX_RECENT_FILES, RecentFileEntry } from '../utils/recentVault';

const TRANSITION_EASE = [0.16, 1, 0.3, 1] as const;

function formatTimestamp(ts: number, justNowLabel: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 45) return justNowLabel;
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  try {
    return new Date(ts).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return new Date(ts).toLocaleDateString();
  }
}

const RecentThumbnail: React.FC<{ entry: RecentFileEntry }> = ({ entry }) => {
  const [thumbUrl, setThumbUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!entry.thumbnailBlob) {
      setThumbUrl(null);
      return;
    }
    const url = URL.createObjectURL(entry.thumbnailBlob);
    setThumbUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [entry.thumbnailBlob]);

  if (thumbUrl) {
    return (
      <img
        src={thumbUrl}
        alt={entry.filename}
        className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl object-cover border border-slate-200 dark:border-slate-700/80 bg-white shrink-0"
      />
    );
  }

  const lower = entry.filename.toLowerCase();
  const isPdf = entry.mimeType === 'application/pdf' || lower.endsWith('.pdf');
  const isZip = entry.mimeType === 'application/zip' || lower.endsWith('.zip');

  return (
    <div
      className={`w-14 h-14 sm:w-16 sm:h-16 rounded-xl border flex flex-col items-center justify-center shrink-0 ${
        isPdf
          ? 'bg-rose-500/10 border-rose-500/25 text-rose-600 dark:text-rose-400'
          : isZip
          ? 'bg-amber-500/10 border-amber-500/25 text-amber-600 dark:text-amber-400'
          : 'bg-emerald-500/10 border-emerald-500/25 text-emerald-600 dark:text-emerald-400'
      }`}
    >
      {isPdf ? (
        <FileText className="w-6 h-6" />
      ) : isZip ? (
        <FileArchive className="w-6 h-6" />
      ) : (
        <FileImage className="w-6 h-6" />
      )}
      <span className="font-mono text-[9px] font-bold uppercase mt-0.5">
        {isPdf ? 'PDF' : isZip ? 'ZIP' : 'FILE'}
      </span>
    </div>
  );
};

interface RecentVaultListProps {
  onBrowseTools?: () => void;
  compact?: boolean;
}

const RecentVaultList: React.FC<RecentVaultListProps> = ({ onBrowseTools, compact = false }) => {
  const { t } = useLanguage();
  const { items, loading, clearAll } = useRecentVault();

  if (loading) {
    return (
      <div className="space-y-3">
        {[1, 2, 3].map((n) => (
          <div
            key={n}
            className="h-20 rounded-2xl bg-slate-100 dark:bg-slate-800/60 animate-pulse"
          />
        ))}
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="rounded-2xl bg-white dark:bg-[#131A2A] border border-slate-200 dark:border-slate-800 p-7 sm:p-10 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 flex items-center justify-center mx-auto">
          <Clock className="w-6 h-6" />
        </div>
        <div className="space-y-1.5 max-w-md mx-auto">
          <h2 className="font-display font-bold text-base sm:text-lg text-slate-900 dark:text-white">
            {t.recentPage.emptyTitle}
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
            {t.recentPage.emptyDesc}
          </p>
        </div>
        {onBrowseTools && (
          <button
            type="button"
            onClick={onBrowseTools}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs sm:text-sm transition-all active:scale-95"
          >
            {t.recentPage.exploreTools}
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2.5">
        {items.map((entry) => (
          <div
            key={entry.id}
            className={`rounded-2xl bg-white dark:bg-[#131A2A] border border-slate-200/90 dark:border-slate-800/90 ${
              compact ? 'p-3' : 'p-3.5 sm:p-4'
            } flex items-center justify-between gap-3`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <RecentThumbnail entry={entry} />
              <div className="min-w-0 space-y-1">
                <p className="font-display font-semibold text-xs sm:text-sm text-slate-900 dark:text-white truncate">
                  {entry.filename}
                </p>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-mono tabular-nums font-medium text-slate-700 dark:text-slate-300">
                    {formatBytes(entry.sizeBytes)}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    {formatTimestamp(entry.createdAt, t.recentPage.justNow)}
                  </span>
                  {entry.toolLabel && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="truncate max-w-[140px]">{entry.toolLabel}</span>
                    </>
                  )}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => downloadBlob(entry.blob, entry.filename, { skipRecent: true })}
              className="min-h-[42px] px-3 sm:px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs inline-flex items-center justify-center gap-1.5 transition-all active:scale-95 whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span className={compact ? 'hidden sm:inline' : ''}>
                {t.recentPage.downloadAgain}
              </span>
            </button>
          </div>
        ))}
      </div>

      <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <Lock className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
          <span>{t.recentPage.privacyBadge}</span>
        </div>

        <button
          type="button"
          onClick={() => void clearAll()}
          className="min-h-[44px] px-4 py-2.5 rounded-xl border border-rose-500/35 bg-rose-500/10 hover:bg-rose-500/20 text-rose-700 dark:text-rose-300 font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-all active:scale-95 whitespace-nowrap shrink-0"
        >
          <Trash2 className="w-4 h-4 shrink-0" />
          <span>{t.recentPage.clearAll}</span>
        </button>
      </div>
    </div>
  );
};

export const RecentFilesView: React.FC<{ onBrowseTools: () => void }> = ({ onBrowseTools }) => {
  const { t } = useLanguage();
  const { count } = useRecentVault();

  return (
    <div className="space-y-5">
      <section className="rounded-2xl bg-white dark:bg-[#131A2A] border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <h1 className="font-display font-bold text-xl sm:text-2xl text-slate-900 dark:text-white">
              {t.recentPage.title}
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
              {t.recentPage.subtitle}
            </p>
          </div>
          <span className="font-mono text-xs font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums whitespace-nowrap">
            {count}/{MAX_RECENT_FILES} {t.recentPage.itemCount}
          </span>
        </div>
      </section>

      <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs sm:text-sm font-medium text-emerald-800 dark:text-emerald-200">
        🔒 Stored 100% locally in your browser (last 10 files). Nothing is ever uploaded to any server.
      </div>

      <RecentVaultList onBrowseTools={onBrowseTools} />
    </div>
  );
};

export const RecentFilesDrawer: React.FC<{ onBrowseTools: () => void }> = ({ onBrowseTools }) => {
  const { t } = useLanguage();
  const { drawerOpen, closeDrawer, count } = useRecentVault();

  return (
    <AnimatePresence>
      {drawerOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={closeDrawer}
          className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm"
        >
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.2, ease: TRANSITION_EASE }}
            onClick={(e) => e.stopPropagation()}
            aria-label={t.recentPage.drawerTitle}
            className="w-full max-w-md h-full bg-[#F8FAFC] dark:bg-[#0B0F19] border-l border-slate-200 dark:border-slate-800 p-4 sm:p-6 overflow-y-auto flex flex-col gap-5 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="min-w-0">
                <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white flex items-center gap-2">
                  <Clock className="w-4 h-4 text-emerald-500 shrink-0" />
                  <span>{t.recentPage.drawerTitle}</span>
                  <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    ({count}/{MAX_RECENT_FILES})
                  </span>
                </h2>
              </div>
              <button
                type="button"
                onClick={closeDrawer}
                aria-label={t.recentPage.close}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A2A] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-200 leading-relaxed">
              🔒 Stored 100% locally in your browser (last 10 files). Nothing is ever uploaded to any server.
            </div>

            <RecentVaultList
              compact
              onBrowseTools={() => {
                closeDrawer();
                onBrowseTools();
              }}
            />
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
