import React, { useRef, useState } from 'react';
import JSZip from 'jszip';
import { motion } from 'motion/react';
import { PDFDocument } from 'pdf-lib';
import {
  Archive,
  ArrowDown,
  ArrowUp,
  Download,
  FileText,
  Scissors,
  Trash2,
  Upload,
} from 'lucide-react';
import { CompletionBadge } from '../components/CompletionBadge';
import { ProcessingProgressBar } from '../components/ProcessingProgressBar';
import { ToolShell } from '../components/ToolShell';
import { downloadBlob, formatBytes, stripExtension, yieldFrame } from '../utils/fileUtils';
import { createSamplePdfFiles } from '../utils/sampleGenerator';

type PdfMode = 'merge' | 'split';

interface PdfFileEntry {
  id: string;
  file: File;
  pageCount: number;
}

interface MergeSplitPdfToolProps {
  onBack: () => void;
}

function parsePageRanges(input: string, maxPages: number): number[] {
  const result = new Set<number>();
  const parts = input.split(',');
  for (const rawPart of parts) {
    const part = rawPart.trim();
    if (!part) continue;
    if (part.includes('-')) {
      const [startStr, endStr] = part.split('-');
      const start = Math.max(1, parseInt(startStr.trim(), 10));
      const end = Math.min(maxPages, parseInt(endStr.trim(), 10));
      if (!Number.isNaN(start) && !Number.isNaN(end) && start <= end) {
        for (let p = start; p <= end; p++) result.add(p);
      }
    } else {
      const p = parseInt(part, 10);
      if (!Number.isNaN(p) && p >= 1 && p <= maxPages) {
        result.add(p);
      }
    }
  }
  return Array.from(result).sort((a, b) => a - b);
}

