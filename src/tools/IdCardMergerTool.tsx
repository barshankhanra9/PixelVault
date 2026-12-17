import React, { useEffect, useRef, useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeftRight,
  Check,
  CreditCard,
  Crop,
  Download,
  ImagePlus,
  Play,
  RotateCcw,
  RotateCw,
  Trash2,
  X,
} from 'lucide-react';
import { CompletionBadge } from '../components/CompletionBadge';
import { ProcessingProgressBar } from '../components/ProcessingProgressBar';
import { ToolShell } from '../components/ToolShell';
import {
  canvasToBlob,
  compressCanvasToTargetKB,
  decodeImageFast,
  downloadBlob,
  formatBytes,
  yieldFrame,
} from '../utils/fileUtils';

interface CropRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const FULL_CROP: CropRect = { x: 0, y: 0, w: 1, h: 1 };

function rotateCrop90CW(crop: CropRect): CropRect {
  return {
    x: Math.max(0, Math.min(1, 1 - (crop.y + crop.h))),
    y: Math.max(0, Math.min(1, crop.x)),
    w: Math.max(0.05, Math.min(1, crop.h)),
    h: Math.max(0.05, Math.min(1, crop.w)),
  };
}

interface CardSlot {
  file: File;
  previewUrl: string;
  rotation: 0 | 90 | 180 | 270;
  crop: CropRect;
}

type IdLayout = 'top-bottom' | 'side-by-side';
type IdQuality = 'print-300' | 'web' | 'portal-200kb';
type IdExportFormat = 'pdf' | 'jpg';

interface IdCardMergerToolProps {
  onBack: () => void;
}

async function createSampleIdPair(): Promise<{ front: File; back: File }> {
  const makeCard = async (
    filename: string,
    sideLabel: string,
    accent: string,
    lines: string[]
  ): Promise<File> => {
    const c = document.createElement('canvas');
    c.width = 1000;
    c.height = 630;
    const ctx = c.getContext('2d')!;

    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(0, 0, c.width, c.height);

    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, 0, c.width, 96);
    ctx.fillStyle = accent;
    ctx.fillRect(0, 96, c.width, 10);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText(`SAMPLE IDENTITY CARD — ${sideLabel}`, 44, 60);

    ctx.fillStyle = '#E2E8F0';
    ctx.fillRect(48, 150, 210, 260);
    ctx.fillStyle = '#64748B';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText(sideLabel === 'FRONT' ? 'PHOTO' : 'QR / SEAL', 88, 290);

    ctx.fillStyle = '#1E293B';
    ctx.font = 'bold 28px sans-serif';
    lines.forEach((line, idx) => {
      ctx.fillText(line, 300, 195 + idx * 64);
    });

    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 30px monospace';
    ctx.fillText('ID NO: 0000 1234 5678', 300, 520);

    const blob = await canvasToBlob(c, 'image/jpeg', 0.92);
    c.width = 0;
    c.height = 0;
    return new File([blob], filename, { type: 'image/jpeg' });
  };

  const front = await makeCard('sample_id_front.jpg', 'FRONT', '#F59E0B', [
    'Name: AARAV SHARMA',
    'DOB: 14/08/1999',
    'Gender: MALE',
    'Sample Offline ID Card',
  ]);
  const back = await makeCard('sample_id_back.jpg', 'BACK', '#10B981', [
    'Address: Sector 14, Block B',
    'New Delhi — 110001',
    'Local Browser Test Document',
    'Verified Offline Preview',
  ]);

  return { front, back };
}

type DragHandle = 'move' | 'nw' | 'ne' | 'sw' | 'se';

