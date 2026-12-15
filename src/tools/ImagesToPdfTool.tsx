import React, { useCallback, useEffect, useRef, useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Download,
  FilePlus2,
  GripVertical,
  ImagePlus,
  Loader2,
  Trash2,
  Upload,
} from 'lucide-react';
import { ToolShell } from '../components/ToolShell';
import {
  canvasToBlob,
  downloadBlob,
  formatBytes,
  loadImageFromBlob,
} from '../utils/fileUtils';
import { createSampleCertificateFiles } from '../utils/sampleGenerator';

interface ImagePageItem {
  id: string;
  file: File;
  previewUrl: string;
}

type SizeCapOption = 'none' | '500kb' | '1mb' | '2mb';
type PageLayoutOption = 'a4' | 'fit';

interface ImagesToPdfToolProps {
  onBack: () => void;
}

const SIZE_CAP_BYTES: Record<SizeCapOption, number | null> = {
  none: null,
  '500kb': 500 * 1024,
  '1mb': 1024 * 1024,
  '2mb': 2048 * 1024,
};

const ImagesToPdfTool: React.FC<ImagesToPdfToolProps> = ({ onBack }) => {
  const [items, setItems] = useState<ImagePageItem[]>([]);
  const [sizeCap, setSizeCap] = useState<SizeCapOption>('1mb');
  const [pageLayout, setPageLayout] = useState<PageLayoutOption>('a4');

  const [isBuilding, setIsBuilding] = useState(false);
  const [queueProgress, setQueueProgress] = useState<{ current: number; total: number; pass?: string } | null>(null);
  const [lastPdfInfo, setLastPdfInfo] = useState<{ bytes: number; pages: number } | null>(null);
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
    passLabel?: string
  ): Promise<Uint8Array> => {
    const pdfDoc = await PDFDocument.create();

    for (let i = 0; i < items.length; i++) {
      setQueueProgress({ current: i + 1, total: items.length, pass: passLabel });
      const img = await loadImageFromBlob(items[i].file);

      let w = img.naturalWidth || img.width;
      let h = img.naturalHeight || img.height;
      const longest = Math.max(w, h);
      if (longest > maxDimension) {
        const scale = maxDimension / longest;
        w = Math.max(1, Math.round(w * scale));
        h = Math.max(1, Math.round(h * scale));
      }

      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D context unavailable.');
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, w, h);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, w, h);

      const jpgBlob = await canvasToBlob(canvas, 'image/jpeg', jpegQuality);
      const jpgBytes = new Uint8Array(await jpgBlob.arrayBuffer());
      const embedded = await pdfDoc.embedJpg(jpgBytes);

      if (pageLayout === 'fit') {
        const page = pdfDoc.addPage([w, h]);
        page.drawImage(embedded, { x: 0, y: 0, width: w, height: h });
      } else {
        // A4 Portrait (595.28 x 841.89 pt) with clean 24pt margin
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

      // Yield briefly to keep UI smooth on budget mobile CPUs
      await new Promise((r) => setTimeout(r, 12));
    }

    return pdfDoc.save();
  };

  const handleCreatePdf = async () => {
    if (items.length === 0) return;
    setIsBuilding(true);
    setErrorMsg(null);
    setLastPdfInfo(null);

    try {
      const capBytes = SIZE_CAP_BYTES[sizeCap];

      if (!capBytes) {
        const bytes = await buildPdfWithParams(1800, 0.88, 'Creating PDF');
        const copy = new Uint8Array(bytes.byteLength);
        copy.set(bytes);
        const blob = new Blob([copy], { type: 'application/pdf' });
        setLastPdfInfo({ bytes: blob.size, pages: items.length });
        downloadBlob(blob, 'pixelvault-documents.pdf');
        return;
      }

      // Progressive passes to satisfy strict portal size limits (< 500 KB, < 1 MB, < 2 MB)
      const passes: { maxDim: number; quality: number; label: string }[] = [
        { maxDim: 1600, quality: 0.82, label: 'Pass 1 (High clarity)' },
        { maxDim: 1280, quality: 0.65, label: 'Pass 2 (Optimizing size)' },
        { maxDim: 1024, quality: 0.48, label: 'Pass 3 (Fitting limit)' },
        { maxDim: 820, quality: 0.34, label: 'Pass 4 (Compact fit)' },
        { maxDim: 680, quality: 0.24, label: 'Pass 5 (Ultra compact)' },
      ];

      let finalBytes: Uint8Array | null = null;
      for (const pass of passes) {
        const candidate = await buildPdfWithParams(pass.maxDim, pass.quality, pass.label);
        finalBytes = candidate;
        if (candidate.byteLength <= capBytes) {
          break;
        }
      }

      if (!finalBytes) throw new Error('Could not generate PDF.');
      const copy = new Uint8Array(finalBytes.byteLength);
      copy.set(finalBytes);
      const blob = new Blob([copy], { type: 'application/pdf' });
      setLastPdfInfo({ bytes: blob.size, pages: items.length });
      downloadBlob(blob, 'pixelvault-documents.pdf');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to build PDF.');
    } finally {
      setIsBuilding(false);
      setQueueProgress(null);
    }
  };

  return (
    <ToolShell
      title="Images to PDF"
      subtitle="Combine photos & certificates into one PDF with reordering and size-limit compression."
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

      {/* Settings Card */}
      <div className="rounded-2xl bg-white dark:bg-[#131A2A] border border-slate-200 dark:border-slate-800 p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-2">
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Target PDF Size Limit
          </label>
          <div className="grid grid-cols-4 gap-1.5">
            {(
              [
                { id: 'none', label: 'No Cap' },
                { id: '500kb', label: '< 500 KB' },
                { id: '1mb', label: '< 1 MB' },
                { id: '2mb', label: '< 2 MB' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSizeCap(opt.id)}
                className={`min-h-[40px] px-2 rounded-xl border text-xs font-mono font-semibold transition-colors ${
                  sizeCap === opt.id
                    ? 'border-rose-500 bg-rose-500 text-white'
                    : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Page Framing
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setPageLayout('a4')}
              className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold transition-colors ${
                pageLayout === 'a4'
                  ? 'border-rose-500 bg-rose-500/15 text-rose-700 dark:text-rose-300'
                  : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              A4 Portrait (Standard)
            </button>
            <button
              type="button"
              onClick={() => setPageLayout('fit')}
              className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold transition-colors ${
                pageLayout === 'fit'
                  ? 'border-rose-500 bg-rose-500/15 text-rose-700 dark:text-rose-300'
                  : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              Fit to Image Size
            </button>
          </div>
        </div>
      </div>

      {/* Dropzone */}
      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          if (e.dataTransfer.files.length > 0) addFiles(e.dataTransfer.files);
        }}
        className="rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-white/60 dark:bg-[#131A2A]/60 p-6 text-center"
      >
        <div className="flex flex-col items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center">
            <Upload className="w-6 h-6" />
          </div>
          <div>
            <p className="font-display font-semibold text-sm sm:text-base text-slate-900 dark:text-white">
              Add photos, certificates, or ID scans
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Drag to reorder or tap arrows below. Everything stays on your phone.
            </p>
          </div>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-semibold text-sm inline-flex items-center gap-2 transition-colors active:scale-[0.98]"
          >
            <ImagePlus className="w-4 h-4" />
            <span>Add Images</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs sm:text-sm text-rose-700 dark:text-rose-300">
          {errorMsg}
        </div>
      )}

      {isBuilding && queueProgress && (
        <div className="rounded-2xl bg-white dark:bg-[#131A2A] border border-slate-200 dark:border-slate-800 p-4 flex items-center gap-3">
          <Loader2 className="w-5 h-5 text-rose-500 animate-spin shrink-0" />
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-200">
              <span>
                {queueProgress.pass ? `${queueProgress.pass} · ` : ''}Processing {queueProgress.current} of {queueProgress.total}…
              </span>
              <span className="font-mono tabular-nums">
                {Math.round((queueProgress.current / queueProgress.total) * 100)}%
              </span>
            </div>
            <div className="mt-2 h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-rose-500 transition-all duration-150"
                style={{ width: `${(queueProgress.current / queueProgress.total) * 100}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {lastPdfInfo && (
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 flex items-center gap-3">
          <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
          <div className="text-xs sm:text-sm text-slate-800 dark:text-slate-200">
            Downloaded <strong className="font-mono">{formatBytes(lastPdfInfo.bytes)}</strong> PDF with{' '}
            <strong className="font-mono">{lastPdfInfo.pages}</strong> {lastPdfInfo.pages === 1 ? 'page' : 'pages'}.
          </div>
        </div>
      )}

      {/* Reorderable Page List */}
      {items.length > 0 && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-white dark:bg-[#131A2A] border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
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
                className="p-3 sm:px-4 flex items-center justify-between gap-3 cursor-grab active:cursor-grabbing"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <GripVertical className="w-4 h-4 text-slate-400 shrink-0 hidden sm:block" />
                  <span className="font-mono text-xs font-bold text-slate-400 w-5 text-center shrink-0">
                    {idx + 1}
                  </span>
                  <img
                    src={item.previewUrl}
                    alt={item.file.name}
                    className="w-11 h-14 rounded-lg object-cover bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {item.file.name}
                    </p>
                    <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
                      {formatBytes(item.file.size)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => moveItem(idx, -1)}
                    disabled={idx === 0}
                    aria-label="Move page up"
                    className="min-h-[44px] min-w-[44px] rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 flex items-center justify-center"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveItem(idx, 1)}
                    disabled={idx === items.length - 1}
                    aria-label="Move page down"
                    className="min-h-[44px] min-w-[44px] rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 flex items-center justify-center"
                  >
                    <ArrowDown className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeItem(item.id)}
                    aria-label="Remove page"
                    className="min-h-[44px] min-w-[44px] rounded-xl text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 flex items-center justify-center"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={clearAll}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Clear All
            </button>
            <button
              type="button"
              onClick={handleCreatePdf}
              disabled={isBuilding}
              className="min-h-[48px] px-6 py-2.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-semibold text-sm inline-flex items-center gap-2 transition-colors active:scale-[0.98] disabled:opacity-60"
            >
              <FilePlus2 className="w-4 h-4" />
              <span>
                {isBuilding
                  ? 'Building PDF…'
                  : `Convert ${items.length} ${items.length === 1 ? 'Image' : 'Images'} to PDF`}
              </span>
              {!isBuilding && <Download className="w-4 h-4" />}
            </button>
          </div>
        </div>
      )}
    </ToolShell>
  );
};

export default ImagesToPdfTool;
