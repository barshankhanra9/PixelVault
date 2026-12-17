import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { PDFDocument } from 'pdf-lib';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  EyeOff,
  Grid,
  ShieldAlert,
  Square,
  Trash2,
  Undo2,
  Upload,
  X,
} from 'lucide-react';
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
import { loadPdfJs } from '../utils/pdfLoader';

type RedactMode = 'blur' | 'pixelate' | 'black';

interface RedactBox {
  id: string;
  pageIndex: number;
  xNorm: number;
  yNorm: number;
  wNorm: number;
  hNorm: number;
  mode: RedactMode;
  label?: string;
}

interface BlurRedactToolProps {
  onBack: () => void;
}

/**
 * Generates a realistic synthetic sample ID card image (with dummy test Aadhaar-style
 * 12 digits "4821 9034 7712") so users can test Privacy Redactor & Aadhaar Masker in 1 tap.
 */
async function createSampleIdCardForRedact(): Promise<File> {
  const w = 1000;
  const h = 630;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, w, h);

  // Tricolor top header accents
  ctx.fillStyle = '#F97316';
  ctx.fillRect(0, 0, w, 18);
  ctx.fillStyle = '#16A34A';
  ctx.fillRect(0, 22, w, 10);

  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText('SAMPLE IDENTITY CARD (TEST PREVIEW)', 48, 86);

  // Portrait placeholder
  ctx.fillStyle = '#E2E8F0';
  ctx.fillRect(48, 128, 200, 240);
  ctx.fillStyle = '#475569';
  ctx.beginPath();
  ctx.arc(148, 210, 44, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(148, 330, 68, 52, 0, Math.PI, Math.PI * 2);
  ctx.fill();

  // Details
  ctx.fillStyle = '#1E293B';
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText('Name: Aarav Kumar', 290, 175);
  ctx.font = '24px sans-serif';
  ctx.fillStyle = '#475569';
  ctx.fillText('DOB: 14/08/1997', 290, 225);
  ctx.fillText('Gender: Male', 290, 270);
  ctx.fillText('VID: 9104 2281 4401 8812', 290, 315);

  // Large 12-digit ID number centered near bottom
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 54px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('4821  9034  7712', w / 2, 520);

  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 4;
  ctx.strokeRect(18, 42, w - 36, h - 60);

  const blob = await canvasToBlob(canvas, 'image/jpeg', 0.92);
  return new File([blob], 'sample_id_card_for_masking.jpg', { type: 'image/jpeg' });
}

/**
 * Permanently applies Gaussian Blur, Pixelate, or Solid Black Bar to all redaction boxes
 * on a raster 2D canvas.
 */
function applyRedactionsToCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  boxes: RedactBox[],
  blurStrength: number,
  pixelSize: number
): void {
  for (const box of boxes) {
    const bx = Math.max(0, Math.round(box.xNorm * width));
    const by = Math.max(0, Math.round(box.yNorm * height));
    const bw = Math.min(width - bx, Math.max(2, Math.round(box.wNorm * width)));
    const bh = Math.min(height - by, Math.max(2, Math.round(box.hNorm * height)));
    if (bw <= 0 || bh <= 0) continue;

    if (box.mode === 'black') {
      ctx.fillStyle = '#000000';
      ctx.fillRect(bx, by, bw, bh);
    } else if (box.mode === 'pixelate') {
      const step = Math.max(4, Math.round((pixelSize / 100) * Math.max(bw, bh) * 0.35 + pixelSize));
      const cols = Math.max(2, Math.ceil(bw / step));
      const rows = Math.max(2, Math.ceil(bh / step));

      const tiny = document.createElement('canvas');
      tiny.width = cols;
      tiny.height = rows;
      const tCtx = tiny.getContext('2d')!;
      tCtx.imageSmoothingEnabled = false;
      tCtx.drawImage(ctx.canvas, bx, by, bw, bh, 0, 0, cols, rows);

      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(tiny, 0, 0, cols, rows, bx, by, bw, bh);
      ctx.restore();
      tiny.width = 0;
      tiny.height = 0;
    } else {
      // Multi-pass downscale + canvas blur so redaction is strong and irreversible
      const tmp = document.createElement('canvas');
      tmp.width = bw;
      tmp.height = bh;
      const tmpCtx = tmp.getContext('2d')!;
      tmpCtx.drawImage(ctx.canvas, bx, by, bw, bh, 0, 0, bw, bh);

      const blurPx = Math.max(8, Math.round(blurStrength * 1.4));
      const blurred = document.createElement('canvas');
      blurred.width = bw;
      blurred.height = bh;
      const bCtx = blurred.getContext('2d')!;
      bCtx.filter = `blur(${blurPx}px)`;
      // Draw slightly expanded/repeated so edges don't leak sharp pixels
      bCtx.drawImage(tmp, -blurPx, -blurPx, bw + blurPx * 2, bh + blurPx * 2);

      // Fallback box-downsample pass in case browser disables ctx.filter
      const down = document.createElement('canvas');
      down.width = Math.max(2, Math.round(bw / Math.max(6, blurStrength * 0.7)));
      down.height = Math.max(2, Math.round(bh / Math.max(6, blurStrength * 0.7)));
      const dCtx = down.getContext('2d')!;
      dCtx.drawImage(blurred, 0, 0, down.width, down.height);

      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(down, 0, 0, down.width, down.height, bx, by, bw, bh);
      ctx.restore();

      tmp.width = 0;
      blurred.width = 0;
      down.width = 0;
    }
  }
}

