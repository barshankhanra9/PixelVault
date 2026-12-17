import React, { useCallback, useEffect, useRef, useState } from 'react';
import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Hash,
  Stamp,
  Trash2,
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
import { createSamplePdfFiles } from '../utils/sampleGenerator';

type PageNumFormat = 'page-x-of-n' | 'x-slash-n' | 'page-x' | 'x';
type PageNumPosition = 'bottom-center' | 'bottom-right' | 'bottom-left' | 'top-right' | 'top-center';
type WatermarkLayout = 'diagonal' | 'tiled';

interface ColorChoice {
  id: string;
  label: string;
  hex: string;
  rgbTuple: [number, number, number];
}

const WATERMARK_COLORS: ColorChoice[] = [
  { id: 'slate', label: 'Slate', hex: '#475569', rgbTuple: [0.28, 0.33, 0.41] },
  { id: 'red', label: 'Crimson', hex: '#DC2626', rgbTuple: [0.86, 0.15, 0.15] },
  { id: 'blue', label: 'Royal Blue', hex: '#2563EB', rgbTuple: [0.15, 0.39, 0.92] },
  { id: 'emerald', label: 'Emerald', hex: '#059669', rgbTuple: [0.02, 0.59, 0.41] },
];

const WATERMARK_PRESETS = ['CONFIDENTIAL', 'DRAFT', 'FOR KYC ONLY', 'DO NOT COPY'];

interface PdfStampToolProps {
  onBack: () => void;
}

function formatPageNumberLabel(fmt: PageNumFormat, current: number, total: number): string {
  switch (fmt) {
    case 'page-x-of-n':
      return `Page ${current} of ${total}`;
    case 'x-slash-n':
      return `${current} / ${total}`;
    case 'page-x':
      return `Page ${current}`;
    case 'x':
      return `${current}`;
  }
}