const CardPreviewThumb: React.FC<{ slot: CardSlot; alt: string }> = ({ slot, alt }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const decoded = await decodeImageFast(slot.file);
        if (cancelled) {
          decoded.release();
          return;
        }
        const rot = slot.rotation;
        const effW = rot === 90 || rot === 270 ? decoded.height : decoded.width;
        const effH = rot === 90 || rot === 270 ? decoded.width : decoded.height;

        const rotCanvas = document.createElement('canvas');
        rotCanvas.width = effW;
        rotCanvas.height = effH;
        const rctx = rotCanvas.getContext('2d');
        if (rctx) {
          rctx.translate(effW / 2, effH / 2);
          rctx.rotate((rot * Math.PI) / 180);
          rctx.drawImage(decoded.source, -decoded.width / 2, -decoded.height / 2);
        }
        decoded.release();

        const sx = slot.crop.x * effW;
        const sy = slot.crop.y * effH;
        const sw = Math.max(8, slot.crop.w * effW);
        const sh = Math.max(8, slot.crop.h * effH);

        const maxThumb = 480;
        const scale = Math.min(1, maxThumb / Math.max(sw, sh));
        const outW = Math.max(1, Math.round(sw * scale));
        const outH = Math.max(1, Math.round(sh * scale));

        const out = canvasRef.current;
        if (out) {
          out.width = outW;
          out.height = outH;
          const octx = out.getContext('2d');
          if (octx) {
            octx.imageSmoothingEnabled = true;
            octx.imageSmoothingQuality = 'high';
            octx.drawImage(rotCanvas, sx, sy, sw, sh, 0, 0, outW, outH);
          }
        }
        rotCanvas.width = 0;
        rotCanvas.height = 0;
      } catch {
        // ignore thumbnail errors
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [slot.file, slot.rotation, slot.crop]);

  return (
    <canvas
      ref={canvasRef}
      aria-label={alt}
      className="max-h-[168px] max-w-full w-auto h-auto rounded shadow-sm border border-slate-200 dark:border-slate-700"
    />
  );
};

interface IdCropModalProps {
  title: string;
  slot: CardSlot;
  onClose: () => void;
  onApply: (rotation: 0 | 90 | 180 | 270, crop: CropRect) => void;
}

