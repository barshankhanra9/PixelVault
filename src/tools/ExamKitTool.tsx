import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  CheckCircle2,
  Crop,
  Download,
  FileCheck2,
  Fingerprint,
  GraduationCap,
  ImagePlus,
  Lock,
  Move,
  PenTool,
  Play,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  Upload,
  UserSquare2,
  ZoomIn,
} from 'lucide-react';
import { CompletionBadge } from '../components/CompletionBadge';
import { ProcessingProgressBar } from '../components/ProcessingProgressBar';
import { ToolShell } from '../components/ToolShell';
import { useLanguage } from '../context/LanguageContext';
import {
  ExamPortalPreset,
  INDIAN_EXAM_PRESETS,
  getExamPortalPresetById,
} from '../data/examPresets';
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

type ExamPresetId = 'passport' | 'signature' | 'thumb' | 'document';
type QuarterTurn = 0 | 90 | 180 | 270;
type DragHandle = 'move' | 'pan' | 'nw' | 'ne' | 'sw' | 'se';

interface FreeCropRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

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

const DEFAULT_FREE_CROP: FreeCropRect = {
  x: 0.06,
  y: 0.06,
  w: 0.88,
  h: 0.88,
};

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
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
  const list: ExamPresetConfig[] = [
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
  ];

  if (portal?.leftThumb) {
    list.push({
      id: 'thumb',
      label: 'Left Thumb',
      rangeLabel: `${portal.leftThumb.minKB}–${portal.leftThumb.maxKB} KB`,
      minKB: portal.leftThumb.minKB,
      maxKB: portal.leftThumb.maxKB,
      targetKB: portal.leftThumb.targetKB,
      defaultW: portal.leftThumb.widthPx,
      defaultH: portal.leftThumb.heightPx,
      description: `${portal.leftThumb.dimensionsCm} · ${portal.leftThumb.dimensionsPx}`,
    });
  }

  list.push({
    id: 'document',
    label: labels.documentLabel,
    rangeLabel: '< 200 KB',
    minKB: 0,
    maxKB: 200,
    targetKB: 185,
    defaultW: 1200,
    defaultH: 850,
    description: labels.documentDesc,
  });

  return list;
}

function getRotatedDimensions(
  w: number,
  h: number,
  rotate90: QuarterTurn
): { w: number; h: number } {
  if (rotate90 === 90 || rotate90 === 270) {
    return { w: h, h: w };
  }
  return { w, h };
}

function drawTransformedSource(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  srcW: number,
  srcH: number,
  boxW: number,
  boxH: number,
  options: {
    fitMode: 'cover' | 'contain' | 'contain-padded';
    rotate90: QuarterTurn;
    fineRotateDeg: number;
    zoom: number;
    panX: number;
    panY: number;
  }
): void {
  const { w: effW, h: effH } = getRotatedDimensions(srcW, srcH, options.rotate90);
  let baseScale = 1;
  if (options.fitMode === 'cover') {
    baseScale = Math.max(boxW / effW, boxH / effH);
  } else if (options.fitMode === 'contain-padded') {
    baseScale = Math.min((boxW * 0.9) / effW, (boxH * 0.9) / effH);
  } else {
    baseScale = Math.min(boxW / effW, boxH / effH);
  }

  const totalScale = baseScale * options.zoom;
  const totalAngleRad = ((options.rotate90 + options.fineRotateDeg) * Math.PI) / 180;

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.translate(boxW / 2 + options.panX * boxW, boxH / 2 + options.panY * boxH);
  ctx.rotate(totalAngleRad);
  ctx.scale(totalScale, totalScale);
  ctx.drawImage(source, -srcW / 2, -srcH / 2, srcW, srcH);
  ctx.restore();
}

function drawNameDateStrip(
  ctx: CanvasRenderingContext2D,
  targetW: number,
  photoAreaH: number,
  stripHeight: number,
  candidateName: string,
  photoDate: string
): void {
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, photoAreaH, targetW, stripHeight);

  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = Math.max(1.5, targetW * 0.004);
  ctx.beginPath();
  ctx.moveTo(0, photoAreaH);
  ctx.lineTo(targetW, photoAreaH);
  ctx.stroke();

  const cleanName = candidateName.trim().toUpperCase() || 'CANDIDATE NAME';
  const cleanDate = photoDate.trim() || 'DD-MM-YYYY';

  ctx.fillStyle = '#0F172A';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  let fontSize = Math.max(9, Math.round(stripHeight * 0.34));
  ctx.font = `700 ${fontSize}px sans-serif`;
  while (ctx.measureText(cleanName).width > targetW - 20 && fontSize > 9) {
    fontSize -= 1;
    ctx.font = `700 ${fontSize}px sans-serif`;
  }

  ctx.fillText(cleanName, targetW / 2, photoAreaH + stripHeight * 0.36);
  ctx.font = `600 ${Math.max(8, Math.round(stripHeight * 0.27))}px monospace`;
  ctx.fillText(`DOP: ${cleanDate}`, targetW / 2, photoAreaH + stripHeight * 0.72);
}

/**
 * Inserts valid standard JPEG COM (0xFF 0xFE) metadata padding segments immediately
 * after SOI (0xFF 0xD8) so exact official pixel dimensions (e.g. 140x60 or 138x177)
 * remain completely untouched while meeting minimum portal KB rules.
 */
