import React, { useEffect, useRef, useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import { motion } from 'motion/react';
import {
  Download,
  ImagePlus,
  Play,
  RotateCcw,
  ScanLine,
  Upload,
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

interface Point2D {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
}

type FilterMode = 'original' | 'magic-color' | 'crisp-bw' | 'grayscale';
type ScanQuality = 'original' | 'high' | 'print' | 'compact';
type ExportFormat = 'jpg' | 'pdf';

interface DocScannerToolProps {
  onBack: () => void;
}

const DEFAULT_CORNERS: [Point2D, Point2D, Point2D, Point2D] = [
  { x: 0.08, y: 0.08 }, // TL
  { x: 0.92, y: 0.08 }, // TR
  { x: 0.92, y: 0.92 }, // BR
  { x: 0.08, y: 0.92 }, // BL
];

/**
 * Solves an 8x8 linear system using Gaussian elimination with partial pivoting
 * to compute the 3x3 projective homography mapping destination (0,0)-(w,h) -> source quad.
 */
function computeHomography(
  dstW: number,
  dstH: number,
  srcPts: [Point2D, Point2D, Point2D, Point2D]
): number[] {
  const dstPts: Point2D[] = [
    { x: 0, y: 0 },
    { x: dstW, y: 0 },
    { x: dstW, y: dstH },
    { x: 0, y: dstH },
  ];

  const A: number[][] = [];
  const b: number[] = [];

  for (let i = 0; i < 4; i++) {
    const sx = dstPts[i].x;
    const sy = dstPts[i].y;
    const dx = srcPts[i].x;
    const dy = srcPts[i].y;

    A.push([sx, sy, 1, 0, 0, 0, -dx * sx, -dx * sy]);
    b.push(dx);
    A.push([0, 0, 0, sx, sy, 1, -dy * sx, -dy * sy]);
    b.push(dy);
  }

  const n = 8;
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let row = col + 1; row < n; row++) {
      if (Math.abs(A[row][col]) > Math.abs(A[pivot][col])) {
        pivot = row;
      }
    }
    [A[col], A[pivot]] = [A[pivot], A[col]];
    [b[col], b[pivot]] = [b[pivot], b[col]];

    const div = A[col][col] || 1e-12;
    for (let j = col; j < n; j++) A[col][j] /= div;
    b[col] /= div;

    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const factor = A[row][col];
      for (let j = col; j < n; j++) {
        A[row][j] -= factor * A[col][j];
      }
      b[row] -= factor * b[col];
    }
  }

  return [...b, 1];
}

