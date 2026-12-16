import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileCheck2,
  GraduationCap,
  ImagePlus,
  PenTool,
  Play,
  RotateCcw,
  Upload,
  UserSquare2,
} from 'lucide-react';
import { CompletionBadge } from '../components/CompletionBadge';
import { ProcessingProgressBar } from '../components/ProcessingProgressBar';
import { ToolShell } from '../components/ToolShell';
import { useLanguage } from '../context/LanguageContext';
import { ExamPortalPreset, getExamPortalPresetById } from '../data/examPresets';
import {
  canvasToBlob,
  compressCanvasToTargetKB,
  decodeImageFast,
  downloadBlob,
  formatBytes,
  recordProcessedOutput,
  stripExtension,
  yieldFrame,
} from '../utils/fileUtils';
import {
  createSamplePortraitFile,
  createSampleSignatureFile,
} from '../utils/sampleGenerator';

type ExamPresetId = 'passport' | 'signature' | 'document';

interface ExamPresetConfig {
  id: ExamPresetId;
  label: string;
  rangeLabel: string;
  minKB: number;
  maxKB: number;
  targetKB: number;
  defaultW: number;
  defaultH: number;
  description: string;
}

function buildExamPresets(
  portal: ExamPortalPreset | null,
  labels: {
    passportLabel: string;
    passportDesc: string;
    signatureLabel: string;
    signatureDesc: string;
    documentLabel: string;
    documentDesc: string;
  }
): ExamPresetConfig[] {
  return [
    {
      id: 'passport',
      label: labels.passportLabel,
      rangeLabel: portal
        ? `${portal.photo.minKB}–${portal.photo.maxKB} KB`
        : '20–50 KB',
      minKB: portal ? portal.photo.minKB : 20,
      maxKB: portal ? portal.photo.maxKB : 50,
      targetKB: portal ? portal.photo.targetKB : 42,
      defaultW: portal ? portal.photo.widthPx : 413,
      defaultH: portal ? portal.photo.heightPx : 531,
      description: portal
        ? `${portal.photo.dimensionsCm} · ${portal.photo.dimensionsPx}`
        : labels.passportDesc,
    },
    {
      id: 'signature',
      label: labels.signatureLabel,
      rangeLabel: portal
        ? `${portal.signature.minKB}–${portal.signature.maxKB} KB`
        : '10–20 KB',
      minKB: portal ? portal.signature.minKB : 10,
      maxKB: portal ? portal.signature.maxKB : 20,
      targetKB: portal ? portal.signature.targetKB : 16,
      defaultW: portal ? portal.signature.widthPx : 420,
      defaultH: portal ? portal.signature.heightPx : 180,
      description: portal
        ? `${portal.signature.dimensionsCm} · ${portal.signature.dimensionsPx}`
        : labels.signatureDesc,
    },
    {
      id: 'document',
      label: labels.documentLabel,
      rangeLabel: '< 200 KB',
      minKB: 0,
      maxKB: 200,
      targetKB: 185,
      defaultW: 1200,
      defaultH: 0,
      description: labels.documentDesc,
    },
  ];
}

