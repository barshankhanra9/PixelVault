import React, { useMemo, useRef, useState } from 'react';
import JSZip from 'jszip';
import { motion } from 'motion/react';
import {
  Archive,
  ArrowRight,
  Download,
  FilePlus2,
  FolderArchive,
  Play,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { CompletionBadge } from '../components/CompletionBadge';
import { ProcessingProgressBar } from '../components/ProcessingProgressBar';
import { ToolShell } from '../components/ToolShell';
import { useLanguage } from '../context/LanguageContext';
import {
  downloadBlob,
  formatBytes,
  recordProcessedOutput,
  stripExtension,
  yieldFrame,
} from '../utils/fileUtils';
import { createSamplePhotoFile, createSampleSignatureFile } from '../utils/sampleGenerator';

type NamingPatternMode = 'sequential' | 'prefix-suffix';

interface QueuedFile {
  id: string;
  file: File;
}

interface BulkRenamerToolProps {
  onBack: () => void;
}

function extractExtension(filename: string): string {
  const idx = filename.lastIndexOf('.');
  return idx > 0 ? filename.slice(idx) : '';
}

function sanitizeStem(raw: string): string {
  return raw.replace(/[\\/:*?"<>|]/g, '').trim();
}

const BulkRenamerTool: React.FC<BulkRenamerToolProps> = ({ onBack }) => {
  const { t } = useLanguage();
  const [files, setFiles] = useState<QueuedFile[]>([]);
  const [patternMode, setPatternMode] = useState<NamingPatternMode>('sequential');

  // Sequential settings
  const [baseName, setBaseName] = useState('Doc');
  const [separator, setSeparator] = useState<string>('');
  const [startNumberText, setStartNumberText] = useState<string>('1');

  // Prefix / Suffix settings
  const [prefix, setPrefix] = useState('SSC_');
  const [suffix, setSuffix] = useState('');

  // Shared cleanup options
  const [replaceSpaces, setReplaceSpaces] = useState(true);
  const [lowercaseNames, setLowercaseNames] = useState(false);
  const [zipFilename, setZipFilename] = useState('pixelvault-renamed-files');

  const [isProcessing, setIsProcessing] = useState(false);
  const [progressState, setProgressState] = useState<{
    percent: number;
    stage: string;
    detail?: string;
  }>({ percent: 0, stage: 'Ready' });
  const [outputZip, setOutputZip] = useState<{
    blob: Blob;
    filename: string;
    count: number;
    durationMs: number;
  } | null>(null);
  const [loadingSample, setLoadingSample] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const addFiles = (incoming: FileList | File[]) => {
    setErrorMsg(null);
    setOutputZip(null);
    const arr = Array.from(incoming);
    if (arr.length === 0) return;
    setFiles((prev) => [
      ...prev,
      ...arr.map((file, idx) => ({
        id: `${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
        file,
      })),
    ]);
  };

  const handleLoadSample = async () => {
    setLoadingSample(true);
    setErrorMsg(null);
    try {
      const [photo, sig] = await Promise.all([
        createSamplePhotoFile(),
        createSampleSignatureFile(),
      ]);
      const extra = new File([photo], 'My Marksheet Scan 2026.jpg', { type: 'image/jpeg' });
      const sigRenamed = new File([sig], 'Candidate Signature Copy.jpg', { type: 'image/jpeg' });
      setFiles([
        { id: `s1-${Date.now()}`, file: extra },
        { id: `s2-${Date.now()}`, file: sigRenamed },
      ]);
      setOutputZip(null);
    } catch {
      setErrorMsg('Could not create sample files.');
    } finally {
      setLoadingSample(false);
    }
  };

  const renamedPreview = useMemo(() => {
    const usedNames = new Set<string>();
    const cleanStart = startNumberText.replace(/\D/g, '');
    const startVal = cleanStart.length > 0 ? parseInt(cleanStart, 10) : 1;
    const padLen = cleanStart.length > 1 && cleanStart.startsWith('0') ? cleanStart.length : 0;
    const safeSep = separator.replace(/[\\/:*?"<>|]/g, '');

    return files.map((entry, idx) => {
      const origName = entry.file.name;
      const ext = extractExtension(origName);
      const origStem = stripExtension(origName);

      let nextStem = '';
      if (patternMode === 'sequential') {
        const cleanBase = sanitizeStem(baseName) || 'Doc';
        const num = Math.max(0, startVal) + idx;
        const formattedNum = padLen > 0 ? String(num).padStart(padLen, '0') : String(num);
        nextStem = `${cleanBase}${safeSep}${formattedNum}`;
      } else {
        const cleanPrefix = sanitizeStem(prefix);
        const cleanSuffix = sanitizeStem(suffix);
        nextStem = `${cleanPrefix}${origStem}${cleanSuffix}`;
      }

      if (replaceSpaces) {
        nextStem = nextStem.replace(/\s+/g, '_');
      }
      if (lowercaseNames) {
        nextStem = nextStem.toLowerCase();
      }
      if (!nextStem) {
        nextStem = `file_${idx + 1}`;
      }

      const finalExt = lowercaseNames ? ext.toLowerCase() : ext;
      let candidate = `${nextStem}${finalExt}`;
      let collisionIdx = 1;
      while (usedNames.has(candidate.toLowerCase())) {
        candidate = `${nextStem}_${collisionIdx}${finalExt}`;
        collisionIdx++;
      }
      usedNames.add(candidate.toLowerCase());

      return {
        id: entry.id,
        file: entry.file,
        originalName: origName,
        newName: candidate,
      };
    });
  }, [files, patternMode, baseName, separator, startNumberText, prefix, suffix, replaceSpaces, lowercaseNames]);

  const handlePackageZip = async () => {
    if (renamedPreview.length === 0) return;

    const startTime = performance.now();
    setIsProcessing(true);
    setErrorMsg(null);
    setOutputZip(null);
    setProgressState({ percent: 0, stage: 'Preparing files…', detail: `0/${renamedPreview.length}` });
    await yieldFrame(16);

    try {
      const zip = new JSZip();

      for (let i = 0; i < renamedPreview.length; i++) {
        const item = renamedPreview[i];
        const pct = Math.round(((i + 0.5) / renamedPreview.length) * 65);
        setProgressState({
          percent: Math.max(8, pct),
          stage: `Adding ${item.newName}…`,
          detail: `${i + 1}/${renamedPreview.length}`,
        });
        await yieldFrame(10);
        // Package raw file bytes directly so 100% of original EXIF, timestamps & GPS metadata stay untouched
        const buffer = await item.file.arrayBuffer();
        zip.file(item.newName, buffer, { binary: true });
      }

      setProgressState({
        percent: 75,
        stage: 'Compressing .ZIP archive…',
        detail: `${renamedPreview.length} files`,
      });
      await yieldFrame(16);

      const zipBlob = await zip.generateAsync(
        { type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } },
        (metadata) => {
          const scaled = 75 + Math.round((metadata.percent / 100) * 24);
          setProgressState({
            percent: Math.min(99, scaled),
            stage: 'Compressing .ZIP archive…',
            detail: `${Math.round(metadata.percent)}%`,
          });
        }
      );

      const cleanZipBase =
        (sanitizeStem(zipFilename) || 'pixelvault-renamed-files').replace(/\.zip$/i, '');
      const finalZipName = `${cleanZipBase}.zip`;

      setProgressState({ percent: 100, stage: t.bulkRenamer.completedTitle });
      await yieldFrame(16);

      const durationMs = Math.round(performance.now() - startTime);
      setOutputZip({
        blob: zipBlob,
        filename: finalZipName,
        count: renamedPreview.length,
        durationMs,
      });

      recordProcessedOutput(zipBlob, finalZipName, t.bulkRenamer.title);
      downloadBlob(zipBlob, finalZipName, { toolLabel: t.bulkRenamer.title });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to create ZIP archive.');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <ToolShell
      toolId="bulk-renamer"
      title={t.bulkRenamer.title}
      subtitle={t.bulkRenamer.subtitle}
      accentColor="emerald"
      onBack={onBack}
      onLoadSample={handleLoadSample}
      sampleLabel={t.bulkRenamer.trySample}
      loadingSample={loadingSample}
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files) addFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {files.length === 0 ? (
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            if (e.dataTransfer.files) addFiles(e.dataTransfer.files);
          }}
          className="rounded-2xl border-2 border-dashed border-[#E2E8F0] dark:border-white/[0.12] bg-white dark:bg-[#111623] p-8 sm:p-12 text-center shadow-sm dark:shadow-none transition-colors hover:border-emerald-500/60"
        >
          <div className="flex flex-col items-center gap-3.5 max-w-md mx-auto">
            <div className="w-12 h-12 rounded-[12px] bg-emerald-500/[0.12] text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <FolderArchive className="w-6 h-6" strokeWidth={1.75} />
            </div>
            <div>
              <p className="font-display font-semibold text-base text-slate-900 dark:text-white tracking-[-0.02em]">
                {t.bulkRenamer.dropTitle}
              </p>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                {t.bulkRenamer.dropSubtitle}
              </p>
            </div>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm inline-flex items-center gap-2 transition-all active:scale-[0.98] shadow-sm shadow-emerald-500/20"
            >
              <Upload className="w-4 h-4" strokeWidth={1.75} />
              <span>{t.bulkRenamer.selectFiles}</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Zone 1: Stage (Live Rename Preview List + Progress) */}
          <div className="lg:col-span-7 space-y-5">
            {isProcessing && (
              <ProcessingProgressBar
                percent={progressState.percent}
                stage={progressState.stage}
                detail={progressState.detail}
                accentColor="emerald"
              />
            )}

            <div className="rounded-2xl bg-white dark:bg-[#111623] border border-[#E2E8F0] dark:border-white/[0.08] shadow-sm dark:shadow-none p-4 sm:p-5 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                {outputZip && !isProcessing ? (
                  <CompletionBadge
                    title={`${t.bulkRenamer.completedTitle} (${outputZip.count} files)`}
                    subtitle={`Packaged in ${(outputZip.durationMs / 1000).toFixed(2)}s · ${formatBytes(
                      outputZip.blob.size
                    )}`}
                  />
                ) : (
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-[10px] bg-emerald-500/[0.12] text-emerald-500 flex items-center justify-center shrink-0">
                      <Archive className="w-4 h-4" strokeWidth={1.75} />
                    </div>
                    <h2 className="font-display font-bold text-sm sm:text-base text-slate-900 dark:text-white tracking-[-0.02em]">
                      {t.bulkRenamer.previewTitle}
                    </h2>
                  </div>
                )}
                <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {renamedPreview.length} files
                </span>
              </div>

              <div className="divide-y divide-[#E2E8F0] dark:divide-white/[0.08] border border-[#E2E8F0] dark:border-white/[0.08] rounded-xl overflow-hidden">
                {renamedPreview.map((item) => (
                  <div
                    key={item.id}
                    className="px-3.5 py-2.5 bg-[#F8FAFC] dark:bg-[#090D16] flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0 flex-1 grid grid-cols-1 sm:grid-cols-12 items-center gap-1 sm:gap-2">
                      <span className="sm:col-span-5 text-slate-500 dark:text-slate-400 truncate">
                        {item.originalName}
                      </span>
                      <ArrowRight className="hidden sm:block sm:col-span-1 w-3.5 h-3.5 text-emerald-500 mx-auto" strokeWidth={1.75} />
                      <span className="sm:col-span-6 font-mono font-semibold text-slate-900 dark:text-emerald-300 truncate">
                        {item.newName}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono text-[11px] text-slate-500 tabular-nums hidden xs:inline">
                        {formatBytes(item.file.size)}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setFiles((prev) => prev.filter((f) => f.id !== item.id));
                          setOutputZip(null);
                        }}
                        aria-label={`Remove ${item.originalName}`}
                        className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                      >
                        <X className="w-3.5 h-3.5" strokeWidth={1.75} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">
                100% lossless byte packaging — original EXIF, camera tags &amp; GPS coordinates remain untouched.
              </p>
            </div>
          </div>

          {/* Zone 2: Control Dock */}
          <div className="lg:col-span-5 lg:sticky lg:top-20 rounded-2xl bg-white dark:bg-[#111623] border border-[#E2E8F0] dark:border-white/[0.08] shadow-sm dark:shadow-none p-4 sm:p-5 space-y-5">
            <div className="space-y-2">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                {t.bulkRenamer.patternMode}
              </span>
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#F8FAFC] dark:bg-[#090D16] border border-[#E2E8F0] dark:border-white/[0.08]">
                {(
                  [
                    { id: 'sequential' as NamingPatternMode, label: t.bulkRenamer.sequentialMode },
                    { id: 'prefix-suffix' as NamingPatternMode, label: t.bulkRenamer.prefixSuffixMode },
                  ] as const
                ).map((mode) => {
                  const active = patternMode === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => setPatternMode(mode.id)}
                      className={`relative min-h-[38px] px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                        active
                          ? 'text-slate-950'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="renamer-mode-pill"
                          transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                          className="absolute inset-0 rounded-lg bg-emerald-500 shadow-sm"
                        />
                      )}
                      <span className="relative z-10">{mode.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {patternMode === 'sequential' ? (
              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2">
                  <label
                    htmlFor="renamer-base"
                    className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
                  >
                    {t.bulkRenamer.baseName}
                  </label>
                  <input
                    id="renamer-base"
                    type="text"
                    value={baseName}
                    onChange={(e) => setBaseName(e.target.value)}
                    placeholder="Doc"
                    className="w-full min-h-[42px] rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label
                    htmlFor="renamer-sep"
                    className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
                  >
                    {t.bulkRenamer.separator}
                  </label>
                  <input
                    id="renamer-sep"
                    type="text"
                    maxLength={12}
                    value={separator}
                    onChange={(e) => setSeparator(e.target.value.replace(/[\\/:*?"<>|]/g, ''))}
                    placeholder="None (e.g. -, _, .)"
                    className="w-full min-h-[42px] rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] px-3 py-2 font-mono text-sm text-slate-900 dark:text-white placeholder:font-sans placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label
                    htmlFor="renamer-start"
                    className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
                  >
                    {t.bulkRenamer.startFrom}
                  </label>
                  <input
                    id="renamer-start"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={startNumberText}
                    onChange={(e) => setStartNumberText(e.target.value.replace(/\D/g, ''))}
                    onBlur={() => {
                      if (startNumberText.trim() === '') setStartNumberText('1');
                    }}
                    placeholder="1 or 01"
                    className="w-full min-h-[42px] rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] px-3 py-2 font-mono tabular-nums text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                  <span className="block text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-1">
                    e.g. 1 → 1, 2 · 01 → 01, 02
                  </span>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3">
                <div>
                  <label
                    htmlFor="renamer-prefix"
                    className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
                  >
                    {t.bulkRenamer.prefix}
                  </label>
                  <input
                    id="renamer-prefix"
                    type="text"
                    value={prefix}
                    onChange={(e) => setPrefix(e.target.value)}
                    placeholder="SSC_"
                    className="w-full min-h-[42px] rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label
                    htmlFor="renamer-suffix"
                    className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
                  >
                    {t.bulkRenamer.suffix}
                  </label>
                  <input
                    id="renamer-suffix"
                    type="text"
                    value={suffix}
                    onChange={(e) => setSuffix(e.target.value)}
                    placeholder="_verified"
                    className="w-full min-h-[42px] rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>
            )}

            {/* Cleanup Toggles */}
            <div className="space-y-2.5 pt-3 border-t border-[#E2E8F0] dark:border-white/[0.08]">
              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <span className="text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200">
                  {t.bulkRenamer.replaceSpaces}
                </span>
                <input
                  type="checkbox"
                  checked={replaceSpaces}
                  onChange={(e) => setReplaceSpaces(e.target.checked)}
                  className="w-4 h-4 accent-emerald-500 rounded"
                />
              </label>
              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <span className="text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200">
                  {t.bulkRenamer.lowercase}
                </span>
                <input
                  type="checkbox"
                  checked={lowercaseNames}
                  onChange={(e) => setLowercaseNames(e.target.checked)}
                  className="w-4 h-4 accent-emerald-500 rounded"
                />
              </label>
            </div>

            {/* Output ZIP Name */}
            <div>
              <label
                htmlFor="renamer-zipname"
                className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
              >
                {t.bulkRenamer.zipName}
              </label>
              <div className="flex items-center rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] overflow-hidden focus-within:ring-2 focus-within:ring-emerald-500">
                <input
                  id="renamer-zipname"
                  type="text"
                  value={zipFilename}
                  onChange={(e) => setZipFilename(e.target.value)}
                  className="flex-1 min-h-[42px] bg-transparent px-3 py-2 font-mono text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none"
                />
                <span className="px-3 font-mono text-xs text-slate-500">.zip</span>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="space-y-2.5 pt-3 border-t border-[#E2E8F0] dark:border-white/[0.08]">
              <button
                type="button"
                onClick={handlePackageZip}
                disabled={isProcessing || renamedPreview.length === 0}
                className="min-h-[48px] w-full rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-60 shadow-sm shadow-emerald-500/20"
              >
                <Play className="w-4 h-4 fill-current" strokeWidth={1.75} />
                <span>
                  {isProcessing ? t.bulkRenamer.packagingBtn : t.bulkRenamer.startBtn}
                </span>
              </button>

              {outputZip && (
                <button
                  type="button"
                  onClick={() =>
                    downloadBlob(outputZip.blob, outputZip.filename, {
                      skipRecent: true,
                    })
                  }
                  className="min-h-[44px] w-full rounded-xl border border-emerald-500/40 bg-emerald-500/[0.10] hover:bg-emerald-500/[0.18] text-emerald-700 dark:text-emerald-300 font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98]"
                >
                  <Download className="w-4 h-4" strokeWidth={1.75} />
                  <span className="font-mono tabular-nums">
                    {t.bulkRenamer.downloadAgain} ({formatBytes(outputZip.blob.size)})
                  </span>
                </button>
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isProcessing}
                  className="min-h-[42px] flex-1 rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#182032] inline-flex items-center justify-center gap-1.5 transition-all active:scale-[0.98]"
                >
                  <FilePlus2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>{t.bulkRenamer.addMore}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFiles([]);
                    setOutputZip(null);
                  }}
                  disabled={isProcessing}
                  className="min-h-[42px] px-3.5 rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 inline-flex items-center justify-center gap-1.5 transition-all active:scale-[0.98]"
                >
                  <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>{t.bulkRenamer.clearQueue}</span>
                </button>
              </div>
            </div>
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
    </ToolShell>
  );
};

export default BulkRenamerTool;
