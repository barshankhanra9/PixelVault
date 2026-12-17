import React, { useCallback, useEffect, useRef, useState } from 'react';
import JSZip from 'jszip';
import {
  Archive,
  CheckCircle2,
  Download,
  ImagePlus,
  Play,
  ShieldCheck,
  Stamp,
  Trash2,
  Upload,
} from 'lucide-react';
import { CompletionBadge } from '../components/CompletionBadge';
import { ProcessingProgressBar } from '../components/ProcessingProgressBar';
import { ToolShell } from '../components/ToolShell';
import { MetadataScanResult, scanImageMetadata } from '../utils/exifScanner';
import {
  canvasToBlob,
  decodeImageFast,
  downloadBlob,
  drawScaledCanvas,
  formatBytes,
  getExtensionForMime,
  stripExtension,
  yieldFrame,
} from '../utils/fileUtils';
import { createSamplePhotoWithExifFile } from '../utils/sampleGenerator';

type WatermarkPosition =
  | 'bottom-right'
  | 'bottom-left'
  | 'top-right'
  | 'top-left'
  | 'center'
  | 'tiled';

type WatermarkColorId = 'white' | 'dark' | 'emerald' | 'rose' | 'amber';
type OutputFormat = 'auto' | 'image/jpeg' | 'image/png' | 'image/webp';

interface QueuedPhoto {
  id: string;
  file: File;
  previewUrl: string;
  metaSummary: string;
}

interface ProcessedItem {
  id: string;
  file: File;
  beforeMeta: MetadataScanResult;
  afterMeta: MetadataScanResult;
  outputBlob: Blob;
  outputMime: string;
  previewUrl: string;
  width: number;
  height: number;
}

interface WatermarkPrivacyToolProps {
  onBack: () => void;
}

const WATERMARK_COLORS: { id: WatermarkColorId; label: string; hex: string; shadow: string }[] = [
  { id: 'white', label: 'White', hex: '#FFFFFF', shadow: 'rgba(15, 23, 42, 0.7)' },
  { id: 'dark', label: 'Dark Ink', hex: '#0F172A', shadow: 'rgba(255, 255, 255, 0.7)' },
  { id: 'emerald', label: 'Emerald', hex: '#10B981', shadow: 'rgba(15, 23, 42, 0.65)' },
  { id: 'rose', label: 'Rose', hex: '#F43F5E', shadow: 'rgba(15, 23, 42, 0.65)' },
  { id: 'amber', label: 'Amber', hex: '#F59E0B', shadow: 'rgba(15, 23, 42, 0.65)' },
];

const POSITION_OPTIONS: { id: WatermarkPosition; label: string }[] = [
  { id: 'bottom-right', label: 'Bottom Right' },
  { id: 'bottom-left', label: 'Bottom Left' },
  { id: 'top-right', label: 'Top Right' },
  { id: 'top-left', label: 'Top Left' },
  { id: 'center', label: 'Center' },
  { id: 'tiled', label: 'Tiled Diagonal' },
];

function drawWatermarkOnCanvas(
  canvas: HTMLCanvasElement,
  text: string,
  options: {
    opacityPct: number;
    sizeScale: number;
    position: WatermarkPosition;
    colorId: WatermarkColorId;
  }
) {
  const cleanText = text.trim();
  if (!cleanText) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  const minEdge = Math.min(w, h);
  const fontSize = Math.max(14, Math.round(minEdge * (0.022 + options.sizeScale * 0.0075)));
  const colorCfg =
    WATERMARK_COLORS.find((c) => c.id === options.colorId) ?? WATERMARK_COLORS[0];

  ctx.save();
  ctx.globalAlpha = Math.max(0.08, Math.min(1, options.opacityPct / 100));
  ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
  ctx.fillStyle = colorCfg.hex;
  ctx.shadowColor = colorCfg.shadow;
  ctx.shadowBlur = Math.max(2, Math.round(fontSize * 0.16));
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 1;

  if (options.position === 'tiled') {
    const metrics = ctx.measureText(cleanText);
    const stepX = Math.max(fontSize * 4, metrics.width + fontSize * 2.4);
    const stepY = Math.max(fontSize * 3.2, fontSize * 4.2);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const diag = Math.hypot(w, h);
    ctx.translate(w / 2, h / 2);
    ctx.rotate(-Math.PI / 6);
    for (let y = -diag; y <= diag; y += stepY) {
      for (let x = -diag; x <= diag; x += stepX) {
        const offset = Math.round(y / stepY) % 2 === 0 ? 0 : stepX * 0.5;
        ctx.fillText(cleanText, x + offset, y);
      }
    }
  } else {
    const pad = Math.max(16, Math.round(minEdge * 0.04));
    let x = w / 2;
    let y = h / 2;

    if (options.position === 'center') {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
    } else if (options.position === 'bottom-right') {
      ctx.textAlign = 'right';
      ctx.textBaseline = 'bottom';
      x = w - pad;
      y = h - pad;
    } else if (options.position === 'bottom-left') {
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      x = pad;
      y = h - pad;
    } else if (options.position === 'top-right') {
      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      x = w - pad;
      y = pad;
    } else {
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      x = pad;
      y = pad;
    }

    ctx.fillText(cleanText, x, y, w - pad * 1.5);
  }

  ctx.restore();
}