const MergeSplitPdfTool: React.FC<MergeSplitPdfToolProps> = ({ onBack }) => {
  const [mode, setMode] = useState<PdfMode>('merge');

  const [mergeList, setMergeList] = useState<PdfFileEntry[]>([]);
  const [splitEntry, setSplitEntry] = useState<PdfFileEntry | null>(null);
  const [rangeText, setRangeText] = useState<string>('1-2');
  const [selectedPages, setSelectedPages] = useState<number[]>([1, 2]);

  const [isWorking, setIsWorking] = useState(false);
  const [progressState, setProgressState] = useState<{
    percent: number;
    stage: string;
    detail?: string;
  }>({ percent: 0, stage: 'Idle' });
  const [completionInfo, setCompletionInfo] = useState<{
    title: string;
    subtitle: string;
  } | null>(null);
  const [loadingSample, setLoadingSample] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const mergeInputRef = useRef<HTMLInputElement>(null);
  const splitInputRef = useRef<HTMLInputElement>(null);

  const inspectPdfFile = async (file: File): Promise<PdfFileEntry> => {
    const buf = await file.arrayBuffer();
    const doc = await PDFDocument.load(buf, { ignoreEncryption: false });
    return {
      id: `${file.name}-${file.size}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      file,
      pageCount: doc.getPageCount(),
    };
  };

  const handleMergeFiles = async (incoming: FileList | File[]) => {
    setErrorMsg(null);
    setCompletionInfo(null);
    const pdfs = Array.from(incoming).filter(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    );
    if (pdfs.length === 0) {
      setErrorMsg('Please select valid PDF files.');
      return;
    }

    try {
      const entries: PdfFileEntry[] = [];
      for (const f of pdfs) {
        entries.push(await inspectPdfFile(f));
      }
      setMergeList((prev) => [...prev, ...entries]);
    } catch {
      setErrorMsg('One or more PDFs could not be read (encrypted PDFs are not supported).');
    }
  };

  const handleSplitFile = async (file: File) => {
    setErrorMsg(null);
    setCompletionInfo(null);
    try {
      const entry = await inspectPdfFile(file);
      setSplitEntry(entry);
      const initial = Array.from({ length: Math.min(2, entry.pageCount) }, (_, i) => i + 1);
      setSelectedPages(initial);
      setRangeText(initial.length > 1 ? `1-${initial.length}` : '1');
    } catch {
      setErrorMsg('Could not read this PDF file.');
    }
  };

  const handleTrySample = async () => {
    setLoadingSample(true);
    setErrorMsg(null);
    try {
      const samples = await createSamplePdfFiles();
      if (mode === 'merge') {
        await handleMergeFiles(samples);
      } else {
        await handleSplitFile(samples[0]);
      }
    } catch {
      setErrorMsg('Failed to generate sample PDFs.');
    } finally {
      setLoadingSample(false);
    }
  };

  const moveMergeItem = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= mergeList.length) return;
    setMergeList((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
  };

  const handleRunMerge = async () => {
    if (mergeList.length < 2) {
      setErrorMsg('Add at least 2 PDF files to merge.');
      return;
    }
    const startTime = performance.now();
    setIsWorking(true);
    setErrorMsg(null);
    setCompletionInfo(null);
    setProgressState({ percent: 0, stage: 'Initializing PDF merger…' });
    await yieldFrame(16);

    try {
      const mergedDoc = await PDFDocument.create();
      const totalPages = mergeList.reduce((acc, item) => acc + item.pageCount, 0);
      let processedPages = 0;

      for (let i = 0; i < mergeList.length; i++) {
        const entry = mergeList[i];
        setProgressState({
          percent: Math.max(5, Math.round((processedPages / Math.max(1, totalPages)) * 88)),
          stage: `Reading PDF ${i + 1} of ${mergeList.length}…`,
          detail: entry.file.name,
        });
        await yieldFrame(16);

        const buf = await entry.file.arrayBuffer();
        const srcDoc = await PDFDocument.load(buf);
        const indices = srcDoc.getPageIndices();

        for (let pIdx = 0; pIdx < indices.length; pIdx++) {
          const [copied] = await mergedDoc.copyPages(srcDoc, [indices[pIdx]]);
          mergedDoc.addPage(copied);
          processedPages++;
          if (pIdx % 2 === 1 || pIdx === indices.length - 1) {
            setProgressState({
              percent: Math.min(92, Math.round((processedPages / Math.max(1, totalPages)) * 88)),
              stage: `Merging page ${processedPages} of ${totalPages}…`,
              detail: entry.file.name,
            });
            await yieldFrame(12);
          }
        }
      }

      setProgressState({ percent: 95, stage: 'Saving merged PDF…' });
      await yieldFrame(16);

      const bytes = await mergedDoc.save();
      setProgressState({ percent: 100, stage: 'Complete!' });
      await yieldFrame(16);

      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      const blob = new Blob([copy], { type: 'application/pdf' });
      downloadBlob(blob, 'pixelvault-merged.pdf');

      const durationMs = Math.round(performance.now() - startTime);
      setCompletionInfo({
        title: `Merged ${mergeList.length} PDFs (${mergedDoc.getPageCount()} pages)`,
        subtitle: `${formatBytes(blob.size)} · ${(durationMs / 1000).toFixed(2)}s`,
      });
    } catch {
      setErrorMsg('Error merging PDFs. Please ensure none are password-protected.');
    } finally {
      setIsWorking(false);
    }
  };

  const handleRangeInputChange = (val: string) => {
    setRangeText(val);
    if (splitEntry) {
      setSelectedPages(parsePageRanges(val, splitEntry.pageCount));
    }
  };

  const togglePageChip = (pageNum: number) => {
    setSelectedPages((prev) => {
      const next = prev.includes(pageNum)
        ? prev.filter((p) => p !== pageNum)
        : [...prev, pageNum].sort((a, b) => a - b);
      setRangeText(next.join(', '));
      return next;
    });
  };

  const handleExtractSinglePdf = async () => {
    if (!splitEntry || selectedPages.length === 0) {
      setErrorMsg('Select at least 1 page to extract.');
      return;
    }
    const startTime = performance.now();
    setIsWorking(true);
    setErrorMsg(null);
    setCompletionInfo(null);
    setProgressState({ percent: 0, stage: 'Loading source PDF…' });
    await yieldFrame(16);

    try {
      const buf = await splitEntry.file.arrayBuffer();
      const srcDoc = await PDFDocument.load(buf);
      const outDoc = await PDFDocument.create();

      for (let i = 0; i < selectedPages.length; i++) {
        const pageNum = selectedPages[i];
        setProgressState({
          percent: Math.max(10, Math.round(((i + 0.5) / selectedPages.length) * 85)),
          stage: `Extracting page ${i + 1} of ${selectedPages.length}…`,
          detail: `Source page ${pageNum}`,
        });
        await yieldFrame(14);
        const [copied] = await outDoc.copyPages(srcDoc, [pageNum - 1]);
        outDoc.addPage(copied);
      }

      setProgressState({ percent: 94, stage: 'Saving extracted PDF…' });
      await yieldFrame(16);

      const bytes = await outDoc.save();
      setProgressState({ percent: 100, stage: 'Complete!' });
      await yieldFrame(16);

      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      const blob = new Blob([copy], { type: 'application/pdf' });
      downloadBlob(blob, `${stripExtension(splitEntry.file.name)}-extracted.pdf`);

      const durationMs = Math.round(performance.now() - startTime);
      setCompletionInfo({
        title: `Extracted ${selectedPages.length} ${selectedPages.length === 1 ? 'page' : 'pages'}`,
        subtitle: `${formatBytes(blob.size)} · ${(durationMs / 1000).toFixed(2)}s`,
      });
    } catch {
      setErrorMsg('Could not extract selected pages.');
    } finally {
      setIsWorking(false);
    }
  };

  const handleSplitAllToZip = async () => {
    if (!splitEntry || selectedPages.length === 0) {
      setErrorMsg('Select at least 1 page to split.');
      return;
    }
    const startTime = performance.now();
    setIsWorking(true);
    setErrorMsg(null);
    setCompletionInfo(null);
    setProgressState({ percent: 0, stage: 'Preparing page splitter…' });
    await yieldFrame(16);

    try {
      const buf = await splitEntry.file.arrayBuffer();
      const srcDoc = await PDFDocument.load(buf);
      const zip = new JSZip();
      const base = stripExtension(splitEntry.file.name);

      for (let i = 0; i < selectedPages.length; i++) {
        const pageNum = selectedPages[i];
        setProgressState({
          percent: Math.max(8, Math.round(((i + 0.5) / selectedPages.length) * 85)),
          stage: `Splitting page ${i + 1} of ${selectedPages.length}…`,
          detail: `${base}-page-${pageNum}.pdf`,
        });
        await yieldFrame(14);

        const singleDoc = await PDFDocument.create();
        const [copied] = await singleDoc.copyPages(srcDoc, [pageNum - 1]);
        singleDoc.addPage(copied);
        const bytes = await singleDoc.save();
        zip.file(`${base}-page-${pageNum}.pdf`, bytes);
      }

      setProgressState({ percent: 94, stage: 'Compressing ZIP archive…' });
      await yieldFrame(16);

      const zipBlob = await zip.generateAsync({ type: 'blob' });
      setProgressState({ percent: 100, stage: 'Complete!' });
      await yieldFrame(16);

      downloadBlob(zipBlob, `${base}-split-pages.zip`);
      const durationMs = Math.round(performance.now() - startTime);
      setCompletionInfo({
        title: `Split ${selectedPages.length} pages into ZIP`,
        subtitle: `${formatBytes(zipBlob.size)} · ${(durationMs / 1000).toFixed(2)}s`,
      });
    } catch {
      setErrorMsg('Could not split PDF pages.');
    } finally {
      setIsWorking(false);
    }
  };

  return (
    <ToolShell
      toolId="merge-split-pdf"
      title="Merge & Split PDF"
      subtitle="Combine multiple PDFs or extract specific page ranges locally with zero RAM buildup."
      accentColor="rose"
      onBack={onBack}
      onLoadSample={handleTrySample}
      sampleLabel={mode === 'merge' ? 'Try Sample PDFs' : 'Try Sample PDF'}
      loadingSample={loadingSample}
    >
      <input
        ref={mergeInputRef}
        type="file"
        multiple
        accept="application/pdf"
        className="hidden"
        onChange={(e) => {
          if (e.target.files) handleMergeFiles(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={splitInputRef}
        type="file"
        accept="application/pdf"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleSplitFile(f);
          e.target.value = '';
        }}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Zone 1: Dropzone, Queue & Results Stage */}
        <div className="lg:col-span-7 space-y-5">
          {mode === 'merge' ? (
            <>
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (e.dataTransfer.files.length > 0) handleMergeFiles(e.dataTransfer.files);
                }}
                className="rounded-2xl border-2 border-dashed border-[#E2E8F0] dark:border-white/[0.12] bg-white dark:bg-[#111623] p-6 sm:p-7 text-center transition-colors hover:border-rose-500/60 shadow-sm dark:shadow-none"
              >
                <div className="flex flex-col items-center gap-3">
                  <div className="w-11 h-11 rounded-[12px] bg-rose-500/[0.12] text-rose-600 dark:text-rose-400 flex items-center justify-center">
                    <Upload className="w-5 h-5" strokeWidth={1.75} />
                  </div>
                  <div>
                    <p className="font-display font-semibold text-sm sm:text-base text-slate-900 dark:text-white">
                      Select 2 or more PDF files to merge
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      Reorder documents below, then merge from the control dock.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => mergeInputRef.current?.click()}
                    className="min-h-[42px] px-5 py-2 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-semibold text-xs sm:text-sm inline-flex items-center gap-2 transition-all active:scale-[0.98]"
                  >
                    <Upload className="w-4 h-4" strokeWidth={1.75} />
                    <span>Add PDF Files</span>
                  </button>
                </div>
              </div>

              {mergeList.length > 0 && (
                <div className="rounded-2xl bg-white dark:bg-[#111623] border border-[#E2E8F0] dark:border-white/[0.08] shadow-sm dark:shadow-none overflow-hidden">
                  <div className="px-4 py-3 border-b border-[#E2E8F0] dark:border-white/[0.08] flex items-center justify-between gap-2">
                    <span className="font-display font-bold text-xs sm:text-sm text-slate-900 dark:text-white">
                      Merge Queue ({mergeList.length} PDFs)
                    </span>
                    <button
                      type="button"
                      onClick={() => setMergeList([])}
                      className="min-h-[34px] px-3 rounded-lg border border-[#E2E8F0] dark:border-white/[0.08] text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#182032] transition-all active:scale-[0.98]"
                    >
                      Clear All
                    </button>
                  </div>
                  <div className="divide-y divide-[#E2E8F0] dark:divide-white/[0.08]">
                    {mergeList.map((entry, idx) => (
                      <div key={entry.id} className="p-3.5 sm:px-5 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-[12px] bg-rose-500/[0.12] text-rose-500 flex items-center justify-center shrink-0">
                            <FileText className="w-5 h-5" strokeWidth={1.75} />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                              {entry.file.name}
                            </p>
                            <p className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                              {entry.pageCount} {entry.pageCount === 1 ? 'page' : 'pages'} ·{' '}
                              {formatBytes(entry.file.size)}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => moveMergeItem(idx, -1)}
                            disabled={idx === 0}
                            aria-label="Move PDF up"
                            className="min-h-[40px] min-w-[40px] rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#182032] disabled:opacity-30 flex items-center justify-center transition-all active:scale-[0.98]"
                          >
                            <ArrowUp className="w-4 h-4" strokeWidth={1.75} />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveMergeItem(idx, 1)}
                            disabled={idx === mergeList.length - 1}
                            aria-label="Move PDF down"
                            className="min-h-[40px] min-w-[40px] rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#182032] disabled:opacity-30 flex items-center justify-center transition-all active:scale-[0.98]"
                          >
                            <ArrowDown className="w-4 h-4" strokeWidth={1.75} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setMergeList((prev) => prev.filter((x) => x.id !== entry.id))}
                            aria-label="Remove PDF"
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
            </>
          ) : !splitEntry ? (
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const f = e.dataTransfer.files?.[0];
                if (f) handleSplitFile(f);
              }}
              className="rounded-2xl border-2 border-dashed border-[#E2E8F0] dark:border-white/[0.12] bg-white dark:bg-[#111623] p-8 text-center transition-colors hover:border-rose-500/60 shadow-sm dark:shadow-none"
            >
              <div className="flex flex-col items-center gap-3">
                <div className="w-11 h-11 rounded-[12px] bg-rose-500/[0.12] text-rose-600 dark:text-rose-400 flex items-center justify-center">
                  <Scissors className="w-5 h-5" strokeWidth={1.75} />
                </div>
                <div>
                  <p className="font-display font-semibold text-base text-slate-900 dark:text-white">
                    Upload a PDF to split or extract pages
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Pick exact page ranges (e.g. 1-3, 5) or tap individual pages.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => splitInputRef.current?.click()}
                  className="min-h-[42px] px-5 py-2 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-semibold text-xs sm:text-sm inline-flex items-center gap-2 transition-all active:scale-[0.98]"
                >
                  <Upload className="w-4 h-4" strokeWidth={1.75} />
                  <span>Select PDF</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl bg-white dark:bg-[#111623] border border-[#E2E8F0] dark:border-white/[0.08] shadow-sm dark:shadow-none p-4 sm:p-5 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#E2E8F0] dark:border-white/[0.08]">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-[12px] bg-rose-500/[0.12] text-rose-500 flex items-center justify-center shrink-0">
                    <FileText className="w-5 h-5" strokeWidth={1.75} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                      {splitEntry.file.name}
                    </p>
                    <p className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {splitEntry.pageCount} total pages · {formatBytes(splitEntry.file.size)}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => splitInputRef.current?.click()}
                  className="min-h-[40px] px-3.5 py-1.5 rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#182032] transition-all active:scale-[0.98]"
                >
                  Change PDF
                </button>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>Tap pages to select ({selectedPages.length} selected)</span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        const all = Array.from({ length: splitEntry.pageCount }, (_, i) => i + 1);
                        setSelectedPages(all);
                        setRangeText(`1-${splitEntry.pageCount}`);
                      }}
                      className="text-rose-600 dark:text-rose-400 font-semibold hover:underline"
                    >
                      Select All
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPages([]);
                        setRangeText('');
                      }}
                      className="text-slate-500 hover:underline"
                    >
                      None
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-4 sm:grid-cols-6 gap-2 max-h-56 overflow-y-auto pr-1">
                  {Array.from({ length: splitEntry.pageCount }, (_, i) => i + 1).map((p) => {
                    const active = selectedPages.includes(p);
                    return (
                      <button
                        key={p}
                        type="button"
                        onClick={() => togglePageChip(p)}
                        className={`min-h-[42px] rounded-xl border font-mono tabular-nums text-xs font-semibold transition-all active:scale-[0.98] ${
                          active
                            ? 'border-rose-500 bg-rose-500 text-white'
                            : 'border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#182032]'
                        }`}
                      >
                        P.{p}
                      </button>
                    );
                  })}
                </div>
              </div>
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

          {!isWorking && completionInfo && (
            <CompletionBadge title={completionInfo.title} subtitle={completionInfo.subtitle} />
          )}

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs sm:text-sm text-rose-700 dark:text-rose-300"
            >
              {errorMsg}
            </div>
          )}
        </div>

        {/* Zone 2: Control Dock */}
        <div className="lg:col-span-5 lg:sticky lg:top-20 rounded-2xl bg-white dark:bg-[#111623] border border-[#E2E8F0] dark:border-white/[0.08] shadow-sm dark:shadow-none p-4 sm:p-5 space-y-5">
          {/* Mode Switch */}
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Operation Mode
            </span>
            <div className="grid grid-cols-2 p-1 rounded-xl bg-[#F8FAFC] dark:bg-[#090D16] border border-[#E2E8F0] dark:border-white/[0.08]">
              {(['merge', 'split'] as PdfMode[]).map((m) => {
                const active = mode === m;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      setMode(m);
                      setErrorMsg(null);
                      setCompletionInfo(null);
                    }}
                    className={`relative min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors active:scale-[0.98] ${
                      active
                        ? 'text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="merge-split-mode-pill"
                        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                        className="absolute inset-0 rounded-lg bg-rose-500 shadow-xs"
                      />
                    )}
                    <span className="relative z-10 inline-flex items-center gap-1.5">
                      {m === 'merge' ? (
                        <FileText className="w-3.5 h-3.5" strokeWidth={1.75} />
                      ) : (
                        <Scissors className="w-3.5 h-3.5" strokeWidth={1.75} />
                      )}
                      <span>{m === 'merge' ? 'Merge PDFs' : 'Split / Extract'}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {mode === 'merge' ? (
            <div className="space-y-4">
              <div className="rounded-xl bg-[#F8FAFC] dark:bg-[#090D16] border border-[#E2E8F0] dark:border-white/[0.08] p-3.5 space-y-1">
                <div className="text-xs font-semibold text-slate-900 dark:text-white">
                  Lossless Vector Merge
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed font-mono tabular-nums">
                  {mergeList.length} files · {mergeList.reduce((a, b) => a + b.pageCount, 0)} total pages queued
                </p>
              </div>

              <button
                type="button"
                onClick={handleRunMerge}
                disabled={isWorking || mergeList.length < 2}
                className="min-h-[48px] w-full px-6 py-2.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-45 shadow-sm"
              >
                <Download className="w-4 h-4" strokeWidth={1.75} />
                <span>
                  {isWorking
                    ? 'Merging…'
                    : mergeList.length < 2
                    ? 'Add 2+ PDFs to Merge'
                    : `Merge ${mergeList.length} PDFs (${mergeList.reduce((a, b) => a + b.pageCount, 0)} pages)`}
                </span>
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="space-y-2">
                <label
                  htmlFor="page-range-input"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Page Range to Extract (e.g. 1-3, 5)
                </label>
                <input
                  id="page-range-input"
                  type="text"
                  disabled={!splitEntry}
                  value={rangeText}
                  onChange={(e) => handleRangeInputChange(e.target.value)}
                  placeholder={splitEntry ? `1-${splitEntry.pageCount}` : 'Select a PDF first'}
                  className="w-full min-h-[42px] rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] px-3.5 py-2 font-mono text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500 disabled:opacity-50"
                />
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={handleExtractSinglePdf}
                  disabled={isWorking || !splitEntry || selectedPages.length === 0}
                  className="min-h-[48px] w-full px-4 py-2.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-45 shadow-sm"
                >
                  <Download className="w-4 h-4" strokeWidth={1.75} />
                  <span>Extract as 1 PDF ({selectedPages.length}p)</span>
                </button>
                <button
                  type="button"
                  onClick={handleSplitAllToZip}
                  disabled={isWorking || !splitEntry || selectedPages.length === 0}
                  className="min-h-[44px] w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] hover:bg-slate-100 dark:hover:bg-[#182032] text-slate-800 dark:text-slate-100 font-semibold text-sm inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-45"
                >
                  <Archive className="w-4 h-4" strokeWidth={1.75} />
                  <span>Split Each Page (.zip)</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

export default MergeSplitPdfTool;
