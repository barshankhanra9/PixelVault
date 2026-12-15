import React, { useCallback, useEffect, useRef, useState } from 'react';
import JSZip from 'jszip';
import {
  Archive,
  CheckCircle2,
  Download,
  ImagePlus,
  Loader2,
  Trash2,
  Upload,
} from 'lucide-react';
import { BeforeAfterSlider } from '../components/BeforeAfterSlider';
import { ToolShell } from '../components/ToolShell';
import {
  calcSavingsPercent,
  canvasToBlob,
  compressCanvasToTargetKB,
  downloadBlob,
  formatBytes,
  getExtensionForMime,
  loadImageFromBlob,
  stripExtension,
} from '../utils/fileUtils';
import { createSamplePhotoFile } from '../utils/sampleGenerator';

interface CompressedEntry {
  id: string;
  file: File;
  originalBytes: number;
  compressedBlob: Blob;
  compressedBytes: number;
  width: number;
  height: number;
  outputMime: string;
  originalPreviewUrl: string;
  compressedPreviewUrl: string;
}

type CompressionMode = 'quality' | 'target-kb';
type OutputFormat = 'auto' | 'image/jpeg' | 'image/webp' | 'image/png';

interface SmartCompressorToolProps {
  onBack: () => void;
}

const SmartCompressorTool: React.FC<SmartCompressorToolProps> = ({ onBack }) => {
  const [sourceFiles, setSourceFiles] = useState<File[]>([]);
  const [results, setResults] = useState<CompressedEntry[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [mode, setMode] = useState<CompressionMode>('target-kb');
  const [quality, setQuality] = useState<number>(75);
  const [targetKB, setTargetKB] = useState<number>(50);
  const [outputFormat, setOutputFormat] = useState<OutputFormat>('auto');

  const [isProcessing, setIsProcessing] = useState(false);
  const [queueProgress, setQueueProgress] = useState<{ current: number; total: number } | null>(null);
  const [isZipping, setIsZipping] = useState(false);
  const [loadingSample, setLoadingSample] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const activeUrlsRef = useRef<string[]>([]);
  const processRunRef = useRef(0);

  const revokeAllTrackedUrls = useCallback(() => {
    for (const url of activeUrlsRef.current) {
      URL.revokeObjectURL(url);
    }
    activeUrlsRef.current = [];
  }, []);

  useEffect(() => {
    return () => {
      revokeAllTrackedUrls();
    };
  }, [revokeAllTrackedUrls]);

  const resolveOutputMime = useCallback(
    (file: File, activeMode: CompressionMode, formatPref: OutputFormat): 'image/jpeg' | 'image/webp' | 'image/png' => {
      if (formatPref !== 'auto') return formatPref;
      if (file.type === 'image/webp') return 'image/webp';
      if (file.type === 'image/png') {
        // For Exact KB targets, JPEG/WebP allows precision bitrate search without shrinking resolution
        return activeMode === 'target-kb' ? 'image/jpeg' : 'image/png';
      }
      return 'image/jpeg';
    },
    []
  );

  const processQueue = useCallback(
    async (
      files: File[],
      activeMode: CompressionMode,
      activeQuality: number,
      activeTargetKB: number,
      formatPref: OutputFormat
    ) => {
      if (files.length === 0) {
        revokeAllTrackedUrls();
        setResults([]);
        setSelectedId(null);
        return;
      }

      const runId = ++processRunRef.current;
      setIsProcessing(true);
      setErrorMsg(null);
      setQueueProgress({ current: 0, total: files.length });

      const nextResults: CompressedEntry[] = [];
      const createdUrls: string[] = [];

      try {
        for (let i = 0; i < files.length; i++) {
          if (processRunRef.current !== runId) {
            createdUrls.forEach((u) => URL.revokeObjectURL(u));
            return;
          }

          setQueueProgress({ current: i + 1, total: files.length });
          const file = files[i];
          const img = await loadImageFromBlob(file);

          const canvas = document.createElement('canvas');
          canvas.width = img.naturalWidth || img.width;
          canvas.height = img.naturalHeight || img.height;
          const ctx = canvas.getContext('2d');
          if (!ctx) throw new Error('Canvas context unavailable.');

          const outMime = resolveOutputMime(file, activeMode, formatPref);
          if (outMime === 'image/jpeg') {
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
          }
          ctx.drawImage(img, 0, 0);

          let compressedBlob: Blob;
          let finalW = canvas.width;
          let finalH = canvas.height;

          if (activeMode === 'target-kb') {
            const safeKB = Math.max(5, Number.isFinite(activeTargetKB) ? activeTargetKB : 50);
            const res = await compressCanvasToTargetKB(canvas, outMime, safeKB);
            compressedBlob = res.blob;
            finalW = res.width;
            finalH = res.height;
          } else {
            const q = Math.max(0.1, Math.min(1, activeQuality / 100));
            compressedBlob = await canvasToBlob(canvas, outMime, outMime === 'image/png' ? undefined : q);
          }

          // Yield main thread briefly between sequential files so low-RAM phones stay responsive
          await new Promise((r) => setTimeout(r, 16));

          const origUrl = URL.createObjectURL(file);
          const compUrl = URL.createObjectURL(compressedBlob);
          createdUrls.push(origUrl, compUrl);

          nextResults.push({
            id: `${file.name}-${file.size}-${i}`,
            file,
            originalBytes: file.size,
            compressedBlob,
            compressedBytes: compressedBlob.size,
            width: finalW,
            height: finalH,
            outputMime: outMime,
            originalPreviewUrl: origUrl,
            compressedPreviewUrl: compUrl,
          });
        }

        if (processRunRef.current !== runId) {
          createdUrls.forEach((u) => URL.revokeObjectURL(u));
          return;
        }

        revokeAllTrackedUrls();
        activeUrlsRef.current = createdUrls;
        setResults(nextResults);
        setSelectedId((prev) =>
          prev && nextResults.some((r) => r.id === prev) ? prev : nextResults[0]?.id ?? null
        );
      } catch (err) {
        createdUrls.forEach((u) => URL.revokeObjectURL(u));
        setErrorMsg(err instanceof Error ? err.message : 'Failed to compress image.');
      } finally {
        if (processRunRef.current === runId) {
          setIsProcessing(false);
          setQueueProgress(null);
        }
      }
    },
    [resolveOutputMime, revokeAllTrackedUrls]
  );

  // Re-run queue smoothly when settings change on loaded files
  useEffect(() => {
    if (sourceFiles.length === 0) return;
    const timer = setTimeout(() => {
      processQueue(sourceFiles, mode, quality, targetKB, outputFormat);
    }, 180);
    return () => clearTimeout(timer);
  }, [sourceFiles, mode, quality, targetKB, outputFormat, processQueue]);

  const handleFilesSelected = (incoming: FileList | File[]) => {
    const valid = Array.from(incoming).filter((f) =>
      ['image/jpeg', 'image/png', 'image/webp'].includes(f.type) ||
      /\.(jpe?g|png|webp)$/i.test(f.name)
    );
    if (valid.length === 0) {
      setErrorMsg('Please select JPG, PNG, or WebP image files.');
      return;
    }
    setErrorMsg(null);
    setSourceFiles((prev) => [...prev, ...valid]);
  };

  const handleTrySample = async () => {
    setLoadingSample(true);
    try {
      const sample = await createSamplePhotoFile('pixelvault_sunset_sample.png');
      setSourceFiles([sample]);
    } catch {
      setErrorMsg('Could not generate sample photo.');
    } finally {
      setLoadingSample(false);
    }
  };

  const handleRemoveEntry = (idx: number) => {
    setSourceFiles((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleClearAll = () => {
    processRunRef.current++;
    revokeAllTrackedUrls();
    setSourceFiles([]);
    setResults([]);
    setSelectedId(null);
    setErrorMsg(null);
  };

  const handleDownloadSingle = (entry: CompressedEntry) => {
    const ext = getExtensionForMime(entry.outputMime);
    const outName = `${stripExtension(entry.file.name)}-compressed.${ext}`;
    downloadBlob(entry.compressedBlob, outName);
  };

  const handleDownloadZip = async () => {
    if (results.length === 0) return;
    setIsZipping(true);
    try {
      const zip = new JSZip();
      results.forEach((entry, index) => {
        const ext = getExtensionForMime(entry.outputMime);
        const base = stripExtension(entry.file.name);
        const name = results.length > 1 ? `${base}-${index + 1}-compressed.${ext}` : `${base}-compressed.${ext}`;
        zip.file(name, entry.compressedBlob);
      });
      const zipBlob = await zip.generateAsync({ type: 'blob' });
      downloadBlob(zipBlob, 'pixelvault-compressed-images.zip');
    } finally {
      setIsZipping(false);
    }
  };

  const selectedEntry = results.find((r) => r.id === selectedId) ?? results[0] ?? null;
  const totalOriginal = results.reduce((acc, r) => acc + r.originalBytes, 0);
  const totalCompressed = results.reduce((acc, r) => acc + r.compressedBytes, 0);
  const totalSavedPct = calcSavingsPercent(totalOriginal, totalCompressed);

  return (
    <ToolShell
      title="Smart Image Compressor"
      subtitle="Shrink JPG, PNG & WebP by quality slider or exact KB target — 100% locally."
      accentColor="emerald"
      onBack={onBack}
      onLoadSample={handleTrySample}
      loadingSample={loadingSample}
    >
      {/* Controls Bar */}
      <div className="rounded-2xl bg-white dark:bg-[#131A2A] border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {/* Mode Segmented Control */}
          <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-[#0B0F19] border border-slate-200 dark:border-slate-800 self-start">
            <button
              type="button"
              onClick={() => setMode('target-kb')}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
                mode === 'target-kb'
                  ? 'bg-emerald-500 text-slate-950 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Exact Target (KB)
            </button>
            <button
              type="button"
              onClick={() => setMode('quality')}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
                mode === 'quality'
                  ? 'bg-emerald-500 text-slate-950 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Quality Slider
            </button>
          </div>

          {/* Output Format */}
          <div className="flex items-center gap-2">
            <label htmlFor="comp-format" className="text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
              Format:
            </label>
            <select
              id="comp-format"
              value={outputFormat}
              onChange={(e) => setOutputFormat(e.target.value as OutputFormat)}
              className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F19] px-3 py-1.5 text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="auto">Auto (Smart)</option>
              <option value="image/jpeg">JPG</option>
              <option value="image/webp">WebP (Smallest)</option>
              <option value="image/png">PNG (Lossless)</option>
            </select>
          </div>
        </div>

        {mode === 'target-kb' ? (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-3">
              <label htmlFor="target-kb-input" className="text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-300">
                Max File Size (KB):
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="target-kb-input"
                  type="number"
                  min={5}
                  max={10240}
                  value={targetKB}
                  onChange={(e) => setTargetKB(Math.max(5, Number(e.target.value) || 50))}
                  className="w-24 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F19] px-3 py-1.5 font-mono text-sm font-semibold text-slate-900 dark:text-white tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                <span className="text-xs font-mono text-slate-500 dark:text-slate-400">KB</span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {[20, 50, 100, 200, 500].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setTargetKB(preset)}
                    className={`min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-mono font-medium border transition-colors ${
                      targetKB === preset
                        ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {preset} KB
                  </button>
                ))}
              </div>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Uses binary-search quality tuning (and gentle dimension scaling if needed) to keep output under {targetKB} KB.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label htmlFor="quality-slider" className="text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-300">
                Compression Quality
              </label>
              <span className="font-mono text-sm font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                {quality}%
              </span>
            </div>
            <input
              id="quality-slider"
              type="range"
              min={10}
              max={100}
              step={1}
              value={quality}
              onChange={(e) => setQuality(Number(e.target.value))}
              className="pv-slider w-full bg-slate-200 dark:bg-slate-800"
            />
            <div className="flex justify-between text-[11px] font-mono text-slate-500">
              <span>10% (Smallest)</span>
              <span>65% (Balanced)</span>
              <span>100% (Max)</span>
            </div>
          </div>
        )}
      </div>

      {/* Dropzone */}
      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          if (e.dataTransfer.files.length > 0) handleFilesSelected(e.dataTransfer.files);
        }}
        className="rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-white/60 dark:bg-[#131A2A]/60 p-6 text-center transition-colors hover:border-emerald-500/60"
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
        <div className="flex flex-col items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <Upload className="w-6 h-6" />
          </div>
          <div>
            <p className="font-display font-semibold text-sm sm:text-base text-slate-900 dark:text-white">
              Tap to choose JPG, PNG, or WebP images
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Batch files are queued one-by-one locally to keep RAM usage low.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5 mt-1">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm inline-flex items-center gap-2 transition-colors active:scale-[0.98]"
            >
              <ImagePlus className="w-4 h-4" />
              <span>Select Images</span>
            </button>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs sm:text-sm text-rose-700 dark:text-rose-300">
          {errorMsg}
        </div>
      )}

      {/* Sequential Queue Progress */}
      {isProcessing && queueProgress && (
        <div className="rounded-2xl bg-white dark:bg-[#131A2A] border border-slate-200 dark:border-slate-800 p-4 flex items-center gap-3">
          <Loader2 className="w-5 h-5 text-emerald-500 animate-spin shrink-0" />
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-200">
              <span>Processing {queueProgress.current} of {queueProgress.total}…</span>
              <span className="font-mono tabular-nums">
                {Math.round((queueProgress.current / queueProgress.total) * 100)}%
              </span>
            </div>
            <div className="mt-2 h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-emerald-500 transition-all duration-150"
                style={{ width: `${(queueProgress.current / queueProgress.total) * 100}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Results & Split Comparison */}
      {results.length > 0 && (
        <div className="space-y-5">
          {/* Summary Banner */}
          <div className="rounded-2xl bg-white dark:bg-[#131A2A] border border-slate-200 dark:border-slate-800 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
              <div>
                <div className="font-mono text-sm sm:text-base font-bold text-slate-900 dark:text-white tabular-nums">
                  {formatBytes(totalOriginal)} → {formatBytes(totalCompressed)}{' '}
                  <span className="text-emerald-600 dark:text-emerald-400">
                    ({totalSavedPct >= 0 ? `-${totalSavedPct}%` : `+${Math.abs(totalSavedPct)}%`})
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {results.length} {results.length === 1 ? 'image' : 'images'} ready on your device
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleClearAll}
                className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
              >
                <Trash2 className="w-4 h-4" />
                <span>Clear</span>
              </button>
              {results.length === 1 ? (
                <button
                  type="button"
                  onClick={() => handleDownloadSingle(results[0])}
                  className="min-h-[44px] px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm inline-flex items-center gap-2 transition-colors active:scale-[0.98]"
                >
                  <Download className="w-4 h-4" />
                  <span>Download</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleDownloadZip}
                  disabled={isZipping}
                  className="min-h-[44px] px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm inline-flex items-center gap-2 transition-colors active:scale-[0.98] disabled:opacity-60"
                >
                  <Archive className="w-4 h-4" />
                  <span>{isZipping ? 'Creating ZIP…' : `Download All (${results.length} .zip)`}</span>
                </button>
              )}
            </div>
          </div>

          {/* Interactive Before / After Comparison Slider */}
          {selectedEntry && (
            <div className="rounded-2xl bg-white dark:bg-[#131A2A] border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display font-bold text-sm sm:text-base text-slate-900 dark:text-white truncate">
                  Compare: {selectedEntry.file.name}
                </h2>
                <span className="font-mono text-xs font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums whitespace-nowrap">
                  {formatBytes(selectedEntry.originalBytes)} → {formatBytes(selectedEntry.compressedBytes)}
                </span>
              </div>
              <BeforeAfterSlider
                originalUrl={selectedEntry.originalPreviewUrl}
                compressedUrl={selectedEntry.compressedPreviewUrl}
                originalBytes={selectedEntry.originalBytes}
                compressedBytes={selectedEntry.compressedBytes}
                width={selectedEntry.width}
                height={selectedEntry.height}
              />
            </div>
          )}

          {/* File Queue List */}
          {results.length > 1 && (
            <div className="rounded-2xl bg-white dark:bg-[#131A2A] border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
              {results.map((entry, idx) => {
                const pct = calcSavingsPercent(entry.originalBytes, entry.compressedBytes);
                const active = selectedEntry?.id === entry.id;
                return (
                  <div
                    key={entry.id}
                    className={`p-3.5 sm:px-5 flex items-center justify-between gap-3 transition-colors ${
                      active ? 'bg-emerald-500/5' : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedId(entry.id)}
                      className="flex items-center gap-3 min-w-0 flex-1 text-left"
                    >
                      <img
                        src={entry.compressedPreviewUrl}
                        alt={entry.file.name}
                        className="w-11 h-11 rounded-xl object-cover bg-slate-100 dark:bg-slate-800 shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {entry.file.name}
                        </p>
                        <p className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                          {formatBytes(entry.originalBytes)} → {formatBytes(entry.compressedBytes)} ({pct >= 0 ? `-${pct}%` : `+${Math.abs(pct)}%`})
                        </p>
                      </div>
                    </button>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleDownloadSingle(entry)}
                        aria-label={`Download ${entry.file.name}`}
                        className="min-h-[44px] min-w-[44px] rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-emerald-500 hover:text-slate-950 text-slate-700 dark:text-slate-200 flex items-center justify-center transition-colors"
                      >
                        <Download className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveEntry(idx)}
                        aria-label={`Remove ${entry.file.name}`}
                        className="min-h-[44px] min-w-[44px] rounded-xl text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 flex items-center justify-center transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </ToolShell>
  );
};

export default SmartCompressorTool;