const BlurRedactTool: React.FC<BlurRedactToolProps> = ({ onBack }) => {
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [docKind, setDocKind] = useState<'pdf' | 'image' | null>(null);
  const [pageCount, setPageCount] = useState(1);
  const [currentPage, setCurrentPage] = useState(0);
  const [pagePreviewUrl, setPagePreviewUrl] = useState<string | null>(null);
  const [pageAspect, setPageAspect] = useState(1000 / 630);

  const [activeMode, setActiveMode] = useState<RedactMode>('black');
  const [blurStrength, setBlurStrength] = useState(18);
  const [pixelSize, setPixelSize] = useState(16);
  const [boxes, setBoxes] = useState<RedactBox[]>([]);
  const [selectedBoxId, setSelectedBoxId] = useState<string | null>(null);

  const [isWorking, setIsWorking] = useState(false);
  const [progressState, setProgressState] = useState<{
    percent: number;
    stage: string;
    detail?: string;
  }>({ percent: 0, stage: 'Idle' });

  const [resultInfo, setResultInfo] = useState<{
    blob: Blob;
    filename: string;
    previewUrl: string | null;
    durationMs: number;
  } | null>(null);

  const [loadingSample, setLoadingSample] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const pdfBytesRef = useRef<Uint8Array | null>(null);
  const previewUrlRef = useRef<string | null>(null);
  const resultUrlRef = useRef<string | null>(null);
  const runIdRef = useRef(0);

  // Drag-to-draw or drag-to-move/resize state
  const drawDraftRef = useRef<{
    startXNorm: number;
    startYNorm: number;
    id: string;
  } | null>(null);

  const boxDragRef = useRef<{
    type: 'move' | 'resize';
    id: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
  } | null>(null);

  useEffect(() => {
    return () => {
      runIdRef.current++;
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
      if (resultUrlRef.current) URL.revokeObjectURL(resultUrlRef.current);
    };
  }, []);

  const renderPdfPagePreview = useCallback(async (bytes: Uint8Array, pageIdx: number) => {
    const pdfjs = await loadPdfJs();
    const task = pdfjs.getDocument({ data: bytes.slice() });
    const doc = await task.promise;
    try {
      const page = await doc.getPage(pageIdx + 1);
      const baseVp = page.getViewport({ scale: 1 });
      const scale = Math.min(2, 1100 / Math.max(baseVp.width, baseVp.height));
      const vp = page.getViewport({ scale });

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(vp.width));
      canvas.height = Math.max(1, Math.round(vp.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D context unavailable.');
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvas, viewport: vp }).promise;
      page.cleanup();

      const blob = await canvasToBlob(canvas, 'image/png');
      canvas.width = 0;
      canvas.height = 0;

      const url = URL.createObjectURL(blob);
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = url;
      setPagePreviewUrl(url);
      setPageAspect(baseVp.width / baseVp.height);
    } finally {
      await doc.cleanup();
      await task.destroy();
    }
  }, []);

  const handleSelectFile = async (file: File) => {
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    const isImg = file.type.startsWith('image/');
    if (!isPdf && !isImg) {
      setErrorMsg('Please select a JPG, PNG, WebP image or a PDF document.');
      return;
    }

    setErrorMsg(null);
    setBoxes([]);
    setSelectedBoxId(null);
    if (resultUrlRef.current) {
      URL.revokeObjectURL(resultUrlRef.current);
      resultUrlRef.current = null;
    }
    setResultInfo(null);

    try {
      if (isPdf) {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const pdfjs = await loadPdfJs();
        const task = pdfjs.getDocument({ data: bytes.slice() });
        const doc = await task.promise;
        const count = doc.numPages;
        await doc.cleanup();
        await task.destroy();

        pdfBytesRef.current = bytes;
        setDocKind('pdf');
        setSourceFile(file);
        setPageCount(count);
        setCurrentPage(0);
        await renderPdfPagePreview(bytes, 0);
      } else {
        pdfBytesRef.current = null;
        const decoded = await decodeImageFast(file);
        setPageAspect(decoded.width / decoded.height);
        decoded.release();

        const url = URL.createObjectURL(file);
        if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = url;

        setDocKind('image');
        setSourceFile(file);
        setPageCount(1);
        setCurrentPage(0);
        setPagePreviewUrl(url);
      }
    } catch {
      setErrorMsg('Could not open this file.');
    }
  };

  const handleTrySample = async () => {
    setLoadingSample(true);
    setErrorMsg(null);
    try {
      const sample = await createSampleIdCardForRedact();
      await handleSelectFile(sample);
    } catch {
      setErrorMsg('Could not generate sample ID card.');
    } finally {
      setLoadingSample(false);
    }
  };

  // One-tap Aadhaar 8-Digit Mask Helper
  const handleAddAadhaarMaskPreset = () => {
    if (!sourceFile) {
      setErrorMsg('Upload an ID card photo or PDF first, or tap Try Sample ID Card.');
      return;
    }
    setErrorMsg(null);
    const id = `aadhaar-${Date.now()}`;
    const nextBox: RedactBox = {
      id,
      pageIndex: currentPage,
      xNorm: 0.24,
      yNorm: 0.75,
      wNorm: 0.34,
      hNorm: 0.11,
      mode: activeMode,
      label: 'Aadhaar 8-Digit Mask',
    };
    setBoxes((prev) => [...prev, nextBox]);
    setSelectedBoxId(id);
    setResultInfo(null);
  };

  // Stage pointer handlers for drawing new boxes
  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const stage = stageRef.current;
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    const xNorm = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const yNorm = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    const id = `redact-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drawDraftRef.current = { startXNorm: xNorm, startYNorm: yNorm, id };

    setBoxes((prev) => [
      ...prev,
      {
        id,
        pageIndex: currentPage,
        xNorm,
        yNorm,
        wNorm: 0.01,
        hNorm: 0.01,
        mode: activeMode,
      },
    ]);
    setSelectedBoxId(id);
    setResultInfo(null);
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const draft = drawDraftRef.current;
    const stage = stageRef.current;
    if (!draft || !stage) return;

    const rect = stage.getBoundingClientRect();
    const curX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const curY = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));

    const xNorm = Math.min(draft.startXNorm, curX);
    const yNorm = Math.min(draft.startYNorm, curY);
    const wNorm = Math.max(0.02, Math.abs(curX - draft.startXNorm));
    const hNorm = Math.max(0.02, Math.abs(curY - draft.startYNorm));

    setBoxes((prev) =>
      prev.map((b) => (b.id === draft.id ? { ...b, xNorm, yNorm, wNorm, hNorm } : b))
    );
  };

  const handleStagePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (drawDraftRef.current) {
      const id = drawDraftRef.current.id;
      drawDraftRef.current = null;
      // Remove accidental tiny clicks
      setBoxes((prev) => prev.filter((b) => b.id !== id || (b.wNorm > 0.025 && b.hNorm > 0.025)));
    }
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  // Existing box move / resize
  const handleBoxPointerDown = (
    e: React.PointerEvent,
    box: RedactBox,
    type: 'move' | 'resize'
  ) => {
    e.stopPropagation();
    e.preventDefault();
    setSelectedBoxId(box.id);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    boxDragRef.current = {
      type,
      id: box.id,
      startX: e.clientX,
      startY: e.clientY,
      origX: box.xNorm,
      origY: box.yNorm,
      origW: box.wNorm,
      origH: box.hNorm,
    };
  };

  const handleBoxPointerMove = (e: React.PointerEvent) => {
    const op = boxDragRef.current;
    const stage = stageRef.current;
    if (!op || !stage) return;
    const rect = stage.getBoundingClientRect();
    const dx = (e.clientX - op.startX) / rect.width;
    const dy = (e.clientY - op.startY) / rect.height;

    setBoxes((prev) =>
      prev.map((b) => {
        if (b.id !== op.id) return b;
        if (op.type === 'move') {
          return {
            ...b,
            xNorm: Math.max(0, Math.min(1 - b.wNorm, op.origX + dx)),
            yNorm: Math.max(0, Math.min(1 - b.hNorm, op.origY + dy)),
          };
        } else {
          return {
            ...b,
            wNorm: Math.max(0.03, Math.min(1 - b.xNorm, op.origW + dx)),
            hNorm: Math.max(0.03, Math.min(1 - b.yNorm, op.origH + dy)),
          };
        }
      })
    );
  };

  const handleBoxPointerUp = (e: React.PointerEvent) => {
    boxDragRef.current = null;
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handleModeSwitch = (m: RedactMode) => {
    setActiveMode(m);
    if (selectedBoxId) {
      setBoxes((prev) => prev.map((b) => (b.id === selectedBoxId ? { ...b, mode: m } : b)));
    }
  };

  const handleExportRedacted = async () => {
    if (!sourceFile) return;
    if (boxes.length === 0) {
      setErrorMsg('Draw at least one redaction box or tap "Mask First 8 Digits of Aadhaar".');
      return;
    }

    const currentRun = ++runIdRef.current;
    const startTime = performance.now();
    setIsWorking(true);
    setErrorMsg(null);
    setResultInfo(null);
    setProgressState({
      percent: 8,
      stage: 'Preparing permanent pixel redaction…',
      detail: sourceFile.name,
    });
    await yieldFrame(16);

    try {
      if (docKind === 'pdf' && pdfBytesRef.current) {
        const pdfjs = await loadPdfJs();
        const task = pdfjs.getDocument({ data: pdfBytesRef.current.slice() });
        const pdfjsDoc = await task.promise;
        const outDoc = await PDFDocument.create();

        try {
          for (let p = 0; p < pdfjsDoc.numPages; p++) {
            if (runIdRef.current !== currentRun) return;
            const pct = Math.round(15 + ((p + 1) / pdfjsDoc.numPages) * 72);
            setProgressState({
              percent: pct,
              stage: `Flattening & redacting page ${p + 1} of ${pdfjsDoc.numPages}…`,
            });
            await yieldFrame(12);

            const page = await pdfjsDoc.getPage(p + 1);
            const baseVp = page.getViewport({ scale: 1 });
            const scale = Math.min(2.2, 2200 / Math.max(baseVp.width, baseVp.height));
            const vp = page.getViewport({ scale });

            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(vp.width));
            canvas.height = Math.max(1, Math.round(vp.height));
            const ctx = canvas.getContext('2d');
            if (!ctx) throw new Error('Canvas 2D context unavailable.');
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, canvas.width, canvas.height);

            await page.render({ canvas, viewport: vp }).promise;
            page.cleanup();

            const pageBoxes = boxes.filter((b) => b.pageIndex === p);
            if (pageBoxes.length > 0) {
              applyRedactionsToCanvas(
                ctx,
                canvas.width,
                canvas.height,
                pageBoxes,
                blurStrength,
                pixelSize
              );
            }

            const jpgBlob = await canvasToBlob(canvas, 'image/jpeg', 0.93);
            canvas.width = 0;
            canvas.height = 0;

            const jpgBytes = new Uint8Array(await jpgBlob.arrayBuffer());
            const img = await outDoc.embedJpg(jpgBytes);
            const outPage = outDoc.addPage([baseVp.width, baseVp.height]);
            outPage.drawImage(img, {
              x: 0,
              y: 0,
              width: baseVp.width,
              height: baseVp.height,
            });
          }
        } finally {
          await pdfjsDoc.cleanup();
          await task.destroy();
        }

        if (runIdRef.current !== currentRun) return;
        setProgressState({ percent: 94, stage: 'Saving permanently redacted PDF…' });
        await yieldFrame(14);

        const outBytes = await outDoc.save({ useObjectStreams: true });
        const copy = new Uint8Array(outBytes.byteLength);
        copy.set(outBytes);
        const outBlob = new Blob([copy], { type: 'application/pdf' });

        setProgressState({ percent: 100, stage: 'Redacted PDF ready!' });
        await yieldFrame(14);

        setResultInfo({
          blob: outBlob,
          filename: `${stripExtension(sourceFile.name)}-redacted.pdf`,
          previewUrl: null,
          durationMs: Math.round(performance.now() - startTime),
        });
      } else {
        // Raster Image Redaction
        setProgressState({ percent: 32, stage: 'Burning redactions into full-res image…' });
        await yieldFrame(14);

        const decoded = await decodeImageFast(sourceFile);
        const canvas = document.createElement('canvas');
        canvas.width = decoded.width;
        canvas.height = decoded.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas 2D context unavailable.');
        ctx.drawImage(decoded.source, 0, 0);
        decoded.release();

        applyRedactionsToCanvas(ctx, canvas.width, canvas.height, boxes, blurStrength, pixelSize);

        setProgressState({ percent: 82, stage: 'Encoding clean PNG output…' });
        await yieldFrame(14);

        const outBlob = await canvasToBlob(canvas, 'image/png');
        canvas.width = 0;
        canvas.height = 0;

        const outUrl = URL.createObjectURL(outBlob);
        if (resultUrlRef.current) URL.revokeObjectURL(resultUrlRef.current);
        resultUrlRef.current = outUrl;

        setProgressState({ percent: 100, stage: 'Redacted image ready!' });
        await yieldFrame(14);

        setResultInfo({
          blob: outBlob,
          filename: `${stripExtension(sourceFile.name)}-redacted.png`,
          previewUrl: outUrl,
          durationMs: Math.round(performance.now() - startTime),
        });
      }
    } catch (err) {
      if (runIdRef.current === currentRun) {
        setErrorMsg(err instanceof Error ? err.message : 'Redaction failed.');
      }
    } finally {
      if (runIdRef.current === currentRun) {
        setIsWorking(false);
      }
    }
  };

  const handleClear = () => {
    runIdRef.current++;
    pdfBytesRef.current = null;
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    if (resultUrlRef.current) {
      URL.revokeObjectURL(resultUrlRef.current);
      resultUrlRef.current = null;
    }
    setSourceFile(null);
    setDocKind(null);
    setPagePreviewUrl(null);
    setBoxes([]);
    setSelectedBoxId(null);
    setResultInfo(null);
    setErrorMsg(null);
  };

  const pageBoxes = boxes.filter((b) => b.pageIndex === currentPage);

  return (
    <ToolShell
      toolId="blur-redact"
      title="Privacy Redactor & Aadhaar Masker"
      subtitle="Drag-to-draw Gaussian Blur, Pixelate, or Solid Black Bar boxes—plus a 1-tap Aadhaar 8-digit mask."
      accentColor="emerald"
      onBack={onBack}
      onLoadSample={handleTrySample}
      sampleLabel="Try Sample ID Card"
      loadingSample={loadingSample}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,application/pdf"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleSelectFile(f);
          e.target.value = '';
        }}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Zone 1: Interactive Redaction Stage */}
        <div className="lg:col-span-7 space-y-4">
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
                  <EyeOff className="w-6 h-6" strokeWidth={1.75} />
                </div>
                <div className="space-y-1 max-w-md">
                  <p className="font-display font-bold text-base text-slate-900 dark:text-white">
                    Upload an ID card photo, screenshot, or PDF
                  </p>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                    Drag to draw blur, pixelate, or permanent black redaction bars locally.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs sm:text-sm inline-flex items-center gap-2 transition-all active:scale-[0.98]"
                >
                  <Upload className="w-4 h-4" strokeWidth={1.75} />
                  <span>Select Image or PDF</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Top Strip */}
              <div className="rounded-2xl bg-white dark:bg-[#111623] border border-[#E2E8F0] dark:border-white/[0.08] p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                    {sourceFile.name}
                  </p>
                  <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {formatBytes(sourceFile.size)} · {boxes.length} redaction{' '}
                    {boxes.length === 1 ? 'box' : 'boxes'}
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  {docKind === 'pdf' && pageCount > 1 && (
                    <div className="inline-flex items-center gap-1 rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] p-1">
                      <button
                        type="button"
                        disabled={currentPage === 0}
                        onClick={() => {
                          const next = currentPage - 1;
                          setCurrentPage(next);
                          if (pdfBytesRef.current) void renderPdfPagePreview(pdfBytesRef.current, next);
                        }}
                        className="w-7 h-7 rounded-lg flex items-center justify-center disabled:opacity-35"
                        aria-label="Previous page"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <span className="px-2 font-mono text-xs font-semibold tabular-nums">
                        {currentPage + 1}/{pageCount}
                      </span>
                      <button
                        type="button"
                        disabled={currentPage >= pageCount - 1}
                        onClick={() => {
                          const next = currentPage + 1;
                          setCurrentPage(next);
                          if (pdfBytesRef.current) void renderPdfPagePreview(pdfBytesRef.current, next);
                        }}
                        className="w-7 h-7 rounded-lg flex items-center justify-center disabled:opacity-35"
                        aria-label="Next page"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={boxes.length === 0}
                    onClick={() => setBoxes((prev) => prev.slice(0, -1))}
                    title="Undo last box"
                    className="min-h-[36px] min-w-[36px] rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] text-slate-600 dark:text-slate-300 flex items-center justify-center disabled:opacity-40"
                  >
                    <Undo2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleClear}
                    aria-label="Clear file"
                    className="min-h-[36px] min-w-[36px] rounded-xl text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 flex items-center justify-center"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Interactive Drag-to-Draw Canvas */}
              {pagePreviewUrl && (
                <div className="rounded-2xl bg-slate-100 dark:bg-[#090D16] border border-[#E2E8F0] dark:border-white/[0.08] p-3 sm:p-4 flex justify-center">
                  <div
                    ref={stageRef}
                    onPointerDown={handleStagePointerDown}
                    onPointerMove={handleStagePointerMove}
                    onPointerUp={handleStagePointerUp}
                    onPointerCancel={handleStagePointerUp}
                    className="relative w-full max-w-[560px] bg-white shadow-md rounded-lg overflow-hidden select-none touch-none cursor-crosshair"
                    style={{ aspectRatio: String(pageAspect) }}
                  >
                    <img
                      src={pagePreviewUrl}
                      alt="Document to redact"
                      draggable={false}
                      className="w-full h-full object-contain pointer-events-none"
                    />

                    {pageBoxes.map((box) => {
                      const selected = selectedBoxId === box.id;
                      const boxVisualClass =
                        box.mode === 'black'
                          ? 'bg-black'
                          : box.mode === 'pixelate'
                          ? 'bg-slate-900/45 backdrop-blur-md bg-[radial-gradient(#0f172a_2px,transparent_2px)] [background-size:8px_8px]'
                          : 'bg-white/25 backdrop-blur-md';

                      return (
                        <div
                          key={box.id}
                          onPointerDown={(e) => handleBoxPointerDown(e, box, 'move')}
                          onPointerMove={handleBoxPointerMove}
                          onPointerUp={handleBoxPointerUp}
                          onPointerCancel={handleBoxPointerUp}
                          style={{
                            left: `${box.xNorm * 100}%`,
                            top: `${box.yNorm * 100}%`,
                            width: `${box.wNorm * 100}%`,
                            height: `${box.hNorm * 100}%`,
                          }}
                          className={`absolute touch-none cursor-move rounded-xs ${boxVisualClass} ${
                            selected
                              ? 'ring-2 ring-emerald-400'
                              : 'ring-1 ring-emerald-500/70'
                          }`}
                        >
                          {box.label && selected && (
                            <span className="absolute -top-5 left-0 px-1.5 py-0.5 rounded bg-emerald-500 text-slate-950 font-mono text-[9px] font-bold whitespace-nowrap pointer-events-none">
                              {box.label}
                            </span>
                          )}

                          {selected && (
                            <>
                              <button
                                type="button"
                                onPointerDown={(e) => e.stopPropagation()}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setBoxes((prev) => prev.filter((item) => item.id !== box.id));
                                }}
                                aria-label="Delete box"
                                className="absolute -top-2.5 -right-2.5 w-6 h-6 rounded-full bg-rose-500 text-white shadow flex items-center justify-center hover:bg-rose-600"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                              <div
                                onPointerDown={(e) => handleBoxPointerDown(e, box, 'resize')}
                                onPointerMove={handleBoxPointerMove}
                                onPointerUp={handleBoxPointerUp}
                                title="Drag to resize"
                                className="absolute -bottom-2 -right-2 w-5 h-5 rounded-full bg-white border-2 border-emerald-500 shadow cursor-nwse-resize"
                              />
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <p className="text-[11px] text-slate-500 dark:text-slate-400 text-center">
                Drag anywhere on the document to draw a redaction box, or tap any box to move/resize.
              </p>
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
            <div className="rounded-2xl bg-white dark:bg-[#111623] border border-[#E2E8F0] dark:border-white/[0.08] shadow-sm dark:shadow-none p-4 sm:p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <CompletionBadge
                  toolId="blur-redact"
                  title="Redactions Permanently Applied"
                  subtitle={`${formatBytes(resultInfo.blob.size)} · ${(resultInfo.durationMs / 1000).toFixed(2)}s`}
                />
                <button
                  type="button"
                  onClick={() =>
                    downloadBlob(resultInfo.blob, resultInfo.filename, {
                      toolLabel: 'Privacy Redactor',
                    })
                  }
                  className="min-h-[46px] px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98] shrink-0"
                >
                  <Download className="w-4 h-4" strokeWidth={1.75} />
                  <span>Download Redacted</span>
                </button>
              </div>
              {resultInfo.previewUrl && (
                <img
                  src={resultInfo.previewUrl}
                  alt="Redacted output preview"
                  className="w-full max-h-60 object-contain rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16]"
                />
              )}
            </div>
          )}
        </div>

        {/* Zone 2: Redaction Controls */}
        <div className="lg:col-span-5 lg:sticky lg:top-20 rounded-2xl bg-white dark:bg-[#111623] border border-[#E2E8F0] dark:border-white/[0.08] shadow-sm dark:shadow-none p-4 sm:p-5 space-y-5">
          {/* Quick Aadhaar Helper */}
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/[0.08] p-3.5 space-y-2.5">
            <div className="flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-bold text-slate-900 dark:text-white">
                  UIDAI Masked Aadhaar Helper
                </p>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                  Places a box sized for the first 8 digits (`XXXX XXXX`) while keeping the last 4 digits visible. Drag into exact alignment.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleAddAadhaarMaskPreset}
              disabled={!sourceFile}
              className="min-h-[40px] w-full px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs inline-flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] disabled:opacity-45"
            >
              <EyeOff className="w-3.5 h-3.5" />
              <span>Mask First 8 Digits of Aadhaar</span>
            </button>
          </div>

          {/* Redaction Mode Selector */}
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Redaction Mode
            </span>
            <div className="grid grid-cols-3 p-1 rounded-xl bg-[#F8FAFC] dark:bg-[#090D16] border border-[#E2E8F0] dark:border-white/[0.08]">
              {(
                [
                  { id: 'blur', label: 'Blur', icon: EyeOff },
                  { id: 'pixelate', label: 'Pixelate', icon: Grid },
                  { id: 'black', label: 'Black Bar', icon: Square },
                ] as const
              ).map((item) => {
                const active = activeMode === item.id;
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleModeSwitch(item.id)}
                    className={`relative min-h-[38px] px-2 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                      active
                        ? 'text-slate-950'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="redact-mode-pill"
                        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                        className="absolute inset-0 rounded-lg bg-emerald-500 shadow-xs"
                      />
                    )}
                    <span className="relative z-10 inline-flex items-center gap-1">
                      <Icon className="w-3.5 h-3.5" />
                      <span>{item.label}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {activeMode === 'blur' && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  Gaussian Blur Strength
                </span>
                <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {blurStrength}px
                </span>
              </div>
              <input
                type="range"
                min={8}
                max={36}
                step={2}
                value={blurStrength}
                onChange={(e) => setBlurStrength(Number(e.target.value))}
                className="w-full pv-slider bg-slate-200 dark:bg-[#182032]"
              />
            </div>
          )}

          {activeMode === 'pixelate' && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  Mosaic Block Size
                </span>
                <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {pixelSize}px
                </span>
              </div>
              <input
                type="range"
                min={8}
                max={32}
                step={2}
                value={pixelSize}
                onChange={(e) => setPixelSize(Number(e.target.value))}
                className="w-full pv-slider bg-slate-200 dark:bg-[#182032]"
              />
            </div>
          )}

          {boxes.length > 0 && (
            <div className="flex items-center justify-between text-xs">
              <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                {boxes.length} box{boxes.length === 1 ? '' : 'es'} queued
              </span>
              <button
                type="button"
                onClick={() => {
                  setBoxes([]);
                  setSelectedBoxId(null);
                }}
                className="text-rose-500 hover:underline font-semibold"
              >
                Clear All Boxes
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={handleExportRedacted}
            disabled={isWorking || !sourceFile || boxes.length === 0}
            className="min-h-[48px] w-full px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-45 shadow-sm"
          >
            <EyeOff className="w-4 h-4" strokeWidth={1.75} />
            <span>
              {isWorking
                ? 'Baking Redactions…'
                : !sourceFile
                ? 'Select an Image or PDF'
                : boxes.length === 0
                ? 'Draw Redaction Box First'
                : 'Apply Redaction & Export'}
            </span>
          </button>
        </div>
      </div>
    </ToolShell>
  );
};

export default BlurRedactTool;
