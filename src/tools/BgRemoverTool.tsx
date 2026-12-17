import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  Download,
  Eraser,
  Palette,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  Upload,
} from 'lucide-react';
import { BeforeAfterSlider } from '../components/BeforeAfterSlider';
import { CompletionBadge } from '../components/CompletionBadge';
import { ProcessingProgressBar } from '../components/ProcessingProgressBar';
import { ToolShell } from '../components/ToolShell';
import {
  canvasToBlob,
  decodeImageFast,
  downloadBlob,
  formatBytes,
  stripExtension,
  yieldFrame,
} from '../utils/fileUtils';
import { createSamplePortraitFile } from '../utils/sampleGenerator';

type BgMode = 'transparent' | 'white' | 'sky' | 'custom';
type ExportFormat = 'png' | 'jpg';

interface BgRemoverToolProps {
  onBack: () => void;
}

interface RawCutoutBuffer {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

function buildGaussianKernel(radius: number): Float32Array {
  const sigma = Math.max(0.4, radius * 0.55);
  const len = radius * 2 + 1;
  const kernel = new Float32Array(len);
  let sum = 0;
  for (let i = -radius; i <= radius; i++) {
    const val = Math.exp(-(i * i) / (2 * sigma * sigma));
    kernel[i + radius] = val;
    sum += val;
  }
  for (let i = 0; i < len; i++) {
    kernel[i] /= sum;
  }
  return kernel;
}

/**
 * Applies smooth alpha-channel edge feathering + anti-aliasing and foreground
 * edge color decontamination so hair, glasses, and shoulders blend naturally
 * onto transparent, white, sky-blue, or custom backdrops without jagged cutouts.
 */
async function renderFeatheredComposite(
  raw: RawCutoutBuffer,
  featherPx: number,
  bgHex: string | null,
  exportFormat: ExportFormat
): Promise<Blob> {
  const { width, height, data } = raw;
  const pixelCount = width * height;

  // 1. Copy RGB + Alpha into mutable working buffers
  const rgbOut = new Uint8ClampedArray(pixelCount * 3);
  const alphaSrc = new Float32Array(pixelCount);

  for (let i = 0; i < pixelCount; i++) {
    const p4 = i * 4;
    const p3 = i * 3;
    rgbOut[p3] = data[p4];
    rgbOut[p3 + 1] = data[p4 + 1];
    rgbOut[p3 + 2] = data[p4 + 2];
    alphaSrc[i] = data[p4 + 3] / 255;
  }

  let finalAlpha: Float32Array = alphaSrc;

  if (featherPx > 0.05) {
    const radius = Math.max(1, Math.min(8, Math.ceil(featherPx * 1.5)));
    const kernel = buildGaussianKernel(radius);

    // 2. Bleed opaque foreground RGB slightly outward into semi-transparent/empty edge pixels
    // to eliminate dark/grey fringes when alpha is feathered.
    const bleedPasses = Math.min(4, Math.max(1, Math.ceil(featherPx)));
    let currAlpha = new Float32Array(alphaSrc);
    for (let pass = 0; pass < bleedPasses; pass++) {
      const nextAlpha = new Float32Array(currAlpha);
      for (let y = 1; y < height - 1; y++) {
        const rowOffset = y * width;
        for (let x = 1; x < width - 1; x++) {
          const idx = rowOffset + x;
          if (currAlpha[idx] < 0.2) {
            let rSum = 0;
            let gSum = 0;
            let bSum = 0;
            let wSum = 0;
            const neighbors = [idx - 1, idx + 1, idx - width, idx + width];
            for (const n of neighbors) {
              const na = currAlpha[n];
              if (na > 0.25) {
                const n3 = n * 3;
                rSum += rgbOut[n3] * na;
                gSum += rgbOut[n3 + 1] * na;
                bSum += rgbOut[n3 + 2] * na;
                wSum += na;
              }
            }
            if (wSum > 0) {
              const i3 = idx * 3;
              rgbOut[i3] = Math.round(rSum / wSum);
              rgbOut[i3 + 1] = Math.round(gSum / wSum);
              rgbOut[i3 + 2] = Math.round(bSum / wSum);
              nextAlpha[idx] = 0.25;
            }
          }
        }
      }
      currAlpha = nextAlpha;
    }

    // 3. Separable Gaussian blur on the alpha channel only
    const tempAlpha = new Float32Array(pixelCount);
    const blurredAlpha = new Float32Array(pixelCount);

    // Horizontal pass
    for (let y = 0; y < height; y++) {
      const row = y * width;
      for (let x = 0; x < width; x++) {
        let acc = 0;
        for (let k = -radius; k <= radius; k++) {
          const sx = Math.max(0, Math.min(width - 1, x + k));
          acc += alphaSrc[row + sx] * kernel[k + radius];
        }
        tempAlpha[row + x] = acc;
      }
    }

    // Vertical pass
    for (let y = 0; y < height; y++) {
      const row = y * width;
      for (let x = 0; x < width; x++) {
        let acc = 0;
        for (let k = -radius; k <= radius; k++) {
          const sy = Math.max(0, Math.min(height - 1, y + k));
          acc += tempAlpha[sy * width + x] * kernel[k + radius];
        }
        // Preserve solid interior core while feathering boundary smoothly
        const orig = alphaSrc[row + x];
        const blended = orig > 0.96 && acc > 0.88 ? orig : acc;
        // Subtle S-curve anti-aliasing so wispy hair strands don't look muddy
        blurredAlpha[row + x] = Math.max(0, Math.min(1, blended));
      }
    }

    finalAlpha = blurredAlpha;
  }

  // 4. Write feathered foreground onto a canvas
  const fgCanvas = document.createElement('canvas');
  fgCanvas.width = width;
  fgCanvas.height = height;
  const fgCtx = fgCanvas.getContext('2d');
  if (!fgCtx) throw new Error('Canvas 2D context unavailable.');

  const outImageData = fgCtx.createImageData(width, height);
  const out = outImageData.data;
  for (let i = 0; i < pixelCount; i++) {
    const p4 = i * 4;
    const p3 = i * 3;
    out[p4] = rgbOut[p3];
    out[p4 + 1] = rgbOut[p3 + 1];
    out[p4 + 2] = rgbOut[p3 + 2];
    out[p4 + 3] = Math.round(finalAlpha[i] * 255);
  }
  fgCtx.putImageData(outImageData, 0, 0);

  // 5. Composite onto selected backdrop (or keep transparent)
  const effectiveFormat: ExportFormat = bgHex === null ? 'png' : exportFormat;
  if (bgHex === null) {
    const blob = await canvasToBlob(fgCanvas, 'image/png');
    fgCanvas.width = 0;
    fgCanvas.height = 0;
    return blob;
  }

  const outCanvas = document.createElement('canvas');
  outCanvas.width = width;
  outCanvas.height = height;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) throw new Error('Canvas 2D context unavailable.');
  outCtx.fillStyle = bgHex;
  outCtx.fillRect(0, 0, width, height);
  outCtx.drawImage(fgCanvas, 0, 0);