async function padJpegToMinBytes(blob: Blob, targetBytes: number): Promise<Blob> {
  if (blob.size >= targetBytes) return blob;
  const raw = new Uint8Array(await blob.arrayBuffer());
  if (raw.length < 4 || raw[0] !== 0xff || raw[1] !== 0xd8) {
    return blob;
  }

  let remaining = targetBytes - raw.length;
  const chunks: Uint8Array[] = [raw.slice(0, 2)];

  while (remaining > 4) {
    const payloadLen = Math.min(65500, remaining - 4);
    const segLen = payloadLen + 2;
    const seg = new Uint8Array(payloadLen + 4);
    seg[0] = 0xff;
    seg[1] = 0xfe;
    seg[2] = (segLen >> 8) & 0xff;
    seg[3] = segLen & 0xff;
    seg.fill(0x20, 4);
    chunks.push(seg);
    remaining -= payloadLen + 4;
  }

  chunks.push(raw.slice(2));
  const totalLen = chunks.reduce((sum, c) => sum + c.length, 0);
  const out = new Uint8Array(totalLen);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }

  return new Blob([out], { type: 'image/jpeg' });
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
  onSelectPortal?: (id: string | null) => void;
  onOpenPresets?: () => void;
  onClearPortal?: () => void;
}

const ExamKitTool: React.FC<ExamKitToolProps> = ({
  onBack,
  portalPresetId,
  onSelectPortal,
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
  const [editorImage, setEditorImage] = useState<HTMLImageElement | null>(null);

  // Custom Mode adjustable dimensions & KB (string-backed for smooth typing)
  const [customWidthText, setCustomWidthText] = useState<string>('413');
  const [customHeightText, setCustomHeightText] = useState<string>('531');
  const [customTargetKBText, setCustomTargetKBText] = useState<string>('42');

  // Interactive framing transforms (active in ALL modes)
  const [rotate90, setRotate90] = useState<QuarterTurn>(0);
  const [fineRotateDeg, setFineRotateDeg] = useState<number>(0);
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [freeCrop, setFreeCrop] = useState<FreeCropRect>(DEFAULT_FREE_CROP);
  const [customDragMode, setCustomDragMode] = useState<'crop' | 'pan'>('crop');

  // View tab when output already exists
  const [viewMode, setViewMode] = useState<'editor' | 'output'>('editor');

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
  const editorCanvasRef = useRef<HTMLCanvasElement>(null);
  const previewUrlRef = useRef<string | null>(null);
  const sourceUrlRef = useRef<string | null>(null);
  const processRunRef = useRef(0);
  const dragSessionRef = useRef<{
    handle: DragHandle;
    startClientX: number;
    startClientY: number;
    startPan: { x: number; y: number };
    startCrop: FreeCropRect;
  } | null>(null);

  // Sync presetId if portal changes away from a portal with Left Thumb
  useEffect(() => {
    if (presetId === 'thumb' && !activePortal?.leftThumb) {
      setPresetId('passport');
    }
  }, [activePortal, presetId]);

  useEffect(() => {
    if (activePortal) {
      setAddNameDateStrip(activePortal.photo.nameDateRequired);
    }
  }, [activePortal]);

  // Keep Custom Mode default dimensions aligned when switching category in Custom Mode
  useEffect(() => {
    if (activePortal && presetId !== 'document') return;
    if (presetId === 'passport') {
      setCustomWidthText('413');
      setCustomHeightText('531');
      setCustomTargetKBText('42');
    } else if (presetId === 'signature') {
      setCustomWidthText('420');
      setCustomHeightText('180');
      setCustomTargetKBText('16');
    } else if (presetId === 'thumb') {
      setCustomWidthText('240');
      setCustomHeightText('240');
      setCustomTargetKBText('35');
    } else {
      if (editorImage) {
        const { w: ew, h: eh } = getRotatedDimensions(
          editorImage.naturalWidth || 1200,
          editorImage.naturalHeight || 850,
          rotate90
        );
        const targetW = Math.min(1200, ew);
        setCustomWidthText(String(targetW));
        setCustomHeightText(String(Math.max(100, Math.round((targetW * eh) / ew))));
      } else {
        setCustomWidthText('1200');
        setCustomHeightText('850');
      }
      setCustomTargetKBText('185');
    }
  }, [activePortal, presetId]);

  // Decode loaded image into HTMLImageElement for instant 60fps interactive framing
  useEffect(() => {
    if (!sourcePreviewUrl) {
      setEditorImage(null);
      return;
    }
    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (!cancelled) {
        setEditorImage(img);
        if (presetId === 'document') {
          const nw = img.naturalWidth || 1200;
          const nh = img.naturalHeight || 850;
          const targetW = Math.min(1200, nw);
          setCustomWidthText(String(targetW));
          setCustomHeightText(String(Math.max(100, Math.round((targetW * nh) / nw))));
        }
      }
    };
    img.src = sourcePreviewUrl;
    return () => {
      cancelled = true;
    };
  }, [sourcePreviewUrl]);

  useEffect(() => {
    return () => {
      processRunRef.current++;
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
      if (sourceUrlRef.current) URL.revokeObjectURL(sourceUrlRef.current);
    };
  }, []);

  const activePreset = examPresets.find((p) => p.id === presetId) ?? examPresets[0];
  const isPresetLocked = Boolean(activePortal && presetId !== 'document');

  const parsedCustomW = Number.parseInt(customWidthText, 10);
  const parsedCustomH = Number.parseInt(customHeightText, 10);
  const parsedCustomKB = Number.parseInt(customTargetKBText, 10);

  const effectiveTargetW = isPresetLocked
    ? activePreset.defaultW
    : clamp(Number.isFinite(parsedCustomW) ? parsedCustomW : activePreset.defaultW, 40, 4000);
  const effectiveTargetH = isPresetLocked
    ? activePreset.defaultH
    : clamp(Number.isFinite(parsedCustomH) ? parsedCustomH : activePreset.defaultH, 40, 4000);
  const effectiveTargetKB = isPresetLocked
    ? activePreset.targetKB
    : clamp(Number.isFinite(parsedCustomKB) ? parsedCustomKB : activePreset.targetKB, 4, 2048);

  const resetTransforms = () => {
    setRotate90(0);
    setFineRotateDeg(0);
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setFreeCrop(DEFAULT_FREE_CROP);
    setViewMode('editor');
  };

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

    setRotate90(0);
    setFineRotateDeg(0);
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setFreeCrop(DEFAULT_FREE_CROP);
    setViewMode('editor');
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

  const handlePortalDropdownChange = (nextId: string) => {
    const normalized = nextId.trim() ? nextId : null;
    if (onSelectPortal) {
      onSelectPortal(normalized);
    } else if (!normalized && onClearPortal) {
      onClearPortal();
    }
    setViewMode('editor');
  };

  // Compute interactive stage geometry
  const getStageSize = useCallback((): { w: number; h: number } => {
    if (isPresetLocked) {
      const ratio = effectiveTargetW / Math.max(1, effectiveTargetH);
      if (ratio >= 1) {
        const w = 520;
        const h = Math.max(160, Math.round(w / ratio));
        return { w, h };
      }
      const h = 480;
      const w = Math.max(180, Math.round(h * ratio));
      return { w, h };
    }

    const srcW = editorImage?.naturalWidth || 800;
    const srcH = editorImage?.naturalHeight || 600;
    const { w: effW, h: effH } = getRotatedDimensions(srcW, srcH, rotate90);
    const ratio = effW / Math.max(1, effH);
    if (ratio >= 1) {
      const w = 580;
      const h = Math.max(220, Math.round(w / ratio));
      return { w, h };
    }
    const h = 480;
    const w = Math.max(220, Math.round(h * ratio));
    return { w, h };
  }, [editorImage, effectiveTargetH, effectiveTargetW, isPresetLocked, rotate90]);

  // Draw live interactive editor canvas
  useEffect(() => {
    const canvas = editorCanvasRef.current;
    if (!canvas || !editorImage || viewMode !== 'editor') return;

    const { w: stageW, h: stageH } = getStageSize();
    if (canvas.width !== stageW || canvas.height !== stageH) {
      canvas.width = stageW;
      canvas.height = stageH;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const srcW = editorImage.naturalWidth || editorImage.width;
    const srcH = editorImage.naturalHeight || editorImage.height;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, stageW, stageH);

    if (isPresetLocked) {
      const stripH =
        presetId === 'passport' && addNameDateStrip ? Math.round(stageH * 0.165) : 0;
      const photoAreaH = stageH - stripH;

      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, stageW, photoAreaH);
      ctx.clip();
      drawTransformedSource(ctx, editorImage, srcW, srcH, stageW, photoAreaH, {
        fitMode: presetId === 'passport' ? 'cover' : 'contain-padded',
        rotate90,
        fineRotateDeg,
        zoom,
        panX: pan.x,
        panY: pan.y,
      });
      ctx.restore();

      if (presetId === 'passport' && addNameDateStrip) {
        drawNameDateStrip(ctx, stageW, photoAreaH, stripH, candidateName, photoDate);
      }

      // Subtle official guide overlay
      ctx.save();
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 5]);
      if (presetId === 'passport') {
        ctx.beginPath();
        ctx.ellipse(
          stageW / 2,
          photoAreaH * 0.44,
          stageW * 0.27,
          photoAreaH * 0.34,
          0,
          0,
          Math.PI * 2
        );
        ctx.stroke();
      } else {
        const insetX = stageW * 0.06;
        const insetY = stageH * 0.08;
        ctx.strokeRect(insetX, insetY, stageW - insetX * 2, stageH - insetY * 2);
      }
      ctx.restore();
    } else {
      // Custom Mode: Draw transformed photo into full stage + Free Crop overlay
      drawTransformedSource(ctx, editorImage, srcW, srcH, stageW, stageH, {
        fitMode: 'contain',
        rotate90,
        fineRotateDeg,
        zoom,
        panX: pan.x,
        panY: pan.y,
      });

      const cx = freeCrop.x * stageW;
      const cy = freeCrop.y * stageH;
      const cw = freeCrop.w * stageW;
      const ch = freeCrop.h * stageH;

      // Dim outside Free Crop area
      ctx.save();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
      ctx.beginPath();
      ctx.rect(0, 0, stageW, stageH);
      ctx.rect(cx, cy, cw, ch);
      ctx.fill('evenodd');

      // Crop border
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 2;
      ctx.strokeRect(cx, cy, cw, ch);

      // Rule of thirds guides
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.38)';
      ctx.lineWidth = 1;
      for (let i = 1; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(cx + (cw * i) / 3, cy);
        ctx.lineTo(cx + (cw * i) / 3, cy + ch);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(cx, cy + (ch * i) / 3);
        ctx.lineTo(cx + cw, cy + (ch * i) / 3);
        ctx.stroke();
      }

      // 4 draggable corner handles
      const corners = [
        [cx, cy],
        [cx + cw, cy],
        [cx, cy + ch],
        [cx + cw, cy + ch],
      ];
      for (const [hx, hy] of corners) {
        ctx.fillStyle = '#F59E0B';
        ctx.strokeStyle = '#0B0F19';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(hx, hy, 7.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }
  }, [
    addNameDateStrip,
    candidateName,
    editorImage,
    fineRotateDeg,
    freeCrop,
    getStageSize,
    isPresetLocked,
    pan,
    photoDate,
    presetId,
    rotate90,
    viewMode,
    zoom,
  ]);

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = editorCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;

    let handle: DragHandle = 'pan';

    if (!isPresetLocked && customDragMode === 'crop') {
      const threshX = 28 / Math.max(120, rect.width);
      const threshY = 28 / Math.max(120, rect.height);
      const corners: { id: DragHandle; x: number; y: number }[] = [
        { id: 'nw', x: freeCrop.x, y: freeCrop.y },
        { id: 'ne', x: freeCrop.x + freeCrop.w, y: freeCrop.y },
        { id: 'sw', x: freeCrop.x, y: freeCrop.y + freeCrop.h },
        { id: 'se', x: freeCrop.x + freeCrop.w, y: freeCrop.y + freeCrop.h },
      ];
      let bestDist = Infinity;
      let matched: DragHandle | null = null;
      for (const c of corners) {
        const dx = Math.abs(nx - c.x);
        const dy = Math.abs(ny - c.y);
        if (dx <= threshX && dy <= threshY) {
          const dist = Math.hypot(dx, dy);
          if (dist < bestDist) {
            bestDist = dist;
            matched = c.id;
          }
        }
      }

      if (matched) {
        handle = matched;
      } else if (
        nx >= freeCrop.x &&
        nx <= freeCrop.x + freeCrop.w &&
        ny >= freeCrop.y &&
        ny <= freeCrop.y + freeCrop.h
      ) {
        handle = 'move';
      } else {
        handle = 'pan';
      }
    }

    canvas.setPointerCapture(e.pointerId);
    dragSessionRef.current = {
      handle,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startPan: { ...pan },
      startCrop: { ...freeCrop },
    };
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const session = dragSessionRef.current;
    const canvas = editorCanvasRef.current;
    if (!session || !canvas) return;

    const rect = canvas.getBoundingClientRect();
    const dx = (e.clientX - session.startClientX) / Math.max(1, rect.width);
    const dy = (e.clientY - session.startClientY) / Math.max(1, rect.height);

    if (session.handle === 'pan') {
      setPan({
        x: clamp(session.startPan.x + dx, -0.85, 0.85),
        y: clamp(session.startPan.y + dy, -0.85, 0.85),
      });
      return;
    }

    const sc = session.startCrop;
    const minSize = 0.12;

    if (session.handle === 'move') {
      const nextX = clamp(sc.x + dx, 0, 1 - sc.w);
      const nextY = clamp(sc.y + dy, 0, 1 - sc.h);
      setFreeCrop({ ...sc, x: nextX, y: nextY });
      return;
    }

    let left = sc.x;
    let top = sc.y;
    let right = sc.x + sc.w;
    let bottom = sc.y + sc.h;

    if (session.handle === 'nw' || session.handle === 'sw') {
      left = clamp(sc.x + dx, 0, right - minSize);
    }
    if (session.handle === 'ne' || session.handle === 'se') {
      right = clamp(sc.x + sc.w + dx, left + minSize, 1);
    }
    if (session.handle === 'nw' || session.handle === 'ne') {
      top = clamp(sc.y + dy, 0, bottom - minSize);
    }
    if (session.handle === 'sw' || session.handle === 'se') {
      bottom = clamp(sc.y + sc.h + dy, top + minSize, 1);
    }

    setFreeCrop({
      x: left,
      y: top,
      w: right - left,
      h: bottom - top,
    });
  };

  const handleCanvasPointerEnd = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragSessionRef.current) {
      dragSessionRef.current = null;
      try {
        editorCanvasRef.current?.releasePointerCapture(e.pointerId);
      } catch {
        // ignore if already released
      }
    }
  };

  const handleMatchCropAspect = () => {
    const { w: stageW, h: stageH } = getStageSize();
    const cropPxW = Math.max(1, freeCrop.w * stageW);
    const cropPxH = Math.max(1, freeCrop.h * stageH);
    const w = effectiveTargetW;
    setCustomHeightText(String(clamp(Math.round((w * cropPxH) / cropPxW), 40, 4000)));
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
    const targetW = effectiveTargetW;
    const targetH = effectiveTargetH;
    const targetKB = effectiveTargetKB;
    const minKB = isPresetLocked ? preset.minKB : 0;
    const maxKB = isPresetLocked ? preset.maxKB : targetKB;

    try {
      setProgressState({ percent: 15, stage: 'Decoding high-res image…' });
      await yieldFrame(16);

      const decoded = await decodeImageFast(sourceFile);
      let canvas: HTMLCanvasElement;

      try {
        if (processRunRef.current !== runId) return;

        setProgressState({ percent: 40, stage: 'Applying crop, rotation & framing…' });
        await yieldFrame(16);

        canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas 2D context unavailable.');

        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';

        if (isPresetLocked) {
          // Preset Mode: Locked aspect ratio + pan/zoom/rotate inside exact official dimensions
          if (preset.id === 'passport') {
            const stripHeight = addNameDateStrip ? Math.round(targetH * 0.165) : 0;
            const photoAreaH = targetH - stripHeight;

            ctx.save();
            ctx.beginPath();
            ctx.rect(0, 0, targetW, photoAreaH);
            ctx.clip();
            drawTransformedSource(
              ctx,
              decoded.source,
              decoded.width,
              decoded.height,
              targetW,
              photoAreaH,
              {
                fitMode: 'cover',
                rotate90,
                fineRotateDeg,
                zoom,
                panX: pan.x,
                panY: pan.y,
              }
            );
            ctx.restore();

            if (addNameDateStrip) {
              drawNameDateStrip(ctx, targetW, photoAreaH, stripHeight, candidateName, photoDate);
            }
          } else {
            // Signature or Left Thumb (official dimensions)
            drawTransformedSource(
              ctx,
              decoded.source,
              decoded.width,
              decoded.height,
              targetW,
              targetH,
              {
                fitMode: 'contain-padded',
                rotate90,
                fineRotateDeg,
                zoom,
                panX: pan.x,
                panY: pan.y,
              }
            );

            if (paperFixStrength > 0) {
              setProgressState({ percent: 58, stage: 'Cleaning white paper…' });
              await yieldFrame(16);
              applyWhitePaperFix(canvas, paperFixStrength);
            }
          }
        } else {
          // Custom Mode: Render high-res stage matching the editor stage, slice Free Crop, then scale into targetW x targetH
          const { w: effW, h: effH } = getRotatedDimensions(
            decoded.width,
            decoded.height,
            rotate90
          );
          const effRatio = effW / Math.max(1, effH);
          const hiMax = Math.max(1800, targetW * 2, targetH * 2);
          const stageW = effRatio >= 1 ? hiMax : Math.max(200, Math.round(hiMax * effRatio));
          const stageH = effRatio >= 1 ? Math.max(200, Math.round(hiMax / effRatio)) : hiMax;

          const stageCanvas = document.createElement('canvas');
          stageCanvas.width = stageW;
          stageCanvas.height = stageH;
          const sctx = stageCanvas.getContext('2d');
          if (!sctx) throw new Error('Stage canvas context unavailable.');
          sctx.fillStyle = '#FFFFFF';
          sctx.fillRect(0, 0, stageW, stageH);

          drawTransformedSource(
            sctx,
            decoded.source,
            decoded.width,
            decoded.height,
            stageW,
            stageH,
            {
              fitMode: 'contain',
              rotate90,
              fineRotateDeg,
              zoom,
              panX: pan.x,
              panY: pan.y,
            }
          );

          const sx = Math.max(0, Math.round(freeCrop.x * stageW));
          const sy = Math.max(0, Math.round(freeCrop.y * stageH));
          const sw = Math.max(10, Math.min(stageW - sx, Math.round(freeCrop.w * stageW)));
          const sh = Math.max(10, Math.min(stageH - sy, Math.round(freeCrop.h * stageH)));
          const cropRatio = sw / sh;

          if (preset.id === 'passport') {
            const stripHeight = addNameDateStrip ? Math.round(targetH * 0.165) : 0;
            const photoAreaH = targetH - stripHeight;
            const dstRatio = targetW / photoAreaH;

            let drawW = targetW;
            let drawH = photoAreaH;
            if (cropRatio > dstRatio) {
              drawH = photoAreaH;
              drawW = photoAreaH * cropRatio;
            } else {
              drawW = targetW;
              drawH = targetW / cropRatio;
            }
            const dx = (targetW - drawW) / 2;
            const dy = (photoAreaH - drawH) / 2;

            ctx.save();
            ctx.beginPath();
            ctx.rect(0, 0, targetW, photoAreaH);
            ctx.clip();
            ctx.drawImage(stageCanvas, sx, sy, sw, sh, dx, dy, drawW, drawH);
            ctx.restore();

            if (addNameDateStrip) {
              drawNameDateStrip(ctx, targetW, photoAreaH, stripHeight, candidateName, photoDate);
            }
          } else {
            const pad = preset.id === 'signature' ? Math.min(16, Math.round(targetW * 0.04)) : 0;
            const innerW = Math.max(10, targetW - pad * 2);
            const innerH = Math.max(10, targetH - pad * 2);
            const innerRatio = innerW / innerH;

            let drawW = innerW;
            let drawH = innerH;
            if (cropRatio > innerRatio) {
              drawW = innerW;
              drawH = innerW / cropRatio;
            } else {
              drawH = innerH;
              drawW = innerH * cropRatio;
            }
            const dx = (targetW - drawW) / 2;
            const dy = (targetH - drawH) / 2;
            ctx.drawImage(stageCanvas, sx, sy, sw, sh, dx, dy, drawW, drawH);

            if (paperFixStrength > 0) {
              setProgressState({ percent: 58, stage: 'Cleaning white paper…' });
              await yieldFrame(16);
              applyWhitePaperFix(canvas, paperFixStrength);
            }
          }

          stageCanvas.width = 0;
          stageCanvas.height = 0;
        }
      } finally {
        decoded.release();
      }

      if (processRunRef.current !== runId) return;

      setProgressState({
        percent: 78,
        stage: isPresetLocked
          ? `Optimizing to ${preset.rangeLabel}…`
          : `Encoding ${targetW}×${targetH} px to ~${targetKB} KB…`,
      });
      await yieldFrame(16);

      let result = await compressCanvasToTargetKB(
        canvas,
        'image/jpeg',
        targetKB,
        minKB
      );

      // If output is under minKB (common for small official pixel specs like 140x60 or 138x177),
      // try high quality first and then pad with valid JPEG COM metadata segments so exact
      // official pixel dimensions are never altered.
      if (minKB > 0 && result.blob.size < minKB * 1024) {
        const highQ = await canvasToBlob(canvas, 'image/jpeg', 0.99);
        if (highQ.size >= minKB * 1024 && highQ.size <= maxKB * 1024) {
          result = { ...result, blob: highQ, qualityUsed: 0.99 };
        } else if (highQ.size < minKB * 1024) {
          const desiredBytes = Math.min(
            maxKB * 1024 - 256,
            Math.max(minKB * 1024 + 512, targetKB * 1024)
          );
          const padded = await padJpegToMinBytes(highQ, desiredBytes);
          result = { ...result, blob: padded, qualityUsed: 0.99 };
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
      setViewMode('output');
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

  const outputKB = outputBlob ? outputBlob.size / 1024 : 0;
  const isInPortalRange =
    outputBlob !== null &&
    (isPresetLocked
      ? outputKB <= activePreset.maxKB &&
        (activePreset.minKB === 0 || outputKB >= activePreset.minKB)
      : outputKB <= effectiveTargetKB + 5);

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

      {/* Portal Preset Selector Bar */}
      <div className="rounded-2xl border border-[#E2E8F0] dark:border-white/[0.08] bg-white dark:bg-[#111623] shadow-sm dark:shadow-none px-4 py-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1 min-w-0">
          <div className="flex items-center gap-2 shrink-0">
            <GraduationCap className="w-4 h-4 text-amber-600 dark:text-amber-400" strokeWidth={1.75} />
            <label
              htmlFor="exam-portal-select"
              className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white whitespace-nowrap"
            >
              Exam Portal Mode:
            </label>
          </div>
          <select
            id="exam-portal-select"
            value={activePortal?.id ?? ''}
            onChange={(e) => handlePortalDropdownChange(e.target.value)}
            className="w-full sm:max-w-md min-h-[40px] rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] px-3 py-1.5 text-xs sm:text-sm font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
          >
            <option value="">Custom / Manual Mode (Free Crop &amp; Custom Size)</option>
            {INDIAN_EXAM_PRESETS.map((portal) => (
              <option key={portal.id} value={portal.id}>
                {portal.name} — Photo {portal.photo.widthPx}×{portal.photo.heightPx} ({portal.photo.kbRangeLabel})
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {activePortal && (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300 bg-amber-500/[0.12] border border-amber-500/30 rounded-lg px-2.5 py-1">
              <Lock className="w-3 h-3" strokeWidth={1.75} />
              <span>Official Specs Locked</span>
            </span>
          )}
          {onOpenPresets && (
            <button
              type="button"
              onClick={onOpenPresets}
              className="min-h-[36px] px-3 py-1.5 rounded-lg border border-amber-500/30 bg-amber-500/[0.12] text-xs font-semibold text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 whitespace-nowrap transition-colors"
            >
              {activePortal ? t.examKit.switchPortal : 'Browse All 13 Presets'}
            </button>
          )}
          {activePortal && (
            <button
              type="button"
              onClick={() => handlePortalDropdownChange('')}
              className="min-h-[36px] px-3 py-1.5 rounded-lg border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#182032] hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1 whitespace-nowrap transition-colors"
            >
              <RotateCcw className="w-3 h-3" strokeWidth={1.75} />
              <span>{t.examKit.resetDefault}</span>
            </button>
          )}
        </div>
      </div>

      {/* Category Cards (Photo, Signature, optional Left Thumb, PAN/Aadhaar/Doc) */}
      <div
        className={`grid grid-cols-1 gap-3 ${
          examPresets.length === 4 ? 'sm:grid-cols-2 lg:grid-cols-4' : 'sm:grid-cols-3'
        }`}
      >
        {examPresets.map((preset) => {
          const active = preset.id === presetId;
          const Icon =
            preset.id === 'passport'
              ? UserSquare2
              : preset.id === 'signature'
              ? PenTool
              : preset.id === 'thumb'
              ? Fingerprint
              : FileCheck2;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                setPresetId(preset.id);
                setViewMode('editor');
              }}
              className={`min-h-[72px] rounded-2xl p-4 border text-left transition-all active:scale-[0.98] ${
                active
                  ? 'border-amber-500/70 bg-amber-500/[0.12] shadow-sm dark:shadow-none'
                  : 'border-[#E2E8F0] dark:border-white/[0.08] bg-white dark:bg-[#111623] shadow-sm dark:shadow-none hover:border-amber-500/40 dark:hover:bg-[#182032]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      active
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                    strokeWidth={1.75}
                  />
                  <span className="font-display font-bold text-sm text-slate-900 dark:text-white tracking-[-0.02em] truncate">
                    {preset.label}
                  </span>
                </div>
                <span className="font-mono text-xs font-semibold text-amber-600 dark:text-amber-400 whitespace-nowrap shrink-0 tabular-nums">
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
          className="rounded-2xl border-2 border-dashed border-[#E2E8F0] dark:border-white/[0.12] bg-white dark:bg-[#111623] shadow-sm dark:shadow-none p-8 sm:p-10 text-center transition-colors hover:border-amber-500/60"
        >
          <div className="flex flex-col items-center gap-3.5">
            <div className="w-12 h-12 rounded-[12px] bg-amber-500/[0.12] text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <Upload className="w-5 h-5" strokeWidth={1.75} />
            </div>
            <div>
              <p className="font-display font-bold text-base text-slate-900 dark:text-white tracking-[-0.02em]">
                {t.examKit.uploadPrefix} {activePreset.label}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {t.examKit.uploadHint}
              </p>
            </div>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm inline-flex items-center gap-2 transition-all active:scale-[0.98] shadow-sm shadow-amber-500/20"
            >
              <ImagePlus className="w-4 h-4" strokeWidth={1.75} />
              <span>{t.examKit.selectPhoto}</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Zone 1: Stage (Interactive Crop / Framing & Output Preview + Progress) */}
          <div className="lg:col-span-7 space-y-5">
            {isProcessing && (
              <ProcessingProgressBar
                percent={progressState.percent}
                stage={progressState.stage}
                accentColor="amber"
              />
            )}

            <div className="rounded-2xl bg-white dark:bg-[#111623] border border-[#E2E8F0] dark:border-white/[0.08] shadow-sm dark:shadow-none p-4 sm:p-5 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                {viewMode === 'output' && justCompletedMs !== null && !isProcessing ? (
                  <CompletionBadge
                    title={
                      isInPortalRange
                        ? isPresetLocked
                          ? `Portal Compliant (${activePreset.rangeLabel})`
                          : `Ready (~${effectiveTargetKB} KB)`
                        : `Ready (${activePreset.rangeLabel} target)`
                    }
                    subtitle={`Processed in ${(justCompletedMs / 1000).toFixed(2)}s`}
                  />
                ) : (
                  <div className="flex items-center gap-2">
                    <CheckCircle2
                      className={`w-4 h-4 shrink-0 ${
                        outputBlob && viewMode === 'output' ? 'text-emerald-500' : 'text-amber-500'
                      }`}
                      strokeWidth={1.75}
                    />
                    <span className="font-display font-bold text-xs sm:text-sm text-slate-900 dark:text-white tracking-[-0.015em]">
                      {viewMode === 'output' && outputBlob
                        ? `${activePreset.label} Output`
                        : isPresetLocked
                        ? `Locked Frame (${effectiveTargetW}×${effectiveTargetH}) · Drag to Position`
                        : 'Free Crop & Framing · Drag Corners or Pan'}
                    </span>
                  </div>
                )}

                <span className="font-mono text-xs font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
                  {viewMode === 'output' && outputBlob
                    ? `${formatBytes(outputBlob.size)} · ${outDims.w} × ${outDims.h} px`
                    : `${effectiveTargetW} × ${effectiveTargetH} px · ${
                        isPresetLocked ? activePreset.rangeLabel : `~${effectiveTargetKB} KB`
                      }`}
                </span>
              </div>

              {/* Editor vs Output Mode Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                {outputBlob ? (
                  <div className="inline-flex rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] p-1 gap-1">
                    {(
                      [
                        { id: 'editor' as const, label: 'Adjust Crop & Frame', activeBg: 'bg-amber-500' },
                        { id: 'output' as const, label: 'Final JPG Output', activeBg: 'bg-emerald-500' },
                      ] as const
                    ).map((tab) => {
                      const active = viewMode === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setViewMode(tab.id)}
                          className={`relative px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                            active
                              ? 'text-slate-950'
                              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId="exam-view-mode-pill"
                              transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                              className={`absolute inset-0 rounded-lg ${tab.activeBg} shadow-sm`}
                            />
                          )}
                          <span className="relative z-10">{tab.label}</span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {isPresetLocked
                      ? 'Drag photo inside the locked frame to center your face or signature.'
                      : 'Drag corner handles for free crop, or switch to Pan Photo to reposition.'}
                  </span>
                )}

                {viewMode === 'editor' && !isPresetLocked && (
                  <div className="inline-flex rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] p-1 gap-1">
                    {(
                      [
                        { id: 'crop' as const, label: 'Crop Box', icon: Crop },
                        { id: 'pan' as const, label: 'Pan Photo', icon: Move },
                      ] as const
                    ).map((mode) => {
                      const active = customDragMode === mode.id;
                      const ModeIcon = mode.icon;
                      return (
                        <button
                          key={mode.id}
                          type="button"
                          onClick={() => setCustomDragMode(mode.id)}
                          className={`relative px-2.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 transition-colors ${
                            active
                              ? 'text-slate-950'
                              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId="exam-drag-mode-pill"
                              transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                              className="absolute inset-0 rounded-lg bg-amber-500 shadow-sm"
                            />
                          )}
                          <ModeIcon className="w-3 h-3 relative z-10" strokeWidth={1.75} />
                          <span className="relative z-10">{mode.label}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="rounded-xl bg-[#F8FAFC] dark:bg-[#090D16] border border-[#E2E8F0] dark:border-white/[0.08] p-3 sm:p-4 flex items-center justify-center min-h-[320px]">
                {viewMode === 'output' && previewUrl ? (
                  <img
                    src={previewUrl}
                    alt={`${activePreset.label} output`}
                    className="max-h-[420px] w-auto rounded-md shadow-md border border-[#E2E8F0] dark:border-white/[0.08]"
                  />
                ) : (
                  <canvas
                    ref={editorCanvasRef}
                    onPointerDown={handleCanvasPointerDown}
                    onPointerMove={handleCanvasPointerMove}
                    onPointerUp={handleCanvasPointerEnd}
                    onPointerCancel={handleCanvasPointerEnd}
                    className="max-h-[420px] max-w-full w-auto h-auto rounded-md shadow-md border border-[#E2E8F0] dark:border-white/[0.08] touch-none cursor-grab active:cursor-grabbing select-none"
                  />
                )}
              </div>
            </div>
          </div>

          {/* Zone 2: Control Dock */}
          <div className="lg:col-span-5 lg:sticky lg:top-20 rounded-2xl bg-white dark:bg-[#111623] border border-[#E2E8F0] dark:border-white/[0.08] shadow-sm dark:shadow-none p-4 sm:p-5 space-y-5">
            {/* Dimensions & Target KB Controls */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-amber-500" strokeWidth={1.75} />
                  <span className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
                    Output Size &amp; Target KB
                  </span>
                </div>
                {isPresetLocked ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                    <Lock className="w-3 h-3" strokeWidth={1.75} />
                    <span>Locked by {activePortal?.name.split(' ')[0]}</span>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={handleMatchCropAspect}
                    className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 hover:underline"
                  >
                    Match Crop Ratio
                  </button>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label
                    htmlFor="exam-width"
                    className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1"
                  >
                    Width (px)
                  </label>
                  <input
                    id="exam-width"
                    type="number"
                    min={40}
                    max={4000}
                    disabled={isPresetLocked}
                    value={isPresetLocked ? effectiveTargetW : customWidthText}
                    onChange={(e) => setCustomWidthText(e.target.value)}
                    onBlur={() => {
                      if (!isPresetLocked) setCustomWidthText(String(effectiveTargetW));
                    }}
                    className="w-full min-h-[38px] rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] px-2.5 py-1.5 font-mono tabular-nums text-xs sm:text-sm text-slate-900 dark:text-white disabled:opacity-60 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
                <div>
                  <label
                    htmlFor="exam-height"
                    className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1"
                  >
                    Height (px)
                  </label>
                  <input
                    id="exam-height"
                    type="number"
                    min={40}
                    max={4000}
                    disabled={isPresetLocked}
                    value={isPresetLocked ? effectiveTargetH : customHeightText}
                    onChange={(e) => setCustomHeightText(e.target.value)}
                    onBlur={() => {
                      if (!isPresetLocked) setCustomHeightText(String(effectiveTargetH));
                    }}
                    className="w-full min-h-[38px] rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] px-2.5 py-1.5 font-mono tabular-nums text-xs sm:text-sm text-slate-900 dark:text-white disabled:opacity-60 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
                <div>
                  <label
                    htmlFor="exam-kb"
                    className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1"
                  >
                    Target (KB)
                  </label>
                  <input
                    id="exam-kb"
                    type="number"
                    min={4}
                    max={2048}
                    disabled={isPresetLocked}
                    value={isPresetLocked ? effectiveTargetKB : customTargetKBText}
                    onChange={(e) => setCustomTargetKBText(e.target.value)}
                    onBlur={() => {
                      if (!isPresetLocked) setCustomTargetKBText(String(effectiveTargetKB));
                    }}
                    className="w-full min-h-[38px] rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] px-2.5 py-1.5 font-mono tabular-nums text-xs sm:text-sm text-slate-900 dark:text-white disabled:opacity-60 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              </div>
            </div>

            {/* Rotate, Fine Straighten & Zoom Controls */}
            <div className="space-y-3 pt-3 border-t border-[#E2E8F0] dark:border-white/[0.08]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
                  Crop, Pan &amp; Rotate
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setRotate90((r) => (((r + 90) % 360) as QuarterTurn));
                      setViewMode('editor');
                    }}
                    className="min-h-[34px] px-2.5 py-1 rounded-lg border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#182032] inline-flex items-center gap-1.5 active:scale-[0.98] transition-all"
                  >
                    <RotateCw className="w-3.5 h-3.5 text-amber-500" strokeWidth={1.75} />
                    <span>Rotate 90°</span>
                  </button>
                  <button
                    type="button"
                    onClick={resetTransforms}
                    className="min-h-[34px] px-2.5 py-1 rounded-lg border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] text-xs font-medium text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#182032] hover:text-slate-900 dark:hover:text-white active:scale-[0.98] transition-all"
                  >
                    Reset
                  </button>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="text-slate-600 dark:text-slate-400 inline-flex items-center gap-1">
                    <ZoomIn className="w-3.5 h-3.5 text-amber-500" strokeWidth={1.75} />
                    <span>Zoom</span>
                  </span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                    {zoom.toFixed(2)}×
                  </span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={3}
                  step={0.05}
                  value={zoom}
                  onChange={(e) => {
                    setZoom(Number(e.target.value));
                    setViewMode('editor');
                  }}
                  className="pv-slider w-full bg-slate-200 dark:bg-slate-800"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="text-slate-600 dark:text-slate-400">Fine Straighten</span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                    {fineRotateDeg > 0 ? `+${fineRotateDeg}°` : `${fineRotateDeg}°`}
                  </span>
                </div>
                <input
                  type="range"
                  min={-45}
                  max={45}
                  step={0.5}
                  value={fineRotateDeg}
                  onChange={(e) => {
                    setFineRotateDeg(Number(e.target.value));
                    setViewMode('editor');
                  }}
                  className="pv-slider w-full bg-slate-200 dark:bg-slate-800"
                />
              </div>
            </div>

            {presetId === 'passport' && (
              <div className="space-y-3.5 pt-3 border-t border-[#E2E8F0] dark:border-white/[0.08]">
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
                    onClick={() => {
                      setAddNameDateStrip((v) => !v);
                      setViewMode('editor');
                    }}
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
                        onChange={(e) => {
                          setCandidateName(e.target.value);
                          setViewMode('editor');
                        }}
                        placeholder="e.g. AARAV SHARMA"
                        className="w-full min-h-[42px] rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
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
                        onChange={(e) => {
                          setPhotoDate(e.target.value);
                          setViewMode('editor');
                        }}
                        placeholder="DD-MM-YYYY"
                        className="w-full min-h-[42px] rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] px-3 py-2 font-mono tabular-nums text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            {presetId !== 'passport' && (
              <div className="space-y-3 pt-3 border-t border-[#E2E8F0] dark:border-white/[0.08]">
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
                <div className="flex justify-between text-[11px] font-mono tabular-nums text-slate-500">
                  <span>0% (Original)</span>
                  <span>75% (Crisp White)</span>
                  <span>100% (Max Ink)</span>
                </div>
              </div>
            )}

            <div className="space-y-2.5 pt-3 border-t border-[#E2E8F0] dark:border-white/[0.08]">
              <button
                type="button"
                onClick={processExamFile}
                disabled={isProcessing}
                className="min-h-[48px] w-full rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-50 shadow-sm shadow-amber-500/20"
              >
                <Play className="w-4 h-4 fill-current" strokeWidth={1.75} />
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
                  className="min-h-[44px] flex-1 rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#182032] transition-all active:scale-[0.98]"
                >
                  {t.examKit.changePhoto}
                </button>
                {outputBlob && (
                  <button
                    type="button"
                    onClick={handleDownload}
                    disabled={isProcessing}
                    className="min-h-[44px] flex-1 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-50"
                  >
                    <Download className="w-4 h-4" strokeWidth={1.75} />
                    <span>{t.examKit.downloadJpg}</span>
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

export default ExamKitTool;
