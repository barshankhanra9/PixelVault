import React, { useCallback, useEffect, useRef, useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import {
  ArrowDown,
  ArrowUp,
  Download,
  FilePlus2,
  GripVertical,
  ImagePlus,
  RotateCw,
  Trash2,
  Upload,
} from 'lucide-react';
import { CompletionBadge } from '../components/CompletionBadge';
import { ProcessingProgressBar } from '../components/ProcessingProgressBar';
import { ToolShell } from '../components/ToolShell';
import {
  canvasToBlob,
  decodeImageFast,
  downloadBlob,
  formatBytes,
  yieldFrame,
} from '../utils/fileUtils';
import { createSampleCertificateFiles } from '../utils/sampleGenerator';

interface ImagePageItem {
  id: string;
  file: File;
  previewUrl: string;
  rotation: 0 | 90 | 180 | 270;
}

type QualityTier = 'print' | 'high' | 'balanced' | 'custom';
type PageLayoutOption = 'a4' | 'fit';
type CapUnit = 'KB' | 'MB';

interface ImagesToPdfToolProps {
  onBack: () => void;
}

const QUALITY_OPTIONS: {
  id: QualityTier;
  title: string;
  subtitle: string;
  maxDim: number;
  quality: number;
}[] = [
  {
    id: 'print',
    title: 'Original Lossless / Print Quality (95%)',
    subtitle: 'Up to 3600px · Crisp print archival PDF',
    maxDim: 3600,
    quality: 0.95,
  },
  {
    id: 'high',
    title: 'High Quality (85% - 2400px)',
    subtitle: 'Default · Sharp multi-MB output for large photos',
    maxDim: 2400,
    quality: 0.85,
  },
  {
    id: 'balanced',
    title: 'Balanced (75% - 1600px)',
    subtitle: 'Clean everyday sharing & smaller files',
    maxDim: 1600,
    quality: 0.75,
  },
  {
    id: 'custom',
    title: 'Custom Target Size Limit (KB/MB)',
    subtitle: 'Auto-fit under portal limits (<500 KB, <1 MB)',
    maxDim: 1600,
    quality: 0.82,
  },
];

const ImagesToPdfTool: React.FC<ImagesToPdfToolProps> = ({ onBack }) => {
  const [items, setItems] = useState<ImagePageItem[]>([]);
  const [qualityTier, setQualityTier] = useState<QualityTier>('high');
  const [customCapText, setCustomCapText] = useState<string>('1');
  const [customCapUnit, setCustomCapUnit] = useState<CapUnit>('MB');
  const [pageLayout, setPageLayout] = useState<PageLayoutOption>('a4');

  const [isBuilding, setIsBuilding] = useState(false);
  const [progressState, setProgressState] = useState<{
    percent: number;
    stage: string;
    detail?: string;
  }>({ percent: 0, stage: 'Idle' });
  const [lastPdfInfo, setLastPdfInfo] = useState<{
    bytes: number;
    pages: number;
    durationMs: number;
  } | null>(null);
  const [loadingSample, setLoadingSample] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const trackedUrlsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const tracked = trackedUrlsRef.current;
    return () => {
      tracked.forEach((url) => URL.revokeObjectURL(url));
      tracked.clear();
    };
  }, []);

  const addFiles = useCallback((incoming: FileList | File[]) => {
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
    setLastPdfInfo(null);

    const newEntries: ImagePageItem[] = valid.map((file, idx) => {
      const url = URL.createObjectURL(file);
      trackedUrlsRef.current.add(url);
      return {
        id: `${file.name}-${file.size}-${Date.now()}-${idx}`,
        file,
        previewUrl: url,
        rotation: 0,
      };
    });

    setItems((prev) => [...prev, ...newEntries]);
  }, []);

  const handleTrySample = async () => {
    setLoadingSample(true);
    try {
      const samples = await createSampleCertificateFiles();
      addFiles(samples);
    } catch {
      setErrorMsg('Could not generate sample certificate images.');
    } finally {
      setLoadingSample(false);
    }
  };

  const moveItem = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= items.length) return;
    setItems((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
    setLastPdfInfo(null);
  };

  const rotateItem = (id: string) => {
    setItems((prev) =>
      prev.map((item) =>
        item.id === id
          ? { ...item, rotation: ((item.rotation + 90) % 360) as 0 | 90 | 180 | 270 }
          : item
      )
    );
    setLastPdfInfo(null);
  };

  const removeItem = (id: string) => {
    setItems((prev) => {
      const found = prev.find((i) => i.id === id);
      if (found) {
        URL.revokeObjectURL(found.previewUrl);
        trackedUrlsRef.current.delete(found.previewUrl);
      }
      return prev.filter((i) => i.id !== id);
    });
    setLastPdfInfo(null);
  };

  const clearAll = () => {
    items.forEach((item) => {
      URL.revokeObjectURL(item.previewUrl);
      trackedUrlsRef.current.delete(item.previewUrl);
    });
    setItems([]);
    setLastPdfInfo(null);
    setErrorMsg(null);
  };

  const buildPdfWithParams = async (
    maxDimension: number,
    jpegQuality: number,
    passLabel: string,
    passBasePct: number,
    passSpanPct: number
  ): Promise<Uint8Array> => {
    const pdfDoc = await PDFDocument.create();

    for (let i = 0; i < items.length; i++) {
      const pagePct = passBasePct + Math.round(((i + 0.5) / items.length) * passSpanPct);
      setProgressState({
        percent: Math.min(95, pagePct),
        stage: `Processing page ${i + 1} of ${items.length}…`,
        detail: `${passLabel} · ${items[i].file.name}`,
      });
      await yieldFrame(16);

      const decoded = await decodeImageFast(items[i].file);
      const rot = items[i].rotation;
      const effW = rot === 90 || rot === 270 ? decoded.height : decoded.width;
      const effH = rot === 90 || rot === 270 ? decoded.width : decoded.height;
      let w = effW;
      let h = effH;
      const longest = Math.max(w, h);
      if (longest > maxDimension) {
        const scale = maxDimension / longest;
        w = Math.max(1, Math.round(w * scale));
        h = Math.max(1, Math.round(h * scale));
      }

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, w);
      canvas.height = Math.max(1, h);
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        decoded.release();
        throw new Error('Canvas 2D context unavailable.');
      }
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.save();
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate((rot * Math.PI) / 180);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      const drawW = rot === 90 || rot === 270 ? canvas.height : canvas.width;
      const drawH = rot === 90 || rot === 270 ? canvas.width : canvas.height;
      ctx.drawImage(decoded.source, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.restore();
      decoded.release();

      const jpgBlob = await canvasToBlob(canvas, 'image/jpeg', jpegQuality);
      canvas.width = 0;
      canvas.height = 0;

      const jpgBytes = new Uint8Array(await jpgBlob.arrayBuffer());
      const embedded = await pdfDoc.embedJpg(jpgBytes);

      if (pageLayout === 'fit') {
        const page = pdfDoc.addPage([w, h]);
        page.drawImage(embedded, { x: 0, y: 0, width: w, height: h });
      } else {
        const a4W = 595.28;
        const a4H = 841.89;
        const margin = 24;
        const page = pdfDoc.addPage([a4W, a4H]);
        const availW = a4W - margin * 2;
        const availH = a4H - margin * 2;
        const scale = Math.min(availW / w, availH / h);
        const drawW = w * scale;
        const drawH = h * scale;
        page.drawImage(embedded, {
          x: (a4W - drawW) / 2,
          y: (a4H - drawH) / 2,
          width: drawW,
          height: drawH,
        });
      }
    }

    setProgressState({
      percent: Math.min(98, passBasePct + passSpanPct),
      stage: 'Assembling PDF document…',
    });
    await yieldFrame(16);

    return pdfDoc.save();
  };

  const handleCreatePdf = async () => {
    if (items.length === 0) return;
    const startTime = performance.now();
    setIsBuilding(true);
    setErrorMsg(null);
    setLastPdfInfo(null);
    setProgressState({ percent: 0, stage: 'Initializing PDF builder…' });
    await yieldFrame(16);

    try {
      if (qualityTier !== 'custom') {
        const cfg = QUALITY_OPTIONS.find((q) => q.id === qualityTier) ?? QUALITY_OPTIONS[1];
        const bytes = await buildPdfWithParams(
          cfg.maxDim,
          cfg.quality,
          cfg.title,
          6,
          88
        );
        setProgressState({ percent: 100, stage: 'Complete!' });
        await yieldFrame(16);

        const copy = new Uint8Array(bytes.byteLength);
        copy.set(bytes);
        const blob = new Blob([copy], { type: 'application/pdf' });
        setLastPdfInfo({
          bytes: blob.size,
          pages: items.length,
          durationMs: Math.round(performance.now() - startTime),
        });
        downloadBlob(blob, 'pixelvault-documents.pdf');
        return;
      }

      const rawCap = parseFloat(customCapText.trim());
      const safeNum = Number.isFinite(rawCap) && rawCap > 0 ? rawCap : 1;
      const capBytes = Math.max(
        50 * 1024,
        Math.round(safeNum * (customCapUnit === 'MB' ? 1024 * 1024 : 1024))
      );

      const passes: { maxDim: number; quality: number; label: string }[] = [
        { maxDim: 2000, quality: 0.85, label: 'Pass 1 · Crisp 2000px' },
        { maxDim: 1600, quality: 0.72, label: 'Pass 2 · High 1600px' },
        { maxDim: 1280, quality: 0.56, label: 'Pass 3 · Fitting limit' },
        { maxDim: 1024, quality: 0.42, label: 'Pass 4 · Compact' },
        { maxDim: 820, quality: 0.28, label: 'Pass 5 · Ultra compact' },
      ];

      let finalBytes: Uint8Array | null = null;
      for (let p = 0; p < passes.length; p++) {
        const pass = passes[p];
        const basePct = 5 + p * 18;
        const candidate = await buildPdfWithParams(
          pass.maxDim,
          pass.quality,
          pass.label,
          basePct,
          18
        );
        finalBytes = candidate;
        if (candidate.byteLength <= capBytes) {
          break;
        }
      }

      if (!finalBytes) throw new Error('Could not generate PDF.');
      setProgressState({ percent: 100, stage: 'Complete!' });
      await yieldFrame(16);

      const copy = new Uint8Array(finalBytes.byteLength);
      copy.set(finalBytes);
      const blob = new Blob([copy], { type: 'application/pdf' });
      setLastPdfInfo({
        bytes: blob.size,
        pages: items.length,
        durationMs: Math.round(performance.now() - startTime),
      });
      downloadBlob(blob, 'pixelvault-documents.pdf');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to build PDF.');
    } finally {
      setIsBuilding(false);
    }
  };

  return (
    <ToolShell
      toolId="images-to-pdf"
      title="Images to PDF"
      subtitle="Build crisp print-grade or size-capped PDFs from photos & certificates locally."
      accentColor="rose"
      onBack={onBack}
      onLoadSample={handleTrySample}
      sampleLabel="Try Sample Docs"
      loadingSample={loadingSample}
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => {
          if (e.target.files) addFiles(e.target.files);
          e.target.value = '';
        }}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Zone 1: Dropzone & Reorderable Page Stage */}
        <div className="lg:col-span-7 space-y-5">
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              if (e.dataTransfer.files.length > 0) addFiles(e.dataTransfer.files);
            }}
            className="rounded-2xl border-2 border-dashed border-[#E2E8F0] dark:border-white/[0.12] bg-white dark:bg-[#111623] p-6 sm:p-7 text-center transition-colors hover:border-rose-500/60 shadow-sm dark:shadow-none"
          >
            <div className="flex flex-col items-center gap-3">
              <div className="w-11 h-11 rounded-[12px] bg-rose-500/[0.12] text-rose-600 dark:text-rose-400 flex items-center justify-center">
                <Upload className="w-5 h-5" strokeWidth={1.75} />
              </div>
              <div>
                <p className="font-display font-semibold text-sm sm:text-base text-slate-900 dark:text-white">
                  Add photos, certificates, or ID scans
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Reorder or rotate pages here, pick PDF quality in the dock, and export.
                </p>
              </div>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[42px] px-5 py-2 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-semibold text-xs sm:text-sm inline-flex items-center gap-2 transition-all active:scale-[0.98]"
              >
                <ImagePlus className="w-4 h-4" strokeWidth={1.75} />
                <span>{items.length > 0 ? 'Add More Images' : 'Add Images'}</span>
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

          {isBuilding && (
            <ProcessingProgressBar
              percent={progressState.percent}
              stage={progressState.stage}
              detail={progressState.detail}
              accentColor="rose"
            />
          )}

          {!isBuilding && lastPdfInfo && (
            <CompletionBadge
              title={`PDF Downloaded (${lastPdfInfo.pages} ${lastPdfInfo.pages === 1 ? 'page' : 'pages'})`}
              subtitle={`${formatBytes(lastPdfInfo.bytes)} · Built in ${(lastPdfInfo.durationMs / 1000).toFixed(2)}s`}
            />
          )}

          {items.length > 0 && (
            <div className="rounded-2xl bg-white dark:bg-[#111623] border border-[#E2E8F0] dark:border-white/[0.08] shadow-sm dark:shadow-none overflow-hidden">
              <div className="px-4 py-3 border-b border-[#E2E8F0] dark:border-white/[0.08] flex items-center justify-between gap-2">
                <span className="font-display font-bold text-xs sm:text-sm text-slate-900 dark:text-white">
                  Page Queue ({items.length})
                </span>
                <button
                  type="button"
                  onClick={clearAll}
                  className="min-h-[34px] px-3 rounded-lg border border-[#E2E8F0] dark:border-white/[0.08] text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#182032] transition-all active:scale-[0.98]"
                >
                  Clear All
                </button>
              </div>
              <div className="divide-y divide-[#E2E8F0] dark:divide-white/[0.08]">
                {items.map((item, idx) => (
                  <div
                    key={item.id}
                    draggable
                    onDragStart={() => setDragIndex(idx)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (dragIndex !== null && dragIndex !== idx) {
                        setItems((prev) => {
                          const copy = [...prev];
                          const [moved] = copy.splice(dragIndex, 1);
                          copy.splice(idx, 0, moved);
                          return copy;
                        });
                        setLastPdfInfo(null);
                      }
                      setDragIndex(null);
                    }}
                    className="p-3 sm:px-4 flex items-center justify-between gap-3 cursor-grab active:cursor-grabbing hover:bg-slate-50/70 dark:hover:bg-[#182032]/60 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <GripVertical className="w-4 h-4 text-slate-400 shrink-0 hidden sm:block" />
                      <span className="font-mono text-xs font-bold text-slate-400 tabular-nums w-5 text-center shrink-0">
                        {idx + 1}
                      </span>
                      <div className="w-12 h-14 rounded-lg bg-[#F8FAFC] dark:bg-[#090D16] border border-[#E2E8F0] dark:border-white/[0.08] shrink-0 flex items-center justify-center overflow-hidden">
                        <img
                          src={item.previewUrl}
                          alt={item.file.name}
                          style={{ transform: `rotate(${item.rotation}deg)` }}
                          className="max-w-full max-h-full object-contain transition-transform duration-150"
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {item.file.name}
                        </p>
                        <p className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {formatBytes(item.file.size)}
                          {item.rotation !== 0 ? ` · ${item.rotation}°` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => rotateItem(item.id)}
                        aria-label="Rotate page 90 degrees"
                        title="Rotate 90°"
                        className={`min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center transition-all active:scale-[0.98] ${
                          item.rotation !== 0
                            ? 'text-rose-600 dark:text-rose-400 bg-rose-500/[0.12] hover:bg-rose-500/20'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#182032]'
                        }`}
                      >
                        <RotateCw className="w-4 h-4" strokeWidth={1.75} />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveItem(idx, -1)}
                        disabled={idx === 0}
                        aria-label="Move page up"
                        className="min-h-[40px] min-w-[40px] rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#182032] disabled:opacity-30 flex items-center justify-center transition-all active:scale-[0.98]"
                      >
                        <ArrowUp className="w-4 h-4" strokeWidth={1.75} />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveItem(idx, 1)}
                        disabled={idx === items.length - 1}
                        aria-label="Move page down"
                        className="min-h-[40px] min-w-[40px] rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#182032] disabled:opacity-30 flex items-center justify-center transition-all active:scale-[0.98]"
                      >
                        <ArrowDown className="w-4 h-4" strokeWidth={1.75} />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeItem(item.id)}
                        aria-label="Remove page"
                        className="min-h-[40px] min-w-[40px] rounded-xl text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 flex items-center justify-center transition-all active:scale-[0.98]"
                      >
                        <Trash2 className="w-4 h-4" strokeWidth={1.75} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Zone 2: Control Dock */}
        <div className="lg:col-span-5 lg:sticky lg:top-20 rounded-2xl bg-white dark:bg-[#111623] border border-[#E2E8F0] dark:border-white/[0.08] shadow-sm dark:shadow-none p-4 sm:p-5 space-y-5">
          <div className="space-y-2.5">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              PDF Output Quality
            </label>
            <div className="grid grid-cols-1 gap-2">
              {QUALITY_OPTIONS.map((opt) => {
                const active = qualityTier === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setQualityTier(opt.id)}
                    className={`p-3 rounded-xl border text-left transition-all active:scale-[0.98] ${
                      active
                        ? 'border-rose-500 bg-rose-500/[0.12]'
                        : 'border-[#E2E8F0] dark:border-white/[0.08] hover:bg-slate-50 dark:hover:bg-[#182032]'
                    }`}
                  >
                    <div className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
                      {opt.title}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {opt.subtitle}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {qualityTier === 'custom' && (
            <div className="space-y-2.5 pt-3 border-t border-[#E2E8F0] dark:border-white/[0.08]">
              <label
                htmlFor="pdf-custom-cap"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Max PDF Size
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="pdf-custom-cap"
                  type="number"
                  inputMode="decimal"
                  step={customCapUnit === 'MB' ? '0.5' : '50'}
                  min={customCapUnit === 'MB' ? 0.1 : 50}
                  value={customCapText}
                  onChange={(e) => setCustomCapText(e.target.value)}
                  className="flex-1 min-h-[40px] rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] px-3 py-1.5 font-mono text-sm font-semibold text-slate-900 dark:text-white tabular-nums focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
                <div className="inline-flex p-0.5 rounded-xl bg-[#F8FAFC] dark:bg-[#090D16] border border-[#E2E8F0] dark:border-white/[0.08]">
                  {(['KB', 'MB'] as CapUnit[]).map((u) => (
                    <button
                      key={u}
                      type="button"
                      onClick={() => {
                        setCustomCapUnit(u);
                        setCustomCapText(u === 'MB' ? '1' : '500');
                      }}
                      className={`min-h-[34px] px-3 rounded-lg font-mono text-xs font-semibold transition-colors ${
                        customCapUnit === u
                          ? 'bg-rose-500 text-white'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {u}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: '< 500 KB', val: '500', unit: 'KB' as CapUnit },
                  { label: '< 1 MB', val: '1', unit: 'MB' as CapUnit },
                  { label: '< 2 MB', val: '2', unit: 'MB' as CapUnit },
                ].map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => {
                      setCustomCapUnit(p.unit);
                      setCustomCapText(p.val);
                    }}
                    className={`min-h-[36px] px-2.5 rounded-lg text-xs font-mono border transition-colors ${
                      customCapUnit === p.unit && customCapText.trim() === p.val
                        ? 'border-rose-500 bg-rose-500/[0.12] text-rose-700 dark:text-rose-300'
                        : 'border-[#E2E8F0] dark:border-white/[0.08] text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-[#182032]'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-2 pt-3 border-t border-[#E2E8F0] dark:border-white/[0.08]">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Page Framing
            </label>
            <div className="grid grid-cols-2 p-1 rounded-xl bg-[#F8FAFC] dark:bg-[#090D16] border border-[#E2E8F0] dark:border-white/[0.08]">
              <button
                type="button"
                onClick={() => setPageLayout('a4')}
                className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold transition-all active:scale-[0.98] ${
                  pageLayout === 'a4'
                    ? 'bg-rose-500 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                A4 Portrait
              </button>
              <button
                type="button"
                onClick={() => setPageLayout('fit')}
                className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold transition-all active:scale-[0.98] ${
                  pageLayout === 'fit'
                    ? 'bg-rose-500 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Fit to Image
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCreatePdf}
            disabled={isBuilding || items.length === 0}
            className="min-h-[48px] w-full px-6 py-3 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-45 shadow-sm"
          >
            <FilePlus2 className="w-4 h-4" strokeWidth={1.75} />
            <span>
              {isBuilding
                ? 'Building PDF…'
                : items.length === 0
                ? 'Add Images to Start'
                : `Create PDF (${items.length} ${items.length === 1 ? 'Page' : 'Pages'})`}
            </span>
            {!isBuilding && items.length > 0 && <Download className="w-4 h-4" strokeWidth={1.75} />}
          </button>
        </div>
      </div>
    </ToolShell>
  );
};

export default ImagesToPdfTool;