function applyDocumentFilter(canvas: HTMLCanvasElement, mode: FilterMode): void {
  if (mode === 'original') return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;

  // Compute fast brightness percentiles for adaptive illumination normalization
  const hist = new Uint32Array(256);
  const stride = Math.max(4, Math.floor(d.length / 60000) * 4);
  let totalSamples = 0;
  for (let i = 0; i < d.length; i += stride) {
    const lum = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
    hist[lum]++;
    totalSamples++;
  }

  let acc = 0;
  let blackPt = 32;
  let whitePt = 215;
  for (let l = 0; l < 256; l++) {
    acc += hist[l];
    if (acc >= totalSamples * 0.05 && blackPt === 32) {
      blackPt = Math.min(95, l);
    }
    if (acc >= totalSamples * 0.68) {
      whitePt = Math.max(130, Math.min(242, l));
      break;
    }
  }

  const span = Math.max(24, whitePt - blackPt);

  if (mode === 'grayscale') {
    for (let i = 0; i < d.length; i += 4) {
      const lum = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
      const norm = Math.max(0, Math.min(255, ((lum - blackPt) / span) * 255));
      d[i] = norm;
      d[i + 1] = norm;
      d[i + 2] = norm;
    }
  } else if (mode === 'crisp-bw') {
    const bwBlack = Math.max(30, whitePt - 82);
    const bwWhite = Math.max(bwBlack + 28, whitePt - 14);
    const bwSpan = bwWhite - bwBlack;
    for (let i = 0; i < d.length; i += 4) {
      const lum = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
      let val: number;
      if (lum >= bwWhite) {
        val = 255;
      } else if (lum <= bwBlack) {
        val = 14;
      } else {
        const t = (lum - bwBlack) / bwSpan;
        const s = t * t * (3 - 2 * t);
        val = Math.round(14 + s * 241);
      }
      d[i] = val;
      d[i + 1] = val;
      d[i + 2] = val;
    }
  } else if (mode === 'magic-color') {
    const paperTarget = Math.max(135, whitePt - 12);
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];
      const lum = (r * 77 + g * 150 + b * 29) >> 8;
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const chroma = maxC - minC;

      if (lum >= paperTarget && chroma < 32) {
        // Lift neutral paper background cleanly to pure white
        d[i] = 255;
        d[i + 1] = 255;
        d[i + 2] = 255;
      } else {
        // Boost contrast & preserve ink / stamp color saturation
        const gain = lum > paperTarget * 0.72 && chroma < 24 ? 1.35 : 1.08;
        const nr = Math.max(0, Math.min(255, ((r - blackPt * 0.65) / (255 - blackPt * 0.65)) * 255 * gain));
        const ng = Math.max(0, Math.min(255, ((g - blackPt * 0.65) / (255 - blackPt * 0.65)) * 255 * gain));
        const nb = Math.max(0, Math.min(255, ((b - blackPt * 0.65) / (255 - blackPt * 0.65)) * 255 * gain));
        const avg = (nr + ng + nb) / 3;
        const sat = 1.24;
        d[i] = Math.max(0, Math.min(255, avg + (nr - avg) * sat));
        d[i + 1] = Math.max(0, Math.min(255, avg + (ng - avg) * sat));
        d[i + 2] = Math.max(0, Math.min(255, avg + (nb - avg) * sat));
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
}

async function createSampleTiltedReceiptFile(): Promise<File> {
  const w = 1200;
  const h = 1500;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Dark wooden desk background
  const desk = ctx.createLinearGradient(0, 0, w, h);
  desk.addColorStop(0, '#1E293B');
  desk.addColorStop(1, '#0F172A');
  ctx.fillStyle = desk;
  ctx.fillRect(0, 0, w, h);

  // Tilted paper polygon matching inset corners
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.rotate(-0.04);
  ctx.fillStyle = '#E2E8F0';
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 32;
  ctx.fillRect(-420, -570, 840, 1140);
  ctx.restore();

  // Draw crisp form text & blue stamp inside tilted area
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.rotate(-0.04);

  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 38px sans-serif';
  ctx.fillText('APPLICATION RECEIPT #PV-2026', -360, -470);

  ctx.fillStyle = '#334155';
  ctx.font = '24px sans-serif';
  for (let i = 0; i < 8; i++) {
    const y = -370 + i * 95;
    ctx.fillStyle = '#CBD5E1';
    ctx.fillRect(-360, y, 720, 62);
    ctx.fillStyle = '#1E293B';
    ctx.fillText(`Verified Item 0${i + 1} — Local Document Line`, -335, y + 39);
  }

  ctx.strokeStyle = '#2563EB';
  ctx.lineWidth = 6;
  ctx.strokeRect(140, 390, 210, 90);
  ctx.fillStyle = '#1D4ED8';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText('VERIFIED', 180, 444);

  ctx.restore();

  const blob = await canvasToBlob(canvas, 'image/jpeg', 0.92);
  canvas.width = 0;
  canvas.height = 0;
  return new File([blob], 'sample_tilted_document.jpg', { type: 'image/jpeg' });
}

const DocScannerTool: React.FC<DocScannerToolProps> = ({ onBack }) => {
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [sourceDims, setSourceDims] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [previewVersion, setPreviewVersion] = useState(0);
  const [corners, setCorners] = useState<[Point2D, Point2D, Point2D, Point2D]>(DEFAULT_CORNERS);
  const [draggingIdx, setDraggingIdx] = useState<number | null>(null);

  const [filterMode, setFilterMode] = useState<FilterMode>('magic-color');
  const [scanQuality, setScanQuality] = useState<ScanQuality>('high');
  const [exportFormat, setExportFormat] = useState<ExportFormat>('jpg');

  const [isProcessing, setIsProcessing] = useState(false);
  const [progressState, setProgressState] = useState<{ percent: number; stage: string }>({
    percent: 0,
    stage: 'Idle',
  });
  const [resultBlob, setResultBlob] = useState<Blob | null>(null);
  const [resultPreviewUrl, setResultPreviewUrl] = useState<string | null>(null);
  const [resultDims, setResultDims] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [durationMs, setDurationMs] = useState<number | null>(null);
  const [loadingSample, setLoadingSample] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const cropCanvasRef = useRef<HTMLCanvasElement>(null);
  const previewBaseCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const loupeCanvasRef = useRef<HTMLCanvasElement>(null);
  const resultUrlRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (resultUrlRef.current) URL.revokeObjectURL(resultUrlRef.current);
      if (previewBaseCanvasRef.current) {
        previewBaseCanvasRef.current.width = 0;
        previewBaseCanvasRef.current.height = 0;
      }
    };
  }, []);

  // Render live enhancement filter right onto the crop stage canvas
  useEffect(() => {
    const base = previewBaseCanvasRef.current;
    const dst = cropCanvasRef.current;
    if (!base || !dst || base.width === 0 || base.height === 0) return;
    dst.width = base.width;
    dst.height = base.height;
    const ctx = dst.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(base, 0, 0);
    if (filterMode !== 'original') {
      applyDocumentFilter(dst, filterMode);
    }
  }, [previewVersion, filterMode]);

  // Render crisp 2.5x circular magnifier loupe while dragging a corner
  useEffect(() => {
    if (draggingIdx === null) return;
    const loupe = loupeCanvasRef.current;
    const srcCanvas = cropCanvasRef.current;
    const stage = stageRef.current;
    if (!loupe || !srcCanvas || !stage || srcCanvas.width === 0 || srcCanvas.height === 0) return;

    const lctx = loupe.getContext('2d');
    if (!lctx) return;

    const LOUPE_PX = 220;
    const ZOOM = 2.5;
    const rect = stage.getBoundingClientRect();
    const cssW = Math.max(1, rect.width);
    const cssH = Math.max(1, rect.height);
    const loupeCssSize = 110;

    const pt = corners[draggingIdx];
    const cx = pt.x * srcCanvas.width;
    const cy = pt.y * srcCanvas.height;

    const srcSpanW = (loupeCssSize / ZOOM) * (srcCanvas.width / cssW);
    const srcSpanH = (loupeCssSize / ZOOM) * (srcCanvas.height / cssH);

    lctx.clearRect(0, 0, LOUPE_PX, LOUPE_PX);
    lctx.fillStyle = '#0F172A';
    lctx.fillRect(0, 0, LOUPE_PX, LOUPE_PX);

    // Draw zoomed slice safely even near image borders
    const sx = cx - srcSpanW / 2;
    const sy = cy - srcSpanH / 2;
    const clampLeft = Math.max(0, sx);
    const clampTop = Math.max(0, sy);
    const clampRight = Math.min(srcCanvas.width, sx + srcSpanW);
    const clampBottom = Math.min(srcCanvas.height, sy + srcSpanH);

    if (clampRight > clampLeft && clampBottom > clampTop) {
      const dx = ((clampLeft - sx) / srcSpanW) * LOUPE_PX;
      const dy = ((clampTop - sy) / srcSpanH) * LOUPE_PX;
      const dw = ((clampRight - clampLeft) / srcSpanW) * LOUPE_PX;
      const dh = ((clampBottom - clampTop) / srcSpanH) * LOUPE_PX;
      lctx.imageSmoothingEnabled = true;
      lctx.imageSmoothingQuality = 'high';
      lctx.drawImage(
        srcCanvas,
        clampLeft,
        clampTop,
        clampRight - clampLeft,
        clampBottom - clampTop,
        dx,
        dy,
        dw,
        dh
      );
    }

    // Draw connecting crop quad edges radiating from active corner
    const prevPt = corners[(draggingIdx + 3) % 4];
    const nextPt = corners[(draggingIdx + 1) % 4];
    const half = LOUPE_PX / 2;
    const scaleX = LOUPE_PX / srcSpanW;
    const scaleY = LOUPE_PX / srcSpanH;

    lctx.save();
    lctx.strokeStyle = 'rgba(245, 158, 11, 0.9)';
    lctx.lineWidth = 2.5;
    lctx.beginPath();
    lctx.moveTo(half + (prevPt.x * srcCanvas.width - cx) * scaleX, half + (prevPt.y * srcCanvas.height - cy) * scaleY);
    lctx.lineTo(half, half);
    lctx.lineTo(half + (nextPt.x * srcCanvas.width - cx) * scaleX, half + (nextPt.y * srcCanvas.height - cy) * scaleY);
    lctx.stroke();

    // Precision crosshair reticle
    lctx.strokeStyle = '#FFFFFF';
    lctx.lineWidth = 2;
    lctx.beginPath();
    lctx.moveTo(half - 18, half);
    lctx.lineTo(half - 6, half);
    lctx.moveTo(half + 6, half);
    lctx.lineTo(half + 18, half);
    lctx.moveTo(half, half - 18);
    lctx.lineTo(half, half - 6);
    lctx.moveTo(half, half + 6);
    lctx.lineTo(half, half + 18);
    lctx.stroke();

    lctx.strokeStyle = '#F59E0B';
    lctx.lineWidth = 2;
    lctx.beginPath();
    lctx.arc(half, half, 5, 0, Math.PI * 2);
    lctx.stroke();
    lctx.restore();
  }, [draggingIdx, corners, filterMode, previewVersion]);

  const handleLoadFile = async (file: File) => {
    if (
      !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) &&
      !/\.(jpe?g|png|webp)$/i.test(file.name)
    ) {
      setErrorMsg('Please select a JPG, PNG, or WebP photo.');
      return;
    }

    setErrorMsg(null);
    setResultBlob(null);
    setDurationMs(null);
    if (resultUrlRef.current) {
      URL.revokeObjectURL(resultUrlRef.current);
      resultUrlRef.current = null;
    }
    setResultPreviewUrl(null);

    setSourceFile(file);
    setCorners(DEFAULT_CORNERS);

    try {
      const dec = await decodeImageFast(file);
      setSourceDims({ w: dec.width, h: dec.height });

      const maxPreviewDim = 1100;
      const longest = Math.max(dec.width, dec.height);
      const pScale = longest > maxPreviewDim ? maxPreviewDim / longest : 1;
      const pw = Math.max(1, Math.round(dec.width * pScale));
      const ph = Math.max(1, Math.round(dec.height * pScale));

      if (!previewBaseCanvasRef.current) {
        previewBaseCanvasRef.current = document.createElement('canvas');
      }
      const base = previewBaseCanvasRef.current;
      base.width = pw;
      base.height = ph;
      const bctx = base.getContext('2d');
      if (bctx) {
        bctx.imageSmoothingEnabled = true;
        bctx.imageSmoothingQuality = 'high';
        bctx.drawImage(dec.source, 0, 0, dec.width, dec.height, 0, 0, pw, ph);
      }
      dec.release();
      setPreviewVersion((v) => v + 1);
    } catch {
      setErrorMsg('Could not decode this image.');
    }
  };

  const handleTrySample = async () => {
    setLoadingSample(true);
    setErrorMsg(null);
    try {
      const sample = await createSampleTiltedReceiptFile();
      await handleLoadFile(sample);
      setCorners([
        { x: 0.14, y: 0.13 },
        { x: 0.83, y: 0.11 },
        { x: 0.87, y: 0.87 },
        { x: 0.17, y: 0.89 },
      ]);
    } catch {
      setErrorMsg('Could not generate sample document photo.');
    } finally {
      setLoadingSample(false);
    }
  };

  const updateCornerFromPointer = (clientX: number, clientY: number) => {
    if (draggingIdx === null || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = Math.max(0.01, Math.min(0.99, (clientX - rect.left) / rect.width));
    const ny = Math.max(0.01, Math.min(0.99, (clientY - rect.top) / rect.height));
    setCorners((prev) => {
      const next: [Point2D, Point2D, Point2D, Point2D] = [...prev] as [
        Point2D,
        Point2D,
        Point2D,
        Point2D,
      ];
      next[draggingIdx] = { x: nx, y: ny };
      return next;
    });
  };

  const handleGenerateScan = async () => {
    if (!sourceFile) return;
    const startTime = performance.now();
    setIsProcessing(true);
    setErrorMsg(null);
    setProgressState({ percent: 0, stage: 'Decoding source photo…' });
    await yieldFrame(16);

    try {
      const decoded = await decodeImageFast(sourceFile);
      const srcW = decoded.width;
      const srcH = decoded.height;

      const srcCanvas = document.createElement('canvas');
      srcCanvas.width = srcW;
      srcCanvas.height = srcH;
      const sctx = srcCanvas.getContext('2d')!;
      sctx.drawImage(decoded.source, 0, 0);
      decoded.release();

      setProgressState({ percent: 22, stage: 'Computing 4-corner perspective warp…' });
      await yieldFrame(16);

      const ptsPx: [Point2D, Point2D, Point2D, Point2D] = [
        { x: corners[0].x * srcW, y: corners[0].y * srcH },
        { x: corners[1].x * srcW, y: corners[1].y * srcH },
        { x: corners[2].x * srcW, y: corners[2].y * srcH },
        { x: corners[3].x * srcW, y: corners[3].y * srcH },
      ];

      const topW = Math.hypot(ptsPx[1].x - ptsPx[0].x, ptsPx[1].y - ptsPx[0].y);
      const botW = Math.hypot(ptsPx[2].x - ptsPx[3].x, ptsPx[2].y - ptsPx[3].y);
      const leftH = Math.hypot(ptsPx[3].x - ptsPx[0].x, ptsPx[3].y - ptsPx[0].y);
      const rightH = Math.hypot(ptsPx[2].x - ptsPx[1].x, ptsPx[2].y - ptsPx[1].y);

      const rawOutW = Math.max(64, Math.round((topW + botW) / 2));
      const rawOutH = Math.max(64, Math.round((leftH + rightH) / 2));

      const maxDim =
        scanQuality === 'original'
          ? Infinity
          : scanQuality === 'high'
          ? 2800
          : scanQuality === 'print'
          ? 2200
          : 1500;
      const jpegQ =
        scanQuality === 'original'
          ? 1.0
          : scanQuality === 'high'
          ? 0.94
          : scanQuality === 'print'
          ? 0.88
          : 0.74;

      const longest = Math.max(rawOutW, rawOutH);
      const scale = longest > maxDim ? maxDim / longest : 1;
      const outW = Math.max(64, Math.round(rawOutW * scale));
      const outH = Math.max(64, Math.round(rawOutH * scale));

      const H = computeHomography(outW, outH, ptsPx);
      const srcData = sctx.getImageData(0, 0, srcW, srcH).data;
      srcCanvas.width = 0;
      srcCanvas.height = 0;

      const outCanvas = document.createElement('canvas');
      outCanvas.width = outW;
      outCanvas.height = outH;
      const octx = outCanvas.getContext('2d')!;
      const outImg = octx.createImageData(outW, outH);
      const od = outImg.data;

      // Row-chunked perspective resampling so UI progress stays responsive
      const chunkRows = Math.max(80, Math.floor(outH / 5));
      for (let yStart = 0; yStart < outH; yStart += chunkRows) {
        const yEnd = Math.min(outH, yStart + chunkRows);
        for (let y = yStart; y < yEnd; y++) {
          const rowOff = y * outW * 4;
          const hy1 = H[1] * y + H[2];
          const hy4 = H[4] * y + H[5];
          const hy7 = H[7] * y + H[8];

          for (let x = 0; x < outW; x++) {
            const denom = H[6] * x + hy7;
            const sx = (H[0] * x + hy1) / denom;
            const sy = (H[3] * x + hy4) / denom;

            const idx = rowOff + x * 4;
            if (sx < 0 || sy < 0 || sx >= srcW - 1 || sy >= srcH - 1) {
              const cx = Math.max(0, Math.min(srcW - 1, Math.round(sx)));
              const cy = Math.max(0, Math.min(srcH - 1, Math.round(sy)));
              const sIdx = (cy * srcW + cx) * 4;
              od[idx] = srcData[sIdx];
              od[idx + 1] = srcData[sIdx + 1];
              od[idx + 2] = srcData[sIdx + 2];
              od[idx + 3] = 255;
            } else {
              const x0 = sx | 0;
              const y0 = sy | 0;
              const fx = sx - x0;
              const fy = sy - y0;
              const i00 = (y0 * srcW + x0) * 4;
              const i10 = i00 + 4;
              const i01 = i00 + srcW * 4;
              const i11 = i01 + 4;
              const w00 = (1 - fx) * (1 - fy);
              const w10 = fx * (1 - fy);
              const w01 = (1 - fx) * fy;
              const w11 = fx * fy;

              od[idx] = srcData[i00] * w00 + srcData[i10] * w10 + srcData[i01] * w01 + srcData[i11] * w11;
              od[idx + 1] =
                srcData[i00 + 1] * w00 +
                srcData[i10 + 1] * w10 +
                srcData[i01 + 1] * w01 +
                srcData[i11 + 1] * w11;
              od[idx + 2] =
                srcData[i00 + 2] * w00 +
                srcData[i10 + 2] * w10 +
                srcData[i01 + 2] * w01 +
                srcData[i11 + 2] * w11;
              od[idx + 3] = 255;
            }
          }
        }
        const pct = 25 + Math.round((yEnd / outH) * 40);
        setProgressState({ percent: pct, stage: 'Warping & straightening page…' });
        await yieldFrame(8);
      }

      octx.putImageData(outImg, 0, 0);

      setProgressState({ percent: 72, stage: 'Applying document cleanup filter…' });
      await yieldFrame(14);
      applyDocumentFilter(outCanvas, filterMode);

      setProgressState({ percent: 88, stage: `Encoding ${exportFormat.toUpperCase()}…` });
      await yieldFrame(14);

      const jpgBlob = await canvasToBlob(outCanvas, 'image/jpeg', jpegQ);
      const previewJpgUrl = URL.createObjectURL(jpgBlob);

      outCanvas.width = 0;
      outCanvas.height = 0;

      let finalBlob = jpgBlob;
      if (exportFormat === 'pdf') {
        const pdfDoc = await PDFDocument.create();
        const jpgBytes = new Uint8Array(await jpgBlob.arrayBuffer());
        const embedded = await pdfDoc.embedJpg(jpgBytes);
        const a4W = 595.28;
        const a4H = 841.89;
        const isLandscape = outW > outH;
        const pW = isLandscape ? a4H : a4W;
        const pH = isLandscape ? a4W : a4H;
        const margin = 18;
        const page = pdfDoc.addPage([pW, pH]);
        const scaleFit = Math.min((pW - margin * 2) / outW, (pH - margin * 2) / outH);
        const drawW = outW * scaleFit;
        const drawH = outH * scaleFit;
        page.drawImage(embedded, {
          x: (pW - drawW) / 2,
          y: (pH - drawH) / 2,
          width: drawW,
          height: drawH,
        });
        const pdfBytes = await pdfDoc.save();
        const copy = new Uint8Array(pdfBytes.byteLength);
        copy.set(pdfBytes);
        finalBlob = new Blob([copy], { type: 'application/pdf' });
      }

      setProgressState({ percent: 100, stage: 'Scan Complete!' });
      await yieldFrame(16);

      if (resultUrlRef.current) URL.revokeObjectURL(resultUrlRef.current);
      resultUrlRef.current = previewJpgUrl;
      setResultPreviewUrl(previewJpgUrl);
      setResultBlob(finalBlob);
      setResultDims({ w: outW, h: outH });
      setDurationMs(Math.round(performance.now() - startTime));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to generate document scan.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDownload = () => {
    if (!resultBlob || !sourceFile) return;
    downloadBlob(resultBlob, `${stripExtension(sourceFile.name)}-scanned.${exportFormat}`);
  };

  const quadPolygonPoints = corners.map((p) => `${p.x * 100},${p.y * 100}`).join(' ');

  return (
    <ToolShell
      toolId="doc-scanner"
      title="Document Scanner & Clean-Up"
      subtitle="4-corner perspective warp, Magic Color / Crisp B&W filters, and high-res JPG or PDF export."
      accentColor="amber"
      onBack={onBack}
      onLoadSample={handleTrySample}
      sampleLabel="Try Sample Receipt"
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
          className="rounded-2xl border-2 border-dashed border-[#E2E8F0] dark:border-white/[0.12] bg-white dark:bg-[#111623] p-8 sm:p-12 text-center shadow-sm dark:shadow-none transition-colors hover:border-amber-500/60"
        >
          <div className="flex flex-col items-center gap-3.5 max-w-md mx-auto">
            <div className="w-12 h-12 rounded-[12px] bg-amber-500/[0.12] text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <ScanLine className="w-6 h-6" strokeWidth={1.75} />
            </div>
            <div>
              <p className="font-display font-semibold text-base text-slate-900 dark:text-white tracking-[-0.02em]">
                Upload a photo of notes, receipts, or forms
              </p>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                Adjust the 4 document corners and enhancement filter before generating your scan.
              </p>
            </div>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm inline-flex items-center gap-2 transition-all active:scale-[0.98] shadow-sm shadow-amber-500/20"
            >
              <ImagePlus className="w-4 h-4" strokeWidth={1.75} />
              <span>Select Document Photo</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Zone 1: Stage (4-Corner Interactive Cropper + Progress + Output Scan) */}
          <div className="lg:col-span-7 space-y-5">
            <div className="rounded-2xl bg-white dark:bg-[#111623] border border-[#E2E8F0] dark:border-white/[0.08] shadow-sm dark:shadow-none p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display font-bold text-sm sm:text-base text-slate-900 dark:text-white tracking-[-0.02em]">
                    Drag 4 Corners to Align Page
                  </h2>
                  <p className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                    {sourceDims.w}×{sourceDims.h} px · {formatBytes(sourceFile.size)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCorners(DEFAULT_CORNERS)}
                    className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#182032] inline-flex items-center gap-1.5 transition-all active:scale-[0.98]"
                  >
                    <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} />
                    <span>Reset</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#182032] inline-flex items-center gap-1.5 transition-all active:scale-[0.98]"
                  >
                    <Upload className="w-3.5 h-3.5" strokeWidth={1.75} />
                    <span>Change</span>
                  </button>
                </div>
              </div>

              <div className="rounded-xl bg-[#090D16] border border-[#E2E8F0] dark:border-white/[0.08] p-2.5 flex items-center justify-center overflow-visible">
                <div
                  ref={stageRef}
                  onPointerMove={(e) => updateCornerFromPointer(e.clientX, e.clientY)}
                  onPointerUp={() => setDraggingIdx(null)}
                  onPointerCancel={() => setDraggingIdx(null)}
                  onPointerLeave={() => setDraggingIdx(null)}
                  className="relative inline-block select-none touch-none max-w-full"
                >
                  <canvas
                    ref={cropCanvasRef}
                    aria-label="Live filtered document crop stage"
                    className="max-h-[420px] max-w-full w-auto h-auto block rounded-md"
                  />
                  <svg
                    viewBox="0 0 100 100"
                    preserveAspectRatio="none"
                    className="absolute inset-0 w-full h-full pointer-events-none"
                  >
                    <polygon
                      points={quadPolygonPoints}
                      fill="rgba(245, 158, 11, 0.14)"
                      stroke="#F59E0B"
                      strokeWidth="0.7"
                    />
                  </svg>
                  {corners.map((pt, idx) => (
                    <button
                      key={idx}
                      type="button"
                      aria-label={`Corner ${idx + 1}`}
                      onPointerDown={(e) => {
                        e.currentTarget.setPointerCapture(e.pointerId);
                        setDraggingIdx(idx);
                      }}
                      style={{
                        left: `${pt.x * 100}%`,
                        top: `${pt.y * 100}%`,
                      }}
                      className={`absolute -translate-x-1/2 -translate-y-1/2 w-7 h-7 rounded-full border-2 border-white shadow-lg flex items-center justify-center cursor-grab active:cursor-grabbing transition-transform ${
                        draggingIdx === idx ? 'bg-amber-400 scale-115' : 'bg-amber-500'
                      }`}
                    >
                      <span className="w-2 h-2 rounded-full bg-slate-950" />
                    </button>
                  ))}

                  {/* 2.5x Circular Magnifier Loupe */}
                  {draggingIdx !== null && (
                    <div
                      aria-hidden="true"
                      style={{
                        left: `${Math.min(86, Math.max(14, corners[draggingIdx].x * 100))}%`,
                        top: `${corners[draggingIdx].y * 100}%`,
                        transform:
                          corners[draggingIdx].y < 0.28
                            ? 'translate(-50%, 28px)'
                            : 'translate(-50%, calc(-100% - 28px))',
                      }}
                      className="pointer-events-none absolute z-30 w-[110px] h-[110px] rounded-full border-[3px] border-amber-400 shadow-2xl bg-[#090D16] overflow-hidden"
                    >
                      <canvas
                        ref={loupeCanvasRef}
                        width={220}
                        height={220}
                        className="w-full h-full block"
                      />
                      <span className="absolute bottom-1 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded bg-[#090D16]/80 font-mono text-[9px] font-bold text-amber-300 tabular-nums">
                        2.5×
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>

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
                  <div className="space-y-1">
                    {durationMs !== null && (
                      <CompletionBadge
                        title="Document Scan Ready"
                        subtitle={`${resultDims.w}×${resultDims.h} px · ${formatBytes(
                          resultBlob.size
                        )} · ${(durationMs / 1000).toFixed(2)}s`}
                      />
                    )}
                  </div>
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
                    alt="Scanned document output"
                    className="max-h-[460px] w-auto rounded-md shadow-md"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Zone 2: Control Dock */}
          <div className="lg:col-span-5 lg:sticky lg:top-20 rounded-2xl bg-white dark:bg-[#111623] border border-[#E2E8F0] dark:border-white/[0.08] shadow-sm dark:shadow-none p-4 sm:p-5 space-y-5">
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Enhancement Filter
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'original', label: 'Original', desc: 'Warp only' },
                    { id: 'magic-color', label: 'Magic Color', desc: 'Bright paper + ink' },
                    { id: 'crisp-bw', label: 'Crisp B&W', desc: 'Pure white + black' },
                    { id: 'grayscale', label: 'Grayscale', desc: 'Clean mono scan' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFilterMode(f.id)}
                    className={`min-h-[54px] p-2.5 rounded-xl border text-left transition-all active:scale-[0.98] ${
                      filterMode === f.id
                        ? 'border-amber-500 bg-amber-500/[0.12] text-amber-700 dark:text-amber-300'
                        : 'border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#182032]'
                    }`}
                  >
                    <div className="text-xs font-bold">{f.label}</div>
                    <div className="text-[11px] opacity-75">{f.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2 pt-3 border-t border-[#E2E8F0] dark:border-white/[0.08]">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Scan Quality
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'original', label: 'Original', desc: '100% Full Res' },
                    { id: 'high', label: 'High', desc: '2800px · 94%' },
                    { id: 'print', label: 'Print', desc: '2200px · 88%' },
                    { id: 'compact', label: 'Compact', desc: '1500px · 74%' },
                  ] as const
                ).map((q) => (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setScanQuality(q.id)}
                    className={`min-h-[48px] px-2 py-2 rounded-xl border text-center transition-all active:scale-[0.98] ${
                      scanQuality === q.id
                        ? 'border-amber-500 bg-amber-500/[0.12] text-amber-700 dark:text-amber-300'
                        : 'border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#182032]'
                    }`}
                  >
                    <div className="text-xs font-bold">{q.label}</div>
                    <div className="font-mono text-[10px] opacity-75 tabular-nums">{q.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2 pt-3 border-t border-[#E2E8F0] dark:border-white/[0.08]">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Export Format
              </label>
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#F8FAFC] dark:bg-[#090D16] border border-[#E2E8F0] dark:border-white/[0.08]">
                {(
                  [
                    { id: 'jpg' as ExportFormat, label: 'High-Res JPG' },
                    { id: 'pdf' as ExportFormat, label: 'A4 Scanned PDF' },
                  ] as const
                ).map((fmt) => {
                  const active = exportFormat === fmt.id;
                  return (
                    <button
                      key={fmt.id}
                      type="button"
                      onClick={() => setExportFormat(fmt.id)}
                      className={`relative min-h-[40px] px-3 rounded-lg text-xs font-semibold transition-colors ${
                        active
                          ? 'text-slate-950'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="doc-export-pill"
                          transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                          className="absolute inset-0 rounded-lg bg-amber-500 shadow-sm"
                        />
                      )}
                      <span className="relative z-10">{fmt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={handleGenerateScan}
              disabled={isProcessing}
              className="min-h-[48px] w-full rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-60 shadow-sm shadow-amber-500/20"
            >
              <Play className="w-4 h-4 fill-current" strokeWidth={1.75} />
              <span>
                {isProcessing
                  ? 'Generating Scan…'
                  : resultBlob
                  ? 'Regenerate Scan'
                  : 'Generate Scan'}
              </span>
            </button>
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

export default DocScannerTool;