const PdfStampTool: React.FC<PdfStampToolProps> = ({ onBack }) => {
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [previewPage, setPreviewPage] = useState(0);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [pageAspect, setPageAspect] = useState(595 / 842);

  // Page numbering options
  const [enablePageNums, setEnablePageNums] = useState(true);
  const [numFormat, setNumFormat] = useState<PageNumFormat>('page-x-of-n');
  const [numPosition, setNumPosition] = useState<PageNumPosition>('bottom-center');
  const [numFontSize, setNumFontSize] = useState(11);
  const [skipFirstPage, setSkipFirstPage] = useState(false);

  // Watermark options
  const [enableWatermark, setEnableWatermark] = useState(true);
  const [watermarkText, setWatermarkText] = useState('CONFIDENTIAL');
  const [watermarkLayout, setWatermarkLayout] = useState<WatermarkLayout>('diagonal');
  const [watermarkOpacity, setWatermarkOpacity] = useState(25); // percent
  const [watermarkFontSize, setWatermarkFontSize] = useState(46);
  const [watermarkColorId, setWatermarkColorId] = useState('slate');

  const [isWorking, setIsWorking] = useState(false);
  const [progressState, setProgressState] = useState<{
    percent: number;
    stage: string;
    detail?: string;
  }>({ percent: 0, stage: 'Idle' });

  const [resultInfo, setResultInfo] = useState<{
    blob: Blob;
    filename: string;
    pages: number;
    durationMs: number;
  } | null>(null);

  const [loadingSample, setLoadingSample] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const pdfBytesRef = useRef<Uint8Array | null>(null);
  const previewUrlRef = useRef<string | null>(null);
  const runIdRef = useRef(0);

  useEffect(() => {
    return () => {
      runIdRef.current++;
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    };
  }, []);

  const renderPagePreview = useCallback(async (bytes: Uint8Array, pageIdx: number) => {
    const pdfjs = await loadPdfJs();
    const task = pdfjs.getDocument({ data: bytes.slice() });
    const doc = await task.promise;
    try {
      const page = await doc.getPage(pageIdx + 1);
      const baseVp = page.getViewport({ scale: 1 });
      const scale = Math.min(1.8, 950 / Math.max(baseVp.width, baseVp.height));
      const vp = page.getViewport({ scale });

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(vp.width));
      canvas.height = Math.max(1, Math.round(vp.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D context unavailable.');
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvas, viewport: vp }).promise;
      page.cleanup();

      const blob = await canvasToBlob(canvas, 'image/png');
      canvas.width = 0;
      canvas.height = 0;

      const url = URL.createObjectURL(blob);
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = url;
      setPreviewUrl(url);
      setPageAspect(baseVp.width / baseVp.height);
    } finally {
      await doc.cleanup();
      await task.destroy();
    }
  }, []);

  const handleSelectFile = async (file: File) => {
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setErrorMsg('Please select a valid PDF file.');
      return;
    }
    setErrorMsg(null);
    setResultInfo(null);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const pdfjs = await loadPdfJs();
      const task = pdfjs.getDocument({ data: bytes.slice() });
      const doc = await task.promise;
      const count = doc.numPages;
      await doc.cleanup();
      await task.destroy();

      pdfBytesRef.current = bytes;
      setSourceFile(file);
      setPageCount(count);
      setPreviewPage(0);
      await renderPagePreview(bytes, 0);
    } catch {
      setErrorMsg('Could not open this PDF. Encrypted PDFs must be unlocked first.');
    }
  };

  const handleTrySample = async () => {
    setLoadingSample(true);
    setErrorMsg(null);
    try {
      const files = await createSamplePdfFiles();
      await handleSelectFile(files[0]);
    } catch {
      setErrorMsg('Could not generate sample PDF.');
    } finally {
      setLoadingSample(false);
    }
  };

  const handleApplyStamp = async () => {
    if (!sourceFile || !pdfBytesRef.current) return;
    if (!enablePageNums && (!enableWatermark || !watermarkText.trim())) {
      setErrorMsg('Enable Page Numbering or enter Watermark Text before applying.');
      return;
    }

    const currentRun = ++runIdRef.current;
    const startTime = performance.now();
    setIsWorking(true);
    setErrorMsg(null);
    setResultInfo(null);
    setProgressState({
      percent: 6,
      stage: 'Loading PDF document via pdf-lib…',
      detail: sourceFile.name,
    });
    await yieldFrame(16);

    try {
      const pdfDoc = await PDFDocument.load(pdfBytesRef.current);
      const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
      const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
      const pages = pdfDoc.getPages();
      const total = pages.length;

      const colorChoice =
        WATERMARK_COLORS.find((c) => c.id === watermarkColorId) ?? WATERMARK_COLORS[0];
      const wmColor = rgb(colorChoice.rgbTuple[0], colorChoice.rgbTuple[1], colorChoice.rgbTuple[2]);
      const cleanWmText = watermarkText.trim();
      const wmAlpha = Math.max(0.05, Math.min(0.85, watermarkOpacity / 100));

      for (let i = 0; i < total; i++) {
        if (runIdRef.current !== currentRun) return;
        const pct = Math.round(12 + ((i + 1) / total) * 76);
        setProgressState({
          percent: pct,
          stage: `Stamping vector page ${i + 1} of ${total}…`,
          detail: sourceFile.name,
        });
        await yieldFrame(10);

        const page = pages[i];
        const { width, height } = page.getSize();

        // 1. Draw Watermark
        if (enableWatermark && cleanWmText) {
          if (watermarkLayout === 'diagonal') {
            const textW = fontBold.widthOfTextAtSize(cleanWmText, watermarkFontSize);
            const angleRad = Math.PI / 4;
            const cx = width / 2;
            const cy = height / 2;
            const x = cx - (textW / 2) * Math.cos(angleRad) + (watermarkFontSize * 0.35) * Math.sin(angleRad);
            const y = cy - (textW / 2) * Math.sin(angleRad) - (watermarkFontSize * 0.35) * Math.cos(angleRad);
            page.drawText(cleanWmText, {
              x,
              y,
              size: watermarkFontSize,
              font: fontBold,
              color: wmColor,
              opacity: wmAlpha,
              rotate: degrees(45),
            });
          } else {
            const tiledSize = Math.max(16, Math.round(watermarkFontSize * 0.62));
            const textW = fontBold.widthOfTextAtSize(cleanWmText, tiledSize);
            const stepX = Math.max(170, textW + 70);
            const stepY = 165;
            for (let rowY = 70; rowY < height + 80; rowY += stepY) {
              for (let colX = 20; colX < width + 80; colX += stepX) {
                page.drawText(cleanWmText, {
                  x: colX,
                  y: rowY,
                  size: tiledSize,
                  font: fontBold,
                  color: wmColor,
                  opacity: wmAlpha,
                  rotate: degrees(35),
                });
              }
            }
          }
        }

        // 2. Draw Page Numbers
        if (enablePageNums && !(skipFirstPage && i === 0)) {
          const label = formatPageNumberLabel(numFormat, i + 1, total);
          const textWidth = fontRegular.widthOfTextAtSize(label, numFontSize);
          const marginX = 32;
          const marginY = 22;

          let x = (width - textWidth) / 2;
          let y = marginY;

          if (numPosition === 'bottom-right') {
            x = width - textWidth - marginX;
            y = marginY;
          } else if (numPosition === 'bottom-left') {
            x = marginX;
            y = marginY;
          } else if (numPosition === 'top-right') {
            x = width - textWidth - marginX;
            y = height - marginY - numFontSize;
          } else if (numPosition === 'top-center') {
            x = (width - textWidth) / 2;
            y = height - marginY - numFontSize;
          }

          page.drawText(label, {
            x: Math.max(12, x),
            y: Math.max(12, y),
            size: numFontSize,
            font: fontRegular,
            color: rgb(0.2, 0.25, 0.35),
            opacity: 0.9,
          });
        }
      }

      if (runIdRef.current !== currentRun) return;
      setProgressState({ percent: 94, stage: 'Saving stamped vector PDF…' });
      await yieldFrame(14);

      const outBytes = await pdfDoc.save({ useObjectStreams: true });
      const copy = new Uint8Array(outBytes.byteLength);
      copy.set(outBytes);
      const outBlob = new Blob([copy], { type: 'application/pdf' });

      setProgressState({ percent: 100, stage: 'PDF stamped!' });
      await yieldFrame(14);

      setResultInfo({
        blob: outBlob,
        filename: `${stripExtension(sourceFile.name)}-stamped.pdf`,
        pages: total,
        durationMs: Math.round(performance.now() - startTime),
      });
    } catch (err) {
      if (runIdRef.current === currentRun) {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to stamp PDF.');
      }
    } finally {
      if (runIdRef.current === currentRun) {
        setIsWorking(false);
      }
    }
  };

  const handleClear = () => {
    runIdRef.current++;
    pdfBytesRef.current = null;
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setSourceFile(null);
    setPageCount(0);
    setPreviewUrl(null);
    setResultInfo(null);
    setErrorMsg(null);
  };

  const activeColor =
    WATERMARK_COLORS.find((c) => c.id === watermarkColorId) ?? WATERMARK_COLORS[0];

  return (
    <ToolShell
      toolId="pdf-stamp"
      title="PDF Watermark & Page Numbering"
      subtitle="Add vector Page 1 of N numbering and semi-transparent text watermarks across all pages via pdf-lib."
      accentColor="rose"
      onBack={onBack}
      onLoadSample={handleTrySample}
      sampleLabel="Try Sample PDF"
      loadingSample={loadingSample}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleSelectFile(f);
          e.target.value = '';
        }}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Zone 1: Live PDF Overlay Preview */}
        <div className="lg:col-span-7 space-y-4">
          {!sourceFile ? (
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const f = e.dataTransfer.files?.[0];
                if (f) void handleSelectFile(f);
              }}
              className="rounded-2xl border-2 border-dashed border-[#E2E8F0] dark:border-white/[0.12] bg-white dark:bg-[#111623] p-8 sm:p-10 text-center transition-colors hover:border-rose-500/60 shadow-sm dark:shadow-none"
            >
              <div className="flex flex-col items-center gap-3">
                <div className="w-12 h-12 rounded-[14px] bg-rose-500/[0.12] text-rose-600 dark:text-rose-400 flex items-center justify-center">
                  <Stamp className="w-6 h-6" strokeWidth={1.75} />
                </div>
                <div className="space-y-1 max-w-md">
                  <p className="font-display font-bold text-base text-slate-900 dark:text-white">
                    Select a PDF to add page numbers or watermarks
                  </p>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                    Preserves selectable vector text across all pages locally.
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
            <div className="space-y-3">
              <div className="rounded-2xl bg-white dark:bg-[#111623] border border-[#E2E8F0] dark:border-white/[0.08] p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <FileText className="w-5 h-5 text-rose-500 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                      {sourceFile.name}
                    </p>
                    <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      {pageCount} {pageCount === 1 ? 'page' : 'pages'} · {formatBytes(sourceFile.size)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {pageCount > 1 && (
                    <div className="inline-flex items-center gap-1 rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] p-1">
                      <button
                        type="button"
                        disabled={previewPage === 0}
                        onClick={() => {
                          const next = previewPage - 1;
                          setPreviewPage(next);
                          if (pdfBytesRef.current) void renderPagePreview(pdfBytesRef.current, next);
                        }}
                        className="w-7 h-7 rounded-lg flex items-center justify-center disabled:opacity-35"
                        aria-label="Previous page"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <span className="px-2 font-mono text-xs font-semibold tabular-nums">
                        {previewPage + 1}/{pageCount}
                      </span>
                      <button
                        type="button"
                        disabled={previewPage >= pageCount - 1}
                        onClick={() => {
                          const next = previewPage + 1;
                          setPreviewPage(next);
                          if (pdfBytesRef.current) void renderPagePreview(pdfBytesRef.current, next);
                        }}
                        className="w-7 h-7 rounded-lg flex items-center justify-center disabled:opacity-35"
                        aria-label="Next page"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[36px] px-3 rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#182032]"
                  >
                    Change
                  </button>
                  <button
                    type="button"
                    onClick={handleClear}
                    aria-label="Clear PDF"
                    className="min-h-[36px] min-w-[36px] rounded-xl text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 flex items-center justify-center"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Live Overlay Preview */}
              {previewUrl && (
                <div className="rounded-2xl bg-slate-100 dark:bg-[#090D16] border border-[#E2E8F0] dark:border-white/[0.08] p-3 sm:p-4 flex justify-center">
                  <div
                    className="relative w-full max-w-[460px] bg-white shadow-md rounded-lg overflow-hidden select-none"
                    style={{ aspectRatio: String(pageAspect) }}
                  >
                    <img
                      src={previewUrl}
                      alt={`Page ${previewPage + 1} preview`}
                      className="w-full h-full object-contain pointer-events-none"
                    />

                    {/* Live Watermark Overlay */}
                    {enableWatermark && watermarkText.trim() && (
                      <div
                        className="absolute inset-0 pointer-events-none overflow-hidden flex items-center justify-center"
                        style={{ opacity: watermarkOpacity / 100, color: activeColor.hex }}
                      >
                        {watermarkLayout === 'diagonal' ? (
                          <span
                            className="font-bold tracking-wider whitespace-nowrap -rotate-45"
                            style={{ fontSize: `${Math.max(14, watermarkFontSize * 0.65)}px` }}
                          >
                            {watermarkText.trim()}
                          </span>
                        ) : (
                          <div className="grid grid-cols-2 gap-10 -rotate-35 scale-125">
                            {Array.from({ length: 8 }).map((_, idx) => (
                              <span
                                key={idx}
                                className="font-bold tracking-wide whitespace-nowrap"
                                style={{ fontSize: `${Math.max(11, watermarkFontSize * 0.42)}px` }}
                              >
                                {watermarkText.trim()}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Live Page Number Overlay */}
                    {enablePageNums && !(skipFirstPage && previewPage === 0) && (
                      <div
                        className={`absolute pointer-events-none font-sans text-slate-700 font-medium px-4 py-2 ${
                          numPosition === 'bottom-center'
                            ? 'bottom-0 left-1/2 -translate-x-1/2'
                            : numPosition === 'bottom-right'
                            ? 'bottom-0 right-0'
                            : numPosition === 'bottom-left'
                            ? 'bottom-0 left-0'
                            : numPosition === 'top-right'
                            ? 'top-0 right-0'
                            : 'top-0 left-1/2 -translate-x-1/2'
                        }`}
                        style={{ fontSize: `${Math.max(9, numFontSize * 0.85)}px` }}
                      >
                        {formatPageNumberLabel(numFormat, previewPage + 1, pageCount)}
                      </div>
                    )}
                  </div>
                </div>
              )}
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
              <CompletionBadge
                toolId="pdf-stamp"
                title="PDF Stamped Successfully"
                subtitle={`${resultInfo.pages} ${resultInfo.pages === 1 ? 'page' : 'pages'} · ${formatBytes(
                  resultInfo.blob.size
                )} · ${(resultInfo.durationMs / 1000).toFixed(2)}s`}
              />
              <button
                type="button"
                onClick={() =>
                  downloadBlob(resultInfo.blob, resultInfo.filename, {
                    toolLabel: 'PDF Watermark & Numbers',
                  })
                }
                className="min-h-[46px] px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98] shrink-0"
              >
                <Download className="w-4 h-4" strokeWidth={1.75} />
                <span>Download PDF</span>
              </button>
            </div>
          )}
        </div>

        {/* Zone 2: Watermark & Numbering Controls */}
        <div className="lg:col-span-5 lg:sticky lg:top-20 rounded-2xl bg-white dark:bg-[#111623] border border-[#E2E8F0] dark:border-white/[0.08] shadow-sm dark:shadow-none p-4 sm:p-5 space-y-5">
          {/* Section A: Page Numbering */}
          <div className="space-y-3 pb-4 border-b border-[#E2E8F0] dark:border-white/[0.08]">
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <span className="text-xs font-bold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5">
                <Hash className="w-3.5 h-3.5 text-rose-500" />
                <span>Add Page Numbers</span>
              </span>
              <input
                type="checkbox"
                checked={enablePageNums}
                onChange={(e) => setEnablePageNums(e.target.checked)}
                className="w-4 h-4 accent-rose-500 rounded"
              />
            </label>

            {enablePageNums && (
              <div className="space-y-3 pt-1">
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'page-x-of-n', label: 'Page 1 of 10' },
                      { id: 'x-slash-n', label: '1 / 10' },
                      { id: 'page-x', label: 'Page 1' },
                      { id: 'x', label: '1' },
                    ] as { id: PageNumFormat; label: string }[]
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setNumFormat(opt.id)}
                      className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-mono font-semibold border transition-colors ${
                        numFormat === opt.id
                          ? 'border-rose-500 bg-rose-500/[0.12] text-rose-700 dark:text-rose-300'
                          : 'border-[#E2E8F0] dark:border-white/[0.08] text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <select
                    aria-label="Page number position"
                    value={numPosition}
                    onChange={(e) => setNumPosition(e.target.value as PageNumPosition)}
                    className="min-h-[38px] rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] px-2.5 text-xs font-medium text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-rose-500"
                  >
                    <option value="bottom-center">Bottom Center</option>
                    <option value="bottom-right">Bottom Right</option>
                    <option value="bottom-left">Bottom Left</option>
                    <option value="top-center">Top Center</option>
                    <option value="top-right">Top Right</option>
                  </select>

                  <div className="flex items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] px-3">
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">Size</span>
                    <input
                      type="number"
                      min={8}
                      max={18}
                      value={numFontSize}
                      onChange={(e) =>
                        setNumFontSize(Math.max(8, Math.min(18, Number(e.target.value) || 11)))
                      }
                      className="w-12 bg-transparent font-mono text-xs font-bold text-right text-slate-900 dark:text-white focus:outline-none"
                    />
                  </div>
                </div>

                <label className="flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                  <span>Skip Page 1 (Cover Page)</span>
                  <input
                    type="checkbox"
                    checked={skipFirstPage}
                    onChange={(e) => setSkipFirstPage(e.target.checked)}
                    className="w-4 h-4 accent-rose-500 rounded"
                  />
                </label>
              </div>
            )}
          </div>

          {/* Section B: Text Watermark */}
          <div className="space-y-3">
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <span className="text-xs font-bold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5">
                <Stamp className="w-3.5 h-3.5 text-rose-500" />
                <span>Add Text Watermark</span>
              </span>
              <input
                type="checkbox"
                checked={enableWatermark}
                onChange={(e) => setEnableWatermark(e.target.checked)}
                className="w-4 h-4 accent-rose-500 rounded"
              />
            </label>

            {enableWatermark && (
              <div className="space-y-3 pt-1">
                <input
                  type="text"
                  value={watermarkText}
                  onChange={(e) => setWatermarkText(e.target.value)}
                  placeholder="CONFIDENTIAL"
                  className="w-full min-h-[40px] rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] px-3 py-1.5 text-xs sm:text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                />

                <div className="flex flex-wrap gap-1.5">
                  {WATERMARK_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setWatermarkText(preset)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-semibold border transition-colors ${
                        watermarkText === preset
                          ? 'border-rose-500 bg-rose-500/[0.12] text-rose-700 dark:text-rose-300'
                          : 'border-[#E2E8F0] dark:border-white/[0.08] text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {(['diagonal', 'tiled'] as WatermarkLayout[]).map((layout) => (
                    <button
                      key={layout}
                      type="button"
                      onClick={() => setWatermarkLayout(layout)}
                      className={`min-h-[34px] rounded-lg text-xs font-semibold border capitalize ${
                        watermarkLayout === layout
                          ? 'border-rose-500 bg-rose-500/[0.12] text-rose-700 dark:text-rose-300'
                          : 'border-[#E2E8F0] dark:border-white/[0.08] text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {layout === 'diagonal' ? 'Diagonal 45°' : 'Tiled Pattern'}
                    </button>
                  ))}
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-slate-600 dark:text-slate-400">Color</span>
                  <div className="flex items-center gap-1.5">
                    {WATERMARK_COLORS.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setWatermarkColorId(c.id)}
                        aria-label={c.label}
                        className={`w-7 h-7 rounded-full border-2 transition-transform ${
                          watermarkColorId === c.id
                            ? 'border-slate-900 dark:border-white scale-110'
                            : 'border-transparent'
                        }`}
                        style={{ backgroundColor: c.hex }}
                      />
                    ))}
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-600 dark:text-slate-400">Opacity</span>
                    <span className="font-mono font-bold tabular-nums">{watermarkOpacity}%</span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={65}
                    step={5}
                    value={watermarkOpacity}
                    onChange={(e) => setWatermarkOpacity(Number(e.target.value))}
                    className="w-full pv-slider bg-slate-200 dark:bg-[#182032]"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-600 dark:text-slate-400">Font Size</span>
                    <span className="font-mono font-bold tabular-nums">{watermarkFontSize}pt</span>
                  </div>
                  <input
                    type="range"
                    min={24}
                    max={72}
                    step={2}
                    value={watermarkFontSize}
                    onChange={(e) => setWatermarkFontSize(Number(e.target.value))}
                    className="w-full pv-slider bg-slate-200 dark:bg-[#182032]"
                  />
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleApplyStamp}
            disabled={isWorking || !sourceFile}
            className="min-h-[48px] w-full px-5 py-2.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-45 shadow-sm"
          >
            <Stamp className="w-4 h-4" strokeWidth={1.75} />
            <span>
              {isWorking
                ? 'Stamping PDF Pages…'
                : !sourceFile
                ? 'Select a PDF to Start'
                : 'Apply Watermark & Numbers'}
            </span>
          </button>
        </div>
      </div>
    </ToolShell>
  );
};

export default PdfStampTool;
