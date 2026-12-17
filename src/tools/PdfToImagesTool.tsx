import React, { useEffect, useRef, useState } from 'react';
import JSZip from 'jszip';
import { motion } from 'motion/react';
import { Archive, Download, FileText, Images, Play, Trash2, Upload } from 'lucide-react';
import { CompletionBadge } from '../components/CompletionBadge';
import { ProcessingProgressBar } from '../components/ProcessingProgressBar';
import { ToolShell } from '../components/ToolShell';
import {
  canvasToBlob,
  downloadBlob,
  formatBytes,
  getExtensionForMime,
  stripExtension,
  yieldFrame,
} from '../utils/fileUtils';
import { loadPdfJs } from '../utils/pdfLoader';
import { createRichSamplePdfFile } from '../utils/sampleGenerator';

type ImageMime = 'image/jpeg' | 'image/png';
type ScalePreset = 1 | 2 | 3;

interface RenderedPage {
  pageNumber: number;
  blob: Blob;
  previewUrl: string;
  width: number;
  height: number;
}

interface PdfToImagesToolProps {
  onBack: () => void;
}

const PdfToImagesTool: React.FC<PdfToImagesToolProps> = ({ onBack }) => {
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState<number>(0);
  const [outputMime, setOutputMime] = useState<ImageMime>('image/jpeg');
  const [scalePreset, setScalePreset] = useState<ScalePreset>(2);
  const [jpgQuality, setJpgQuality] = useState<number>(88);

  const [pages, setPages] = useState<RenderedPage[]>([]);
  const [isWorking, setIsWorking] = useState(false);
  const [isZipping, setIsZipping] = useState(false);
  const [progressState, setProgressState] = useState<{
    percent: number;
    stage: string;
    detail?: string;
  }>({ percent: 0, stage: 'Idle' });
  const [durationMs, setDurationMs] = useState<number | null>(null);
  const [loadingSample, setLoadingSample] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const trackedUrlsRef = useRef<string[]>([]);
  const runIdRef = useRef(0);

  const revokeTrackedUrls = () => {
    for (const url of trackedUrlsRef.current) {
      URL.revokeObjectURL(url);
    }
    trackedUrlsRef.current = [];
  };

  useEffect(() => {
    return () => {
      runIdRef.current++;
      revokeTrackedUrls();
    };
  }, []);

  const inspectAndQueueFile = async (file: File) => {
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setErrorMsg('Please select a valid PDF file.');
      return;
    }
    setErrorMsg(null);
    revokeTrackedUrls();
    setPages([]);
    setDurationMs(null);
    try {
      const pdfjs = await loadPdfJs();
      const buf = await file.arrayBuffer();
      const loadingTask = pdfjs.getDocument({ data: new Uint8Array(buf) });
      const doc = await loadingTask.promise;
      setPageCount(doc.numPages);
      await doc.cleanup();
      await loadingTask.destroy();
      setSourceFile(file);
    } catch {
      setErrorMsg('Could not open this PDF (encrypted or corrupted PDFs are not supported).');
    }
  };

  const handleStartConversion = async () => {
    if (!sourceFile) return;

    const currentRun = ++runIdRef.current;
    const startTime = performance.now();

    setIsWorking(true);
    setErrorMsg(null);
    setDurationMs(null);
    setProgressState({ percent: 0, stage: 'Loading PDF renderer…', detail: sourceFile.name });
    await yieldFrame(16);

    let loadingTask: ReturnType<Awaited<ReturnType<typeof loadPdfJs>>['getDocument']> | null = null;
    let pdfjsDoc: Awaited<ReturnType<Awaited<ReturnType<typeof loadPdfJs>>['getDocument']>['promise']> | null = null;
    const newUrls: string[] = [];

    try {
      const pdfjs = await loadPdfJs();
      if (runIdRef.current !== currentRun) return;

      const buf = await sourceFile.arrayBuffer();
      loadingTask = pdfjs.getDocument({ data: new Uint8Array(buf) });
      pdfjsDoc = await loadingTask.promise;
      const total = pdfjsDoc.numPages;
      const rendered: RenderedPage[] = [];

      for (let p = 1; p <= total; p++) {
        if (runIdRef.current !== currentRun) {
          newUrls.forEach((u) => URL.revokeObjectURL(u));
          return;
        }

        setProgressState({
          percent: Math.max(5, Math.round(((p - 0.5) / total) * 90)),
          stage: `Rendering page ${p} of ${total}…`,
          detail: `${sourceFile.name} · ${scalePreset}× sharpness`,
        });
        await yieldFrame(14);

        const page = await pdfjsDoc.getPage(p);
        const baseViewport = page.getViewport({ scale: 1 });
        const maxBaseDim = Math.max(baseViewport.width, baseViewport.height);
        const safeScale = maxBaseDim * scalePreset > 3200 ? 3200 / maxBaseDim : scalePreset;
        const viewport = page.getViewport({ scale: safeScale });

        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(viewport.width));
        canvas.height = Math.max(1, Math.round(viewport.height));
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas 2D context unavailable.');

        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        await page.render({ canvas, viewport }).promise;
        page.cleanup();

        const blob = await canvasToBlob(
          canvas,
          outputMime,
          outputMime === 'image/jpeg' ? Math.max(0.2, Math.min(1, jpgQuality / 100)) : undefined
        );
        const w = canvas.width;
        const h = canvas.height;

        canvas.width = 0;
        canvas.height = 0;

        const previewUrl = URL.createObjectURL(blob);
        newUrls.push(previewUrl);

        rendered.push({
          pageNumber: p,
          blob,
          previewUrl,
          width: w,
          height: h,
        });
      }

      if (runIdRef.current !== currentRun) {
        newUrls.forEach((u) => URL.revokeObjectURL(u));
        return;
      }

      setProgressState({ percent: 100, stage: 'Complete!' });
      await yieldFrame(16);

      revokeTrackedUrls();
      trackedUrlsRef.current = newUrls;
      setPages(rendered);
      setDurationMs(Math.round(performance.now() - startTime));
    } catch (err) {
      newUrls.forEach((u) => URL.revokeObjectURL(u));
      if (runIdRef.current === currentRun) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Could not render this PDF (encrypted PDFs are not supported).'
        );
      }
    } finally {
      if (pdfjsDoc) {
        try {
          await pdfjsDoc.cleanup();
        } catch {
          // ignore cleanup
        }
      }
      if (loadingTask) {
        try {
          await loadingTask.destroy();
        } catch {
          // ignore cleanup
        }
      }
      if (runIdRef.current === currentRun) {
        setIsWorking(false);
      }
    }
  };

  const handleTrySample = async () => {
    setLoadingSample(true);
    setErrorMsg(null);
    try {
      const sample = await createRichSamplePdfFile();
      await inspectAndQueueFile(sample);
    } catch {
      setErrorMsg('Could not generate sample PDF.');
    } finally {
      setLoadingSample(false);
    }
  };

  const handleDownloadSingle = (page: RenderedPage) => {
    if (!sourceFile) return;
    const ext = getExtensionForMime(outputMime);
    downloadBlob(page.blob, `${stripExtension(sourceFile.name)}-page-${page.pageNumber}.${ext}`);
  };

  const handleDownloadAllZip = async () => {
    if (!sourceFile || pages.length === 0) return;
    setIsZipping(true);
    try {
      const zip = new JSZip();
      const base = stripExtension(sourceFile.name);
      const ext = getExtensionForMime(outputMime);
      pages.forEach((p) => {
        zip.file(`${base}-page-${String(p.pageNumber).padStart(2, '0')}.${ext}`, p.blob);
      });
      const zipBlob = await zip.generateAsync({ type: 'blob' });
      downloadBlob(zipBlob, `${base}-pages.zip`);
    } finally {
      setIsZipping(false);
    }
  };

  const handleClear = () => {
    runIdRef.current++;
    revokeTrackedUrls();
    setSourceFile(null);
    setPageCount(0);
    setPages([]);
    setDurationMs(null);
    setErrorMsg(null);
    setProgressState({ percent: 0, stage: 'Idle' });
  };

  const totalOutputBytes = pages.reduce((acc, p) => acc + p.blob.size, 0);

  return (
    <ToolShell
      toolId="pdf-to-images"
      title="PDF to Images"
      subtitle="Render every PDF page into sharp JPG or PNG images with 1-click ZIP export."
      accentColor="rose"
      onBack={onBack}
      onLoadSample={handleTrySample}
      loadingSample={loadingSample}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) inspectAndQueueFile(f);
          e.target.value = '';
        }}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Zone 1: Stage (Dropzone / PDF Summary / Progress / Rendered Gallery) */}
        <div className="lg:col-span-8 space-y-5">
          {!sourceFile ? (
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const f = e.dataTransfer.files?.[0];
                if (f) inspectAndQueueFile(f);
              }}
              className="rounded-2xl border-2 border-dashed border-[#E2E8F0] dark:border-white/[0.12] bg-white dark:bg-[#111623] p-8 sm:p-12 text-center transition-colors hover:border-rose-500/60 shadow-sm dark:shadow-none"
            >
              <div className="flex flex-col items-center gap-4 max-w-md mx-auto">
                <div className="w-12 h-12 rounded-[12px] bg-rose-500/[0.12] text-rose-600 dark:text-rose-400 flex items-center justify-center">
                  <Images className="w-6 h-6" strokeWidth={1.75} />
                </div>
                <div>
                  <p className="font-display font-semibold text-base text-slate-900 dark:text-white tracking-[-0.02em]">
                    Select a PDF to convert pages to images
                  </p>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                    Choose JPG/PNG and sharpness in the controls, then render pages locally.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-semibold text-sm inline-flex items-center gap-2 transition-all active:scale-[0.98] shadow-sm shadow-rose-500/20"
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
                  <p className="font-display font-bold text-sm text-slate-900 dark:text-white truncate">
                    {sourceFile.name}
                  </p>
                  <p className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                    {pageCount} {pageCount === 1 ? 'page' : 'pages'} · {formatBytes(sourceFile.size)}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isWorking}
                  className="min-h-[40px] px-3.5 py-1.5 rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#182032] transition-all active:scale-[0.98] disabled:opacity-50"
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

          {!isWorking && sourceFile && pages.length > 0 && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-white dark:bg-[#111623] border border-[#E2E8F0] dark:border-white/[0.08] shadow-sm dark:shadow-none p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1.5 min-w-0">
                  {durationMs !== null && (
                    <CompletionBadge
                      title={`Rendered ${pages.length} ${pages.length === 1 ? 'Page' : 'Pages'}`}
                      subtitle={`${(durationMs / 1000).toFixed(2)}s · Total ${formatBytes(totalOutputBytes)}`}
                    />
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleDownloadAllZip}
                  disabled={isZipping}
                  className="min-h-[44px] px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-60 shrink-0"
                >
                  <Archive className="w-4 h-4" strokeWidth={1.75} />
                  <span>{isZipping ? 'Creating ZIP…' : `Download All (${pages.length} .ZIP)`}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                {pages.map((page) => (
                  <div
                    key={page.pageNumber}
                    className="rounded-2xl bg-white dark:bg-[#111623] border border-[#E2E8F0] dark:border-white/[0.08] shadow-sm dark:shadow-none overflow-hidden flex flex-col justify-between"
                  >
                    <div className="bg-[#F8FAFC] dark:bg-[#090D16] p-3 flex items-center justify-center aspect-[3/4] overflow-hidden">
                      <img
                        src={page.previewUrl}
                        alt={`${sourceFile.name} page ${page.pageNumber}`}
                        className="max-h-full max-w-full object-contain rounded-lg shadow-sm"
                      />
                    </div>
                    <div className="p-3.5 border-t border-[#E2E8F0] dark:border-white/[0.08] flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-display font-bold text-sm text-slate-900 dark:text-white tracking-[-0.02em]">
                          Page {page.pageNumber}
                        </p>
                        <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          {page.width}×{page.height} · {formatBytes(page.blob.size)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDownloadSingle(page)}
                        className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#F8FAFC] dark:bg-[#182032] border border-[#E2E8F0] dark:border-white/[0.08] hover:bg-rose-500 hover:border-rose-500 hover:text-white text-slate-800 dark:text-slate-100 text-xs font-semibold inline-flex items-center gap-1.5 transition-all active:scale-[0.98] shrink-0"
                      >
                        <Download className="w-3.5 h-3.5" strokeWidth={1.75} />
                        <span>Save</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Zone 2: Control Dock */}
        <div className="lg:col-span-4 lg:sticky lg:top-20 rounded-2xl bg-white dark:bg-[#111623] border border-[#E2E8F0] dark:border-white/[0.08] shadow-sm dark:shadow-none p-4 sm:p-5 space-y-5">
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Output Format
            </span>
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#F8FAFC] dark:bg-[#090D16] border border-[#E2E8F0] dark:border-white/[0.08]">
              {([
                { mime: 'image/jpeg' as ImageMime, label: 'JPG' },
                { mime: 'image/png' as ImageMime, label: 'PNG (Crisp)' },
              ]).map((item) => {
                const active = outputMime === item.mime;
                return (
                  <button
                    key={item.mime}
                    type="button"
                    onClick={() => setOutputMime(item.mime)}
                    className={`relative min-h-[38px] px-3 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                      active
                        ? 'text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="pdf2img-fmt-pill"
                        transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                        className="absolute inset-0 rounded-lg bg-rose-500 shadow-sm"
                      />
                    )}
                    <span className="relative z-10">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Resolution Sharpness
            </span>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#F8FAFC] dark:bg-[#090D16] border border-[#E2E8F0] dark:border-white/[0.08]">
              {([
                { val: 1 as ScalePreset, label: '1× Fast' },
                { val: 2 as ScalePreset, label: '2× Sharp' },
                { val: 3 as ScalePreset, label: '3× Print' },
              ]).map((s) => {
                const active = scalePreset === s.val;
                return (
                  <button
                    key={s.val}
                    type="button"
                    onClick={() => setScalePreset(s.val)}
                    className={`relative min-h-[38px] px-2 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                      active
                        ? 'text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="pdf2img-scale-pill"
                        transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                        className="absolute inset-0 rounded-lg bg-rose-500 shadow-sm"
                      />
                    )}
                    <span className="relative z-10">{s.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {outputMime === 'image/jpeg' && (
            <div className="space-y-2 pt-3 border-t border-[#E2E8F0] dark:border-white/[0.08]">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="pdf-img-quality" className="font-medium text-slate-700 dark:text-slate-300">
                  JPG Quality
                </label>
                <span className="font-mono font-bold text-rose-600 dark:text-rose-400 tabular-nums">
                  {jpgQuality}%
                </span>
              </div>
              <input
                id="pdf-img-quality"
                type="range"
                min={40}
                max={100}
                step={2}
                value={jpgQuality}
                onChange={(e) => setJpgQuality(Number(e.target.value))}
                className="pv-slider w-full bg-slate-200 dark:bg-slate-800"
              />
            </div>
          )}

          <button
            type="button"
            onClick={sourceFile ? handleStartConversion : () => fileInputRef.current?.click()}
            disabled={isWorking}
            className="min-h-[48px] w-full px-5 py-2.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-50 shadow-sm shadow-rose-500/20"
          >
            <Play className="w-4 h-4 fill-current" strokeWidth={1.75} />
            <span>
              {!sourceFile
                ? 'Select PDF to Start'
                : isWorking
                ? 'Rendering Pages…'
                : pages.length > 0
                ? `Re-Convert ${pageCount} Pages (${scalePreset}× ${outputMime === 'image/png' ? 'PNG' : 'JPG'})`
                : `Convert ${pageCount} ${pageCount === 1 ? 'Page' : 'Pages'} to ${
                    outputMime === 'image/png' ? 'PNG' : 'JPG'
                  }`}
            </span>
          </button>
        </div>
      </div>
    </ToolShell>
  );
};

export default PdfToImagesTool;