const WatermarkPrivacyTool: React.FC<WatermarkPrivacyToolProps> = ({ onBack }) => {
  const [queuedPhotos, setQueuedPhotos] = useState<QueuedPhoto[]>([]);
  const [results, setResults] = useState<ProcessedItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [stripExif, setStripExif] = useState<boolean>(true);
  const [enableWatermark, setEnableWatermark] = useState<boolean>(true);
  const [watermarkText, setWatermarkText] = useState<string>('CONFIDENTIAL — FOR KYC ONLY');
  const [opacityPct, setOpacityPct] = useState<number>(45);
  const [sizeScale, setSizeScale] = useState<number>(4);
  const [position, setPosition] = useState<WatermarkPosition>('tiled');
  const [colorId, setColorId] = useState<WatermarkColorId>('white');
  const [outputFormat, setOutputFormat] = useState<OutputFormat>('auto');
  const [quality, setQuality] = useState<number>(90);

  const [isProcessing, setIsProcessing] = useState(false);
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
  const queuedUrlsRef = useRef<Set<string>>(new Set());
  const resultUrlsRef = useRef<string[]>([]);
  const runIdRef = useRef(0);

  const revokeResultUrls = useCallback(() => {
    for (const url of resultUrlsRef.current) {
      URL.revokeObjectURL(url);
    }
    resultUrlsRef.current = [];
  }, []);

  useEffect(() => {
    const qUrls = queuedUrlsRef.current;
    return () => {
      runIdRef.current++;
      qUrls.forEach((u) => URL.revokeObjectURL(u));
      qUrls.clear();
      revokeResultUrls();
    };
  }, [revokeResultUrls]);

  const resolveOutputMime = (file: File, fmt: OutputFormat): 'image/jpeg' | 'image/png' | 'image/webp' => {
    if (fmt !== 'auto') return fmt;
    if (file.type === 'image/png') return 'image/png';
    if (file.type === 'image/webp') return 'image/webp';
    return 'image/jpeg';
  };

  const handleStartProcessing = async () => {
    if (queuedPhotos.length === 0) return;

    if (!stripExif && !enableWatermark) {
      setErrorMsg('Enable EXIF Privacy Cleaner, Text Watermark, or both to process photos.');
      return;
    }

    const currentRun = ++runIdRef.current;
    const startTime = performance.now();
    setIsProcessing(true);
    setErrorMsg(null);
    setDurationMs(null);
    setProgressState({ percent: 0, stage: 'Starting…' });
    await new Promise((r) => setTimeout(r, 16));

    const newUrls: string[] = [];
    const nextItems: ProcessedItem[] = [];
    const total = queuedPhotos.length;

    try {
      for (let i = 0; i < total; i++) {
        if (runIdRef.current !== currentRun) {
          newUrls.forEach((u) => URL.revokeObjectURL(u));
          return;
        }

        const file = queuedPhotos[i].file;
        const calcPct = (stepPct: number) => Math.round(((i + stepPct / 100) / total) * 100);

        setProgressState({
          percent: calcPct(15),
          stage: total > 1 ? `Decoding (${i + 1}/${total})…` : 'Decoding image…',
          detail: file.name,
        });
        await new Promise((r) => setTimeout(r, 16));

        const beforeMeta = await scanImageMetadata(file);
        const decoded = await decodeImageFast(file);
        const outMime = resolveOutputMime(file, outputFormat);
        const fillBg = outMime === 'image/jpeg' ? '#FFFFFF' : undefined;

        if (runIdRef.current !== currentRun) {
          decoded.release();
          newUrls.forEach((u) => URL.revokeObjectURL(u));
          return;
        }

        setProgressState({
          percent: calcPct(50),
          stage:
            enableWatermark && stripExif
              ? 'Applying watermark & stripping EXIF…'
              : enableWatermark
              ? 'Applying watermark…'
              : 'Stripping EXIF & GPS…',
          detail: file.name,
        });
        await new Promise((r) => setTimeout(r, 16));

        let canvas: HTMLCanvasElement;
        try {
          canvas = drawScaledCanvas(
            decoded.source,
            decoded.width,
            decoded.height,
            decoded.width,
            decoded.height,
            fillBg
          );
        } finally {
          decoded.release();
        }

        if (enableWatermark && watermarkText.trim().length > 0) {
          drawWatermarkOnCanvas(canvas, watermarkText, {
            opacityPct,
            sizeScale,
            position,
            colorId,
          });
        }

        setProgressState({
          percent: calcPct(85),
          stage: total > 1 ? `Encoding (${i + 1}/${total})…` : 'Encoding clean image…',
          detail: file.name,
        });
        await new Promise((r) => setTimeout(r, 16));

        const q = Math.max(0.2, Math.min(1, quality / 100));
        const outputBlob = await canvasToBlob(
          canvas,
          outMime,
          outMime === 'image/png' ? undefined : q
        );
        const outW = canvas.width;
        const outH = canvas.height;

        canvas.width = 0;
        canvas.height = 0;

        const afterMeta = await scanImageMetadata(outputBlob);
        const previewUrl = URL.createObjectURL(outputBlob);
        newUrls.push(previewUrl);

        nextItems.push({
          id: queuedPhotos[i].id,
          file,
          beforeMeta,
          afterMeta,
          outputBlob,
          outputMime: outMime,
          previewUrl,
          width: outW,
          height: outH,
        });

        setProgressState({
          percent: calcPct(100),
          stage: i === total - 1 ? 'Complete!' : `Completed ${i + 1} of ${total}`,
          detail: file.name,
        });
        await new Promise((r) => setTimeout(r, 16));
      }

      if (runIdRef.current !== currentRun) {
        newUrls.forEach((u) => URL.revokeObjectURL(u));
        return;
      }

      revokeResultUrls();
      resultUrlsRef.current = newUrls;
      setResults(nextItems);
      setSelectedId((prev) =>
        prev && nextItems.some((item) => item.id === prev) ? prev : nextItems[0]?.id ?? null
      );
      setDurationMs(Math.round(performance.now() - startTime));
    } catch (err) {
      newUrls.forEach((u) => URL.revokeObjectURL(u));
      if (runIdRef.current === currentRun) {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to process images.');
      }
    } finally {
      if (runIdRef.current === currentRun) {
        setIsProcessing(false);
      }
    }
  };

  const handleFilesSelected = async (incoming: FileList | File[]) => {
    const valid = Array.from(incoming).filter(
      (f) =>
        ['image/jpeg', 'image/png', 'image/webp'].includes(f.type) ||
        /\.(jpe?g|png|webp)$/i.test(f.name)
    );
    if (valid.length === 0) {
      setErrorMsg('Please select JPG, PNG, or WebP images.');
      return;
    }
    setErrorMsg(null);
    setDurationMs(null);
    setProgressState({ percent: 0, stage: 'Idle' });
    revokeResultUrls();
    setResults([]);
    setSelectedId(null);

    const added: QueuedPhoto[] = [];
    for (let i = 0; i < valid.length; i++) {
      const f = valid[i];
      const scan = await scanImageMetadata(f);
      const url = URL.createObjectURL(f);
      queuedUrlsRef.current.add(url);
      added.push({
        id: `${f.name}-${f.size}-${Date.now()}-${i}`,
        file: f,
        previewUrl: url,
        metaSummary: scan.summary,
      });
    }
    setQueuedPhotos((prev) => [...prev, ...added]);
  };

  const handleTrySample = async () => {
    setLoadingSample(true);
    setErrorMsg(null);
    setProgressState({ percent: 0, stage: 'Idle' });
    try {
      const sample = await createSamplePhotoWithExifFile();
      queuedPhotos.forEach((q) => {
        URL.revokeObjectURL(q.previewUrl);
        queuedUrlsRef.current.delete(q.previewUrl);
      });
      revokeResultUrls();
      setResults([]);
      setSelectedId(null);
      setDurationMs(null);

      const scan = await scanImageMetadata(sample);
      const url = URL.createObjectURL(sample);
      queuedUrlsRef.current.add(url);
      setQueuedPhotos([
        {
          id: `${sample.name}-${Date.now()}`,
          file: sample,
          previewUrl: url,
          metaSummary: scan.summary,
        },
      ]);
    } catch {
      setErrorMsg('Could not generate sample photo.');
    } finally {
      setLoadingSample(false);
    }
  };

  const handleDownloadSingle = (item: ProcessedItem) => {
    const ext = getExtensionForMime(item.outputMime);
    const suffix = enableWatermark && stripExif ? 'clean-watermarked' : enableWatermark ? 'watermarked' : 'exif-clean';
    downloadBlob(item.outputBlob, `${stripExtension(item.file.name)}-${suffix}.${ext}`);
  };

  const handleDownloadZip = async () => {
    if (results.length === 0) return;
    setIsZipping(true);
    try {
      const zip = new JSZip();
      results.forEach((item, idx) => {
        const ext = getExtensionForMime(item.outputMime);
        const base = stripExtension(item.file.name);
        const name =
          results.length > 1
            ? `${base}-${idx + 1}-clean.${ext}`
            : `${base}-clean.${ext}`;
        zip.file(name, item.outputBlob);
      });
      const zipBlob = await zip.generateAsync({ type: 'blob' });
      downloadBlob(zipBlob, 'pixelvault-privacy-watermarked.zip');
    } finally {
      setIsZipping(false);
    }
  };

  const handleClearAll = () => {
    runIdRef.current++;
    queuedPhotos.forEach((q) => {
      URL.revokeObjectURL(q.previewUrl);
      queuedUrlsRef.current.delete(q.previewUrl);
    });
    revokeResultUrls();
    setQueuedPhotos([]);
    setResults([]);
    setSelectedId(null);
    setDurationMs(null);
    setErrorMsg(null);
    setProgressState({ percent: 0, stage: 'Idle' });
  };

  const handleRemoveQueued = (id: string) => {
    setQueuedPhotos((prev) => {
      const target = prev.find((q) => q.id === id);
      if (target) {
        URL.revokeObjectURL(target.previewUrl);
        queuedUrlsRef.current.delete(target.previewUrl);
      }
      return prev.filter((q) => q.id !== id);
    });
    setResults((prev) => prev.filter((r) => r.id !== id));
  };

  const selectedItem = results.find((r) => r.id === selectedId) ?? results[0] ?? null;
  const cleanedExifCount = results.filter((r) => r.beforeMeta.hasExif || r.beforeMeta.hasGps || r.beforeMeta.hasXmpOrIptc).length;

  return (
    <ToolShell
      toolId="watermark-privacy"
      title="Bulk Watermark & EXIF Privacy Cleaner"
      subtitle="Stamp custom text watermarks across photos and strip hidden EXIF/GPS camera metadata."
      accentColor="emerald"
      onBack={onBack}
      onLoadSample={handleTrySample}
      loadingSample={loadingSample}
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Zone 1: Stage (Dropzone + Queue + Preview + Results) */}
        <div className="lg:col-span-7 space-y-5">
          {/* Dropzone */}
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              if (e.dataTransfer.files.length > 0) handleFilesSelected(e.dataTransfer.files);
            }}
            className="rounded-2xl border-2 border-dashed border-[#E2E8F0] dark:border-white/[0.12] bg-white dark:bg-[#111623] p-6 sm:p-8 text-center transition-colors hover:border-emerald-500/60 shadow-sm dark:shadow-none"
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => {
                if (e.target.files) handleFilesSelected(e.target.files);
                e.target.value = '';
              }}
            />
            <div className="flex flex-col items-center gap-3.5 max-w-md mx-auto">
              <div className="w-12 h-12 rounded-[12px] bg-emerald-500/[0.12] text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <Upload className="w-6 h-6" strokeWidth={1.75} />
              </div>
              <div>
                <p className="font-display font-semibold text-sm sm:text-base text-slate-900 dark:text-white tracking-[-0.02em]">
                  Select one or multiple photos to watermark &amp; strip EXIF
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Customize privacy &amp; watermark settings in the dock, then process cleanly.
                </p>
              </div>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm inline-flex items-center gap-2 transition-all active:scale-[0.98] shadow-sm shadow-emerald-500/20"
              >
                <ImagePlus className="w-4 h-4" strokeWidth={1.75} />
                <span>{queuedPhotos.length > 0 ? 'Add More Photos' : 'Select Photos'}</span>
              </button>
            </div>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs sm:text-sm text-rose-700 dark:text-rose-300"
            >
              {errorMsg}
            </div>
          )}

          {/* Queued Files */}
          {queuedPhotos.length > 0 && !isProcessing && (
            <div className="rounded-2xl bg-white dark:bg-[#111623] border border-[#E2E8F0] dark:border-white/[0.08] shadow-sm dark:shadow-none p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display font-bold text-sm sm:text-base text-slate-900 dark:text-white tracking-[-0.02em]">
                    Queued Photos (<span className="font-mono tabular-nums">{queuedPhotos.length}</span>)
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Inspect detected metadata below before cleaning &amp; stamping.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#182032] inline-flex items-center gap-1.5 transition-all active:scale-[0.98]"
                >
                  <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>Clear Queue</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-56 overflow-y-auto pr-1">
                {queuedPhotos.map((q) => (
                  <div
                    key={q.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] p-2.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img
                        src={q.previewUrl}
                        alt={q.file.name}
                        className="w-11 h-11 rounded-[10px] object-cover bg-slate-200 dark:bg-slate-800 shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {q.file.name}
                        </p>
                        <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums truncate">
                          {formatBytes(q.file.size)} · {q.metaSummary}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveQueued(q.id)}
                      aria-label={`Remove ${q.file.name}`}
                      className="min-h-[36px] min-w-[36px] rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 flex items-center justify-center transition-colors shrink-0"
                    >
                      <Trash2 className="w-4 h-4" strokeWidth={1.75} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {isProcessing && (
            <ProcessingProgressBar
              percent={progressState.percent}
              stage={progressState.stage}
              detail={progressState.detail}
              accentColor="emerald"
            />
          )}

          {!isProcessing && results.length > 0 && (
            <div className="space-y-5">
              {/* Summary Bar */}
              <div className="rounded-2xl bg-white dark:bg-[#111623] border border-[#E2E8F0] dark:border-white/[0.08] shadow-sm dark:shadow-none p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-2">
                  {durationMs !== null && (
                    <CompletionBadge
                      title={
                        stripExif && enableWatermark
                          ? 'EXIF Stripped & Watermarked'
                          : stripExif
                          ? 'EXIF & GPS Stripped Clean'
                          : 'Watermark Applied'
                      }
                      subtitle={`${results.length} ${
                        results.length === 1 ? 'photo' : 'photos'
                      } in ${(durationMs / 1000).toFixed(2)}s${
                        cleanedExifCount > 0 ? ` · ${cleanedExifCount} had metadata removed` : ''
                      }`}
                    />
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {results.length === 1 ? (
                    <button
                      type="button"
                      onClick={() => handleDownloadSingle(results[0])}
                      className="min-h-[44px] px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm inline-flex items-center gap-2 transition-all active:scale-[0.98]"
                    >
                      <Download className="w-4 h-4" strokeWidth={1.75} />
                      <span>Download</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleDownloadZip}
                      disabled={isZipping}
                      className="min-h-[44px] px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm inline-flex items-center gap-2 transition-all active:scale-[0.98] disabled:opacity-60"
                    >
                      <Archive className="w-4 h-4" strokeWidth={1.75} />
                      <span>{isZipping ? 'Creating ZIP…' : `Download All (${results.length} .ZIP)`}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Selected Preview + Metadata Report */}
              {selectedItem && (
                <div className="rounded-2xl bg-white dark:bg-[#111623] border border-[#E2E8F0] dark:border-white/[0.08] shadow-sm dark:shadow-none p-4 sm:p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <h2 className="font-display font-bold text-sm sm:text-base text-slate-900 dark:text-white tracking-[-0.02em] truncate">
                      Preview: {selectedItem.file.name}
                    </h2>
                    <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {selectedItem.width}×{selectedItem.height} · {formatBytes(selectedItem.outputBlob.size)}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] p-3">
                      <span className="font-semibold text-slate-500 dark:text-slate-400 block">
                        Original File Metadata
                      </span>
                      <span className="font-mono text-slate-800 dark:text-slate-200 mt-1 block">
                        {selectedItem.beforeMeta.summary}
                      </span>
                    </div>
                    <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/[0.08] p-3">
                      <span className="font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                        <span>Processed Output</span>
                      </span>
                      <span className="font-mono text-emerald-800 dark:text-emerald-200 mt-1 block">
                        {selectedItem.afterMeta.markerCount === 0
                          ? '0 EXIF / GPS / XMP tags · Privacy Verified'
                          : selectedItem.afterMeta.summary}
                      </span>
                    </div>
                  </div>

                  <div className="rounded-xl bg-[#F8FAFC] dark:bg-[#090D16] border border-[#E2E8F0] dark:border-white/[0.08] p-3 flex items-center justify-center overflow-hidden max-h-[440px]">
                    <img
                      src={selectedItem.previewUrl}
                      alt={`Processed preview of ${selectedItem.file.name}`}
                      className="max-h-[400px] w-auto object-contain rounded-lg"
                    />
                  </div>
                </div>
              )}

              {/* Batch Queue List */}
              {results.length > 1 && (
                <div className="rounded-2xl bg-white dark:bg-[#111623] border border-[#E2E8F0] dark:border-white/[0.08] shadow-sm dark:shadow-none divide-y divide-[#E2E8F0] dark:divide-white/[0.08] overflow-hidden">
                  {results.map((item) => {
                    const active = selectedItem?.id === item.id;
                    return (
                      <div
                        key={item.id}
                        className={`p-3.5 sm:px-5 flex items-center justify-between gap-3 transition-colors ${
                          active ? 'bg-emerald-500/[0.06]' : 'hover:bg-[#F8FAFC] dark:hover:bg-[#182032]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedId(item.id)}
                          className="flex items-center gap-3 min-w-0 flex-1 text-left"
                        >
                          <img
                            src={item.previewUrl}
                            alt={item.file.name}
                            className="w-11 h-11 rounded-[10px] object-cover bg-slate-100 dark:bg-slate-800 shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                              {item.file.name}
                            </p>
                            <p className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5 truncate">
                              {formatBytes(item.outputBlob.size)} · {item.beforeMeta.markerCount > 0 ? 'EXIF Removed' : 'Clean'}
                            </p>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDownloadSingle(item)}
                          aria-label={`Download ${item.file.name}`}
                          className="min-h-[42px] min-w-[42px] rounded-xl bg-[#F8FAFC] dark:bg-[#182032] border border-[#E2E8F0] dark:border-white/[0.08] hover:bg-emerald-500 hover:border-emerald-500 hover:text-slate-950 text-slate-700 dark:text-slate-200 flex items-center justify-center transition-all active:scale-[0.98] shrink-0"
                        >
                          <Download className="w-4 h-4" strokeWidth={1.75} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Zone 2: Control Dock */}
        <div className="lg:col-span-5 lg:sticky lg:top-20 rounded-2xl bg-white dark:bg-[#111623] border border-[#E2E8F0] dark:border-white/[0.08] shadow-sm dark:shadow-none p-4 sm:p-5 space-y-4">
          <div className="grid grid-cols-1 gap-2.5">
            <label className="flex items-start gap-3 rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] p-3 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={stripExif}
                onChange={(e) => setStripExif(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded accent-emerald-500 shrink-0"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-white">
                  <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" strokeWidth={1.75} />
                  <span>Strip EXIF &amp; GPS Metadata</span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Removes GPS coordinates, camera model, and hidden tags.
                </p>
              </div>
            </label>

            <label className="flex items-start gap-3 rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] p-3 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={enableWatermark}
                onChange={(e) => setEnableWatermark(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded accent-emerald-500 shrink-0"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-white">
                  <Stamp className="w-4 h-4 text-emerald-500 shrink-0" strokeWidth={1.75} />
                  <span>Stamp Text Watermark</span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Apply corner, center, or tiled diagonal text across photos.
                </p>
              </div>
            </label>
          </div>

          {enableWatermark && (
            <div className="space-y-4 pt-3 border-t border-[#E2E8F0] dark:border-white/[0.08]">
              <div className="space-y-2">
                <label
                  htmlFor="wm-text-input"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Watermark Text
                </label>
                <input
                  id="wm-text-input"
                  type="text"
                  value={watermarkText}
                  onChange={(e) => setWatermarkText(e.target.value)}
                  placeholder="Enter watermark text…"
                  maxLength={80}
                  className="w-full min-h-[42px] rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] px-3.5 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                <div className="flex flex-wrap items-center gap-1.5">
                  {['FOR KYC ONLY', 'CONFIDENTIAL', 'DO NOT COPY', '© PixelVault'].map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => setWatermarkText(chip)}
                      className={`min-h-[30px] px-2.5 py-0.5 rounded-lg text-[11px] font-medium border transition-colors ${
                        watermarkText === chip
                          ? 'border-emerald-500 bg-emerald-500/[0.12] text-emerald-700 dark:text-emerald-300'
                          : 'border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#182032]'
                      }`}
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="wm-opacity" className="font-medium text-slate-700 dark:text-slate-300">
                      Opacity
                    </label>
                    <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                      {opacityPct}%
                    </span>
                  </div>
                  <input
                    id="wm-opacity"
                    type="range"
                    min={10}
                    max={100}
                    step={5}
                    value={opacityPct}
                    onChange={(e) => setOpacityPct(Number(e.target.value))}
                    className="pv-slider w-full bg-slate-200 dark:bg-slate-800"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="wm-size" className="font-medium text-slate-700 dark:text-slate-300">
                      Text Size
                    </label>
                    <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                      {sizeScale}/10
                    </span>
                  </div>
                  <input
                    id="wm-size"
                    type="range"
                    min={1}
                    max={10}
                    step={1}
                    value={sizeScale}
                    onChange={(e) => setSizeScale(Number(e.target.value))}
                    className="pv-slider w-full bg-slate-200 dark:bg-slate-800"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Position
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  {POSITION_OPTIONS.map((pos) => (
                    <button
                      key={pos.id}
                      type="button"
                      onClick={() => setPosition(pos.id)}
                      className={`min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-medium border transition-all active:scale-[0.98] ${
                        position === pos.id
                          ? 'border-emerald-500 bg-emerald-500 text-slate-950 font-semibold'
                          : 'border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#182032]'
                      }`}
                    >
                      {pos.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Text Color
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {WATERMARK_COLORS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setColorId(c.id)}
                      className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-medium border inline-flex items-center gap-1.5 transition-all active:scale-[0.98] ${
                        colorId === c.id
                          ? 'border-emerald-500 bg-emerald-500/[0.12] text-slate-900 dark:text-white'
                          : 'border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#182032]'
                      }`}
                    >
                      <span
                        className="w-3 h-3 rounded-full border border-slate-400/50 shrink-0"
                        style={{ backgroundColor: c.hex }}
                      />
                      <span>{c.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Output Format Row */}
          <div className="grid grid-cols-2 gap-3 pt-3 border-t border-[#E2E8F0] dark:border-white/[0.08] items-center">
            <div className="space-y-1">
              <label htmlFor="wm-format" className="block text-xs font-medium text-slate-500 dark:text-slate-400">
                Output Format
              </label>
              <select
                id="wm-format"
                value={outputFormat}
                onChange={(e) => setOutputFormat(e.target.value as OutputFormat)}
                className="w-full min-h-[38px] rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] px-3 py-1 text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                <option value="auto">Same as Original</option>
                <option value="image/jpeg">JPG</option>
                <option value="image/png">PNG</option>
                <option value="image/webp">WebP</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="wm-quality" className="font-medium text-slate-500 dark:text-slate-400">
                  Quality
                </label>
                <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {quality}%
                </span>
              </div>
              <input
                id="wm-quality"
                type="range"
                min={50}
                max={100}
                step={2}
                value={quality}
                onChange={(e) => setQuality(Number(e.target.value))}
                className="pv-slider w-full bg-slate-200 dark:bg-slate-800"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={queuedPhotos.length > 0 ? handleStartProcessing : () => fileInputRef.current?.click()}
            disabled={isProcessing}
            className="min-h-[48px] w-full px-6 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-50 shadow-sm shadow-emerald-500/20"
          >
            <Play className="w-4 h-4 fill-current" strokeWidth={1.75} />
            <span>
              {queuedPhotos.length === 0
                ? 'Select Photos to Start'
                : isProcessing
                ? 'Processing Photos…'
                : results.length > 0
                ? `Re-Process ${queuedPhotos.length} ${queuedPhotos.length === 1 ? 'Photo' : 'Photos'}`
                : `Apply Privacy & Watermark (${queuedPhotos.length})`}
            </span>
          </button>
        </div>
      </div>
    </ToolShell>
  );
};

export default WatermarkPrivacyTool;