function applyWhitePaperFix(canvas: HTMLCanvasElement, strengthPct: number): void {
  if (strengthPct <= 0) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = imgData.data;
  const factor = strengthPct / 100;

  const histogram = new Uint32Array(256);
  const stride = Math.max(4, Math.floor(d.length / 40000) * 4);
  let sampleCount = 0;
  for (let i = 0; i < d.length; i += stride) {
    const lum = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
    histogram[lum]++;
    sampleCount++;
  }

  let accum = 0;
  let paperLum = 195;
  for (let l = 0; l < 256; l++) {
    accum += histogram[l];
    if (accum >= sampleCount * 0.58) {
      paperLum = l;
      break;
    }
  }

  const whitePoint = Math.max(115, Math.min(238, paperLum - 16));
  const blackPoint = Math.max(28, whitePoint - 78);
  const span = Math.max(1, whitePoint - blackPoint);

  for (let i = 0; i < d.length; i += 4) {
    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];
    const lum = (r * 77 + g * 150 + b * 29) >> 8;

    let tr = r;
    let tg = g;
    let tb = b;

    if (lum >= whitePoint) {
      tr = 255;
      tg = 255;
      tb = 255;
    } else if (lum <= blackPoint) {
      const minC = Math.min(r, g, b);
      const isBlueInk = b - r > 18 && b - g > 8;
      if (isBlueInk) {
        tr = Math.round(r * 0.35);
        tg = Math.round(g * 0.42);
        tb = Math.min(185, Math.round(b * 0.78));
      } else {
        const inkBoost = minC < 75 ? 0.35 : 0.48;
        tr = Math.round(r * inkBoost);
        tg = Math.round(g * inkBoost);
        tb = Math.round(b * inkBoost);
      }
    } else {
      const t = (lum - blackPoint) / span;
      const smooth = t * t * (3 - 2 * t);
      const lift = smooth * 255;
      const inkWeight = (1 - smooth) * 0.65;
      tr = r * inkWeight + lift;
      tg = g * inkWeight + lift;
      tb = b * inkWeight + lift;
    }

    d[i] = Math.round(r + (tr - r) * factor);
    d[i + 1] = Math.round(g + (tg - g) * factor);
    d[i + 2] = Math.round(b + (tb - b) * factor);
  }

  ctx.putImageData(imgData, 0, 0);
}

interface ExamKitToolProps {
  onBack: () => void;
  portalPresetId?: string | null;
  onOpenPresets?: () => void;
  onClearPortal?: () => void;
}

