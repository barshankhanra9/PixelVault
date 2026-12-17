import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  Copy,
  Download,
  Image as ImageIcon,
  MessageCircle,
  Share2,
  X,
} from 'lucide-react';
import { useShare } from '../context/ShareContext';
import { HOME_SEO } from '../types/tools';
import { downloadPromoCardImage } from '../utils/shareCardGenerator';

const TRANSITION_EASE = [0.22, 1, 0.36, 1] as const;

export const ShareModal: React.FC = () => {
  const { activeShare, closeShareModal, copyLink, copiedToast } = useShare();
  const [generatingCard, setGeneratingCard] = useState(false);
  const [downloadedCard, setDownloadedCard] = useState(false);

  const handleDownloadCard = async () => {
    if (!activeShare) return;
    setGeneratingCard(true);
    try {
      await downloadPromoCardImage(activeShare.tool, activeShare.url);
      setDownloadedCard(true);
      setTimeout(() => setDownloadedCard(false), 2500);
    } finally {
      setGeneratingCard(false);
    }
  };

  const handleNativeShare = async () => {
    if (!activeShare || typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
      return;
    }
    try {
      await navigator.share({
        title: activeShare.title,
        text: activeShare.message,
        url: activeShare.url,
      });
    } catch {
      // ignore user cancel
    }
  };

  const whatsappUrl = activeShare
    ? `https://wa.me/?text=${encodeURIComponent(`${activeShare.message} ${activeShare.url}`)}`
    : '#';
  const xShareUrl = activeShare
    ? `https://twitter.com/intent/tweet?text=${encodeURIComponent(
        activeShare.message
      )}&url=${encodeURIComponent(activeShare.url)}`
    : '#';

  const promoImageSrc = activeShare?.tool ? activeShare.tool.ogImage : HOME_SEO.ogImage;
  const promoAlt = activeShare?.tool
    ? `${activeShare.tool.title} editorial promo card`
    : 'PixelVault editorial promo card';

  return (
    <>
      <AnimatePresence>
        {activeShare && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={closeShareModal}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm p-3 sm:p-4"
          >
            <motion.div
              initial={{ opacity: 0, y: 16, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.97 }}
              transition={{ duration: 0.22, ease: TRANSITION_EASE }}
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-labelledby="share-modal-title"
              className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-2xl bg-white dark:bg-[#111623] border border-[#E2E8F0] dark:border-white/[0.08] p-4 sm:p-6 shadow-2xl space-y-4"
            >
              {/* Header */}
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-[12px] bg-emerald-500/[0.12] flex items-center justify-center text-emerald-500 shrink-0">
                    <Share2 className="w-4 h-4" strokeWidth={1.75} />
                  </div>
                  <div className="min-w-0">
                    <h2
                      id="share-modal-title"
                      className="font-display font-bold text-base sm:text-lg text-slate-900 dark:text-white leading-tight truncate"
                    >
                      {activeShare.tool ? `Share ${activeShare.tool.shortTitle}` : 'Share PixelVault'}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      100% free &amp; offline — no login or uploads
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={closeShareModal}
                  aria-label="Close share dialog"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-[#182032] active:scale-[0.98] transition-all shrink-0"
                >
                  <X className="w-5 h-5" strokeWidth={1.75} />
                </button>
              </div>

              {/* Exact Custom Editorial Typography Card Preview */}
              <div className="rounded-xl overflow-hidden border border-[#E2E8F0] dark:border-white/[0.08] bg-[#090D16] shadow-sm">
                <img
                  src={promoImageSrc}
                  alt={promoAlt}
                  className="w-full aspect-[1200/630] object-cover block"
                />
              </div>

              {/* Pre-filled Message + Direct URL Copy */}
              <div className="rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] p-3.5 space-y-2">
                <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                  {activeShare.message}
                </p>
                <div className="flex items-center gap-2 pt-1">
                  <div className="flex-1 min-w-0 rounded-lg border border-[#E2E8F0] dark:border-white/[0.08] bg-white dark:bg-[#111623] px-3 py-2 font-mono text-xs text-slate-700 dark:text-slate-200 truncate select-all">
                    {activeShare.url}
                  </div>
                  <button
                    type="button"
                    onClick={() => copyLink(activeShare.url)}
                    className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-all active:scale-95 whitespace-nowrap shrink-0 ${
                      copiedToast
                        ? 'bg-emerald-500 text-slate-950'
                        : 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90'
                    }`}
                  >
                    {copiedToast ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy Direct Link</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* One-Tap Social Share Buttons */}
              <div className="grid grid-cols-2 gap-2.5">
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[46px] px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-all active:scale-95 whitespace-nowrap"
                >
                  <MessageCircle className="w-4 h-4 shrink-0" />
                  <span>Share on WhatsApp</span>
                </a>

                <a
                  href={xShareUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[46px] px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-white hover:opacity-90 text-white dark:text-slate-900 font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-all active:scale-95 whitespace-nowrap"
                >
                  <svg
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                    className="w-4 h-4 fill-current shrink-0"
                  >
                    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                  </svg>
                  <span>Share on X</span>
                </a>
              </div>

              {/* One-Tap Download Promo Card */}
              <div className="pt-2 border-t border-[#E2E8F0] dark:border-white/[0.08] space-y-2">
                <button
                  type="button"
                  onClick={handleDownloadCard}
                  disabled={generatingCard}
                  className="min-h-[46px] w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] hover:bg-slate-100 dark:hover:bg-[#182032] text-slate-800 dark:text-slate-100 font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-60"
                >
                  {downloadedCard ? (
                    <>
                      <Check className="w-4 h-4 text-emerald-500 shrink-0" />
                      <span className="text-emerald-600 dark:text-emerald-400">
                        Promo Card Downloaded!
                      </span>
                    </>
                  ) : (
                    <>
                      <ImageIcon className="w-4 h-4 text-emerald-500 shrink-0" />
                      <span>
                        {generatingCard ? 'Preparing Promo Card…' : 'Download Promo Card'}
                      </span>
                      <Download className="w-3.5 h-3.5 opacity-70 shrink-0" />
                    </>
                  )}
                </button>
                <p className="text-[11px] text-center text-slate-500 dark:text-slate-400">
                  Save this high-contrast PNG card to post directly to WhatsApp Status or Instagram Stories.
                </p>

                {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
                  <button
                    type="button"
                    onClick={handleNativeShare}
                    className="min-h-[40px] w-full rounded-xl text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 transition-colors"
                  >
                    Open device share sheet →
                  </button>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Global "Copied!" Toast */}
      {copiedToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-[60] rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 px-4 py-2.5 text-xs sm:text-sm font-semibold shadow-xl flex items-center gap-2 whitespace-nowrap"
        >
          <Check className="w-4 h-4 text-emerald-400 dark:text-emerald-600 shrink-0" />
          <span>Copied!</span>
        </div>
      )}
    </>
  );
};
