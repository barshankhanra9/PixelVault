import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Download, ImagePlus, Play, Sparkles, Upload } from 'lucide-react';
import { CompletionBadge } from '../components/CompletionBadge';
import { ProcessingProgressBar } from '../components/ProcessingProgressBar';
import { ToolShell } from '../components/ToolShell';
import {
  canvasToBlob,
  decodeImageFast,
  downloadBlob,
  formatBytes,
  getExtensionForMime,
  stripExtension,
  yieldFrame,
} from '../utils/fileUtils';
import { createSamplePhotoFile } from '../utils/sampleGenerator';

type AspectPresetId = 'original' | 'ig-4-5' | 'story-9-16' | 'yt-16-9' | 'square-1-1';
type OutputMime = 'image/jpeg' | 'image/png' | 'image/webp';
type BackdropFillMode = 'blur' | 'white' | 'black' | 'dominant' | 'custom';

interface AspectPreset {
  id: AspectPresetId;
  label: string;
  ratioLabel: string;
  width: number;
  height: number;
}

const ASPECT_PRESETS: AspectPreset[] = [
  { id: 'ig-4-5', label: 'Instagram', ratioLabel: '4:5', width: 1080, height: 1350 },
  { id: 'story-9-16', label: 'Story / Reel', ratioLabel: '9:16', width: 1080, height: 1920 },
  { id: 'yt-16-9', label: 'YouTube', ratioLabel: '16:9', width: 1920, height: 1080 },
  { id: 'square-1-1', label: 'Square', ratioLabel: '1:1', width: 1080, height: 1080 },
  { id: 'original', label: 'Original Ratio', ratioLabel: 'Free', width: 0, height: 0 },
];

interface SocialCropperToolProps {
  onBack: () => void;
}

function drawBlurredBackdrop(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  srcW: number,
  srcH: number,
  targetW: number,
  targetH: number,
  blurPx: number
) {
  const scaleFactor = Math.max(16, Math.round(96 - blurPx * 1.4));
  const smallW = Math.max(24, Math.round((targetW / targetH) * scaleFactor));
  const smallH = Math.max(24, scaleFactor);

  const off = document.createElement('canvas');
  off.width = smallW;
  off.height = smallH;
  const octx = off.getContext('2d');
  if (!octx) return;

  const imgRatio = srcW / srcH;
  const targetRatio = smallW / smallH;
  let drawW = smallW;
  let drawH = smallH;
  let dx = 0;
  let dy = 0;

  if (imgRatio > targetRatio) {
    drawW = smallH * imgRatio;
    dx = (smallW - drawW) / 2;
  } else {
    drawH = smallW / imgRatio;
    dy = (smallH - drawH) / 2;
  }

  octx.imageSmoothingEnabled = true;
  octx.imageSmoothingQuality = 'high';
  octx.drawImage(source, 0, 0, srcW, srcH, dx, dy, drawW, drawH);

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  if ('filter' in ctx) {
    ctx.filter = `blur(${Math.round(blurPx * 0.6)}px)`;
  }
  ctx.drawImage(off, -20, -20, targetW + 40, targetH + 40);
  ctx.restore();

  off.width = 0;
  off.height = 0;

  ctx.fillStyle = 'rgba(11, 15, 25, 0.25)';
  ctx.fillRect(0, 0, targetW, targetH);
}

function toHexByte(n: number): string {
  return Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
}