const IdCropModal: React.FC<IdCropModalProps> = ({ title, slot, onClose, onApply }) => {
  const [rotation, setRotation] = useState<0 | 90 | 180 | 270>(slot.rotation);
  const [crop, setCrop] = useState<CropRect>(slot.crop);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    handle: DragHandle;
    startX: number;
    startY: number;
    startCrop: CropRect;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const decoded = await decodeImageFast(slot.file);
        if (cancelled) {
          decoded.release();
          return;
        }
        const effW = rotation === 90 || rotation === 270 ? decoded.height : decoded.width;
        const effH = rotation === 90 || rotation === 270 ? decoded.width : decoded.height;
        const maxStage = 1000;
        const scale = Math.min(1, maxStage / Math.max(effW, effH));
        const cw = Math.max(1, Math.round(effW * scale));
        const ch = Math.max(1, Math.round(effH * scale));

        const canvas = canvasRef.current;
        if (canvas) {
          canvas.width = cw;
          canvas.height = ch;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.translate(cw / 2, ch / 2);
            ctx.rotate((rotation * Math.PI) / 180);
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(
              decoded.source,
              (-decoded.width * scale) / 2,
              (-decoded.height * scale) / 2,
              decoded.width * scale,
              decoded.height * scale
            );
          }
        }
        decoded.release();
      } catch {
        // ignore decode error
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [slot.file, rotation]);

  const startDrag = (handle: DragHandle, e: React.PointerEvent) => {
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = {
      handle,
      startX: e.clientX,
      startY: e.clientY,
      startCrop: { ...crop },
    };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!dragRef.current || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const dx = (e.clientX - dragRef.current.startX) / rect.width;
    const dy = (e.clientY - dragRef.current.startY) / rect.height;
    const s = dragRef.current.startCrop;
    const MIN = 0.1;

    if (dragRef.current.handle === 'move') {
      const nx = Math.max(0, Math.min(1 - s.w, s.x + dx));
      const ny = Math.max(0, Math.min(1 - s.h, s.y + dy));
      setCrop({ x: nx, y: ny, w: s.w, h: s.h });
      return;
    }

    let left = s.x;
    let top = s.y;
    let right = s.x + s.w;
    let bottom = s.y + s.h;

    if (dragRef.current.handle.includes('w')) {
      left = Math.max(0, Math.min(right - MIN, s.x + dx));
    }
    if (dragRef.current.handle.includes('e')) {
      right = Math.min(1, Math.max(left + MIN, s.x + s.w + dx));
    }
    if (dragRef.current.handle.includes('n')) {
      top = Math.max(0, Math.min(bottom - MIN, s.y + dy));
    }
    if (dragRef.current.handle.includes('s')) {
      bottom = Math.min(1, Math.max(top + MIN, s.y + s.h + dy));
    }

    setCrop({ x: left, y: top, w: right - left, h: bottom - top });
  };

  const stopDrag = () => {
    dragRef.current = null;
  };

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label={`Crop ${title}`}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-6"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 8 }}
        transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-2xl rounded-2xl bg-white dark:bg-[#111623] border border-[#E2E8F0] dark:border-white/[0.08] p-4 sm:p-5 space-y-4 shadow-2xl"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display font-bold text-base text-slate-900 dark:text-white tracking-[-0.02em]">
              Crop &amp; Rotate — {title}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Drag corners to crop card edges cleanly or rotate 90° before merging.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close cropper"
            className="min-h-[38px] min-w-[38px] rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] text-slate-500 hover:text-slate-900 dark:hover:text-white flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>

        <div className="rounded-xl bg-slate-950 p-3 flex items-center justify-center overflow-hidden">
          <div
            ref={stageRef}
            onPointerMove={onPointerMove}
            onPointerUp={stopDrag}
            onPointerCancel={stopDrag}
            className="relative inline-block select-none touch-none max-w-full"
          >
            <canvas
              ref={canvasRef}
              className="max-h-[55vh] max-w-full w-auto h-auto block rounded"
            />
            {/* Darkened outer mask */}
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="absolute inset-0 w-full h-full pointer-events-none"
            >
              <defs>
                <mask id="id-crop-mask">
                  <rect width="100" height="100" fill="white" />
                  <rect
                    x={crop.x * 100}
                    y={crop.y * 100}
                    width={crop.w * 100}
                    height={crop.h * 100}
                    fill="black"
                  />
                </mask>
              </defs>
              <rect
                width="100"
                height="100"
                fill="rgba(2, 6, 23, 0.58)"
                mask="url(#id-crop-mask)"
              />
            </svg>

            {/* Draggable Crop Box */}
            <div
              onPointerDown={(e) => startDrag('move', e)}
              style={{
                left: `${crop.x * 100}%`,
                top: `${crop.y * 100}%`,
                width: `${crop.w * 100}%`,
                height: `${crop.h * 100}%`,
              }}
              className="absolute border-2 border-amber-400 cursor-move touch-none"
            >
              {(
                [
                  { h: 'nw' as const, cls: '-top-2.5 -left-2.5 cursor-nwse-resize' },
                  { h: 'ne' as const, cls: '-top-2.5 -right-2.5 cursor-nesw-resize' },
                  { h: 'sw' as const, cls: '-bottom-2.5 -left-2.5 cursor-nesw-resize' },
                  { h: 'se' as const, cls: '-bottom-2.5 -right-2.5 cursor-nwse-resize' },
                ] as const
              ).map((corner) => (
                <button
                  key={corner.h}
                  type="button"
                  aria-label={`Resize ${corner.h}`}
                  onPointerDown={(e) => startDrag(corner.h, e)}
                  className={`absolute w-5 h-5 rounded-full bg-amber-400 border-2 border-white shadow-md ${corner.cls}`}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setRotation((r) => ((r + 90) % 360) as 0 | 90 | 180 | 270);
                setCrop((c) => rotateCrop90CW(c));
              }}
              className="min-h-[40px] px-3 py-1.5 rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#182032] inline-flex items-center gap-1.5"
            >
              <RotateCw className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span className="font-mono tabular-nums">Rotate 90° ({rotation}°)</span>
            </button>
            <button
              type="button"
              onClick={() => setCrop(FULL_CROP)}
              className="min-h-[40px] px-3 py-1.5 rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#182032] inline-flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>Reset Crop</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] px-4 py-1.5 rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] text-xs font-medium text-slate-600 dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => onApply(rotation, crop)}
              className="min-h-[40px] px-4 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 active:scale-[0.98]"
            >
              <Check className="w-4 h-4" strokeWidth={1.75} />
              <span>Apply Crop</span>
            </button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
};

const IdCardMergerTool: React.FC<IdCardMergerToolProps> = ({ onBack }) => {
  const [frontSlot, setFrontSlot] = useState<CardSlot | null>(null);
  const [backSlot, setBackSlot] = useState<CardSlot | null>(null);
  const [croppingSide, setCroppingSide] = useState<'front' | 'back' | null>(null);

  const [layout, setLayout] = useState<IdLayout>('top-bottom');
  const [quality, setQuality] = useState<IdQuality>('print-300');
  const [exportFormat, setExportFormat] = useState<IdExportFormat>('pdf');
  const [addCardLabels, setAddCardLabels] = useState<boolean>(true);

  const [isProcessing, setIsProcessing] = useState(false);
  const [progressState, setProgressState] = useState<{ percent: number; stage: string }>({
    percent: 0,
    stage: 'Idle',
  });
  const [resultBlob, setResultBlob] = useState<Blob | null>(null);
  const [resultPreviewUrl, setResultPreviewUrl] = useState<string | null>(null);
  const [durationMs, setDurationMs] = useState<number | null>(null);
  const [loadingSample, setLoadingSample] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const frontInputRef = useRef<HTMLInputElement>(null);
  const backInputRef = useRef<HTMLInputElement>(null);
  const trackedUrlsRef = useRef<{ front?: string; back?: string; result?: string }>({});

  useEffect(() => {
    const urls = trackedUrlsRef.current;
    return () => {
      if (urls.front) URL.revokeObjectURL(urls.front);
      if (urls.back) URL.revokeObjectURL(urls.back);
      if (urls.result) URL.revokeObjectURL(urls.result);
    };
  }, []);

  const setSlotFile = (side: 'front' | 'back', file: File) => {
    if (
      !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) &&
      !/\.(jpe?g|png|webp)$/i.test(file.name)
    ) {
      setErrorMsg('Please select JPG, PNG, or WebP photos.');
      return;
    }
    setErrorMsg(null);
    setResultBlob(null);
    setDurationMs(null);

    const url = URL.createObjectURL(file);
    if (side === 'front') {
      if (trackedUrlsRef.current.front) URL.revokeObjectURL(trackedUrlsRef.current.front);
      trackedUrlsRef.current.front = url;
      setFrontSlot({ file, previewUrl: url, rotation: 0, crop: FULL_CROP });
    } else {
      if (trackedUrlsRef.current.back) URL.revokeObjectURL(trackedUrlsRef.current.back);
      trackedUrlsRef.current.back = url;
      setBackSlot({ file, previewUrl: url, rotation: 0, crop: FULL_CROP });
    }
  };

  const handleTrySample = async () => {
    setLoadingSample(true);
    setErrorMsg(null);
    try {
      const { front, back } = await createSampleIdPair();
      setSlotFile('front', front);
      setSlotFile('back', back);
    } catch {
      setErrorMsg('Failed to generate sample ID cards.');
    } finally {
      setLoadingSample(false);
    }
  };

  const rotateSlot = (side: 'front' | 'back') => {
    const updater = (prev: CardSlot | null): CardSlot | null =>
      prev
        ? {
            ...prev,
            rotation: ((prev.rotation + 90) % 360) as 0 | 90 | 180 | 270,
            crop: rotateCrop90CW(prev.crop),
          }
        : null;
    if (side === 'front') setFrontSlot(updater);
    else setBackSlot(updater);
    setResultBlob(null);
  };

  const swapSides = () => {
    setFrontSlot(backSlot);
    setBackSlot(frontSlot);
    const oldFront = trackedUrlsRef.current.front;
    trackedUrlsRef.current.front = trackedUrlsRef.current.back;
    trackedUrlsRef.current.back = oldFront;
    setResultBlob(null);
  };

  const drawRotatedSlotIntoBox = async (
    ctx: CanvasRenderingContext2D,
    slot: CardSlot,
    boxX: number,
    boxY: number,
    boxW: number,
    boxH: number,
    labelText?: string
  ) => {
    const decoded = await decodeImageFast(slot.file);
    try {
      const rot = slot.rotation;
      const effW = rot === 90 || rot === 270 ? decoded.height : decoded.width;
      const effH = rot === 90 || rot === 270 ? decoded.width : decoded.height;

      const rotCanvas = document.createElement('canvas');
      rotCanvas.width = effW;
      rotCanvas.height = effH;
      const rctx = rotCanvas.getContext('2d')!;
      rctx.translate(effW / 2, effH / 2);
      rctx.rotate((rot * Math.PI) / 180);
      rctx.imageSmoothingEnabled = true;
      rctx.imageSmoothingQuality = 'high';
      rctx.drawImage(decoded.source, -decoded.width / 2, -decoded.height / 2);

      const sx = slot.crop.x * effW;
      const sy = slot.crop.y * effH;
      const sw = Math.max(16, slot.crop.w * effW);
      const sh = Math.max(16, slot.crop.h * effH);

      const labelOffset = labelText ? Math.round(boxH * 0.08) : 0;
      const availH = boxH - labelOffset;
      const scale = Math.min(boxW / sw, availH / sh);
      const drawW = sw * scale;
      const drawH = sh * scale;
      const cx = boxX + boxW / 2;
      const cy = boxY + labelOffset + availH / 2;

      if (labelText) {
        ctx.fillStyle = '#475569';
        ctx.font = `700 ${Math.max(18, Math.round(boxH * 0.042))}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(labelText, cx, boxY + labelOffset * 0.45);
      }

      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(rotCanvas, sx, sy, sw, sh, cx - drawW / 2, cy - drawH / 2, drawW, drawH);
      ctx.restore();

      rotCanvas.width = 0;
      rotCanvas.height = 0;

      // Subtle hairline border around the ID card
      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = Math.max(2, Math.round(boxW * 0.003));
      ctx.strokeRect(cx - drawW / 2, cy - drawH / 2, drawW, drawH);
    } finally {
      decoded.release();
    }
  };

  const handleMerge = async () => {
    if (!frontSlot || !backSlot) {
      setErrorMsg('Please upload both Front and Back ID card photos.');
      return;
    }

    const startTime = performance.now();
    setIsProcessing(true);
    setErrorMsg(null);
    setResultBlob(null);
    setProgressState({ percent: 0, stage: 'Preparing A4 sheet canvas…' });
    await yieldFrame(16);

    try {
      // Standard A4 portrait 300 DPI: 2480 x 3508
      const canvasW = quality === 'print-300' ? 2480 : 1240;
      const canvasH = quality === 'print-300' ? 3508 : 1754;

      const canvas = document.createElement('canvas');
      canvas.width = canvasW;
      canvas.height = canvasH;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvasW, canvasH);

      const pad = Math.round(canvasW * 0.075);
      const gap = Math.round(canvasW * 0.045);

      setProgressState({ percent: 28, stage: 'Placing Front ID side…' });
      await yieldFrame(16);

      if (layout === 'top-bottom') {
        const boxW = canvasW - pad * 2;
        const boxH = (canvasH - pad * 2 - gap) / 2;
        await drawRotatedSlotIntoBox(
          ctx,
          frontSlot,
          pad,
          pad,
          boxW,
          boxH,
          addCardLabels ? 'FRONT SIDE' : undefined
        );
        setProgressState({ percent: 58, stage: 'Placing Back ID side…' });
        await yieldFrame(16);
        await drawRotatedSlotIntoBox(
          ctx,
          backSlot,
          pad,
          pad + boxH + gap,
          boxW,
          boxH,
          addCardLabels ? 'BACK SIDE' : undefined
        );
      } else {
        const boxW = (canvasW - pad * 2 - gap) / 2;
        const boxH = Math.round(canvasH * 0.56);
        const startY = Math.round((canvasH - boxH) / 2);
        await drawRotatedSlotIntoBox(
          ctx,
          frontSlot,
          pad,
          startY,
          boxW,
          boxH,
          addCardLabels ? 'FRONT SIDE' : undefined
        );
        setProgressState({ percent: 58, stage: 'Placing Back ID side…' });
        await yieldFrame(16);
        await drawRotatedSlotIntoBox(
          ctx,
          backSlot,
          pad + boxW + gap,
          startY,
          boxW,
          boxH,
          addCardLabels ? 'BACK SIDE' : undefined
        );
      }

      setProgressState({ percent: 78, stage: 'Optimizing output…' });
      await yieldFrame(16);

      let jpgBlob: Blob;
      if (quality === 'portal-200kb') {
        const targetKB = exportFormat === 'pdf' ? 182 : 192;
        const res = await compressCanvasToTargetKB(canvas, 'image/jpeg', targetKB);
        jpgBlob = res.blob;
      } else {
        jpgBlob = await canvasToBlob(canvas, 'image/jpeg', quality === 'print-300' ? 0.94 : 0.86);
      }

      canvas.width = 0;
      canvas.height = 0;

      const previewUrl = URL.createObjectURL(jpgBlob);
      let finalBlob = jpgBlob;

      if (exportFormat === 'pdf') {
        setProgressState({ percent: 92, stage: 'Packaging A4 PDF…' });
        await yieldFrame(14);
        const pdfDoc = await PDFDocument.create();
        const jpgBytes = new Uint8Array(await jpgBlob.arrayBuffer());
        const embedded = await pdfDoc.embedJpg(jpgBytes);
        const a4W = 595.28;
        const a4H = 841.89;
        const page = pdfDoc.addPage([a4W, a4H]);
        page.drawImage(embedded, { x: 0, y: 0, width: a4W, height: a4H });
        const pdfBytes = await pdfDoc.save();
        const copy = new Uint8Array(pdfBytes.byteLength);
        copy.set(pdfBytes);
        finalBlob = new Blob([copy], { type: 'application/pdf' });
      }

      setProgressState({ percent: 100, stage: 'A4 Sheet Ready!' });
      await yieldFrame(16);

      if (trackedUrlsRef.current.result) URL.revokeObjectURL(trackedUrlsRef.current.result);
      trackedUrlsRef.current.result = previewUrl;
      setResultPreviewUrl(previewUrl);
      setResultBlob(finalBlob);
      setDurationMs(Math.round(performance.now() - startTime));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not merge ID card photos.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDownload = () => {
    if (!resultBlob) return;
    downloadBlob(resultBlob, `pixelvault-id-card-a4.${exportFormat}`);
  };

  return (
    <ToolShell
      toolId="id-card-merger"
      title="ID Card Front + Back Merger"
      subtitle="Place Aadhaar, PAN, or Voter ID front & back onto one clean A4 sheet locally."
      accentColor="amber"
      onBack={onBack}
      onLoadSample={handleTrySample}
      sampleLabel="Try Sample ID Cards"
      loadingSample={loadingSample}
    >
      <input
        ref={frontInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) setSlotFile('front', f);
          e.target.value = '';
        }}
      />
      <input
        ref={backInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) setSlotFile('back', f);
          e.target.value = '';
        }}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Zone 1: Stage (Front & Back Cards + Progress + Output Sheet Preview) */}
        <div className="lg:col-span-7 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {(
              [
                { side: 'front' as const, title: 'Front Side', slot: frontSlot, ref: frontInputRef },
                { side: 'back' as const, title: 'Back Side', slot: backSlot, ref: backInputRef },
              ] as const
            ).map((item) => (
              <div
                key={item.side}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const f = e.dataTransfer.files?.[0];
                  if (f) setSlotFile(item.side, f);
                }}
                className="rounded-2xl bg-white dark:bg-[#111623] border border-[#E2E8F0] dark:border-white/[0.08] shadow-sm dark:shadow-none p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display font-bold text-sm text-slate-900 dark:text-white tracking-[-0.02em]">
                    {item.title}
                  </span>
                  {item.slot && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setCroppingSide(item.side)}
                        aria-label={`Crop ${item.title}`}
                        className={`min-h-[36px] px-2.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 transition-colors ${
                          item.slot.crop.w < 0.99 || item.slot.crop.h < 0.99
                            ? 'border-amber-500 bg-amber-500/[0.12] text-amber-700 dark:text-amber-300'
                            : 'border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#182032]'
                        }`}
                      >
                        <Crop className="w-3.5 h-3.5" strokeWidth={1.75} />
                        <span>Crop</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => rotateSlot(item.side)}
                        aria-label={`Rotate ${item.title}`}
                        className="min-h-[36px] px-2.5 rounded-lg border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] text-xs font-mono font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#182032] inline-flex items-center gap-1 tabular-nums"
                      >
                        <RotateCw className="w-3.5 h-3.5" strokeWidth={1.75} />
                        <span>{item.slot.rotation}°</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (item.side === 'front') setFrontSlot(null);
                          else setBackSlot(null);
                          setResultBlob(null);
                        }}
                        aria-label={`Remove ${item.title}`}
                        className="min-h-[36px] min-w-[36px] rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 flex items-center justify-center transition-colors"
                      >
                        <Trash2 className="w-4 h-4" strokeWidth={1.75} />
                      </button>
                    </div>
                  )}
                </div>

                {!item.slot ? (
                  <button
                    type="button"
                    onClick={() => item.ref.current?.click()}
                    className="w-full min-h-[190px] rounded-xl border-2 border-dashed border-[#E2E8F0] dark:border-white/[0.12] bg-[#F8FAFC] dark:bg-[#090D16] hover:border-amber-500/60 flex flex-col items-center justify-center gap-2.5 p-4 text-center transition-colors"
                  >
                    <div className="w-11 h-11 rounded-[12px] bg-amber-500/[0.12] text-amber-600 dark:text-amber-400 flex items-center justify-center">
                      <CreditCard className="w-5 h-5" strokeWidth={1.75} />
                    </div>
                    <span className="font-display font-semibold text-sm text-slate-800 dark:text-slate-200 tracking-[-0.015em]">
                      Upload {item.title} Photo
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      Aadhaar, PAN, Voter ID, or Driving License
                    </span>
                  </button>
                ) : (
                  <div className="space-y-2">
                    <div className="rounded-xl bg-[#F8FAFC] dark:bg-[#090D16] border border-[#E2E8F0] dark:border-white/[0.08] p-3 flex items-center justify-center h-[190px] overflow-hidden">
                      <CardPreviewThumb slot={item.slot} alt={`${item.title} preview`} />
                    </div>
                    <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                      <span className="truncate">{item.slot.file.name}</span>
                      <button
                        type="button"
                        onClick={() => item.ref.current?.click()}
                        className="text-amber-600 dark:text-amber-400 font-semibold hover:underline shrink-0 ml-2 inline-flex items-center gap-1"
                      >
                        <ImagePlus className="w-3.5 h-3.5" strokeWidth={1.75} />
                        <span>Replace</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs sm:text-sm text-rose-700 dark:text-rose-300"
            >
              {errorMsg}
            </div>
          )}

          {isProcessing && (
            <ProcessingProgressBar
              percent={progressState.percent}
              stage={progressState.stage}
              accentColor="amber"
            />
          )}

          {!isProcessing && resultBlob && resultPreviewUrl && (
            <div className="rounded-2xl bg-white dark:bg-[#111623] border border-[#E2E8F0] dark:border-white/[0.08] shadow-sm dark:shadow-none p-4 sm:p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                {durationMs !== null && (
                  <CompletionBadge
                    title={`Merged A4 ${exportFormat.toUpperCase()} Ready`}
                    subtitle={`${formatBytes(resultBlob.size)} · ${(durationMs / 1000).toFixed(2)}s`}
                  />
                )}
                <button
                  type="button"
                  onClick={handleDownload}
                  className="min-h-[46px] px-6 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98]"
                >
                  <Download className="w-4 h-4" strokeWidth={1.75} />
                  <span>Download {exportFormat.toUpperCase()}</span>
                </button>
              </div>

              <div className="rounded-xl bg-[#F8FAFC] dark:bg-[#090D16] border border-[#E2E8F0] dark:border-white/[0.08] p-4 flex items-center justify-center">
                <img
                  src={resultPreviewUrl}
                  alt="Merged A4 ID card sheet preview"
                  className="max-h-[460px] w-auto rounded-md shadow-md border border-[#E2E8F0] dark:border-white/[0.08]"
                />
              </div>
            </div>
          )}
        </div>

        {/* Zone 2: Control Dock */}
        <div className="lg:col-span-5 lg:sticky lg:top-20 rounded-2xl bg-white dark:bg-[#111623] border border-[#E2E8F0] dark:border-white/[0.08] shadow-sm dark:shadow-none p-4 sm:p-5 space-y-5">
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              A4 Layout
            </label>
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#F8FAFC] dark:bg-[#090D16] border border-[#E2E8F0] dark:border-white/[0.08]">
              {(
                [
                  { id: 'top-bottom' as IdLayout, label: 'Top & Bottom' },
                  { id: 'side-by-side' as IdLayout, label: 'Side-by-Side' },
                ] as const
              ).map((opt) => {
                const active = layout === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setLayout(opt.id)}
                    className={`relative min-h-[40px] px-2.5 rounded-lg text-xs font-semibold transition-colors ${
                      active
                        ? 'text-slate-950'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="id-layout-pill"
                        transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                        className="absolute inset-0 rounded-lg bg-amber-500 shadow-sm"
                      />
                    )}
                    <span className="relative z-10">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Output Quality
            </label>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#F8FAFC] dark:bg-[#090D16] border border-[#E2E8F0] dark:border-white/[0.08]">
              {(
                [
                  { id: 'print-300' as IdQuality, label: '300 DPI' },
                  { id: 'web' as IdQuality, label: 'Web' },
                  { id: 'portal-200kb' as IdQuality, label: '<200 KB' },
                ] as const
              ).map((q) => {
                const active = quality === q.id;
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setQuality(q.id)}
                    className={`relative min-h-[40px] px-2 rounded-lg text-[11px] font-semibold transition-colors ${
                      active
                        ? 'text-slate-950'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="id-quality-pill"
                        transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                        className="absolute inset-0 rounded-lg bg-amber-500 shadow-sm"
                      />
                    )}
                    <span className="relative z-10">{q.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Export Format
            </label>
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#F8FAFC] dark:bg-[#090D16] border border-[#E2E8F0] dark:border-white/[0.08]">
              {(
                [
                  { id: 'pdf' as IdExportFormat, label: 'A4 PDF' },
                  { id: 'jpg' as IdExportFormat, label: 'A4 JPG' },
                ] as const
              ).map((f) => {
                const active = exportFormat === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setExportFormat(f.id)}
                    className={`relative min-h-[40px] px-3 rounded-lg text-xs font-semibold transition-colors ${
                      active
                        ? 'text-slate-950'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="id-format-pill"
                        transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                        className="absolute inset-0 rounded-lg bg-amber-500 shadow-sm"
                      />
                    )}
                    <span className="relative z-10">{f.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col gap-3 pt-3 border-t border-[#E2E8F0] dark:border-white/[0.08]">
            <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={addCardLabels}
                onChange={(e) => setAddCardLabels(e.target.checked)}
                className="w-4 h-4 rounded accent-amber-500"
              />
              <span>Add subtle &quot;FRONT SIDE / BACK SIDE&quot; labels</span>
            </label>

            {frontSlot && backSlot && (
              <button
                type="button"
                onClick={swapSides}
                className="min-h-[38px] px-3 rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#182032] inline-flex items-center justify-center gap-1.5 transition-all active:scale-[0.98]"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>Swap Front &amp; Back</span>
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={handleMerge}
            disabled={!frontSlot || !backSlot || isProcessing}
            className="min-h-[48px] w-full rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-50 shadow-sm shadow-amber-500/20"
          >
            <Play className="w-4 h-4 fill-current" strokeWidth={1.75} />
            <span>
              {isProcessing
                ? 'Merging onto A4 Canvas…'
                : resultBlob
                ? 'Re-Merge ID Cards'
                : 'Merge ID Cards'}
            </span>
          </button>
        </div>
      </div>

      <AnimatePresence>
        {croppingSide === 'front' && frontSlot && (
          <IdCropModal
            key="crop-front"
            title="Front Side"
            slot={frontSlot}
            onClose={() => setCroppingSide(null)}
            onApply={(rot, crop) => {
              setFrontSlot((prev) => (prev ? { ...prev, rotation: rot, crop } : null));
              setResultBlob(null);
              setCroppingSide(null);
            }}
          />
        )}
        {croppingSide === 'back' && backSlot && (
          <IdCropModal
            key="crop-back"
            title="Back Side"
            slot={backSlot}
            onClose={() => setCroppingSide(null)}
            onApply={(rot, crop) => {
              setBackSlot((prev) => (prev ? { ...prev, rotation: rot, crop } : null));
              setResultBlob(null);
              setCroppingSide(null);
            }}
          />
        )}
      </AnimatePresence>
    </ToolShell>
  );
};

export default IdCardMergerTool;