const ExamKitTool: React.FC<ExamKitToolProps> = ({
  onBack,
  portalPresetId,
  onOpenPresets,
  onClearPortal,
}) => {
  const { t } = useLanguage();
  const activePortal = useMemo(() => getExamPortalPresetById(portalPresetId), [portalPresetId]);

  const examPresets = useMemo(
    () =>
      buildExamPresets(activePortal, {
        passportLabel: t.examKit.passportLabel,
        passportDesc: t.examKit.passportDesc,
        signatureLabel: t.examKit.signatureLabel,
        signatureDesc: t.examKit.signatureDesc,
        documentLabel: t.examKit.documentLabel,
        documentDesc: t.examKit.documentDesc,
      }),
    [activePortal, t]
  );

  const [presetId, setPresetId] = useState<ExamPresetId>('passport');
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [sourcePreviewUrl, setSourcePreviewUrl] = useState<string | null>(null);

  const [addNameDateStrip, setAddNameDateStrip] = useState<boolean>(
    activePortal ? activePortal.photo.nameDateRequired : true
  );
  const [candidateName, setCandidateName] = useState<string>('AARAV SHARMA');
  const [photoDate, setPhotoDate] = useState<string>('15-12-2026');
  const [paperFixStrength, setPaperFixStrength] = useState<number>(75);

  const [isProcessing, setIsProcessing] = useState(false);
  const [progressState, setProgressState] = useState<{ percent: number; stage: string }>({
    percent: 0,
    stage: 'Ready',
  });
  const [justCompletedMs, setJustCompletedMs] = useState<number | null>(null);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [outputBlob, setOutputBlob] = useState<Blob | null>(null);
  const [outDims, setOutDims] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [loadingSample, setLoadingSample] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewUrlRef = useRef<string | null>(null);
  const sourceUrlRef = useRef<string | null>(null);
  const processRunRef = useRef(0);

  useEffect(() => {
    if (activePortal) {
      setAddNameDateStrip(activePortal.photo.nameDateRequired);
    }
  }, [activePortal]);

  useEffect(() => {
    return () => {
      processRunRef.current++;
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
      if (sourceUrlRef.current) URL.revokeObjectURL(sourceUrlRef.current);
    };
  }, []);

  const handleLoadFile = (file: File) => {
    setErrorMsg(null);
    setJustCompletedMs(null);
    setOutputBlob(null);
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setPreviewUrl(null);

    if (sourceUrlRef.current) URL.revokeObjectURL(sourceUrlRef.current);
    const sUrl = URL.createObjectURL(file);
    sourceUrlRef.current = sUrl;
    setSourcePreviewUrl(sUrl);
    setSourceFile(file);
  };

  const loadSampleForPreset = async (targetPreset: ExamPresetId) => {
    setLoadingSample(true);
    setErrorMsg(null);
    try {
      const sample =
        targetPreset === 'passport'
          ? await createSamplePortraitFile()
          : await createSampleSignatureFile();
      handleLoadFile(sample);
    } catch {
      setErrorMsg('Could not generate sample file.');
    } finally {
      setLoadingSample(false);
    }
  };

  const processExamFile = async () => {
    if (!sourceFile) return;

    const runId = ++processRunRef.current;
    const startTime = performance.now();
    setIsProcessing(true);
    setJustCompletedMs(null);
    setErrorMsg(null);
    setProgressState({ percent: 0, stage: 'Initializing…' });
    await yieldFrame(16);

    const preset = examPresets.find((p) => p.id === presetId) ?? examPresets[0];

    try {
      setProgressState({ percent: 12, stage: 'Decoding image…' });
      await yieldFrame(16);

      const decoded = await decodeImageFast(sourceFile);
      let canvas: HTMLCanvasElement;

      try {
        if (processRunRef.current !== runId) return;

        setProgressState({ percent: 38, stage: 'Scaling & framing…' });
        await yieldFrame(16);

        let targetW = preset.defaultW;
        let targetH = preset.defaultH;

        if (preset.id === 'document') {
          const maxSide = 1200;
          const ratio = decoded.width / decoded.height;
          if (decoded.width >= decoded.height) {
            targetW = Math.min(maxSide, decoded.width);
            targetH = Math.round(targetW / ratio);
          } else {
            targetH = Math.min(maxSide, decoded.height);
            targetW = Math.round(targetH * ratio);
          }
        }

        canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas 2D context unavailable.');

        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';

        const srcRatio = decoded.width / decoded.height;

        if (preset.id === 'passport') {
          const stripHeight = addNameDateStrip ? Math.round(targetH * 0.165) : 0;
          const photoAreaH = targetH - stripHeight;
          const dstRatio = targetW / photoAreaH;

          let drawW = targetW;
          let drawH = photoAreaH;
          if (srcRatio > dstRatio) {
            drawH = photoAreaH;
            drawW = photoAreaH * srcRatio;
          } else {
            drawW = targetW;
            drawH = targetW / srcRatio;
          }
          const dx = (targetW - drawW) / 2;
          const dy = Math.min(0, (photoAreaH - drawH) * 0.25);

          ctx.save();
          ctx.beginPath();
          ctx.rect(0, 0, targetW, photoAreaH);
          ctx.clip();
          ctx.drawImage(
            decoded.source,
            0,
            0,
            decoded.width,
            decoded.height,
            dx,
            dy,
            drawW,
            drawH
          );
          ctx.restore();

          if (addNameDateStrip) {
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, photoAreaH, targetW, stripHeight);

            ctx.strokeStyle = '#0F172A';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(0, photoAreaH);
            ctx.lineTo(targetW, photoAreaH);
            ctx.stroke();

            const cleanName = candidateName.trim().toUpperCase() || 'CANDIDATE NAME';
            const cleanDate = photoDate.trim() || 'DD-MM-YYYY';

            ctx.fillStyle = '#0F172A';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';

            let fontSize = Math.round(stripHeight * 0.34);
            ctx.font = `700 ${fontSize}px sans-serif`;
            while (ctx.measureText(cleanName).width > targetW - 24 && fontSize > 11) {
              fontSize -= 1;
              ctx.font = `700 ${fontSize}px sans-serif`;
            }

            ctx.fillText(cleanName, targetW / 2, photoAreaH + stripHeight * 0.36);
            ctx.font = `600 ${Math.max(11, Math.round(stripHeight * 0.28))}px monospace`;
            ctx.fillText(`DOP: ${cleanDate}`, targetW / 2, photoAreaH + stripHeight * 0.72);
          }
        } else if (preset.id === 'signature') {
          const pad = 16;
          const innerW = targetW - pad * 2;
          const innerH = targetH - pad * 2;
          const innerRatio = innerW / innerH;
          let drawW = innerW;
          let drawH = innerH;
          if (srcRatio > innerRatio) {
            drawW = innerW;
            drawH = innerW / srcRatio;
          } else {
            drawH = innerH;
            drawW = innerH * srcRatio;
          }
          const dx = (targetW - drawW) / 2;
          const dy = (targetH - drawH) / 2;
          ctx.drawImage(
            decoded.source,
            0,
            0,
            decoded.width,
            decoded.height,
            dx,
            dy,
            drawW,
            drawH
          );
          if (paperFixStrength > 0) {
            setProgressState({ percent: 55, stage: 'Cleaning white paper…' });
            await yieldFrame(16);
            applyWhitePaperFix(canvas, paperFixStrength);
          }
        } else {
          ctx.drawImage(
            decoded.source,
            0,
            0,
            decoded.width,
            decoded.height,
            0,
            0,
            targetW,
            targetH
          );
          if (paperFixStrength > 0) {
            setProgressState({ percent: 55, stage: 'Enhancing document contrast…' });
            await yieldFrame(16);
            applyWhitePaperFix(canvas, paperFixStrength);
          }
        }
      } finally {
        decoded.release();
      }

      if (processRunRef.current !== runId) return;

      setProgressState({
        percent: 76,
        stage: `Optimizing to ${preset.rangeLabel}…`,
      });
      await yieldFrame(16);

      let result = await compressCanvasToTargetKB(
        canvas,
        'image/jpeg',
        preset.targetKB,
        preset.minKB
      );

      if (preset.minKB > 0 && result.blob.size < preset.minKB * 1024) {
        const highQ = await canvasToBlob(canvas, 'image/jpeg', 0.99);
        if (highQ.size >= preset.minKB * 1024 && highQ.size <= preset.maxKB * 1024) {
          result = { ...result, blob: highQ, qualityUsed: 0.99 };
        } else if (highQ.size < preset.minKB * 1024) {
          const upCanvas = document.createElement('canvas');
          upCanvas.width = Math.round(canvas.width * 1.35);
          upCanvas.height = Math.round(canvas.height * 1.35);
          const uctx = upCanvas.getContext('2d')!;
          uctx.imageSmoothingEnabled = true;
          uctx.imageSmoothingQuality = 'high';
          uctx.drawImage(canvas, 0, 0, upCanvas.width, upCanvas.height);
          const upRes = await compressCanvasToTargetKB(
            upCanvas,
            'image/jpeg',
            preset.maxKB - 2,
            preset.minKB
          );
          upCanvas.width = 0;
          upCanvas.height = 0;
          if (upRes.blob.size > result.blob.size && upRes.blob.size <= preset.maxKB * 1024) {
            result = upRes;
          }
        }
      }

      canvas.width = 0;
      canvas.height = 0;

      if (processRunRef.current !== runId) return;

      setProgressState({ percent: 100, stage: 'Portal Ready!' });
      await yieldFrame(16);

      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
      const nextUrl = URL.createObjectURL(result.blob);
      previewUrlRef.current = nextUrl;

      setPreviewUrl(nextUrl);
      setOutputBlob(result.blob);
      setOutDims({ w: result.width, h: result.height });
      setJustCompletedMs(Math.round(performance.now() - startTime));

      const base = sourceFile ? stripExtension(sourceFile.name) : 'exam-upload';
      recordProcessedOutput(result.blob, `${base}-${presetId}.jpg`, t.examKit.title);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to process exam image.');
    } finally {
      if (processRunRef.current === runId) {
        setIsProcessing(false);
      }
    }
  };

  const activePreset = examPresets.find((p) => p.id === presetId) ?? examPresets[0];
  const outputKB = outputBlob ? outputBlob.size / 1024 : 0;
  const isInPortalRange =
    outputBlob !== null &&
    outputKB <= activePreset.maxKB &&
    (activePreset.minKB === 0 || outputKB >= activePreset.minKB);

  const handleDownload = () => {
    if (!outputBlob) return;
    const base = sourceFile ? stripExtension(sourceFile.name) : 'exam-upload';
    downloadBlob(outputBlob, `${base}-${presetId}.jpg`, { toolLabel: t.examKit.title });
  };

  return (
    <ToolShell
      toolId="exam-kit"
      title={t.examKit.title}
      subtitle={t.examKit.subtitle}
      accentColor="amber"
      onBack={onBack}
      onLoadSample={() => loadSampleForPreset(presetId)}
      sampleLabel={
        presetId === 'passport' ? t.examKit.trySamplePhoto : t.examKit.trySampleSignature
      }
      loadingSample={loadingSample}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleLoadFile(f);
          e.target.value = '';
        }}
      />

      {/* Loaded Portal Preset Strip (when launched from /exam-presets) */}
      {activePortal && (
        <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-2.5 min-w-0">
            <GraduationCap className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5 sm:mt-0" />
            <div className="min-w-0 text-xs sm:text-sm">
              <span className="font-semibold text-slate-900 dark:text-white">
                {t.examKit.loadedPreset}: {activePortal.name}
              </span>
              <span className="text-slate-600 dark:text-slate-300 ml-2 font-mono text-[11px] sm:text-xs">
                {activePreset.defaultW}×{activePreset.defaultH || 'auto'} px · {activePreset.rangeLabel}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {onOpenPresets && (
              <button
                type="button"
                onClick={onOpenPresets}
                className="min-h-[36px] px-3 py-1.5 rounded-lg border border-amber-500/40 bg-white/80 dark:bg-[#131A2A] text-xs font-semibold text-amber-700 dark:text-amber-300 hover:bg-amber-500/15 whitespace-nowrap"
              >
                {t.examKit.switchPortal}
              </button>
            )}
            {onClearPortal && (
              <button
                type="button"
                onClick={onClearPortal}
                className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-[#131A2A] text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1 whitespace-nowrap"
              >
                <RotateCcw className="w-3 h-3" />
                <span>{t.examKit.resetDefault}</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* One-Tap Portal Presets */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {examPresets.map((preset) => {
          const active = preset.id === presetId;
          const Icon =
            preset.id === 'passport'
              ? UserSquare2
              : preset.id === 'signature'
              ? PenTool
              : FileCheck2;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => setPresetId(preset.id)}
              className={`min-h-[72px] rounded-2xl p-4 border text-left transition-all active:scale-95 ${
                active
                  ? 'border-amber-500 bg-amber-500/12 dark:bg-amber-500/15'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A2A] hover:border-amber-500/40'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      active ? 'text-amber-600 dark:text-amber-400' : 'text-slate-500 dark:text-slate-400'
                    }`}
                  />
                  <span className="font-display font-bold text-sm text-slate-900 dark:text-white truncate">
                    {preset.label}
                  </span>
                </div>
                <span className="font-mono text-xs font-semibold text-amber-600 dark:text-amber-400 whitespace-nowrap shrink-0">
                  {preset.rangeLabel}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
                {preset.description}
              </p>
            </button>
          );
        })}
      </div>

      {!sourceFile ? (
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const f = e.dataTransfer.files?.[0];
            if (f) handleLoadFile(f);
          }}
          className="rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-white/60 dark:bg-[#131A2A]/60 p-8 text-center"
        >
          <div className="flex flex-col items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <Upload className="w-6 h-6" />
            </div>
            <div>
              <p className="font-display font-semibold text-base text-slate-900 dark:text-white">
                {t.examKit.uploadPrefix} {activePreset.label}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {t.examKit.uploadHint}
              </p>
            </div>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm inline-flex items-center gap-2 transition-all active:scale-95"
            >
              <ImagePlus className="w-4 h-4" />
              <span>{t.examKit.selectPhoto}</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {isProcessing && (
            <ProcessingProgressBar
              percent={progressState.percent}
              stage={progressState.stage}
              accentColor="amber"
            />
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Options Column */}
            <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#131A2A] border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-5">
              {presetId === 'passport' && (
                <div className="space-y-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-slate-900 dark:text-white">
                        {t.examKit.addNameDateStrip}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {t.examKit.addNameDateDesc}
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={addNameDateStrip}
                      onClick={() => setAddNameDateStrip((v) => !v)}
                      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                        addNameDateStrip ? 'bg-amber-500' : 'bg-slate-300 dark:bg-slate-700'
                      }`}
                    >
                      <span
                        className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                          addNameDateStrip ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>

                  {addNameDateStrip && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3 pt-1">
                      <div>
                        <label
                          htmlFor="exam-name"
                          className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
                        >
                          {t.examKit.candidateName}
                        </label>
                        <input
                          id="exam-name"
                          type="text"
                          maxLength={32}
                          value={candidateName}
                          onChange={(e) => setCandidateName(e.target.value)}
                          placeholder="e.g. AARAV SHARMA"
                          className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F19] px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="exam-date"
                          className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
                        >
                          {t.examKit.photoDate}
                        </label>
                        <input
                          id="exam-date"
                          type="text"
                          maxLength={20}
                          value={photoDate}
                          onChange={(e) => setPhotoDate(e.target.value)}
                          placeholder="DD-MM-YYYY"
                          className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F19] px-3 py-2 font-mono text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {presetId !== 'passport' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <label
                        htmlFor="paper-fixer"
                        className="text-sm font-semibold text-slate-900 dark:text-white"
                      >
                        {t.examKit.paperFixer}
                      </label>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {t.examKit.paperFixerDesc}
                      </p>
                    </div>
                    <span className="font-mono text-sm font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                      {paperFixStrength}%
                    </span>
                  </div>
                  <input
                    id="paper-fixer"
                    type="range"
                    min={0}
                    max={100}
                    value={paperFixStrength}
                    onChange={(e) => setPaperFixStrength(Number(e.target.value))}
                    className="pv-slider w-full bg-slate-200 dark:bg-slate-800"
                  />
                  <div className="flex justify-between text-[11px] font-mono text-slate-500">
                    <span>0% (Original)</span>
                    <span>75% (Crisp White)</span>
                    <span>100% (Max Ink)</span>
                  </div>
                </div>
              )}

              <div className="space-y-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={processExamFile}
                  disabled={isProcessing}
                  className="min-h-[48px] w-full rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm inline-flex items-center justify-center gap-2 transition-all active:scale-95 disabled:opacity-60"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>
                    {isProcessing
                      ? t.examKit.generatingBtn
                      : outputBlob
                      ? `${t.examKit.regenerateBtn} ${activePreset.label}`
                      : `${t.examKit.generateBtn} ${activePreset.label}`}
                  </span>
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[44px] flex-1 rounded-xl border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all active:scale-95"
                  >
                    {t.examKit.changePhoto}
                  </button>
                  {outputBlob && (
                    <button
                      type="button"
                      onClick={handleDownload}
                      disabled={isProcessing}
                      className="min-h-[44px] flex-1 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm inline-flex items-center justify-center gap-2 transition-all active:scale-95 disabled:opacity-60"
                    >
                      <Download className="w-4 h-4" />
                      <span>{t.examKit.downloadJpg}</span>
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Preview Column */}
            <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#131A2A] border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                {justCompletedMs !== null && !isProcessing ? (
                  <CompletionBadge
                    title={
                      isInPortalRange
                        ? `Portal Compliant (${activePreset.rangeLabel})`
                        : `Ready (${activePreset.rangeLabel} target)`
                    }
                    subtitle={`Processed in ${(justCompletedMs / 1000).toFixed(2)}s`}
                  />
                ) : (
                  <div className="flex items-center gap-2">
                    <CheckCircle2
                      className={`w-4 h-4 shrink-0 ${
                        outputBlob ? 'text-emerald-500' : 'text-amber-500'
                      }`}
                    />
                    <span className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
                      {outputBlob ? activePreset.label : `Original Preview · ${sourceFile.name}`}
                    </span>
                  </div>
                )}
                <span className="font-mono text-xs font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
                  {outputBlob
                    ? `${formatBytes(outputBlob.size)} · ${outDims.w} × ${outDims.h} px`
                    : `${formatBytes(sourceFile.size)} · Pending`}
                </span>
              </div>

              <div className="rounded-xl bg-slate-100 dark:bg-[#0B0F19] border border-slate-200 dark:border-slate-800 p-4 flex items-center justify-center min-h-[280px]">
                {(previewUrl || sourcePreviewUrl) && (
                  <img
                    src={previewUrl ?? sourcePreviewUrl ?? undefined}
                    alt={`${activePreset.label} preview`}
                    className="max-h-[380px] w-auto rounded-md shadow-md border border-slate-300/60 dark:border-slate-700/60"
                  />
                )}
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

export default ExamKitTool;
