import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  Copy,
  Download,
  Heart,
  Share2,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import { useSupport } from '../context/SupportContext';
import {
  SUPPORT_PAYEE_NAME,
  SUPPORT_UPI_APP_URL,
  SUPPORT_UPI_ID,
  createSupportQrVector,
  downloadSupportQrPng,
} from '../utils/supportQrGenerator';
import { WarmCoffeeIcon } from './WarmCoffeeIcon';

const TRANSITION_EASE = [0.22, 1, 0.36, 1] as const;

interface SupportModalProps {
  onShareClick: () => void;
}

function detectMobileDevice(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const mobileUa = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
  const coarsePointer =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  return mobileUa || coarsePointer;
}

export const SupportModal: React.FC<SupportModalProps> = ({ onShareClick }) => {
  const { isSupportOpen, closeSupportModal } = useSupport();
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [downloadingQr, setDownloadingQr] = useState(false);
  const [downloadedQr, setDownloadedQr] = useState(false);
  const [isMobileDevice, setIsMobileDevice] = useState(false);

  const qrVector = useMemo(() => createSupportQrVector(2), []);

  useEffect(() => {
    setIsMobileDevice(detectMobileDevice());
  }, []);

  useEffect(() => {
    if (!isSupportOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeSupportModal();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isSupportOpen, closeSupportModal]);

  const handleCopyUpi = async () => {
    try {
      await navigator.clipboard.writeText(SUPPORT_UPI_ID);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = SUPPORT_UPI_ID;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
    setCopiedUpi(true);
    setTimeout(() => setCopiedUpi(false), 2400);
  };

  const handleDownloadQr = async () => {
    setDownloadingQr(true);
    try {
      await downloadSupportQrPng();
      setDownloadedQr(true);
      setTimeout(() => setDownloadedQr(false), 2400);
    } finally {
      setDownloadingQr(false);
    }
  };

  const handleShareFriend = () => {
    closeSupportModal();
    onShareClick();
  };

  return (
    <>
      <AnimatePresence>
        {isSupportOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={closeSupportModal}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm p-3 sm:p-4"
          >
            <motion.div
              initial={{ opacity: 0, y: 18, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.97 }}
              transition={{ duration: 0.22, ease: TRANSITION_EASE }}
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-labelledby="support-modal-title"
              className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-2xl bg-white dark:bg-[#111623] border border-[#E2E8F0] dark:border-white/[0.08] shadow-2xl overflow-hidden"
            >
              {/* Warm top accent bar */}
              <div className="h-1.5 w-full bg-gradient-to-r from-amber-400 via-rose-400 to-amber-500" />

              <div className="p-5 sm:p-6 space-y-5">
                {/* Header & Story Message */}
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-2xl p-[1px] bg-gradient-to-br from-amber-400/70 via-rose-400/60 to-amber-500/70 shrink-0 shadow-xs">
                        <div className="w-full h-full rounded-[15px] bg-white dark:bg-[#0E1320] flex items-center justify-center">
                          <WarmCoffeeIcon className="w-6 h-6" />
                        </div>
                      </div>
                      <h2
                        id="support-modal-title"
                        className="font-display font-bold text-base sm:text-lg text-slate-900 dark:text-white leading-snug text-balance"
                      >
                        Keep PixelVault 100% Free &amp; Private ☕
                      </h2>
                    </div>

                    <button
                      type="button"
                      onClick={closeSupportModal}
                      aria-label="Close support dialog"
                      className="min-h-[40px] min-w-[40px] -mt-1 -mr-1 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-[#182032] active:scale-[0.98] transition-all shrink-0"
                    >
                      <X className="w-5 h-5" strokeWidth={1.75} />
                    </button>
                  </div>

                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    PixelVault runs with zero ads, zero paywalls, and zero server uploads. If this tool saved you time or money today, even a ₹10–₹50 chai tip helps keep it free for every student and creator!
                  </p>
                </div>

                {/* Premium Animated UPI QR Code Card */}
                <div className="flex flex-col items-center">
                  <motion.div
                    initial={{ opacity: 0, scale: 0.96, y: 6 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    transition={{ duration: 0.28, delay: 0.05, ease: TRANSITION_EASE }}
                    className="relative"
                  >
                    {/* Subtle animated warm radial aura behind card */}
                    <div
                      aria-hidden="true"
                      className="pv-qr-border-sheen absolute -inset-2.5 rounded-[28px] bg-gradient-to-br from-amber-400/25 via-rose-400/20 to-amber-500/25 blur-xl pointer-events-none"
                    />

                    {/* Metallic warm gradient hairline frame */}
                    <div className="relative rounded-[22px] p-[1.5px] bg-gradient-to-br from-amber-400/80 via-rose-400/70 to-amber-500/80 shadow-lg">
                      <div className="relative rounded-[20.5px] bg-white p-4 sm:p-5 flex flex-col items-center">
                        {/* Animated corner viewfinder brackets */}
                        <span
                          aria-hidden="true"
                          className="pv-bracket-pulse absolute top-2.5 left-2.5 w-4 h-4 border-t-2 border-l-2 border-amber-500 rounded-tl-md pointer-events-none"
                        />
                        <span
                          aria-hidden="true"
                          className="pv-bracket-pulse absolute top-2.5 right-2.5 w-4 h-4 border-t-2 border-r-2 border-rose-500 rounded-tr-md pointer-events-none"
                        />
                        <span
                          aria-hidden="true"
                          className="pv-bracket-pulse absolute bottom-2.5 left-2.5 w-4 h-4 border-b-2 border-l-2 border-rose-500 rounded-bl-md pointer-events-none"
                        />
                        <span
                          aria-hidden="true"
                          className="pv-bracket-pulse absolute bottom-2.5 right-2.5 w-4 h-4 border-b-2 border-r-2 border-amber-500 rounded-br-md pointer-events-none"
                        />

                        {/* Crisp pure-vector QR SVG — guaranteed high contrast & zero white shade */}
                        <svg
                          viewBox={`0 0 ${qrVector.size} ${qrVector.size}`}
                          shapeRendering="crispEdges"
                          role="img"
                          aria-label={`UPI QR code for ${SUPPORT_PAYEE_NAME} (${SUPPORT_UPI_ID})`}
                          className="w-44 h-44 sm:w-48 sm:h-48 block rounded-md"
                        >
                          <rect width={qrVector.size} height={qrVector.size} fill="#FFFFFF" />
                          <path d={qrVector.path} fill="#090D16" />
                        </svg>

                        {/* Clean Payee Footer Inside Frame */}
                        <div className="mt-3 pt-2.5 w-full border-t border-slate-100 flex items-center justify-center gap-1.5 text-[11px] font-semibold text-slate-700">
                          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span>{SUPPORT_PAYEE_NAME}</span>
                          <span aria-hidden="true" className="text-slate-300">·</span>
                          <span className="text-slate-500 font-medium">UPI</span>
                        </div>
                      </div>
                    </div>
                  </motion.div>

                  <p className="mt-3 text-xs font-medium text-slate-600 dark:text-slate-300 text-center">
                    Scan with your payment app
                  </p>
                </div>

                {/* Action Buttons (Mobile + Desktop Friendly) */}
                <div className="space-y-2.5">
                  {/* Copy UPI ID Pill */}
                  <button
                    type="button"
                    onClick={handleCopyUpi}
                    className={`w-full min-h-[46px] px-4 py-2.5 rounded-full border text-xs sm:text-sm font-semibold flex items-center justify-between gap-3 transition-all duration-200 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                      copiedUpi
                        ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                        : 'border-[#E2E8F0] dark:border-white/[0.1] bg-[#F8FAFC] dark:bg-[#090D16] hover:border-amber-400/60 dark:hover:border-amber-400/40 text-slate-800 dark:text-slate-100'
                    }`}
                  >
                    <span className="text-slate-500 dark:text-slate-400 font-medium whitespace-nowrap">
                      Copy UPI ID
                    </span>
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <span className="font-mono tabular-nums text-xs sm:text-[13px] font-semibold text-slate-900 dark:text-white truncate">
                        {SUPPORT_UPI_ID}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                          copiedUpi
                            ? 'bg-emerald-500 text-slate-950'
                            : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        {copiedUpi ? (
                          <>
                            <Check className="w-3 h-3" strokeWidth={2.25} />
                            <span>Copied!</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" strokeWidth={2} />
                            <span>Copy</span>
                          </>
                        )}
                      </span>
                    </span>
                  </button>

                  {/* Primary Open UPI App (mobile) + Download QR */}
                  <div
                    className={`grid gap-2.5 ${
                      isMobileDevice
                        ? 'grid-cols-1 min-[360px]:grid-cols-2'
                        : 'grid-cols-1 sm:grid-cols-2'
                    }`}
                  >
                    <a
                      href={SUPPORT_UPI_APP_URL}
                      className={`${
                        isMobileDevice ? 'inline-flex' : 'inline-flex sm:hidden'
                      } min-h-[46px] px-3 sm:px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-rose-500 hover:from-amber-400 hover:to-rose-400 text-slate-950 font-bold text-xs sm:text-sm items-center justify-center gap-2 shadow-sm transition-all duration-200 active:scale-[0.98] whitespace-nowrap`}
                    >
                      <Smartphone className="w-4 h-4 shrink-0" strokeWidth={2} />
                      <span>Open UPI App</span>
                    </a>

                    <button
                      type="button"
                      onClick={handleDownloadQr}
                      disabled={downloadingQr}
                      className={`${
                        isMobileDevice ? '' : 'sm:col-span-2'
                      } min-h-[46px] px-3 sm:px-4 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-white/[0.1] bg-white dark:bg-[#182032] hover:bg-slate-50 dark:hover:bg-[#1E293B] text-slate-800 dark:text-slate-100 font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-all duration-200 active:scale-[0.98] disabled:opacity-60 whitespace-nowrap`}
                    >
                      {downloadedQr ? (
                        <>
                          <Check className="w-4 h-4 text-emerald-500 shrink-0" strokeWidth={2} />
                          <span className="text-emerald-600 dark:text-emerald-400">
                            QR Saved!
                          </span>
                        </>
                      ) : (
                        <>
                          <Download className="w-4 h-4 text-amber-500 shrink-0" strokeWidth={2} />
                          <span>{downloadingQr ? 'Saving PNG…' : 'Download QR'}</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Heartfelt Thank You Note & Decorative Share Button */}
                <div className="pt-4 border-t border-[#E2E8F0] dark:border-white/[0.08] space-y-3 text-center">
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    ✨ Thank you for supporting independent, privacy-first tools! Can&apos;t donate right now? Sharing PixelVault with a friend helps just as much.
                  </p>

                  <button
                    type="button"
                    onClick={handleShareFriend}
                    className="group w-full min-h-[42px] px-4 py-2 rounded-full border border-emerald-500/30 bg-gradient-to-r from-emerald-500/10 via-teal-500/10 to-emerald-500/10 hover:from-emerald-500/20 hover:via-teal-500/15 hover:to-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-xs font-semibold inline-flex items-center justify-center gap-2 transition-all duration-200 active:scale-[0.98]"
                  >
                    <Heart className="w-3.5 h-3.5 text-rose-500 fill-rose-500/80 transition-transform duration-200 group-hover:scale-110 shrink-0" />
                    <span>Share PixelVault with a Friend</span>
                    <Share2 className="w-3.5 h-3.5 opacity-80 shrink-0" strokeWidth={1.75} />
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Copied UPI Toast Confirmation */}
      {copiedUpi && (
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
