import React, { useEffect, useRef, useState } from 'react';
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

const SocialCropperTool: React.FC<SocialCropperToolProps> = ({ onBack }) => {
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [sourcePreviewUrl, setSourcePreviewUrl] = useState<string | null>(null);
  const [naturalDims, setNaturalDims] = useState<{ w: number; h: number }>({ w: 0, h: 0 });

  const [presetId, setPresetId] = useState<AspectPresetId>('ig-4-5');
  const [noCropBlur, setNoCropBlur] = useState<boolean>(true);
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
          ctx.fillStyle = '#0B0F19';
          ctx.fillRect(0, 0, targetW, targetH);
        }

        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';

        const srcRatio = natW / natH;
        const dstRatio = targetW / targetH;

        if (preset.id === 'original') {
          ctx.drawImage(decoded.source, 0, 0, natW, natH, 0, 0, targetW, targetH);
        } else if (noCropBlur) {
          drawBlurredBackdrop(ctx, decoded.source, natW, natH, targetW, targetH, blurAmount);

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

          ctx.save();
          ctx.shadowColor = 'rgba(0,0,0,0.45)';
          ctx.shadowBlur = 32;
          ctx.drawImage(decoded.source, 0, 0, natW, natH, x, y, fitW, fitH);
          ctx.restore();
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
          className="rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-white/60 dark:bg-[#131A2A]/60 p-8 text-center"
        >
          <div className="flex flex-col items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-violet-500/15 text-violet-600 dark:text-violet-400 flex items-center justify-center">
              <Upload className="w-6 h-6" />
            </div>
            <div>
              <p className="font-display font-semibold text-base text-slate-900 dark:text-white">
                Upload an image to crop or convert
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Configure aspect ratio, backdrop blur, and output format before generating.
              </p>
            </div>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-violet-500 hover:bg-violet-400 text-white font-semibold text-sm inline-flex items-center gap-2 transition-all active:scale-95"
            >
              <ImagePlus className="w-4 h-4" />
              <span>Choose Image</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {isProcessing && (
            <ProcessingProgressBar
              percent={progressState.percent}
              stage={progressState.stage}
              accentColor="violet"
            />
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Controls Column */}
            <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#131A2A] border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-5">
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
                        className={`min-h-[44px] px-3 py-2 rounded-xl border text-left transition-all active:scale-95 ${
                          active
                            ? 'border-violet-500 bg-violet-500/15 text-violet-700 dark:text-violet-300'
                            : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <div className="text-xs font-semibold">{preset.label}</div>
                        <div className="font-mono text-[11px] opacity-75">{preset.ratioLabel}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {presetId !== 'original' && (
                <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <Sparkles className="w-4 h-4 text-violet-500" />
                        <span>No-Crop Blurred Background</span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Keep 100% of your photo visible over a blurred backdrop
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

              <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Convert Output Format
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { mime: 'image/jpeg', label: 'JPG' },
                      { mime: 'image/png', label: 'PNG' },
                      { mime: 'image/webp', label: 'WebP' },
                    ] as const
                  ).map((fmt) => (
                    <button
                      key={fmt.mime}
                      type="button"
                      onClick={() => setOutputMime(fmt.mime)}
                      className={`min-h-[40px] rounded-xl border text-xs font-semibold transition-all active:scale-95 ${
                        outputMime === fmt.mime
                          ? 'border-violet-500 bg-violet-500 text-white'
                          : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {fmt.label}
                    </button>
                  ))}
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

              <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={renderOutput}
                  disabled={isProcessing}
                  className="min-h-[48px] w-full rounded-xl bg-violet-500 hover:bg-violet-400 text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition-all active:scale-95 disabled:opacity-60"
                >
                  <Play className="w-4 h-4 fill-current" />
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
                    className="min-h-[44px] flex-1 rounded-xl border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all active:scale-95"
                  >
                    Replace Image
                  </button>
                  {outputBlob && (
                    <button
                      type="button"
                      onClick={handleDownload}
                      disabled={isProcessing}
                      className="min-h-[44px] flex-1 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm inline-flex items-center justify-center gap-2 transition-all active:scale-95 disabled:opacity-60"
                    >
                      <Download className="w-4 h-4" />
                      <span>Download</span>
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

              <div className="rounded-xl bg-slate-100 dark:bg-[#0B0F19] border border-slate-200 dark:border-slate-800 p-3 flex items-center justify-center min-h-[300px] sm:min-h-[380px]">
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