function extractDominantColor(source: CanvasImageSource, srcW: number, srcH: number): string {
  const sampleSize = 32;
  const off = document.createElement('canvas');
  off.width = sampleSize;
  off.height = sampleSize;
  const octx = off.getContext('2d');
  if (!octx) return '#1E293B';

  octx.drawImage(source, 0, 0, srcW, srcH, 0, 0, sampleSize, sampleSize);
  const data = octx.getImageData(0, 0, sampleSize, sampleSize).data;
  off.width = 0;
  off.height = 0;

  const buckets = new Map<number, { weight: number; rSum: number; gSum: number; bSum: number }>();
  let totalR = 0;
  let totalG = 0;
  let totalB = 0;
  let count = 0;

  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3];
    if (a < 128) continue;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    totalR += r;
    totalG += g;
    totalB += b;
    count++;

    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const sat = maxC - minC;
    const weight = sat > 24 ? 2.2 : 1.0;
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const existing = buckets.get(key);
    if (existing) {
      existing.weight += weight;
      existing.rSum += r * weight;
      existing.gSum += g * weight;
      existing.bSum += b * weight;
    } else {
      buckets.set(key, { weight, rSum: r * weight, gSum: g * weight, bSum: b * weight });
    }
  }

  if (count === 0) return '#0B0F19';

  let best: { weight: number; rSum: number; gSum: number; bSum: number } | null = null;
  for (const b of buckets.values()) {
    if (!best || b.weight > best.weight) best = b;
  }

  if (best && best.weight > 0) {
    return `#${toHexByte(best.rSum / best.weight)}${toHexByte(best.gSum / best.weight)}${toHexByte(best.bSum / best.weight)}`;
  }
  return `#${toHexByte(totalR / count)}${toHexByte(totalG / count)}${toHexByte(totalB / count)}`;
}

