import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  Download,
  Eye,
  EyeOff,
  FileText,
  KeyRound,
  Lock,
  ShieldCheck,
  Trash2,
  Unlock,
  Upload,
} from 'lucide-react';
import { CompletionBadge } from '../components/CompletionBadge';
import { ProcessingProgressBar } from '../components/ProcessingProgressBar';
import { ToolShell } from '../components/ToolShell';
import {
  canvasToBlob,
  downloadBlob,
  formatBytes,
  stripExtension,
  yieldFrame,
} from '../utils/fileUtils';
import { loadPdfJs } from '../utils/pdfLoader';
import { createRichSamplePdfFile } from '../utils/sampleGenerator';

type PasswordMode = 'unlock' | 'protect';

interface PdfPasswordToolProps {
  onBack: () => void;
}

const PdfPasswordTool: React.FC<PdfPasswordToolProps> = ({ onBack }) => {
  const [mode, setMode] = useState<PasswordMode>('unlock');
  const [sourceFile, setSourceFile] = useState<File | null>(null);

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [allowPrinting, setAllowPrinting] = useState(true);
  const [allowCopying, setAllowCopying] = useState(false);

  const [isWorking, setIsWorking] = useState(false);
  const [progressState, setProgressState] = useState<{
    percent: number;
    stage: string;
    detail?: string;
  }>({ percent: 0, stage: 'Idle' });

  const [resultInfo, setResultInfo] = useState<{
    blob: Blob;
    filename: string;
    methodNote: string;
    pages: number;
    durationMs: number;
  } | null>(null);

  const [loadingSample, setLoadingSample] = useState(false);
  const [sampleHint, setSampleHint] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const runIdRef = useRef(0);

  useEffect(() => {
    return () => {
      runIdRef.current++;
    };
  }, []);

  const handleSelectFile = (file: File) => {
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setErrorMsg('Please select a valid PDF document.');
      return;
    }
    setSourceFile(file);
    setResultInfo(null);
    setErrorMsg(null);
    setSampleHint(null);
  };

  const handleTrySample = async () => {
    setLoadingSample(true);
    setErrorMsg(null);
    setSampleHint(null);
    try {
      const baseSample = await createRichSamplePdfFile('sample_statement.pdf');
      if (mode === 'unlock') {
        const { PDFDocument } = await import('@cantoo/pdf-lib');
        const rawBytes = new Uint8Array(await baseSample.arrayBuffer());
        const doc = await PDFDocument.load(rawBytes);
        await doc.encrypt({
          userPassword: 'pixelvault',
          ownerPassword: 'pixelvault-owner',
          permissions: {
            printing: 'highResolution',
            copying: true,
          },
        });
        const lockedBytes = await doc.save();
        const copy = new Uint8Array(lockedBytes.byteLength);
        copy.set(lockedBytes);
        const lockedFile = new File([copy], 'sample_locked_statement.pdf', {
          type: 'application/pdf',
        });
        setSourceFile(lockedFile);
        setPassword('pixelvault');
        setResultInfo(null);
        setSampleHint('Sample locked PDF loaded with demo password "pixelvault".');
      } else {
        setSourceFile(baseSample);
        setResultInfo(null);
        setSampleHint('Sample PDF loaded — enter a password below to encrypt it.');
      }
    } catch {
      setErrorMsg('Could not prepare sample PDF.');
    } finally {
      setLoadingSample(false);
    }
  };

  const handleUnlockPdf = async () => {
    if (!sourceFile) return;
    if (!password) {
      setErrorMsg('Enter the PDF password to unlock this document.');
      return;
    }

    const currentRun = ++runIdRef.current;
    const startTime = performance.now();
    setIsWorking(true);
    setErrorMsg(null);
    setResultInfo(null);
    setProgressState({
      percent: 8,
      stage: 'Reading encrypted PDF locally…',
      detail: sourceFile.name,
    });
    await yieldFrame(16);

    let loadingTask: ReturnType<Awaited<ReturnType<typeof loadPdfJs>>['getDocument']> | null = null;
    let pdfjsDoc: Awaited<ReturnType<Awaited<ReturnType<typeof loadPdfJs>>['getDocument']>['promise']> | null = null;

    try {
      const srcBytes = new Uint8Array(await sourceFile.arrayBuffer());
      const pdfjs = await loadPdfJs();
      if (runIdRef.current !== currentRun) return;

      setProgressState({
        percent: 22,
        stage: 'Verifying password in browser memory…',
      });
      await yieldFrame(12);

      try {
        loadingTask = pdfjs.getDocument({ data: srcBytes.slice(), password });
        pdfjsDoc = await loadingTask.promise;
      } catch (pwErr) {
        const msg = pwErr instanceof Error ? pwErr.message.toLowerCase() : '';
        const name = pwErr instanceof Error ? pwErr.name : '';
        if (name === 'PasswordException' || msg.includes('password')) {
          throw new Error(
            'Incorrect PDF password. Please double-check and try again (for e-Aadhaar: first 4 letters of name in CAPS + birth year).'
          );
        }
        throw new Error('Could not open this PDF. It may be corrupted or use an unsupported format.');
      }

      const totalPages = pdfjsDoc.numPages;

      // Attempt 1: Lossless vector unlock via @cantoo/pdf-lib
      setProgressState({
        percent: 42,
        stage: 'Attempting lossless vector decryption…',
        detail: `${totalPages} ${totalPages === 1 ? 'page' : 'pages'}`,
      });
      await yieldFrame(14);

      try {
        const { PDFDocument } = await import('@cantoo/pdf-lib');
        const unlockedDoc = await PDFDocument.load(srcBytes.slice(), { password });
        const savedBytes = await unlockedDoc.save({ useObjectStreams: true });
        const copy = new Uint8Array(savedBytes.byteLength);
        copy.set(savedBytes);

        // Verify the exported PDF opens cleanly without any password
        const verifyTask = pdfjs.getDocument({ data: copy.slice() });
        const verifyDoc = await verifyTask.promise;
        await verifyDoc.cleanup();
        await verifyTask.destroy();

        if (runIdRef.current !== currentRun) return;
        setProgressState({ percent: 100, stage: 'PDF unlocked!' });
        await yieldFrame(14);

        const outBlob = new Blob([copy], { type: 'application/pdf' });
        setResultInfo({
          blob: outBlob,
          filename: `${stripExtension(sourceFile.name)}-unlocked.pdf`,
          methodNote: 'Lossless vector decryption',
          pages: totalPages,
          durationMs: Math.round(performance.now() - startTime),
        });
        return;
      } catch {
        // Fallback to high-DPI page rendering when PDF uses specialized encryption dicts
      }

      // Attempt 2: Universal high-DPI re-render unlock via PDF.js + pdf-lib
      const { PDFDocument } = await import('pdf-lib');
      const outDoc = await PDFDocument.create();

      for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
        if (runIdRef.current !== currentRun) return;
        const pct = Math.round(45 + ((pageNum - 1) / totalPages) * 48);
        setProgressState({
          percent: pct,
          stage: `Unlocking page ${pageNum} of ${totalPages}…`,
          detail: 'High-clarity local render',
        });
        await yieldFrame(12);

        const page = await pdfjsDoc.getPage(pageNum);
        const baseVp = page.getViewport({ scale: 1 });
        const maxDim = Math.max(baseVp.width, baseVp.height);
        const desiredScale = 2.2;
        const safeScale = maxDim * desiredScale > 2400 ? 2400 / maxDim : desiredScale;
        const vp = page.getViewport({ scale: Math.max(1, safeScale) });

        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(vp.width));
        canvas.height = Math.max(1, Math.round(vp.height));
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas 2D context unavailable.');
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        await page.render({ canvas, viewport: vp }).promise;
        page.cleanup();

        const jpgBlob = await canvasToBlob(canvas, 'image/jpeg', 0.94);
        canvas.width = 0;
        canvas.height = 0;

        const jpgBytes = new Uint8Array(await jpgBlob.arrayBuffer());
        const img = await outDoc.embedJpg(jpgBytes);
        const outPage = outDoc.addPage([baseVp.width, baseVp.height]);
        outPage.drawImage(img, {
          x: 0,
          y: 0,
          width: baseVp.width,
          height: baseVp.height,
        });
      }

      if (runIdRef.current !== currentRun) return;
      setProgressState({ percent: 96, stage: 'Saving unlocked PDF…' });
      await yieldFrame(14);

      const finalBytes = await outDoc.save({ useObjectStreams: true });
      const copy = new Uint8Array(finalBytes.byteLength);
      copy.set(finalBytes);
      const outBlob = new Blob([copy], { type: 'application/pdf' });

      setProgressState({ percent: 100, stage: 'PDF unlocked!' });
      await yieldFrame(14);

      setResultInfo({
        blob: outBlob,
        filename: `${stripExtension(sourceFile.name)}-unlocked.pdf`,
        methodNote: 'High-clarity unlocked export',
        pages: totalPages,
        durationMs: Math.round(performance.now() - startTime),
      });
    } catch (err) {
      if (runIdRef.current === currentRun) {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to unlock PDF.');
      }
    } finally {
      if (pdfjsDoc) {
        try {
          await pdfjsDoc.cleanup();
        } catch {
          // ignore
        }
      }
      if (loadingTask) {
        try {
          await loadingTask.destroy();
        } catch {
          // ignore
        }
      }
      if (runIdRef.current === currentRun) {
        setIsWorking(false);
      }
    }
  };

  const handleProtectPdf = async () => {
    if (!sourceFile) return;
    if (!password || password.length < 3) {
      setErrorMsg('Please enter a password (at least 3 characters).');
      return;
    }
    if (confirmPassword && confirmPassword !== password) {
      setErrorMsg('Passwords do not match.');
      return;
    }

    const currentRun = ++runIdRef.current;
    const startTime = performance.now();
    setIsWorking(true);
    setErrorMsg(null);
    setResultInfo(null);
    setProgressState({
      percent: 12,
      stage: 'Loading PDF encryption engine…',
      detail: sourceFile.name,
    });
    await yieldFrame(16);

    try {
      const { PDFDocument } = await import('@cantoo/pdf-lib');
      if (runIdRef.current !== currentRun) return;

      setProgressState({ percent: 38, stage: 'Parsing PDF structure locally…' });
      await yieldFrame(14);

      const srcBytes = new Uint8Array(await sourceFile.arrayBuffer());
      let pdfDoc: Awaited<ReturnType<typeof PDFDocument.load>>;
      try {
        pdfDoc = await PDFDocument.load(srcBytes);
      } catch {
        throw new Error('Could not load this PDF. If it is already password-protected, unlock it first.');
      }

      const pages = pdfDoc.getPageCount();
      setProgressState({
        percent: 68,
        stage: 'Encrypting PDF with AES-256…',
        detail: `${pages} ${pages === 1 ? 'page' : 'pages'}`,
      });
      await yieldFrame(16);

      const ownerSecret = `${password}-pv-${Math.random().toString(36).slice(2, 8)}`;
      await pdfDoc.encrypt({
        userPassword: password,
        ownerPassword: ownerSecret,
        algorithm: 'AES-256',
        permissions: {
          printing: allowPrinting ? 'highResolution' : false,
          copying: allowCopying,
          modifying: false,
          annotating: false,
          fillingForms: false,
          contentAccessibility: true,
          documentAssembly: false,
        },
      });

      setProgressState({ percent: 90, stage: 'Finalizing encrypted PDF…' });
      await yieldFrame(14);

      const encryptedBytes = await pdfDoc.save({ useObjectStreams: false });
      const copy = new Uint8Array(encryptedBytes.byteLength);
      copy.set(encryptedBytes);
      const outBlob = new Blob([copy], { type: 'application/pdf' });

      if (runIdRef.current !== currentRun) return;
      setProgressState({ percent: 100, stage: 'PDF protected!' });
      await yieldFrame(14);

      setResultInfo({
        blob: outBlob,
        filename: `${stripExtension(sourceFile.name)}-protected.pdf`,
        methodNote: 'AES-256 encryption',
        pages,
        durationMs: Math.round(performance.now() - startTime),
      });
    } catch (err) {
      if (runIdRef.current === currentRun) {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to encrypt PDF.');
      }
    } finally {
      if (runIdRef.current === currentRun) {
        setIsWorking(false);
      }
    }
  };

  const handleClear = () => {
    runIdRef.current++;
    setSourceFile(null);
    setPassword('');
    setConfirmPassword('');
    setResultInfo(null);
    setErrorMsg(null);
    setSampleHint(null);
    setProgressState({ percent: 0, stage: 'Idle' });
  };

  return (
    <ToolShell
      toolId="pdf-password"
      title="Unlock & Protect PDF"
      subtitle="Unlock e-Aadhaar, PAN & bank statement PDFs locally or encrypt any PDF with an AES-256 password."
      accentColor="rose"
      onBack={onBack}
      onLoadSample={handleTrySample}
      sampleLabel={mode === 'unlock' ? 'Try Locked Sample PDF' : 'Try Sample PDF'}
      loadingSample={loadingSample}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleSelectFile(f);
          e.target.value = '';
        }}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Zone 1: Dropzone & Result */}
        <div className="lg:col-span-7 space-y-5">
          {!sourceFile ? (
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const f = e.dataTransfer.files?.[0];
                if (f) handleSelectFile(f);
              }}
              className="rounded-2xl border-2 border-dashed border-[#E2E8F0] dark:border-white/[0.12] bg-white dark:bg-[#111623] p-8 sm:p-10 text-center transition-colors hover:border-rose-500/60 shadow-sm dark:shadow-none"
            >
              <div className="flex flex-col items-center gap-3">
                <div className="w-12 h-12 rounded-[14px] bg-rose-500/[0.12] text-rose-600 dark:text-rose-400 flex items-center justify-center">
                  <KeyRound className="w-6 h-6" strokeWidth={1.75} />
                </div>
                <div className="space-y-1 max-w-md">
                  <p className="font-display font-bold text-base text-slate-900 dark:text-white">
                    {mode === 'unlock'
                      ? 'Drop a password-protected PDF (e-Aadhaar, PAN, Bank)'
                      : 'Drop a PDF to lock with a password'}
                  </p>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                    Both your PDF and password remain strictly inside local browser RAM.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-semibold text-xs sm:text-sm inline-flex items-center gap-2 transition-all active:scale-[0.98]"
                >
                  <Upload className="w-4 h-4" strokeWidth={1.75} />
                  <span>Select PDF</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl bg-white dark:bg-[#111623] border border-[#E2E8F0] dark:border-white/[0.08] shadow-sm dark:shadow-none p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-[12px] bg-rose-500/[0.12] text-rose-500 flex items-center justify-center shrink-0">
                  <FileText className="w-5 h-5" strokeWidth={1.75} />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                    {sourceFile.name}
                  </p>
                  <p className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {formatBytes(sourceFile.size)}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isWorking}
                  className="min-h-[40px] px-3.5 py-1.5 rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#182032] transition-all active:scale-[0.98] disabled:opacity-50"
                >
                  Change PDF
                </button>
                <button
                  type="button"
                  onClick={handleClear}
                  disabled={isWorking}
                  aria-label="Clear PDF"
                  className="min-h-[40px] min-w-[40px] rounded-xl text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 flex items-center justify-center transition-all active:scale-[0.98] disabled:opacity-50"
                >
                  <Trash2 className="w-4 h-4" strokeWidth={1.75} />
                </button>
              </div>
            </div>
          )}

          {sampleHint && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
              {sampleHint}
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs sm:text-sm text-rose-700 dark:text-rose-300"
            >
              {errorMsg}
            </div>
          )}

          {isWorking && (
            <ProcessingProgressBar
              percent={progressState.percent}
              stage={progressState.stage}
              detail={progressState.detail}
              accentColor="rose"
            />
          )}

          {!isWorking && resultInfo && (
            <div className="rounded-2xl bg-white dark:bg-[#111623] border border-[#E2E8F0] dark:border-white/[0.08] shadow-sm dark:shadow-none p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1.5">
                <CompletionBadge
                  toolId="pdf-password"
                  title={
                    mode === 'unlock'
                      ? 'PDF Permanently Unlocked'
                      : 'PDF Encrypted with Password'
                  }
                  subtitle={`${resultInfo.methodNote} · ${resultInfo.pages} ${
                    resultInfo.pages === 1 ? 'page' : 'pages'
                  } · ${formatBytes(resultInfo.blob.size)}`}
                />
              </div>

              <button
                type="button"
                onClick={() =>
                  downloadBlob(resultInfo.blob, resultInfo.filename, {
                    toolLabel: mode === 'unlock' ? 'Unlock PDF' : 'Protect PDF',
                  })
                }
                className="min-h-[46px] px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98] shrink-0"
              >
                <Download className="w-4 h-4" strokeWidth={1.75} />
                <span>Download PDF</span>
              </button>
            </div>
          )}

          <div className="rounded-2xl bg-white dark:bg-[#111623] border border-[#E2E8F0] dark:border-white/[0.08] p-4 flex items-start gap-3 text-xs text-slate-600 dark:text-slate-400">
            <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold text-slate-800 dark:text-slate-200">
                Indian e-Aadhaar &amp; Bank Statement Tip
              </p>
              <p className="leading-relaxed">
                e-Aadhaar PDFs use an 8-character password: the first 4 letters of your name in
                CAPITAL letters + your 4-digit birth year (e.g., <span className="font-mono font-semibold">RAVI1998</span>).
              </p>
            </div>
          </div>
        </div>

        {/* Zone 2: Controls Dock */}
        <div className="lg:col-span-5 lg:sticky lg:top-20 rounded-2xl bg-white dark:bg-[#111623] border border-[#E2E8F0] dark:border-white/[0.08] shadow-sm dark:shadow-none p-4 sm:p-5 space-y-5">
          {/* Mode Tabs */}
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Security Action
            </span>
            <div className="grid grid-cols-2 p-1 rounded-xl bg-[#F8FAFC] dark:bg-[#090D16] border border-[#E2E8F0] dark:border-white/[0.08]">
              {(['unlock', 'protect'] as PasswordMode[]).map((m) => {
                const active = mode === m;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      setMode(m);
                      setResultInfo(null);
                      setErrorMsg(null);
                      setSampleHint(null);
                    }}
                    className={`relative min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                      active
                        ? 'text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="pdf-pw-mode-pill"
                        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                        className="absolute inset-0 rounded-lg bg-rose-500 shadow-xs"
                      />
                    )}
                    <span className="relative z-10 inline-flex items-center gap-1.5">
                      {m === 'unlock' ? (
                        <>
                          <Unlock className="w-3.5 h-3.5" />
                          <span>Unlock PDF</span>
                        </>
                      ) : (
                        <>
                          <Lock className="w-3.5 h-3.5" />
                          <span>Protect PDF</span>
                        </>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Password Field */}
          <div className="space-y-3">
            <label
              htmlFor="pdf-pw-input"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              {mode === 'unlock' ? 'Current PDF Password' : 'Set New Password'}
            </label>
            <div className="relative">
              <input
                id="pdf-pw-input"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'unlock' ? 'Enter PDF password…' : 'Minimum 3 characters…'}
                autoComplete="off"
                className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] pl-3.5 pr-11 py-2 font-mono text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-rose-500"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            {mode === 'protect' && (
              <>
                <div className="space-y-1.5">
                  <label
                    htmlFor="pdf-pw-confirm"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Confirm Password (Optional)
                  </label>
                  <input
                    id="pdf-pw-confirm"
                    type={showPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password to verify…"
                    autoComplete="off"
                    className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] px-3.5 py-2 font-mono text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-rose-500"
                  />
                </div>

                <div className="space-y-2 pt-1">
                  <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Reader Permissions
                  </span>
                  <label className="flex items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] px-3.5 py-2.5 cursor-pointer">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                      Allow Printing
                    </span>
                    <input
                      type="checkbox"
                      checked={allowPrinting}
                      onChange={(e) => setAllowPrinting(e.target.checked)}
                      className="w-4 h-4 accent-rose-500 rounded"
                    />
                  </label>
                  <label className="flex items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] px-3.5 py-2.5 cursor-pointer">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                      Allow Text &amp; Image Copying
                    </span>
                    <input
                      type="checkbox"
                      checked={allowCopying}
                      onChange={(e) => setAllowCopying(e.target.checked)}
                      className="w-4 h-4 accent-rose-500 rounded"
                    />
                  </label>
                </div>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={mode === 'unlock' ? handleUnlockPdf : handleProtectPdf}
            disabled={isWorking || !sourceFile}
            className="min-h-[48px] w-full px-5 py-2.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-45 shadow-sm"
          >
            {mode === 'unlock' ? (
              <Unlock className="w-4 h-4" strokeWidth={1.75} />
            ) : (
              <Lock className="w-4 h-4" strokeWidth={1.75} />
            )}
            <span>
              {isWorking
                ? mode === 'unlock'
                  ? 'Unlocking PDF…'
                  : 'Encrypting PDF…'
                : !sourceFile
                ? 'Select a PDF to Start'
                : mode === 'unlock'
                ? 'Unlock PDF'
                : 'Protect PDF'}
            </span>
          </button>
        </div>
      </div>
    </ToolShell>
  );
};

export default PdfPasswordTool;
