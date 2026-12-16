import React, { useEffect, useRef, useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import { Download, FileArchive, FileText, Trash2, Upload } from 'lucide-react';
import { CompletionBadge } from '../components/CompletionBadge';
import { ProcessingProgressBar } from '../components/ProcessingProgressBar';
import { ToolShell } from '../components/ToolShell';
import {
  calcSavingsPercent,
  canvasToBlob,
  compressCanvasToTargetKB,
  downloadBlob,
  formatBytes,
  stripExtension,
  yieldFrame,
} from '../utils/fileUtils';
import { loadPdfJs } from '../utils/pdfLoader';
import { createRichSamplePdfFile } from '../utils/sampleGenerator';

type CompressionMode = 'preset' | 'target';
type PresetLevel = 'low' | 'medium' | 'high';
type TargetUnit = 'KB' | 'MB';

interface PdfCompressorToolProps {
  onBack: () => void;
}

const PRESET_CONFIG: Record<
  PresetLevel,
  { label: string; tag: string; desc: string; scale: number; quality: number }
> = {
  low: {
    label: 'Low',
    tag: 'High Clarity',
    desc: '1.5× scale · 82% quality',
    scale: 1.5,
    quality: 0.82,
  },
  medium: {
    label: 'Medium',
    tag: 'Balanced',
    desc: '1.15× scale · 62% quality',
    scale: 1.15,
    quality: 0.62,
  },
  high: {
    label: 'High',
    tag: 'Max Shrink',
    desc: '0.9× scale · 42% quality',
    scale: 0.9,
    quality: 0.42,
  },
};

const PdfCompressorTool: React.FC<PdfCompressorToolProps> = ({ onBack }) => {
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState<number>(0);

  const [mode, setMode] = useState<CompressionMode>('preset');
  const [preset, setPreset] = useState<PresetLevel>('medium');
  const [targetValue, setTargetValue] = useState<number>(500);
  const [targetInputText, setTargetInputText] = useState<string>('500');
  const [targetUnit, setTargetUnit] = useState<TargetUnit>('KB');

  const [isWorking, setIsWorking] = useState(false);
  const [progressState, setProgressState] = useState<{
    percent: number;
    stage: string;
    detail?: string;
  }>({ percent: 0, stage: 'Idle' });

  const [resultInfo, setResultInfo] = useState<{
    blob: Blob;
    originalBytes: number;
    compressedBytes: number;
    pages: number;
    durationMs: number;
  } | null>(null);

  const [loadingSample, setLoadingSample] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const runIdRef = useRef(0);

  useEffect(() => {
    return () => {
      runIdRef.current++;
    };
  }, []);

  const inspectAndSetFile = async (file: File) => {
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setErrorMsg('Please select a valid PDF file.');
      return;
    }
    setErrorMsg(null);
    setResultInfo(null);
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
      setErrorMsg('Could not open this PDF. Encrypted or corrupted PDFs are not supported.');
    }
  };

  const handleTrySample = async () => {
    setLoadingSample(true);
    setErrorMsg(null);
    try {
      const sample = await createRichSamplePdfFile();
      await inspectAndSetFile(sample);
    } catch {
      setErrorMsg('Could not generate sample PDF.');
    } finally {
      setLoadingSample(false);
    }
  };

  const handleCompress = async () => {
    if (!sourceFile) return;
    const currentRun = ++runIdRef.current;
    const startTime = performance.now();

    setIsWorking(true);
    setErrorMsg(null);
    setResultInfo(null);
    setProgressState({ percent: 0, stage: 'Loading PDF engine…', detail: sourceFile.name });
    await yieldFrame(16);

    let loadingTask: ReturnType<Awaited<ReturnType<typeof loadPdfJs>>['getDocument']> | null = null;
    let pdfjsDoc: Awaited<ReturnType<Awaited<ReturnType<typeof loadPdfJs>>['getDocument']>['promise']> | null = null;

    try {
      const pdfjs = await loadPdfJs();
      if (runIdRef.current !== currentRun) return;

      const srcBuffer = await sourceFile.arrayBuffer();
      loadingTask = pdfjs.getDocument({ data: new Uint8Array(srcBuffer) });
      pdfjsDoc = await loadingTask.promise;
      const totalPages = pdfjsDoc.numPages;

      const targetBytes =
        mode === 'target'
          ? Math.max(25 * 1024, Math.round(targetValue * (targetUnit === 'MB' ? 1024 * 1024 : 1024)))
          : null;

      // Reserve ~8% for PDF container structure overhead
      const perPageTargetKB = targetBytes
        ? Math.max(8, Math.floor(((targetBytes * 0.9) / totalPages) / 1024))
        : null;

      const outDoc = await PDFDocument.create();
      const cfg = PRESET_CONFIG[preset];

      for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
        if (runIdRef.current !== currentRun) return;

        const basePct = Math.round(((pageNum - 1) / totalPages) * 88);
        setProgressState({
          percent: Math.max(4, basePct),
          stage: `Rendering page ${pageNum} of ${totalPages}…`,
          detail: sourceFile.name,
        });
        await yieldFrame(14);

        const page = await pdfjsDoc.getPage(pageNum);
        const baseViewport = page.getViewport({ scale: 1 });

        // Clamp render scale on huge pages so budget phones never blow canvas limits
        const maxBaseDim = Math.max(baseViewport.width, baseViewport.height);
        const desiredScale = perPageTargetKB ? 1.25 : cfg.scale;
        const safeScale = maxBaseDim * desiredScale > 2200 ? 2200 / maxBaseDim : desiredScale;
        const viewport = page.getViewport({ scale: Math.max(0.5, safeScale) });

        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(viewport.width));
        canvas.height = Math.max(1, Math.round(viewport.height));
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas 2D context unavailable.');

        // Paint crisp white paper base before rendering PDF graphics
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        await page.render({ canvas, viewport }).promise;
        page.cleanup();

        setProgressState({
          percent: Math.min(92, Math.round(((pageNum - 0.35) / totalPages) * 88)),
          stage: `Compressing page ${pageNum} of ${totalPages}…`,
          detail: perPageTargetKB ? `Budget ~${perPageTargetKB} KB/page` : `${cfg.label} preset`,
        });
        await yieldFrame(12);

        let pageJpgBlob: Blob;
        if (perPageTargetKB !== null) {
          const res = await compressCanvasToTargetKB(canvas, 'image/jpeg', perPageTargetKB);
          pageJpgBlob = res.blob;
        } else {
          pageJpgBlob = await canvasToBlob(canvas, 'image/jpeg', cfg.quality);
        }

        // Immediately release canvas buffer RAM
        canvas.width = 0;
        canvas.height = 0;

        const jpgBytes = new Uint8Array(await pageJpgBlob.arrayBuffer());
        const embeddedImg = await outDoc.embedJpg(jpgBytes);
        const outPage = outDoc.addPage([baseViewport.width, baseViewport.height]);
        outPage.drawImage(embeddedImg, {
          x: 0,
          y: 0,
          width: baseViewport.width,
          height: baseViewport.height,
        });
      }

      if (runIdRef.current !== currentRun) return;

      setProgressState({ percent: 95, stage: 'Packaging compressed PDF…' });
      await yieldFrame(16);

      const outBytes = await outDoc.save({ useObjectStreams: true });
      const copy = new Uint8Array(outBytes.byteLength);
      copy.set(outBytes);
      const outBlob = new Blob([copy], { type: 'application/pdf' });

      setProgressState({ percent: 100, stage: 'Complete!' });
      await yieldFrame(16);

      setResultInfo({
        blob: outBlob,
        originalBytes: sourceFile.size,
        compressedBytes: outBlob.size,
        pages: totalPages,
        durationMs: Math.round(performance.now() - startTime),
      });
    } catch (err) {
      if (runIdRef.current === currentRun) {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to compress PDF.');
      }
    } finally {
      if (pdfjsDoc) {
        try {
          await pdfjsDoc.cleanup();
        } catch {
          // ignore cleanup errors
        }
      }
      if (loadingTask) {
        try {
          await loadingTask.destroy();
        } catch {
          // ignore cleanup errors
        }
      }
      if (runIdRef.current === currentRun) {
        setIsWorking(false);
      }
    }
  };

  const handleDownload = () => {
    if (!resultInfo || !sourceFile) return;
    downloadBlob(resultInfo.blob, `${stripExtension(sourceFile.name)}-compressed.pdf`);
  };

  const handleClear = () => {
    runIdRef.current++;
    setSourceFile(null);
    setPageCount(0);
    setResultInfo(null);
    setErrorMsg(null);
    setProgressState({ percent: 0, stage: 'Idle' });
  };

  const savedPct = resultInfo
    ? calcSavingsPercent(resultInfo.originalBytes, resultInfo.compressedBytes)
    : 0;

  return (
    <ToolShell
      toolId="pdf-compressor"
      title="PDF Compressor"
      subtitle="Shrink oversized PDFs with Low, Medium, High presets or an exact KB/MB target locally."
      accentColor="rose"
      onBack={onBack}
      onLoadSample={handleTrySample}
      loadingSample={loadingSample}
    >
      {/* Compression Settings */}
      <div className="rounded-2xl bg-white dark:bg-[#131A2A] border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-[#0B0F19] border border-slate-200 dark:border-slate-800 self-start">
            <button
              type="button"
              onClick={() => setMode('preset')}
              className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-all active:scale-95 whitespace-nowrap ${
                mode === 'preset'
                  ? 'bg-rose-500 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Compression Presets
            </button>
            <button
              type="button"
              onClick={() => setMode('target')}
              className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-all active:scale-95 whitespace-nowrap ${
                mode === 'target'
                  ? 'bg-rose-500 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Target Size (KB / MB)
            </button>
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Sequential per-page encoding · Zero uploads
          </span>
        </div>

        {mode === 'preset' ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {(['low', 'medium', 'high'] as PresetLevel[]).map((level) => {
              const cfg = PRESET_CONFIG[level];
              const active = preset === level;
              return (
                <button
                  key={level}
                  type="button"
                  onClick={() => setPreset(level)}
                  className={`text-left rounded-xl p-3.5 border transition-all active:scale-95 ${
                    active
                      ? 'border-rose-500 bg-rose-500/10'
                      : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display font-bold text-sm text-slate-900 dark:text-white">
                      {cfg.label}
                    </span>
                    <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                      {cfg.tag}
                    </span>
                  </div>
                  <p className="font-mono text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {cfg.desc}
                  </p>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <label
                htmlFor="pdf-target-size"
                className="text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Max PDF Size:
              </label>
              <input
                id="pdf-target-size"
                type="text"
                inputMode="decimal"
                value={targetInputText}
                onChange={(e) => {
                  const raw = e.target.value;
                  setTargetInputText(raw);
                  const parsed = parseFloat(raw);
                  if (!Number.isNaN(parsed) && parsed > 0) {
                    setTargetValue(parsed);
                  }
                }}
                onBlur={() => {
                  const parsed = parseFloat(targetInputText);
                  const safe =
                    !Number.isNaN(parsed) && parsed > 0
                      ? parsed
                      : targetUnit === 'MB'
                      ? 1
                      : 500;
                  setTargetValue(safe);
                  setTargetInputText(String(safe));
                }}
                className="w-24 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F19] px-3 py-1.5 font-mono text-sm font-semibold text-slate-900 dark:text-white tabular-nums focus:outline-none focus:ring-2 focus:ring-rose-500"
              />
              <div className="inline-flex p-0.5 rounded-xl bg-slate-100 dark:bg-[#0B0F19] border border-slate-200 dark:border-slate-800">
                {(['KB', 'MB'] as TargetUnit[]).map((u) => (
                  <button
                    key={u}
                    type="button"
                    onClick={() => {
                      setTargetUnit(u);
                      const nextVal = u === 'MB' ? 1 : 500;
                      setTargetValue(nextVal);
                      setTargetInputText(String(nextVal));
                    }}
                    className={`min-h-[36px] px-3 rounded-lg font-mono text-xs font-semibold transition-colors ${
                      targetUnit === u
                        ? 'bg-rose-500 text-white'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {u}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { label: '200 KB', val: 200, unit: 'KB' as TargetUnit },
                  { label: '500 KB', val: 500, unit: 'KB' as TargetUnit },
                  { label: '1 MB', val: 1, unit: 'MB' as TargetUnit },
                  { label: '2 MB', val: 2, unit: 'MB' as TargetUnit },
                ].map((p) => {
                  const active = targetUnit === p.unit && targetValue === p.val;
                  return (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => {
                        setTargetUnit(p.unit);
                        setTargetValue(p.val);
                        setTargetInputText(String(p.val));
                      }}
                      className={`min-h-[38px] px-2.5 py-1 rounded-lg text-xs font-mono font-medium border transition-all active:scale-95 ${
                        active
                          ? 'border-rose-500 bg-rose-500/15 text-rose-700 dark:text-rose-300'
                          : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Upload / Selected PDF */}
      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) inspectAndSetFile(f);
          e.target.value = '';
        }}
      />

      {!sourceFile ? (
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const f = e.dataTransfer.files?.[0];
            if (f) inspectAndSetFile(f);
          }}
          className="rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-white/60 dark:bg-[#131A2A]/60 p-8 text-center transition-colors hover:border-rose-500/60"
        >
          <div className="flex flex-col items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center">
              <FileArchive className="w-6 h-6" />
            </div>
            <div>
              <p className="font-display font-semibold text-sm sm:text-base text-slate-900 dark:text-white">
                Select a PDF file to compress locally
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Re-encodes oversized scanned PDFs page-by-page inside your browser.
              </p>
            </div>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-semibold text-sm inline-flex items-center gap-2 transition-all active:scale-95"
            >
              <Upload className="w-4 h-4" />
              <span>Select PDF</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl bg-white dark:bg-[#131A2A] border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-rose-500/15 text-rose-500 flex items-center justify-center shrink-0">
                <FileText className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  {sourceFile.name}
                </p>
                <p className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {pageCount} {pageCount === 1 ? 'page' : 'pages'} · {formatBytes(sourceFile.size)}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isWorking}
                className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all active:scale-95 disabled:opacity-50"
              >
                Change PDF
              </button>
              <button
                type="button"
                onClick={handleClear}
                disabled={isWorking}
                aria-label="Clear selected PDF"
                className="min-h-[42px] min-w-[42px] rounded-xl text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 flex items-center justify-center transition-all active:scale-95 disabled:opacity-50"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCompress}
            disabled={isWorking}
            className="min-h-[48px] w-full px-5 py-2.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition-all active:scale-95 disabled:opacity-60"
          >
            <FileArchive className="w-4 h-4" />
            <span>
              {isWorking
                ? 'Compressing PDF…'
                : mode === 'target'
                ? `Compress PDF under ${targetValue} ${targetUnit}`
                : `Compress PDF (${PRESET_CONFIG[preset].label} Preset)`}
            </span>
          </button>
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
        <div className="rounded-2xl bg-white dark:bg-[#131A2A] border border-slate-200 dark:border-slate-800 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-2">
            <CompletionBadge
              title="PDF Compressed Successfully"
              subtitle={`Processed ${resultInfo.pages} ${
                resultInfo.pages === 1 ? 'page' : 'pages'
              } in ${(resultInfo.durationMs / 1000).toFixed(2)}s`}
            />
            <div className="font-mono text-sm sm:text-base font-bold text-slate-900 dark:text-white tabular-nums">
              {formatBytes(resultInfo.originalBytes)} → {formatBytes(resultInfo.compressedBytes)}{' '}
              <span
                className={
                  savedPct >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-amber-600 dark:text-amber-400'
                }
              >
                ({savedPct >= 0 ? `-${savedPct}%` : `+${Math.abs(savedPct)}%`})
              </span>
            </div>
            {savedPct < 0 && (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Tip: This PDF is already very small or vector-only; try the High preset or Target Size for smaller output.
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={handleDownload}
            className="min-h-[48px] px-6 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm inline-flex items-center justify-center gap-2 transition-all active:scale-95 shrink-0"
          >
            <Download className="w-4 h-4" />
            <span>Download PDF</span>
          </button>
        </div>
      )}
    </ToolShell>
  );
};

export default PdfCompressorTool;
