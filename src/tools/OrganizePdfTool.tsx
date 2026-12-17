import React, { useEffect, useRef, useState } from 'react';
import { PDFDocument, degrees } from 'pdf-lib';
import {
  ArrowLeft,
  ArrowRight,
  Download,
  FileText,
  GripVertical,
  Layers,
  Play,
  RotateCcw,
  RotateCw,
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
import { createRichSamplePdfFile } from '../utils/sampleGenerator';

interface OrganizedPageItem {
  uid: string;
  originalIndex: number;
  thumbUrl: string;
  addedRotation: 0 | 90 | 180 | 270;
  aspectRatio: number;
}

interface OrganizePdfToolProps {
  onBack: () => void;
}

const OrganizePdfTool: React.FC<OrganizePdfToolProps> = ({ onBack }) => {
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [pages, setPages] = useState<OrganizedPageItem[]>([]);
  const [initialPages, setInitialPages] = useState<OrganizedPageItem[]>([]);

  const [isLoadingThumbs, setIsLoadingThumbs] = useState(false);
  const [isWorking, setIsWorking] = useState(false);
  const [progressState, setProgressState] = useState<{
    percent: number;
    stage: string;
    detail?: string;
  }>({ percent: 0, stage: 'Idle' });

  const [resultInfo, setResultInfo] = useState<{
    blob: Blob;
    pageCount: number;
    sizeBytes: number;
    durationMs: number;
  } | null>(null);

  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [loadingSample, setLoadingSample] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const activeUrlsRef = useRef<string[]>([]);
  const runIdRef = useRef(0);

  const revokeAllThumbs = () => {
    for (const u of activeUrlsRef.current) {
      URL.revokeObjectURL(u);
    }
    activeUrlsRef.current = [];
  };

  useEffect(() => {
    return () => {
      runIdRef.current++;
      revokeAllThumbs();
    };
  }, []);

  const loadPdfThumbnails = async (file: File) => {
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setErrorMsg('Please select a valid PDF file.');
      return;
    }

    const currentRun = ++runIdRef.current;
    setErrorMsg(null);
    setResultInfo(null);
    setIsLoadingThumbs(true);
    setProgressState({ percent: 5, stage: 'Opening PDF…', detail: file.name });

    revokeAllThumbs();
    setPages([]);
    setInitialPages([]);
    setSourceFile(file);

    let loadingTask: ReturnType<Awaited<ReturnType<typeof loadPdfJs>>['getDocument']> | null = null;
    let pdfDoc: Awaited<ReturnType<Awaited<ReturnType<typeof loadPdfJs>>['getDocument']>['promise']> | null = null;

    try {
      const pdfjs = await loadPdfJs();
      if (runIdRef.current !== currentRun) return;

      const buffer = await file.arrayBuffer();
      loadingTask = pdfjs.getDocument({ data: new Uint8Array(buffer) });
      pdfDoc = await loadingTask.promise;
      const total = pdfDoc.numPages;

      const loaded: OrganizedPageItem[] = [];
      for (let pageNum = 1; pageNum <= total; pageNum++) {
        if (runIdRef.current !== currentRun) return;

        setProgressState({
          percent: Math.min(96, Math.round((pageNum / total) * 95)),
          stage: `Rendering preview ${pageNum} of ${total}…`,
          detail: file.name,
        });
        await yieldFrame(12);

        const page = await pdfDoc.getPage(pageNum);
        const baseViewport = page.getViewport({ scale: 1 });
        const thumbScale = Math.min(0.65, 280 / Math.max(1, baseViewport.width));
        const viewport = page.getViewport({ scale: Math.max(0.22, thumbScale) });

        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(viewport.width));
        canvas.height = Math.max(1, Math.round(viewport.height));
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas 2D context unavailable.');

        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        await page.render({ canvas, viewport }).promise;
        page.cleanup();

        const blob = await canvasToBlob(canvas, 'image/jpeg', 0.8);
        const aspect = canvas.width / Math.max(1, canvas.height);
        canvas.width = 0;
        canvas.height = 0;

        const url = URL.createObjectURL(blob);
        activeUrlsRef.current.push(url);

        loaded.push({
          uid: `page-${pageNum}-${Date.now()}`,
          originalIndex: pageNum - 1,
          thumbUrl: url,
          addedRotation: 0,
          aspectRatio: aspect,
        });

        setPages([...loaded]);
      }

      if (runIdRef.current !== currentRun) return;
      setInitialPages(loaded.map((p) => ({ ...p })));
      setProgressState({ percent: 100, stage: 'Previews ready!' });
    } catch (err) {
      if (runIdRef.current === currentRun) {
        setSourceFile(null);
        setPages([]);
        setInitialPages([]);
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Could not read PDF pages. Encrypted or damaged PDFs are not supported.'
        );
      }
    } finally {
      if (pdfDoc) {
        try {
          await pdfDoc.cleanup();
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
        setIsLoadingThumbs(false);
      }
    }
  };

  const handleTrySample = async () => {
    setLoadingSample(true);
    setErrorMsg(null);
    try {
      const sample = await createRichSamplePdfFile('pixelvault_organize_sample.pdf');
      await loadPdfThumbnails(sample);
    } catch {
      setErrorMsg('Failed to generate sample PDF.');
    } finally {
      setLoadingSample(false);
    }
  };

  const movePage = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= pages.length) return;
    setResultInfo(null);
    setPages((prev) => {
      const next = [...prev];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const reorderDrop = (from: number, to: number) => {
    if (from === to || from < 0 || to < 0 || from >= pages.length || to >= pages.length) return;
    setResultInfo(null);
    setPages((prev) => {
      const next = [...prev];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item);
      return next;
    });
  };

  const rotatePage = (uid: string) => {
    setResultInfo(null);
    setPages((prev) =>
      prev.map((p) =>
        p.uid === uid
          ? { ...p, addedRotation: ((p.addedRotation + 90) % 360) as 0 | 90 | 180 | 270 }
          : p
      )
    );
  };

  const deletePage = (uid: string) => {
    if (pages.length <= 1) return;
    setResultInfo(null);
    setPages((prev) => prev.filter((p) => p.uid !== uid));
  };

  const handleResetPages = () => {
    setResultInfo(null);
    setPages(initialPages.map((p) => ({ ...p })));
  };

  const handleClearAll = () => {
    runIdRef.current++;
    revokeAllThumbs();
    setSourceFile(null);
    setPages([]);
    setInitialPages([]);
    setResultInfo(null);
    setErrorMsg(null);
    setProgressState({ percent: 0, stage: 'Idle' });
  };

  const handleSaveOrganizedPdf = async () => {
    if (!sourceFile || pages.length === 0) return;
    const currentRun = ++runIdRef.current;
    const startTime = performance.now();

    setIsWorking(true);
    setErrorMsg(null);
    setResultInfo(null);
    setProgressState({
      percent: 8,
      stage: 'Reading original PDF pages…',
      detail: `${pages.length} ${pages.length === 1 ? 'page' : 'pages'} queued`,
    });
    await yieldFrame(16);

    try {
      const srcBytes = await sourceFile.arrayBuffer();
      const srcDoc = await PDFDocument.load(srcBytes, { ignoreEncryption: false });
      const outDoc = await PDFDocument.create();

      for (let i = 0; i < pages.length; i++) {
        if (runIdRef.current !== currentRun) return;
        const item = pages[i];

        setProgressState({
          percent: Math.max(12, Math.round(((i + 1) / pages.length) * 84)),
          stage: `Copying page ${i + 1} of ${pages.length}…`,
          detail: item.addedRotation ? `Applying +${item.addedRotation}° rotation` : 'Lossless vector copy',
        });
        await yieldFrame(12);

        const [copiedPage] = await outDoc.copyPages(srcDoc, [item.originalIndex]);
        if (item.addedRotation !== 0) {
          const existingAngle = copiedPage.getRotation().angle;
          copiedPage.setRotation(degrees((existingAngle + item.addedRotation) % 360));
        }
        outDoc.addPage(copiedPage);
      }

      if (runIdRef.current !== currentRun) return;
      setProgressState({ percent: 94, stage: 'Saving organized PDF…' });
      await yieldFrame(16);

      const savedBytes = await outDoc.save({ useObjectStreams: true });
      const copy = new Uint8Array(savedBytes.byteLength);
      copy.set(savedBytes);
      const outBlob = new Blob([copy], { type: 'application/pdf' });

      setProgressState({ percent: 100, stage: 'Complete!' });
      await yieldFrame(16);

      setResultInfo({
        blob: outBlob,
        pageCount: pages.length,
        sizeBytes: outBlob.size,
        durationMs: Math.round(performance.now() - startTime),
      });
    } catch (err) {
      if (runIdRef.current === currentRun) {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to save organized PDF.');
      }
    } finally {
      if (runIdRef.current === currentRun) {
        setIsWorking(false);
      }
    }
  };

  const handleDownload = () => {
    if (!resultInfo || !sourceFile) return;
    downloadBlob(resultInfo.blob, `${stripExtension(sourceFile.name)}-organized.pdf`);
  };

  const hasChanges =
    pages.length !== initialPages.length ||
    pages.some(
      (p, idx) =>
        p.originalIndex !== initialPages[idx]?.originalIndex || p.addedRotation !== 0
    );

  return (
    <ToolShell
      toolId="organize-pdf"
      title="PDF Page Organizer"
      subtitle="Reorder pages, rotate individual pages 90°, and delete unwanted pages visually without losing PDF quality."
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
          if (f) loadPdfThumbnails(f);
          e.target.value = '';
        }}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Zone 1: Stage (Dropzone + Visual Page Grid + Progress + Result) */}
        <div className="lg:col-span-8 space-y-5">
          {!sourceFile ? (
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const f = e.dataTransfer.files?.[0];
                if (f) loadPdfThumbnails(f);
              }}
              className="rounded-2xl border-2 border-dashed border-[#E2E8F0] dark:border-white/[0.12] bg-white dark:bg-[#111623] p-8 sm:p-12 text-center transition-colors hover:border-rose-500/60 shadow-sm dark:shadow-none"
            >
              <div className="flex flex-col items-center gap-4 max-w-md mx-auto">
                <div className="w-12 h-12 rounded-[12px] bg-rose-500/[0.12] text-rose-600 dark:text-rose-400 flex items-center justify-center">
                  <Layers className="w-6 h-6" strokeWidth={1.75} />
                </div>
                <div>
                  <p className="font-display font-semibold text-base text-slate-900 dark:text-white tracking-[-0.02em]">
                    Drop a PDF here to preview &amp; organize pages
                  </p>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                    Renders crisp thumbnails locally. Reorder, rotate 90°, or delete pages cleanly.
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
            <>
              {(isLoadingThumbs || isWorking) && (
                <ProcessingProgressBar
                  percent={progressState.percent}
                  stage={progressState.stage}
                  detail={progressState.detail}
                  accentColor="rose"
                />
              )}

              {pages.length > 0 && (
                <div className="rounded-2xl bg-white dark:bg-[#111623] border border-[#E2E8F0] dark:border-white/[0.08] shadow-sm dark:shadow-none p-4 sm:p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      Drag cards or use arrows to reorder · Rotate or delete per page
                    </p>
                    <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      Lossless vector export
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
                    {pages.map((item, idx) => (
                      <div
                        key={item.uid}
                        draggable={!isWorking && !isLoadingThumbs}
                        onDragStart={() => setDragIndex(idx)}
                        onDragOver={(e) => {
                          e.preventDefault();
                          if (dragOverIndex !== idx) setDragOverIndex(idx);
                        }}
                        onDragLeave={() => {
                          if (dragOverIndex === idx) setDragOverIndex(null);
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          if (dragIndex !== null) {
                            reorderDrop(dragIndex, idx);
                          }
                          setDragIndex(null);
                          setDragOverIndex(null);
                        }}
                        onDragEnd={() => {
                          setDragIndex(null);
                          setDragOverIndex(null);
                        }}
                        className={`rounded-xl border p-2.5 flex flex-col gap-2.5 transition-all select-none ${
                          dragOverIndex === idx && dragIndex !== idx
                            ? 'border-rose-500 bg-rose-500/[0.08] ring-2 ring-rose-500/25'
                            : dragIndex === idx
                            ? 'opacity-50 border-[#E2E8F0] dark:border-white/[0.12] bg-[#F8FAFC] dark:bg-[#090D16]'
                            : 'border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1 text-[11px] font-mono tabular-nums">
                          <div className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-300 font-semibold">
                            <GripVertical className="w-3.5 h-3.5 text-slate-400 cursor-grab" strokeWidth={1.75} />
                            <span>#{idx + 1}</span>
                            {item.originalIndex !== idx && (
                              <span className="text-slate-400 font-normal">(was {item.originalIndex + 1})</span>
                            )}
                          </div>
                          {item.addedRotation !== 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-rose-500/[0.12] text-rose-600 dark:text-rose-400 font-semibold">
                              +{item.addedRotation}°
                            </span>
                          )}
                        </div>

                        <div className="h-44 sm:h-48 rounded-lg bg-slate-200/60 dark:bg-[#111623] border border-[#E2E8F0] dark:border-white/[0.08] flex items-center justify-center overflow-hidden p-2">
                          <img
                            src={item.thumbUrl}
                            alt={`PDF page ${item.originalIndex + 1}`}
                            style={{ transform: `rotate(${item.addedRotation}deg)` }}
                            className="max-h-full max-w-full object-contain rounded shadow-sm transition-transform duration-200 pointer-events-none"
                          />
                        </div>

                        <div className="grid grid-cols-4 gap-1">
                          <button
                            type="button"
                            onClick={() => movePage(idx, -1)}
                            disabled={idx === 0 || isWorking}
                            aria-label={`Move page ${idx + 1} earlier`}
                            className="min-h-[38px] rounded-lg border border-[#E2E8F0] dark:border-white/[0.08] bg-white dark:bg-[#111623] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#182032] flex items-center justify-center disabled:opacity-35 active:scale-[0.98] transition-all"
                          >
                            <ArrowLeft className="w-3.5 h-3.5" strokeWidth={1.75} />
                          </button>
                          <button
                            type="button"
                            onClick={() => movePage(idx, 1)}
                            disabled={idx === pages.length - 1 || isWorking}
                            aria-label={`Move page ${idx + 1} later`}
                            className="min-h-[38px] rounded-lg border border-[#E2E8F0] dark:border-white/[0.08] bg-white dark:bg-[#111623] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#182032] flex items-center justify-center disabled:opacity-35 active:scale-[0.98] transition-all"
                          >
                            <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} />
                          </button>
                          <button
                            type="button"
                            onClick={() => rotatePage(item.uid)}
                            disabled={isWorking}
                            aria-label={`Rotate page ${idx + 1} by 90 degrees`}
                            title="Rotate 90° CW"
                            className="min-h-[38px] rounded-lg border border-[#E2E8F0] dark:border-white/[0.08] bg-white dark:bg-[#111623] text-slate-700 dark:text-slate-200 hover:border-rose-500/40 hover:text-rose-500 flex items-center justify-center disabled:opacity-35 active:scale-[0.98] transition-all"
                          >
                            <RotateCw className="w-3.5 h-3.5" strokeWidth={1.75} />
                          </button>
                          <button
                            type="button"
                            onClick={() => deletePage(item.uid)}
                            disabled={pages.length <= 1 || isWorking}
                            aria-label={`Delete page ${idx + 1}`}
                            title={pages.length <= 1 ? 'Keep at least 1 page' : 'Delete page'}
                            className="min-h-[38px] rounded-lg border border-[#E2E8F0] dark:border-white/[0.08] bg-white dark:bg-[#111623] text-slate-500 hover:border-rose-500/40 hover:text-rose-500 hover:bg-rose-500/[0.08] flex items-center justify-center disabled:opacity-35 active:scale-[0.98] transition-all"
                          >
                            <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs sm:text-sm text-rose-700 dark:text-rose-300"
            >
              {errorMsg}
            </div>
          )}

          {!isWorking && resultInfo && (
            <div className="rounded-2xl bg-white dark:bg-[#111623] border border-[#E2E8F0] dark:border-white/[0.08] shadow-sm dark:shadow-none p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1.5">
                <CompletionBadge
                  title="Organized PDF Ready"
                  subtitle={`Saved ${resultInfo.pageCount} ${
                    resultInfo.pageCount === 1 ? 'page' : 'pages'
                  } in ${(resultInfo.durationMs / 1000).toFixed(2)}s · Zero quality loss`}
                />
                <p className="font-mono text-xs sm:text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                  Output Size: {formatBytes(resultInfo.sizeBytes)}
                </p>
              </div>
              <button
                type="button"
                onClick={handleDownload}
                className="min-h-[48px] px-6 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98] shrink-0"
              >
                <Download className="w-4 h-4" strokeWidth={1.75} />
                <span>Download Organized PDF</span>
              </button>
            </div>
          )}
        </div>

        {/* Zone 2: Control Dock */}
        <div className="lg:col-span-4 lg:sticky lg:top-20 rounded-2xl bg-white dark:bg-[#111623] border border-[#E2E8F0] dark:border-white/[0.08] shadow-sm dark:shadow-none p-4 sm:p-5 space-y-5">
          {sourceFile ? (
            <>
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-[12px] bg-rose-500/[0.12] text-rose-500 flex items-center justify-center shrink-0">
                    <FileText className="w-5 h-5" strokeWidth={1.75} />
                  </div>
                  <div className="min-w-0">
                    <p className="font-display font-bold text-sm text-slate-900 dark:text-white truncate">
                      {sourceFile.name}
                    </p>
                    <p className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                      {pages.length}/{initialPages.length || pages.length} pages · {formatBytes(sourceFile.size)}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleClearAll}
                  disabled={isWorking}
                  aria-label="Clear PDF"
                  className="min-h-[38px] min-w-[38px] rounded-xl text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 flex items-center justify-center transition-all active:scale-[0.98] disabled:opacity-50 shrink-0"
                >
                  <Trash2 className="w-4 h-4" strokeWidth={1.75} />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#E2E8F0] dark:border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isLoadingThumbs || isWorking}
                  className="min-h-[40px] flex-1 px-3 py-1.5 rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#182032] transition-all active:scale-[0.98] disabled:opacity-50"
                >
                  Change PDF
                </button>
                {hasChanges && !isLoadingThumbs && !isWorking && (
                  <button
                    type="button"
                    onClick={handleResetPages}
                    className="min-h-[40px] flex-1 px-3 py-1.5 rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#182032] inline-flex items-center justify-center gap-1.5 transition-all active:scale-[0.98]"
                  >
                    <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} />
                    <span>Reset Order</span>
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={handleSaveOrganizedPdf}
                disabled={isWorking || isLoadingThumbs || pages.length === 0}
                className="min-h-[48px] w-full px-5 py-2.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-50 shadow-sm shadow-rose-500/20"
              >
                <Play className="w-4 h-4 fill-current" strokeWidth={1.75} />
                <span>
                  {isWorking
                    ? 'Saving Organized PDF…'
                    : isLoadingThumbs
                    ? 'Loading Previews…'
                    : `Save Organized PDF (${pages.length} ${pages.length === 1 ? 'Page' : 'Pages'})`}
                </span>
              </button>
            </>
          ) : (
            <div className="space-y-3">
              <p className="font-display font-bold text-sm text-slate-900 dark:text-white tracking-[-0.02em]">
                Page Organizer Controls
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Select a PDF to reorder pages visually, rotate individual pages 90°, or delete unwanted pages with lossless vector export.
              </p>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[46px] w-full px-4 py-2.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98]"
              >
                <Upload className="w-4 h-4" strokeWidth={1.75} />
                <span>Select PDF</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

export default OrganizePdfTool;
