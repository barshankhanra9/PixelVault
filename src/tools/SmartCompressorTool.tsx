import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import JSZip from 'jszip';
import { motion } from 'motion/react';
import {
  Archive,
  Download,
  ImagePlus,
  Play,
  Trash2,
  Upload,
} from 'lucide-react';
import { BeforeAfterSlider } from '../components/BeforeAfterSlider';
import { CompletionBadge } from '../components/CompletionBadge';
import { ProcessingProgressBar } from '../components/ProcessingProgressBar';
import { ToolShell } from '../components/ToolShell';
import {
  calcSavingsPercent,
  canvasToBlob,
  compressCanvasToTargetKB,
  computeSmartScaledDims,
  decodeImageFast,
  downloadBlob,
  drawScaledCanvas,
  formatBytes,
  getExtensionForMime,
  stripExtension,
  yieldFrame,
} from '../utils/fileUtils';
import { createSamplePhotoFile } from '../utils/sampleGenerator';

interface QueuedSource {
  id: string;
  file: File;
  previewUrl: string;
}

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
type TargetUnit = 'KB' | 'MB';

interface SmartCompressorToolProps {
  onBack: () => void;
}

const SmartCompressorTool: React.FC<SmartCompressorToolProps> = ({ onBack }) => {
  const [queuedSources, setQueuedSources] = useState<QueuedSource[]>([]);
  const [results, setResults] = useState<CompressedEntry[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [mode, setMode] = useState<CompressionMode>('target-kb');
  const [quality, setQuality] = useState<number>(80);
  const [targetUnit, setTargetUnit] = useState<TargetUnit>('KB');
  const [targetInputText, setTargetInputText] = useState<string>('500');
  const [outputFormat, setOutputFormat] = useState<OutputFormat>('auto');
  const [lockOriginalRes, setLockOriginalRes] = useState<boolean>(false);

  const [isProcessing, setIsProcessing] = useState(false);
  const [progressState, setProgressState] = useState<{
    percent: number;
    stage: string;
    detail?: string;
  }>({ percent: 0, stage: 'Ready' });
  const [justCompletedMs, setJustCompletedMs] = useState<number | null>(null);
  const [isZipping, setIsZipping] = useState(false);
  const [loadingSample, setLoadingSample] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [settingsDirty, setSettingsDirty] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const sourceUrlsRef = useRef<Set<string>>(new Set());
  const resultUrlsRef = useRef<string[]>([]);
  const processRunRef = useRef(0);

  const parsedTargetKB = useMemo(() => {
    const raw = parseFloat(targetInputText.trim());
    if (!Number.isFinite(raw) || raw <= 0) return 500;
    const kb = targetUnit === 'MB' ? raw * 1024 : raw;
    return Math.max(5, Math.min(25600, Math.round(kb)));
  }, [targetInputText, targetUnit]);

  const targetDisplayLabel = useMemo(() => {
    const raw = parseFloat(targetInputText.trim());
    if (!Number.isFinite(raw) || raw <= 0) return '500 KB';
    return `${targetInputText.trim()} ${targetUnit}`;
  }, [targetInputText, targetUnit]);

  const revokeResultUrls = useCallback(() => {
    for (const url of resultUrlsRef.current) {
      URL.revokeObjectURL(url);
    }
    resultUrlsRef.current = [];
  }, []);

  useEffect(() => {
    const sUrls = sourceUrlsRef.current;
    return () => {
      processRunRef.current++;
      sUrls.forEach((u) => URL.revokeObjectURL(u));
      sUrls.clear();
      revokeResultUrls();
    };
  }, [revokeResultUrls]);

  const resolveOutputMime = useCallback(
    (
      file: File,
      activeMode: CompressionMode,
      formatPref: OutputFormat
    ): 'image/jpeg' | 'image/webp' | 'image/png' => {
      if (formatPref !== 'auto') return formatPref;
      if (file.type === 'image/webp') return 'image/webp';
      if (file.type === 'image/png') {
        return activeMode === 'target-kb' ? 'image/jpeg' : 'image/png';
      }
      return 'image/jpeg';
    },
    []
  );

  const handleStartCompression = async () => {
    if (queuedSources.length === 0) return;

    const runId = ++processRunRef.current;
    const startTime = performance.now();
    setIsProcessing(true);
    setJustCompletedMs(null);
    setErrorMsg(null);
    setSettingsDirty(false);
    setProgressState({ percent: 0, stage: 'Starting local compression…' });
    await yieldFrame(16);

    const nextResults: CompressedEntry[] = [];
    const createdUrls: string[] = [];

    const updateFileProgress = (
      fileIndex: number,
      localPct: number,
      stage: string,
      fileName: string
    ) => {
      const overall = Math.round(((fileIndex + localPct / 100) / queuedSources.length) * 100);
      setProgressState({
        percent: Math.min(99, Math.max(0, overall)),
        stage,
        detail:
          queuedSources.length > 1
            ? `File ${fileIndex + 1} of ${queuedSources.length} · ${fileName}`
            : fileName,
      });
    };

    try {
      for (let i = 0; i < queuedSources.length; i++) {
        if (processRunRef.current !== runId) {
          createdUrls.forEach((u) => URL.revokeObjectURL(u));
          return;
        }

        const item = queuedSources[i];
        const file = item.file;
        const safeKB = parsedTargetKB;

        updateFileProgress(i, 10, 'Decoding image…', file.name);
        await yieldFrame(16);

        const decoded = await decodeImageFast(file);
        let workingCanvas: HTMLCanvasElement;
        const outMime = resolveOutputMime(file, mode, outputFormat);

        try {
          updateFileProgress(i, 32, 'Preparing high-res canvas…', file.name);
          await yieldFrame(16);

          // Full/high resolution up to 2560px first so targets like 500 KB stay razor-sharp
          const { width: targetW, height: targetH } = computeSmartScaledDims(
            decoded.width,
            decoded.height,
            {
              lockOriginal: lockOriginalRes,
              targetKB: mode === 'target-kb' ? safeKB : undefined,
              maxDimension: 2560,
            }
          );

          const fillBg = outMime === 'image/jpeg' ? '#FFFFFF' : undefined;
          workingCanvas = drawScaledCanvas(
            decoded.source,
            decoded.width,
            decoded.height,
            targetW,
            targetH,
            fillBg
          );
        } finally {
          decoded.release();
        }

        if (processRunRef.current !== runId) {
          workingCanvas.width = 0;
          workingCanvas.height = 0;
          createdUrls.forEach((u) => URL.revokeObjectURL(u));
          return;
        }

        updateFileProgress(
          i,
          55,
          mode === 'target-kb' ? `Targeting ≤ ${safeKB} KB…` : 'Encoding image…',
          file.name
        );
        await yieldFrame(16);

        let compressedBlob: Blob;
        let finalW = workingCanvas.width;
        let finalH = workingCanvas.height;

        if (mode === 'target-kb') {
          const res = await compressCanvasToTargetKB(
            workingCanvas,
            outMime,
            safeKB,
            0,
            (subPct, subStage) => {
              const mapped = 55 + Math.round((subPct / 100) * 40);
              updateFileProgress(i, mapped, subStage, file.name);
            }
          );
          compressedBlob = res.blob;
          finalW = res.width;
          finalH = res.height;
        } else {
          const q = Math.max(0.1, Math.min(1, quality / 100));
          compressedBlob = await canvasToBlob(
            workingCanvas,
            outMime,
            outMime === 'image/png' ? undefined : q
          );
        }

        workingCanvas.width = 0;
        workingCanvas.height = 0;

        const origUrl = URL.createObjectURL(file);
        const compUrl = URL.createObjectURL(compressedBlob);
        createdUrls.push(origUrl, compUrl);

        nextResults.push({
          id: item.id,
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

      setProgressState({ percent: 100, stage: 'Complete!' });
      await yieldFrame(16);

      revokeResultUrls();
      resultUrlsRef.current = createdUrls;
      setResults(nextResults);
      setSelectedId((prev) =>
        prev && nextResults.some((r) => r.id === prev) ? prev : nextResults[0]?.id ?? null
      );
      setJustCompletedMs(Math.round(performance.now() - startTime));
    } catch (err) {
      createdUrls.forEach((u) => URL.revokeObjectURL(u));
      setErrorMsg(err instanceof Error ? err.message : 'Failed to compress image.');
    } finally {
      if (processRunRef.current === runId) {
        setIsProcessing(false);
      }
    }
  };

  const handleFilesSelected = (incoming: FileList | File[]) => {
    const valid = Array.from(incoming).filter(
      (f) =>
        ['image/jpeg', 'image/png', 'image/webp'].includes(f.type) ||
        /\.(jpe?g|png|webp)$/i.test(f.name)
    );
    if (valid.length === 0) {
      setErrorMsg('Please select JPG, PNG, or WebP image files.');
      return;
    }
    setErrorMsg(null);
    setJustCompletedMs(null);
    const added: QueuedSource[] = valid.map((file, idx) => {
      const url = URL.createObjectURL(file);
      sourceUrlsRef.current.add(url);
      return {
        id: `${file.name}-${file.size}-${Date.now()}-${idx}`,
        file,
        previewUrl: url,
      };
    });
    setQueuedSources((prev) => [...prev, ...added]);
    setResults([]);
    setSelectedId(null);
    setSettingsDirty(false);
  };

  const handleTrySample = async () => {
    setLoadingSample(true);
    setErrorMsg(null);
    try {
      const sample = await createSamplePhotoFile('pixelvault_sunset_sample.png');
      queuedSources.forEach((q) => {
        URL.revokeObjectURL(q.previewUrl);
        sourceUrlsRef.current.delete(q.previewUrl);
      });
      const url = URL.createObjectURL(sample);
      sourceUrlsRef.current.add(url);
      revokeResultUrls();
      setResults([]);
      setSelectedId(null);
      setJustCompletedMs(null);
      setQueuedSources([{ id: `${sample.name}-${Date.now()}`, file: sample, previewUrl: url }]);
    } catch {
      setErrorMsg('Could not generate sample photo.');
    } finally {
      setLoadingSample(false);
    }
  };

  const handleRemoveQueued = (id: string) => {
    setQueuedSources((prev) => {
      const target = prev.find((p) => p.id === id);
      if (target) {
        URL.revokeObjectURL(target.previewUrl);
        sourceUrlsRef.current.delete(target.previewUrl);
      }
      return prev.filter((p) => p.id !== id);
    });
    setResults((prev) => prev.filter((r) => r.id !== id));
  };

  const handleClearAll = () => {
    processRunRef.current++;
    queuedSources.forEach((q) => {
      URL.revokeObjectURL(q.previewUrl);
      sourceUrlsRef.current.delete(q.previewUrl);
    });
    revokeResultUrls();
    setQueuedSources([]);
    setResults([]);
    setSelectedId(null);
    setJustCompletedMs(null);
    setProgressState({ percent: 0, stage: 'Ready' });
    setErrorMsg(null);
    setSettingsDirty(false);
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
        const name =
          results.length > 1
            ? `${base}-${index + 1}-compressed.${ext}`
            : `${base}-compressed.${ext}`;
        zip.file(name, entry.compressedBlob);
      });
      const zipBlob = await zip.generateAsync({ type: 'blob' });
      downloadBlob(zipBlob, 'pixelvault-compressed-images.zip');
    } finally {
      setIsZipping(false);
    }
  };

  const markDirty = () => {
    if (results.length > 0) setSettingsDirty(true);
  };

  const selectedEntry = results.find((r) => r.id === selectedId) ?? results[0] ?? null;
  const totalOriginal = results.reduce((acc, r) => acc + r.originalBytes, 0);
  const totalCompressed = results.reduce((acc, r) => acc + r.compressedBytes, 0);
  const totalSavedPct = calcSavingsPercent(totalOriginal, totalCompressed);

  return (
    <ToolShell
      toolId="compressor"
      title="Smart Image Compressor"
      subtitle="Instant < 1.5s compression for JPG, PNG & WebP with exact KB/MB binary search."
      accentColor="emerald"
      onBack={onBack}
      onLoadSample={handleTrySample}
      loadingSample={loadingSample}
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Zone 1: Dropzone, Queue & Results Stage */}
        <div className="lg:col-span-7 space-y-5">
          {/* Dropzone */}
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              if (e.dataTransfer.files.length > 0) handleFilesSelected(e.dataTransfer.files);
            }}
            className="rounded-2xl border-2 border-dashed border-[#E2E8F0] dark:border-white/[0.12] bg-white dark:bg-[#111623] p-6 sm:p-7 text-center transition-colors hover:border-emerald-500/60 shadow-sm dark:shadow-none"
          >
            <div className="flex flex-col items-center gap-3">
              <div className="w-11 h-11 rounded-[12px] bg-emerald-500/[0.12] text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <Upload className="w-5 h-5" strokeWidth={1.75} />
              </div>
              <div>
                <p className="font-display font-semibold text-sm sm:text-base text-slate-900 dark:text-white">
                  Drop or select JPG, PNG, or WebP images
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Adjust target KB or quality in the control dock, then compress locally.
                </p>
              </div>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[42px] px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs sm:text-sm inline-flex items-center gap-2 transition-all active:scale-[0.98]"
              >
                <ImagePlus className="w-4 h-4" strokeWidth={1.75} />
                <span>{queuedSources.length > 0 ? 'Add More Images' : 'Select Images'}</span>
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

          {/* Queued Preview */}
          {queuedSources.length > 0 && !isProcessing && (
            <div className="rounded-2xl bg-white dark:bg-[#111623] border border-[#E2E8F0] dark:border-white/[0.08] shadow-sm dark:shadow-none p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display font-bold text-sm sm:text-base text-slate-900 dark:text-white">
                    Ready Queue ({queuedSources.length}{' '}
                    {queuedSources.length === 1 ? 'image' : 'images'})
                  </h2>
                  <p className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-0.5">
                    {mode === 'target-kb'
                      ? `Target ≤ ${targetDisplayLabel} (${parsedTargetKB} KB)`
                      : `Quality ${quality}%`}
                    {settingsDirty ? ' · Settings changed' : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#182032] inline-flex items-center gap-1.5 transition-all active:scale-[0.98]"
                >
                  <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>Clear Queue</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-60 overflow-y-auto pr-1">
                {queuedSources.map((src) => (
                  <div
                    key={src.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] p-2.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img
                        src={src.previewUrl}
                        alt={src.file.name}
                        className="w-11 h-11 rounded-lg object-cover bg-slate-200 dark:bg-[#182032] shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {src.file.name}
                        </p>
                        <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          {formatBytes(src.file.size)}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveQueued(src.id)}
                      aria-label={`Remove ${src.file.name}`}
                      className="min-h-[36px] min-w-[36px] rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 flex items-center justify-center transition-colors shrink-0"
                    >
                      <Trash2 className="w-4 h-4" strokeWidth={1.75} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Real-Time Progress Bar */}
          {isProcessing && (
            <ProcessingProgressBar
              percent={progressState.percent}
              stage={progressState.stage}
              detail={progressState.detail}
              accentColor="emerald"
            />
          )}

          {/* Results & Split Comparison */}
          {!isProcessing && results.length > 0 && (
            <div className="space-y-5">
              <div className="rounded-2xl bg-white dark:bg-[#111623] border border-[#E2E8F0] dark:border-white/[0.08] shadow-sm dark:shadow-none p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-2">
                  {justCompletedMs !== null && (
                    <CompletionBadge
                      title="Optimization Complete"
                      subtitle={`Processed in ${(justCompletedMs / 1000).toFixed(2)}s · ${results.length} ${
                        results.length === 1 ? 'file' : 'files'
                      }`}
                    />
                  )}
                  <div className="font-mono text-sm sm:text-base font-bold text-slate-900 dark:text-white tabular-nums">
                    {formatBytes(totalOriginal)} → {formatBytes(totalCompressed)}{' '}
                    <span className="text-emerald-600 dark:text-emerald-400">
                      ({totalSavedPct >= 0 ? `-${totalSavedPct}%` : `+${Math.abs(totalSavedPct)}%`})
                    </span>
                  </div>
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
                      <span>{isZipping ? 'Creating ZIP…' : `Download All (${results.length} .zip)`}</span>
                    </button>
                  )}
                </div>
              </div>

              {selectedEntry && (
                <div className="rounded-2xl bg-white dark:bg-[#111623] border border-[#E2E8F0] dark:border-white/[0.08] shadow-sm dark:shadow-none p-4 sm:p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display font-bold text-sm sm:text-base text-slate-900 dark:text-white truncate">
                      Compare: {selectedEntry.file.name}
                    </h2>
                    <span className="font-mono text-xs font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums whitespace-nowrap">
                      {formatBytes(selectedEntry.originalBytes)} →{' '}
                      {formatBytes(selectedEntry.compressedBytes)}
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

              {results.length > 1 && (
                <div className="rounded-2xl bg-white dark:bg-[#111623] border border-[#E2E8F0] dark:border-white/[0.08] shadow-sm dark:shadow-none divide-y divide-[#E2E8F0] dark:divide-white/[0.08] overflow-hidden">
                  {results.map((entry) => {
                    const pct = calcSavingsPercent(entry.originalBytes, entry.compressedBytes);
                    const active = selectedEntry?.id === entry.id;
                    return (
                      <div
                        key={entry.id}
                        className={`p-3.5 sm:px-5 flex items-center justify-between gap-3 transition-colors ${
                          active ? 'bg-emerald-500/[0.06]' : ''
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
                            className="w-11 h-11 rounded-xl object-cover bg-slate-100 dark:bg-[#182032] shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                              {entry.file.name}
                            </p>
                            <p className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                              {formatBytes(entry.originalBytes)} → {formatBytes(entry.compressedBytes)}{' '}
                              ({pct >= 0 ? `-${pct}%` : `+${Math.abs(pct)}%`}) · {entry.width}×
                              {entry.height}
                            </p>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDownloadSingle(entry)}
                          aria-label={`Download ${entry.file.name}`}
                          className="min-h-[42px] min-w-[42px] rounded-xl bg-slate-100 dark:bg-[#182032] hover:bg-emerald-500 hover:text-slate-950 text-slate-700 dark:text-slate-200 flex items-center justify-center transition-all active:scale-[0.98]"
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
        <div className="lg:col-span-5 lg:sticky lg:top-20 rounded-2xl bg-white dark:bg-[#111623] border border-[#E2E8F0] dark:border-white/[0.08] shadow-sm dark:shadow-none p-4 sm:p-5 space-y-5">
          {/* Mode Segmented Toggle */}
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Compression Mode
            </span>
            <div className="grid grid-cols-2 p-1 rounded-xl bg-[#F8FAFC] dark:bg-[#090D16] border border-[#E2E8F0] dark:border-white/[0.08]">
              {(['target-kb', 'quality'] as CompressionMode[]).map((m) => {
                const active = mode === m;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      setMode(m);
                      markDirty();
                    }}
                    className={`relative min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors active:scale-[0.98] whitespace-nowrap ${
                      active
                        ? 'text-slate-950'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="compressor-mode-pill"
                        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                        className="absolute inset-0 rounded-lg bg-emerald-500 shadow-xs"
                      />
                    )}
                    <span className="relative z-10">
                      {m === 'target-kb' ? 'Exact Target (KB/MB)' : 'Quality Slider'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {mode === 'target-kb' ? (
            <div className="space-y-3">
              <label
                htmlFor="target-kb-input"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Max File Size
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="target-kb-input"
                  type="number"
                  inputMode="decimal"
                  step={targetUnit === 'MB' ? '0.1' : '1'}
                  min={targetUnit === 'MB' ? 0.05 : 5}
                  max={targetUnit === 'MB' ? 25 : 25600}
                  value={targetInputText}
                  onChange={(e) => {
                    setTargetInputText(e.target.value);
                    markDirty();
                  }}
                  placeholder={targetUnit === 'MB' ? '1.2' : '500'}
                  className="flex-1 min-h-[42px] rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] px-3 py-1.5 font-mono text-sm font-semibold text-slate-900 dark:text-white tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                <div className="inline-flex p-0.5 rounded-xl bg-[#F8FAFC] dark:bg-[#090D16] border border-[#E2E8F0] dark:border-white/[0.08]">
                  {(['KB', 'MB'] as TargetUnit[]).map((u) => (
                    <button
                      key={u}
                      type="button"
                      onClick={() => {
                        if (u === targetUnit) return;
                        const num = parseFloat(targetInputText);
                        if (Number.isFinite(num) && num > 0) {
                          if (u === 'MB') {
                            setTargetInputText(String(Number((num / 1024).toFixed(2))));
                          } else {
                            setTargetInputText(String(Math.round(num * 1024)));
                          }
                        } else {
                          setTargetInputText(u === 'MB' ? '1.2' : '500');
                        }
                        setTargetUnit(u);
                        markDirty();
                      }}
                      className={`min-h-[36px] px-3 rounded-lg font-mono text-xs font-semibold transition-colors ${
                        targetUnit === u
                          ? 'bg-emerald-500 text-slate-950'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {u}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { label: '20 KB', val: '20', unit: 'KB' as TargetUnit },
                  { label: '50 KB', val: '50', unit: 'KB' as TargetUnit },
                  { label: '150 KB', val: '150', unit: 'KB' as TargetUnit },
                  { label: '500 KB', val: '500', unit: 'KB' as TargetUnit },
                  { label: '1.2 MB', val: '1.2', unit: 'MB' as TargetUnit },
                ].map((preset) => {
                  const active =
                    targetUnit === preset.unit && targetInputText.trim() === preset.val;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        setTargetUnit(preset.unit);
                        setTargetInputText(preset.val);
                        markDirty();
                      }}
                      className={`min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-mono font-medium border transition-all active:scale-[0.98] ${
                        active
                          ? 'border-emerald-500 bg-emerald-500/[0.12] text-emerald-700 dark:text-emerald-300'
                          : 'border-[#E2E8F0] dark:border-white/[0.08] text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-[#182032]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                Binary search runs at high resolution (up to 2560px) first for tight precision near{' '}
                <span className="font-mono">{targetDisplayLabel}</span>.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="quality-slider"
                  className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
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
                onChange={(e) => {
                  setQuality(Number(e.target.value));
                  markDirty();
                }}
                className="pv-slider w-full bg-slate-200 dark:bg-[#182032]"
              />
              <div className="flex justify-between text-[11px] font-mono tabular-nums text-slate-500">
                <span>10%</span>
                <span>75%</span>
                <span>100%</span>
              </div>
            </div>
          )}

          {/* Output Format & Resolution Lock */}
          <div className="pt-4 border-t border-[#E2E8F0] dark:border-white/[0.08] space-y-3">
            <div className="space-y-1.5">
              <label
                htmlFor="comp-format"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Output Format
              </label>
              <select
                id="comp-format"
                value={outputFormat}
                onChange={(e) => {
                  setOutputFormat(e.target.value as OutputFormat);
                  markDirty();
                }}
                className="w-full min-h-[42px] rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] px-3 py-1.5 text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                <option value="auto">Auto (Smart)</option>
                <option value="image/jpeg">JPG</option>
                <option value="image/webp">WebP (Smallest)</option>
                <option value="image/png">PNG (Lossless)</option>
              </select>
            </div>

            <label className="inline-flex items-center gap-2.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none min-h-[38px]">
              <input
                type="checkbox"
                checked={lockOriginalRes}
                onChange={(e) => {
                  setLockOriginalRes(e.target.checked);
                  markDirty();
                }}
                className="w-4 h-4 rounded accent-emerald-500"
              />
              <span>Lock Original Resolution</span>
            </label>
          </div>

          <button
            type="button"
            onClick={handleStartCompression}
            disabled={queuedSources.length === 0 || isProcessing}
            className="min-h-[48px] w-full px-6 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-45 shadow-sm"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>
              {isProcessing
                ? 'Compressing…'
                : queuedSources.length === 0
                ? 'Select Images to Start'
                : results.length > 0
                ? `Re-Compress ${queuedSources.length === 1 ? 'Image' : `${queuedSources.length} Images`}`
                : `Compress ${queuedSources.length === 1 ? 'Image' : `${queuedSources.length} Images`}`}
            </span>
          </button>
        </div>
      </div>
    </ToolShell>
  );
};

export default SmartCompressorTool;