const SocialCropperTool: React.FC<SocialCropperToolProps> = ({ onBack }) => {
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [sourcePreviewUrl, setSourcePreviewUrl] = useState<string | null>(null);
  const [naturalDims, setNaturalDims] = useState<{ w: number; h: number }>({ w: 0, h: 0 });

  const [presetId, setPresetId] = useState<AspectPresetId>('ig-4-5');
  const [noCropBlur, setNoCropBlur] = useState<boolean>(true);
  const [backdropMode, setBackdropMode] = useState<BackdropFillMode>('blur');
  const [customBgColor, setCustomBgColor] = useState<string>('#6366F1');
  const [dominantColor, setDominantColor] = useState<string>('#1E293B');
  const [blurAmount, setBlurAmount] = useState<number>(28);
  const [panX, setPanX] = useState<number>(0);
  const [panY, setPanY] = useState<number>(0);
  const [outputMime, setOutputMime] = useState<OutputMime>('image/jpeg');
  const [quality, setQuality] = useState<number>(90);

  const [isProcessing, setIsProcessing] = useState(false);
  const [progressState, setProgressState] = useState<{ percent: number; stage: string }>({
    percent: 0,
    stage: 'Idle',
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
  const renderRunRef = useRef(0);

  useEffect(() => {
    return () => {
      renderRunRef.current++;
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
      if (sourceUrlRef.current) URL.revokeObjectURL(sourceUrlRef.current);
    };
  }, []);

  const handleLoadFile = async (file: File) => {
    setErrorMsg(null);
    setPanX(0);
    setPanY(0);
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

    try {
      const dec = await decodeImageFast(file);
      setNaturalDims({ w: dec.width, h: dec.height });
      setDominantColor(extractDominantColor(dec.source, dec.width, dec.height));
      dec.release();
    } catch {
      // ignore dim probe
    }
  };

  const handleTrySample = async () => {
    setLoadingSample(true);
    try {
      const sample = await createSamplePhotoFile('pixelvault_social_sample.png');
      await handleLoadFile(sample);
    } catch {
      setErrorMsg('Failed to generate sample image.');
    } finally {
      setLoadingSample(false);
    }
  };

  const renderOutput = async () => {
    if (!sourceFile) return;

    const runId = ++renderRunRef.current;
    const startTime = performance.now();
    setIsProcessing(true);
    setJustCompletedMs(null);
    setErrorMsg(null);
    setProgressState({ percent: 0, stage: 'Initializing…' });
    await yieldFrame(16);

    try {
      setProgressState({ percent: 15, stage: 'Decoding full-resolution source…' });
      await yieldFrame(16);

      const decoded = await decodeImageFast(sourceFile);
      let canvas: HTMLCanvasElement;
      let targetW: number;
      let targetH: number;

      try {
        if (renderRunRef.current !== runId) return;

        const natW = decoded.width;
        const natH = decoded.height;
        setNaturalDims({ w: natW, h: natH });

        const preset = ASPECT_PRESETS.find((p) => p.id === presetId) ?? ASPECT_PRESETS[0];
        targetW = preset.id === 'original' ? natW : preset.width;
        targetH = preset.id === 'original' ? natH : preset.height;

        setProgressState({ percent: 45, stage: `Framing ${targetW} × ${targetH} px…` });
        await yieldFrame(16);

        canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas 2D context unavailable.');

        if (outputMime === 'image/jpeg') {
          ctx.fillStyle = '#090D16';
          ctx.fillRect(0, 0, targetW, targetH);
        }

        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';

        const srcRatio = natW / natH;
        const dstRatio = targetW / targetH;

        if (preset.id === 'original') {
          ctx.drawImage(decoded.source, 0, 0, natW, natH, 0, 0, targetW, targetH);
        } else if (noCropBlur) {
          let fitW = targetW;
          let fitH = targetH;
          if (srcRatio > dstRatio) {
            fitW = targetW;
            fitH = targetW / srcRatio;
          } else {
            fitH = targetH;
            fitW = targetH * srcRatio;
          }
          const x = (targetW - fitW) / 2;
          const y = (targetH - fitH) / 2;

          if (backdropMode === 'blur') {
            drawBlurredBackdrop(ctx, decoded.source, natW, natH, targetW, targetH, blurAmount);
            ctx.save();
            ctx.shadowColor = 'rgba(0,0,0,0.45)';
            ctx.shadowBlur = 32;
            ctx.drawImage(decoded.source, 0, 0, natW, natH, x, y, fitW, fitH);
            ctx.restore();
          } else {
            const fillHex =
              backdropMode === 'white'
                ? '#FFFFFF'
                : backdropMode === 'black'
                ? '#000000'
                : backdropMode === 'dominant'
                ? extractDominantColor(decoded.source, natW, natH)
                : customBgColor;
            ctx.fillStyle = fillHex;
            ctx.fillRect(0, 0, targetW, targetH);
            ctx.drawImage(decoded.source, 0, 0, natW, natH, x, y, fitW, fitH);
          }
        } else {
          let cropW = natW;
          let cropH = natH;
          if (srcRatio > dstRatio) {
            cropH = natH;
            cropW = natH * dstRatio;
          } else {
            cropW = natW;
            cropH = natW / dstRatio;
          }
          const maxShiftX = Math.max(0, natW - cropW);
          const maxShiftY = Math.max(0, natH - cropH);
          const sx = maxShiftX / 2 + (panX / 100) * (maxShiftX / 2);
          const sy = maxShiftY / 2 + (panY / 100) * (maxShiftY / 2);

          ctx.drawImage(decoded.source, sx, sy, cropW, cropH, 0, 0, targetW, targetH);
        }
      } finally {
        decoded.release();
      }

      if (renderRunRef.current !== runId) return;

      setProgressState({ percent: 80, stage: 'Encoding high-resolution image…' });
      await yieldFrame(16);

      const blob = await canvasToBlob(
        canvas,
        outputMime,
        outputMime === 'image/png' ? undefined : quality / 100
      );
      canvas.width = 0;
      canvas.height = 0;

      if (renderRunRef.current !== runId) return;

      setProgressState({ percent: 100, stage: 'Complete!' });
      await yieldFrame(16);

      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
      const nextUrl = URL.createObjectURL(blob);
      previewUrlRef.current = nextUrl;

      setPreviewUrl(nextUrl);
      setOutputBlob(blob);
      setOutDims({ w: targetW, h: targetH });
      setJustCompletedMs(Math.round(performance.now() - startTime));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not render cropped image.');
    } finally {
      if (renderRunRef.current === runId) {
        setIsProcessing(false);
      }
    }
  };

  const handleDownload = () => {
    if (!outputBlob || !sourceFile) return;
    const ext = getExtensionForMime(outputMime);
    const suffix = presetId === 'original' ? 'converted' : presetId;
    downloadBlob(outputBlob, `${stripExtension(sourceFile.name)}-${suffix}.${ext}`);
  };

  return (
    <ToolShell
      toolId="social-cropper"
      title="Social Cropper & Format Converter"
      subtitle="Full-resolution natural crop coordinates, format conversion & No-Crop blurred backdrop."
      accentColor="violet"
      onBack={onBack}
      onLoadSample={handleTrySample}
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

      {!sourceFile ? (
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const f = e.dataTransfer.files?.[0];
            if (f) handleLoadFile(f);
          }}
          className="rounded-2xl border-2 border-dashed border-[#E2E8F0] dark:border-white/[0.12] bg-white dark:bg-[#111623] p-8 sm:p-12 text-center shadow-sm dark:shadow-none transition-colors hover:border-violet-500/60"
        >
          <div className="flex flex-col items-center gap-3.5 max-w-md mx-auto">
            <div className="w-12 h-12 rounded-[12px] bg-violet-500/[0.12] text-violet-600 dark:text-violet-400 flex items-center justify-center">
              <Upload className="w-6 h-6" strokeWidth={1.75} />
            </div>
            <div>
              <p className="font-display font-semibold text-base text-slate-900 dark:text-white tracking-[-0.02em]">
                Upload an image to crop or convert
              </p>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                Configure aspect ratio, backdrop blur, and output format before generating.
              </p>
            </div>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-violet-500 hover:bg-violet-400 text-white font-semibold text-sm inline-flex items-center gap-2 transition-all active:scale-[0.98] shadow-sm shadow-violet-500/20"
            >
              <ImagePlus className="w-4 h-4" strokeWidth={1.75} />
              <span>Choose Image</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Zone 1: Preview Stage */}
          <div className="lg:col-span-7 space-y-5">
            {isProcessing && (
              <ProcessingProgressBar
                percent={progressState.percent}
                stage={progressState.stage}
                accentColor="violet"
              />
            )}

            <div className="rounded-2xl bg-white dark:bg-[#111623] border border-[#E2E8F0] dark:border-white/[0.08] shadow-sm dark:shadow-none p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                {justCompletedMs !== null && !isProcessing ? (
                  <CompletionBadge
                    title="Full-Res Frame Ready"
                    subtitle={`Source ${naturalDims.w}×${naturalDims.h} · ${(justCompletedMs / 1000).toFixed(2)}s`}
                  />
                ) : (
                  <span className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                    Original Preview · {sourceFile.name}
                  </span>
                )}
                <span className="font-mono text-xs tabular-nums whitespace-nowrap text-slate-500 dark:text-slate-400">
                  {outputBlob
                    ? `${outDims.w} × ${outDims.h} px · ${formatBytes(outputBlob.size)}`
                    : `${naturalDims.w || '—'} × ${naturalDims.h || '—'} px · ${formatBytes(sourceFile.size)}`}
                </span>
              </div>

              <div className="rounded-xl bg-[#F8FAFC] dark:bg-[#090D16] border border-[#E2E8F0] dark:border-white/[0.08] p-3 flex items-center justify-center min-h-[300px] sm:min-h-[380px]">
                {(previewUrl || sourcePreviewUrl) && (
                  <img
                    src={previewUrl ?? sourcePreviewUrl ?? undefined}
                    alt="Social crop preview"
                    className="max-h-[420px] w-auto rounded-lg object-contain shadow-md"
                  />
                )}
              </div>
            </div>
          </div>

          {/* Zone 2: Control Dock */}
          <div className="lg:col-span-5 lg:sticky lg:top-20 rounded-2xl bg-white dark:bg-[#111623] border border-[#E2E8F0] dark:border-white/[0.08] shadow-sm dark:shadow-none p-4 sm:p-5 space-y-5">
            <div className="space-y-2.5">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Aspect Ratio Preset
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 gap-2">
                {ASPECT_PRESETS.map((preset) => {
                  const active = preset.id === presetId;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setPresetId(preset.id)}
                      className={`min-h-[44px] px-3 py-2 rounded-xl border text-left transition-all active:scale-[0.98] ${
                        active
                          ? 'border-violet-500 bg-violet-500/[0.12] text-violet-700 dark:text-violet-300'
                          : 'border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] hover:bg-slate-100 dark:hover:bg-[#182032] text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <div className="text-xs font-semibold">{preset.label}</div>
                      <div className="font-mono text-[11px] opacity-75 tabular-nums">{preset.ratioLabel}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {presetId !== 'original' && (
              <div className="space-y-3 pt-3 border-t border-[#E2E8F0] dark:border-white/[0.08]">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-violet-500" strokeWidth={1.75} />
                      <span>No-Crop Full Photo Frame</span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Keep 100% of your photo visible over blur or solid colors
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={noCropBlur}
                    onClick={() => setNoCropBlur((v) => !v)}
                    className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                      noCropBlur ? 'bg-violet-500' : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                        noCropBlur ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                {noCropBlur ? (
                  <div className="space-y-3">
                    <div className="space-y-1.5">
                      <span className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                        Background Fill
                      </span>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                        <button
                          type="button"
                          onClick={() => setBackdropMode('blur')}
                          className={`min-h-[38px] px-2.5 py-1.5 rounded-xl border text-xs font-semibold transition-all active:scale-[0.98] ${
                            backdropMode === 'blur'
                              ? 'border-violet-500 bg-violet-500/[0.12] text-violet-700 dark:text-violet-300'
                              : 'border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          Blurred
                        </button>
                        <button
                          type="button"
                          onClick={() => setBackdropMode('white')}
                          className={`min-h-[38px] px-2.5 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] ${
                            backdropMode === 'white'
                              ? 'border-violet-500 bg-violet-500/[0.12] text-violet-700 dark:text-violet-300'
                              : 'border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          <span className="w-3 h-3 rounded-full bg-white border border-slate-300 shrink-0" />
                          <span>Pure White</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setBackdropMode('black')}
                          className={`min-h-[38px] px-2.5 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] ${
                            backdropMode === 'black'
                              ? 'border-violet-500 bg-violet-500/[0.12] text-violet-700 dark:text-violet-300'
                              : 'border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          <span className="w-3 h-3 rounded-full bg-black border border-slate-600 shrink-0" />
                          <span>Pitch Black</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setBackdropMode('dominant')}
                          className={`min-h-[38px] px-2.5 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] ${
                            backdropMode === 'dominant'
                              ? 'border-violet-500 bg-violet-500/[0.12] text-violet-700 dark:text-violet-300'
                              : 'border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          <span
                            className="w-3 h-3 rounded-full border border-slate-400/60 shrink-0"
                            style={{ backgroundColor: dominantColor }}
                          />
                          <span>Auto Color</span>
                        </button>
                        <label
                          className={`min-h-[38px] px-2.5 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all sm:col-span-2 ${
                            backdropMode === 'custom'
                              ? 'border-violet-500 bg-violet-500/[0.12] text-violet-700 dark:text-violet-300'
                              : 'border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          <input
                            type="color"
                            value={customBgColor}
                            onChange={(e) => {
                              setCustomBgColor(e.target.value);
                              setBackdropMode('custom');
                            }}
                            aria-label="Custom background color picker"
                            className="w-4 h-4 rounded border-0 bg-transparent p-0 cursor-pointer shrink-0"
                          />
                          <span>Custom</span>
                          <span className="font-mono text-[10px] opacity-75 uppercase">
                            {customBgColor}
                          </span>
                        </label>
                      </div>
                    </div>

                    {backdropMode === 'blur' && (
                      <div className="space-y-1.5">
                        <div className="flex justify-between text-xs text-slate-600 dark:text-slate-400">
                          <span>Backdrop Blur</span>
                          <span className="font-mono tabular-nums">{blurAmount}px</span>
                        </div>
                        <input
                          type="range"
                          min={8}
                          max={44}
                          value={blurAmount}
                          onChange={(e) => setBlurAmount(Number(e.target.value))}
                          className="pv-slider w-full bg-slate-200 dark:bg-slate-800"
                        />
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs text-slate-600 dark:text-slate-400">
                        <span>Pan X</span>
                        <span className="font-mono tabular-nums">{panX}%</span>
                      </div>
                      <input
                        type="range"
                        min={-100}
                        max={100}
                        value={panX}
                        onChange={(e) => setPanX(Number(e.target.value))}
                        className="pv-slider w-full bg-slate-200 dark:bg-slate-800"
                      />
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs text-slate-600 dark:text-slate-400">
                        <span>Pan Y</span>
                        <span className="font-mono tabular-nums">{panY}%</span>
                      </div>
                      <input
                        type="range"
                        min={-100}
                        max={100}
                        value={panY}
                        onChange={(e) => setPanY(Number(e.target.value))}
                        className="pv-slider w-full bg-slate-200 dark:bg-slate-800"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="space-y-3 pt-3 border-t border-[#E2E8F0] dark:border-white/[0.08]">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Convert Output Format
              </label>
              <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#F8FAFC] dark:bg-[#090D16] border border-[#E2E8F0] dark:border-white/[0.08]">
                {(
                  [
                    { mime: 'image/jpeg' as OutputMime, label: 'JPG' },
                    { mime: 'image/png' as OutputMime, label: 'PNG' },
                    { mime: 'image/webp' as OutputMime, label: 'WebP' },
                  ] as const
                ).map((fmt) => {
                  const active = outputMime === fmt.mime;
                  return (
                    <button
                      key={fmt.mime}
                      type="button"
                      onClick={() => setOutputMime(fmt.mime)}
                      className={`relative min-h-[38px] rounded-lg text-xs font-semibold transition-colors ${
                        active
                          ? 'text-white'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="social-format-pill"
                          transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                          className="absolute inset-0 rounded-lg bg-violet-500 shadow-sm"
                        />
                      )}
                      <span className="relative z-10">{fmt.label}</span>
                    </button>
                  );
                })}
              </div>

              {outputMime !== 'image/png' && (
                <div className="space-y-1">
                  <div className="flex justify-between text-xs text-slate-600 dark:text-slate-400">
                    <span>Export Quality</span>
                    <span className="font-mono tabular-nums">{quality}%</span>
                  </div>
                  <input
                    type="range"
                    min={40}
                    max={100}
                    value={quality}
                    onChange={(e) => setQuality(Number(e.target.value))}
                    className="pv-slider w-full bg-slate-200 dark:bg-slate-800"
                  />
                </div>
              )}
            </div>

            <div className="space-y-2.5 pt-3 border-t border-[#E2E8F0] dark:border-white/[0.08]">
              <button
                type="button"
                onClick={renderOutput}
                disabled={isProcessing}
                className="min-h-[48px] w-full rounded-xl bg-violet-500 hover:bg-violet-400 text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-60 shadow-sm shadow-violet-500/20"
              >
                <Play className="w-4 h-4 fill-current" strokeWidth={1.75} />
                <span>
                  {isProcessing
                    ? 'Rendering Frame…'
                    : outputBlob
                    ? 'Re-Apply Crop & Convert'
                    : 'Apply Crop & Convert'}
                </span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[44px] flex-1 rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#182032] transition-all active:scale-[0.98]"
                >
                  Replace Image
                </button>
                {outputBlob && (
                  <button
                    type="button"
                    onClick={handleDownload}
                    disabled={isProcessing}
                    className="min-h-[44px] flex-1 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-60"
                  >
                    <Download className="w-4 h-4" strokeWidth={1.75} />
                    <span>Download</span>
                  </button>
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

export default SocialCropperTool;