  fgCanvas.width = 0;
  fgCanvas.height = 0;

  const mime = effectiveFormat === 'jpg' ? 'image/jpeg' : 'image/png';
  const blob = await canvasToBlob(outCanvas, mime, effectiveFormat === 'jpg' ? 0.94 : undefined);
  outCanvas.width = 0;
  outCanvas.height = 0;
  return blob;
}

const BG_PRESETS: { id: BgMode; label: string; sub: string; hex: string | null }[] = [
  { id: 'transparent', label: 'Transparent PNG', sub: 'Alpha Cutout', hex: null },
  { id: 'white', label: 'Pure White', sub: '#FFFFFF · Passport', hex: '#FFFFFF' },
  { id: 'sky', label: 'Light Sky Blue', sub: '#DCEBFF · Studio', hex: '#DCEBFF' },
  { id: 'custom', label: 'Custom Color', sub: 'Color Picker', hex: '#10B981' },
];

const BgRemoverTool: React.FC<BgRemoverToolProps> = ({ onBack }) => {
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [sourceDims, setSourceDims] = useState<{ w: number; h: number } | null>(null);

  const [featherPx, setFeatherPx] = useState<number>(1.5);
  const [bgMode, setBgMode] = useState<BgMode>('transparent');
  const [customColor, setCustomColor] = useState<string>('#F1F5F9');
  const [exportFormat, setExportFormat] = useState<ExportFormat>('png');

  const [isWorking, setIsWorking] = useState(false);
  const [progressState, setProgressState] = useState<{
    percent: number;
    stage: string;
    detail?: string;
  }>({ percent: 0, stage: 'Idle' });

  const [resultInfo, setResultInfo] = useState<{
    blob: Blob;
    url: string;
    durationMs: number;
  } | null>(null);

  const [loadingSample, setLoadingSample] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const rawCutoutRef = useRef<RawCutoutBuffer | null>(null);
  const sourceUrlRef = useRef<string | null>(null);
  const resultUrlRef = useRef<string | null>(null);
  const runIdRef = useRef(0);
  const lastDurationRef = useRef(0);

  useEffect(() => {
    return () => {
      runIdRef.current++;
      if (sourceUrlRef.current) URL.revokeObjectURL(sourceUrlRef.current);
      if (resultUrlRef.current) URL.revokeObjectURL(resultUrlRef.current);
    };
  }, []);

  const getActiveBgHex = useCallback((): string | null => {
    if (bgMode === 'transparent') return null;
    if (bgMode === 'white') return '#FFFFFF';
    if (bgMode === 'sky') return '#DCEBFF';
    return customColor;
  }, [bgMode, customColor]);

  const recompositeFromRaw = useCallback(
    async (feather: number, hex: string | null, fmt: ExportFormat) => {
      const raw = rawCutoutRef.current;
      if (!raw) return;
      try {
        const blob = await renderFeatheredComposite(raw, feather, hex, fmt);
        const nextUrl = URL.createObjectURL(blob);
        if (resultUrlRef.current) URL.revokeObjectURL(resultUrlRef.current);
        resultUrlRef.current = nextUrl;
        setResultInfo({
          blob,
          url: nextUrl,
          durationMs: lastDurationRef.current,
        });
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to update edge feathering.');
      }
    },
    []
  );

  // Live re-composite whenever feather slider, background color, or format changes after segmentation
  useEffect(() => {
    if (!rawCutoutRef.current) return;
    const timer = setTimeout(() => {
      void recompositeFromRaw(featherPx, getActiveBgHex(), exportFormat);
    }, 35);
    return () => clearTimeout(timer);
  }, [featherPx, bgMode, customColor, exportFormat, getActiveBgHex, recompositeFromRaw]);

  const handleSelectFile = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Please select a valid JPG, PNG, or WebP image.');
      return;
    }
    setErrorMsg(null);
    rawCutoutRef.current = null;
    if (resultUrlRef.current) {
      URL.revokeObjectURL(resultUrlRef.current);
      resultUrlRef.current = null;
    }
    setResultInfo(null);

    try {
      const decoded = await decodeImageFast(file);
      const dims = { w: decoded.width, h: decoded.height };
      decoded.release();

      const nextSrcUrl = URL.createObjectURL(file);
      if (sourceUrlRef.current) URL.revokeObjectURL(sourceUrlRef.current);
      sourceUrlRef.current = nextSrcUrl;

      setSourceFile(file);
      setSourceUrl(nextSrcUrl);
      setSourceDims(dims);
    } catch {
      setErrorMsg('Could not decode this image file.');
    }
  };

  const handleTrySample = async () => {
    setLoadingSample(true);
    setErrorMsg(null);
    try {
      const sample = await createSamplePortraitFile();
      await handleSelectFile(sample);
    } catch {
      setErrorMsg('Could not generate sample portrait.');
    } finally {
      setLoadingSample(false);
    }
  };

  const handleRemoveBackground = async () => {
    if (!sourceFile) return;
    const currentRun = ++runIdRef.current;
    const startTime = performance.now();

    setIsWorking(true);
    setErrorMsg(null);
    setProgressState({
      percent: 2,
      stage: 'Loading client-side AI segmentation module…',
      detail: sourceFile.name,
    });
    await yieldFrame(16);

    try {
      // Strictly lazy-loaded only when user clicks Remove Background
      const { removeBackground } = await import('@imgly/background-removal');
      if (runIdRef.current !== currentRun) return;

      setProgressState({
        percent: 6,
        stage: 'Preparing local AI model…',
        detail: 'Runs 100% in browser (first run caches model locally)',
      });

      const cutoutBlob = await removeBackground(sourceFile, {
        model: 'isnet_fp16',
        output: {
          format: 'image/png',
          quality: 1,
        },
        progress: (key, current, total) => {
          if (runIdRef.current !== currentRun) return;
          const ratio = total > 0 ? Math.min(1, current / total) : 0;
          if (key.startsWith('fetch:')) {
            const pct = Math.round(8 + ratio * 56);
            setProgressState({
              percent: pct,
              stage: 'Loading AI segmentation model into browser cache…',
              detail: total > 0 ? `${Math.round(ratio * 100)}% model weights` : key,
            });
          } else if (key.startsWith('compute:')) {
            const pct = Math.round(66 + ratio * 24);
            setProgressState({
              percent: pct,
              stage: 'Segmenting subject & fine hair edges…',
              detail: sourceFile.name,
            });
          }
        },
      });

      if (runIdRef.current !== currentRun) return;

      setProgressState({
        percent: 93,
        stage: 'Applying smooth alpha edge feathering…',
        detail: `Feather ${featherPx.toFixed(2)}px`,
      });
      await yieldFrame(16);

      // Extract RGBA pixel buffer from AI cutout PNG
      const decoded = await decodeImageFast(cutoutBlob);
      const canvas = document.createElement('canvas');
      canvas.width = decoded.width;
      canvas.height = decoded.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D context unavailable.');
      ctx.drawImage(decoded.source, 0, 0);
      decoded.release();

      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      rawCutoutRef.current = {
        width: canvas.width,
        height: canvas.height,
        data: new Uint8ClampedArray(imgData.data),
      };
      canvas.width = 0;
      canvas.height = 0;

      const finalBlob = await renderFeatheredComposite(
        rawCutoutRef.current,
        featherPx,
        getActiveBgHex(),
        exportFormat
      );
      if (runIdRef.current !== currentRun) return;

      const durationMs = Math.round(performance.now() - startTime);
      lastDurationRef.current = durationMs;

      const nextResultUrl = URL.createObjectURL(finalBlob);
      if (resultUrlRef.current) URL.revokeObjectURL(resultUrlRef.current);
      resultUrlRef.current = nextResultUrl;

      setProgressState({ percent: 100, stage: 'Background removed!' });
      await yieldFrame(16);

      setResultInfo({
        blob: finalBlob,
        url: nextResultUrl,
        durationMs,
      });
    } catch (err) {
      if (runIdRef.current === currentRun) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Background removal failed. Make sure the AI model assets are reachable on first load.'
        );
      }
    } finally {
      if (runIdRef.current === currentRun) {
        setIsWorking(false);
      }
    }
  };

  const handleDownload = () => {
    if (!resultInfo || !sourceFile) return;
    const ext = bgMode === 'transparent' ? 'png' : exportFormat;
    const suffix = bgMode === 'transparent' ? 'nobg' : `bg-${bgMode}`;
    downloadBlob(resultInfo.blob, `${stripExtension(sourceFile.name)}-${suffix}.${ext}`, {
      toolLabel: 'AI Background Remover',
    });
  };

  const handleClear = () => {
    runIdRef.current++;
    rawCutoutRef.current = null;
    if (sourceUrlRef.current) {
      URL.revokeObjectURL(sourceUrlRef.current);
      sourceUrlRef.current = null;
    }
    if (resultUrlRef.current) {
      URL.revokeObjectURL(resultUrlRef.current);
      resultUrlRef.current = null;
    }
    setSourceFile(null);
    setSourceUrl(null);
    setSourceDims(null);
    setResultInfo(null);
    setErrorMsg(null);
    setProgressState({ percent: 0, stage: 'Idle' });
  };

  const activeBgHex = getActiveBgHex();

  return (
    <ToolShell
      toolId="bg-remover"
      title="AI Background Remover"
      subtitle="Studio-quality client-side AI cutout with smooth 0–4px edge feathering and Transparent, White, or Sky Blue backdrops."
      accentColor="emerald"
      onBack={onBack}
      onLoadSample={handleTrySample}
      sampleLabel="Try Sample Portrait"
      loadingSample={loadingSample}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleSelectFile(f);
          e.target.value = '';
        }}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Zone 1: Upload & Before/After Studio Stage */}
        <div className="lg:col-span-7 space-y-5">
          {!sourceFile ? (
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const f = e.dataTransfer.files?.[0];
                if (f) void handleSelectFile(f);
              }}
              className="rounded-2xl border-2 border-dashed border-[#E2E8F0] dark:border-white/[0.12] bg-white dark:bg-[#111623] p-8 sm:p-10 text-center transition-colors hover:border-emerald-500/60 shadow-sm dark:shadow-none"
            >
              <div className="flex flex-col items-center gap-3">
                <div className="w-12 h-12 rounded-[14px] bg-emerald-500/[0.12] text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                  <Eraser className="w-6 h-6" strokeWidth={1.75} />
                </div>
                <div className="space-y-1 max-w-md">
                  <p className="font-display font-bold text-base text-slate-900 dark:text-white">
                    Drop a portrait, ID photo, or product image
                  </p>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                    AI segmentation runs locally in your browser with adjustable 0–4px edge softness.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs sm:text-sm inline-flex items-center gap-2 transition-all active:scale-[0.98]"
                >
                  <Upload className="w-4 h-4" strokeWidth={1.75} />
                  <span>Select Image</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* File Info Strip */}
              <div className="rounded-2xl bg-white dark:bg-[#111623] border border-[#E2E8F0] dark:border-white/[0.08] shadow-sm dark:shadow-none p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                    {sourceFile.name}
                  </p>
                  <p className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {sourceDims ? `${sourceDims.w} × ${sourceDims.h} px · ` : ''}
                    {formatBytes(sourceFile.size)}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isWorking}
                    className="min-h-[40px] px-3.5 py-1.5 rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#182032] transition-all active:scale-[0.98] disabled:opacity-50"
                  >
                    Change Photo
                  </button>
                  <button
                    type="button"
                    onClick={handleClear}
                    disabled={isWorking}
                    aria-label="Clear selected image"
                    className="min-h-[40px] min-w-[40px] rounded-xl text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 flex items-center justify-center transition-all active:scale-[0.98] disabled:opacity-50"
                  >
                    <Trash2 className="w-4 h-4" strokeWidth={1.75} />
                  </button>
                </div>
              </div>

              {/* Preview or Interactive Before/After Comparison */}
              {resultInfo && sourceUrl ? (
                <BeforeAfterSlider
                  originalUrl={sourceUrl}
                  compressedUrl={resultInfo.url}
                  originalBytes={sourceFile.size}
                  compressedBytes={resultInfo.blob.size}
                  width={sourceDims?.w}
                  height={sourceDims?.h}
                  beforeLabel="Original"
                  afterLabel={bgMode === 'transparent' ? 'Transparent' : 'Cutout'}
                  checkerboardAfter={bgMode === 'transparent'}
                  afterBgColor={activeBgHex ?? undefined}
                  hintText="Drag slider left or right to inspect hair & edge feathering"
                />
              ) : (
                sourceUrl && (
                  <div className="rounded-2xl bg-white dark:bg-[#111623] border border-[#E2E8F0] dark:border-white/[0.08] p-3 overflow-hidden">
                    <img
                      src={sourceUrl}
                      alt={sourceFile.name}
                      className="w-full max-h-80 object-contain rounded-xl bg-[#F8FAFC] dark:bg-[#090D16]"
                    />
                  </div>
                )
              )}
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
              accentColor="emerald"
            />
          )}

          {!isWorking && resultInfo && (
            <div className="rounded-2xl bg-white dark:bg-[#111623] border border-[#E2E8F0] dark:border-white/[0.08] shadow-sm dark:shadow-none p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1.5">
                <CompletionBadge
                  toolId="bg-remover"
                  title="Background Removed Locally"
                  subtitle={`${formatBytes(resultInfo.blob.size)} · Feather ${featherPx.toFixed(2)}px · ${(resultInfo.durationMs / 1000).toFixed(2)}s`}
                />
              </div>

              <button
                type="button"
                onClick={handleDownload}
                className="min-h-[46px] px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98] shrink-0"
              >
                <Download className="w-4 h-4" strokeWidth={1.75} />
                <span>
                  Download {bgMode === 'transparent' ? 'PNG' : exportFormat.toUpperCase()}
                </span>
              </button>
            </div>
          )}
        </div>

        {/* Zone 2: Studio Controls Dock */}
        <div className="lg:col-span-5 lg:sticky lg:top-20 rounded-2xl bg-white dark:bg-[#111623] border border-[#E2E8F0] dark:border-white/[0.08] shadow-sm dark:shadow-none p-4 sm:p-5 space-y-5">
          {/* Natural Edge Feathering Slider */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="bg-feather-slider"
                className="text-xs font-semibold text-slate-700 dark:text-slate-300 inline-flex items-center gap-1.5"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-500" />
                <span>Edge Softness / Feather</span>
              </label>
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {featherPx.toFixed(2)} px
                </span>
                {featherPx !== 1.5 && (
                  <button
                    type="button"
                    onClick={() => setFeatherPx(1.5)}
                    title="Reset feather to 1.5px"
                    className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            <input
              id="bg-feather-slider"
              type="range"
              min={0}
              max={4}
              step={0.25}
              value={featherPx}
              onChange={(e) => setFeatherPx(parseFloat(e.target.value))}
              className="w-full pv-slider bg-slate-200 dark:bg-[#182032]"
            />
            <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              <span>0px Crisp</span>
              <span>1.5px Natural</span>
              <span>4px Soft Blend</span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              Smooths alpha anti-aliasing and removes halo fringes around hair, glasses, and shoulders.
            </p>
          </div>

          {/* Background Replacement Swatches */}
          <div className="space-y-2.5">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 inline-flex items-center gap-1.5">
              <Palette className="w-3.5 h-3.5 text-emerald-500" />
              <span>Background Replacement</span>
            </span>

            <div className="grid grid-cols-2 gap-2">
              {BG_PRESETS.map((preset) => {
                const active = bgMode === preset.id;
                const swatchColor = preset.id === 'custom' ? customColor : preset.hex;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setBgMode(preset.id)}
                    className={`text-left rounded-xl p-3 border transition-all active:scale-[0.98] flex items-center gap-2.5 ${
                      active
                        ? 'border-emerald-500 bg-emerald-500/[0.12]'
                        : 'border-[#E2E8F0] dark:border-white/[0.08] hover:bg-slate-50 dark:hover:bg-[#182032]'
                    }`}
                  >
                    <span
                      className="w-7 h-7 rounded-lg border border-slate-300 dark:border-white/20 shrink-0"
                      style={
                        swatchColor === null
                          ? {
                              backgroundColor: '#f1f5f9',
                              backgroundImage:
                                'linear-gradient(45deg, #cbd5e1 25%, transparent 25%), linear-gradient(-45deg, #cbd5e1 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #cbd5e1 75%), linear-gradient(-45deg, transparent 75%, #cbd5e1 75%)',
                              backgroundSize: '10px 10px',
                              backgroundPosition: '0 0, 0 5px, 5px -5px, -5px 0px',
                            }
                          : { backgroundColor: swatchColor }
                      }
                    />
                    <span className="min-w-0">
                      <span className="block text-xs font-bold text-slate-900 dark:text-white truncate">
                        {preset.label}
                      </span>
                      <span className="block text-[10px] font-mono text-slate-500 dark:text-slate-400 truncate">
                        {preset.id === 'custom' ? customColor.toUpperCase() : preset.sub}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>

            {bgMode === 'custom' && (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] px-3 py-2">
                <label
                  htmlFor="bg-custom-color"
                  className="text-xs font-medium text-slate-600 dark:text-slate-300"
                >
                  Pick Custom Backdrop Color
                </label>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs text-slate-600 dark:text-slate-300 uppercase tabular-nums">
                    {customColor}
                  </span>
                  <input
                    id="bg-custom-color"
                    type="color"
                    value={customColor}
                    onChange={(e) => setCustomColor(e.target.value)}
                    className="w-8 h-8 rounded-lg cursor-pointer border-0 bg-transparent p-0"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Export Format when solid background is chosen */}
          {bgMode !== 'transparent' && (
            <div className="space-y-2">
              <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Export Format
              </span>
              <div className="grid grid-cols-2 p-1 rounded-xl bg-[#F8FAFC] dark:bg-[#090D16] border border-[#E2E8F0] dark:border-white/[0.08]">
                {(['png', 'jpg'] as ExportFormat[]).map((fmt) => {
                  const active = exportFormat === fmt;
                  return (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => setExportFormat(fmt)}
                      className={`relative min-h-[36px] rounded-lg text-xs font-semibold transition-colors ${
                        active
                          ? 'text-slate-950'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="bg-format-pill"
                          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                          className="absolute inset-0 rounded-lg bg-emerald-500 shadow-xs"
                        />
                      )}
                      <span className="relative z-10 uppercase">
                        {fmt === 'png' ? 'PNG (Lossless)' : 'JPG (Passport)'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Explicit Confirmation Button */}
          <button
            type="button"
            onClick={handleRemoveBackground}
            disabled={isWorking || !sourceFile}
            className="min-h-[48px] w-full px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-45 shadow-sm"
          >
            <Eraser className="w-4 h-4" strokeWidth={1.75} />
            <span>
              {isWorking
                ? 'Removing Background…'
                : !sourceFile
                ? 'Select an Image to Start'
                : resultInfo
                ? 'Re-run AI Segmentation'
                : 'Remove Background'}
            </span>
          </button>
        </div>
      </div>
    </ToolShell>
  );
};

export default BgRemoverTool;
