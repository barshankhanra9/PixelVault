import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { PDFDocument } from 'pdf-lib';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Eraser,
  PenTool,
  Plus,
  Stamp,
  Trash2,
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
import { createSamplePdfFiles } from '../utils/sampleGenerator';

type SigSourceTab = 'draw' | 'upload' | 'self-attest';
type InkColor = 'blue' | 'black';

interface PlacedOverlay {
  id: string;
  pageIndex: number; // 0-based
  dataUrl: string;
  bytes: Uint8Array;
  xNorm: number; // 0..1
  yNorm: number; // 0..1 (top-left origin)
  wNorm: number; // 0..1
  hNorm: number; // 0..1
  label: string;
}

interface SignPdfToolProps {
  onBack: () => void;
}

function getTodayFormatted(): string {
  const d = new Date();
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

async function dataUrlToPngBytes(dataUrl: string): Promise<Uint8Array> {
  const res = await fetch(dataUrl);
  const buf = await res.arrayBuffer();
  return new Uint8Array(buf);
}

/**
 * Strips light paper background from an uploaded signature photo so ink sits transparently.
 */
async function cleanSignatureFileToPng(file: File, removePaperBg: boolean): Promise<string> {
  const decoded = await decodeImageFast(file);
  const maxW = 900;
  const ratio = Math.min(1, maxW / Math.max(decoded.width, decoded.height));
  const w = Math.max(1, Math.round(decoded.width * ratio));
  const h = Math.max(1, Math.round(decoded.height * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');
  ctx.drawImage(decoded.source, 0, 0, w, h);
  decoded.release();

  if (removePaperBg) {
    const imgData = ctx.getImageData(0, 0, w, h);
    const d = imgData.data;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const sat = Math.max(r, g, b) - Math.min(r, g, b);
      if (lum > 188 && sat < 38) {
        d[i + 3] = 0;
      } else if (lum > 152 && sat < 38) {
        const alpha = Math.round(((188 - lum) / 36) * 255);
        d[i + 3] = Math.min(d[i + 3], Math.max(0, Math.min(255, alpha)));
      }
    }
    ctx.putImageData(imgData, 0, 0);
  }

  const out = canvas.toDataURL('image/png');
  canvas.width = 0;
  canvas.height = 0;
  return out;
}

/**
 * Generates a crisp Indian "SELF-ATTESTED" ink stamp PNG containing border,
 * header, embedded signature (or stylized signer name), and date.
 */
async function buildSelfAttestedStampDataUrl(options: {
  inkColor: InkColor;
  dateText: string;
  signerName: string;
  signatureDataUrl: string | null;
}): Promise<string> {
  const w = 720;
  const h = 340;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  const ink = options.inkColor === 'blue' ? '#1D4ED8' : '#0F172A';
  ctx.clearRect(0, 0, w, h);

  // Subtle translucent paper tint behind stamp so text stays legible over dark lines
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.beginPath();
  ctx.roundRect(10, 10, w - 20, h - 20, 16);
  ctx.fill();

  // Outer & inner stamp border
  ctx.strokeStyle = ink;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.roundRect(12, 12, w - 24, h - 24, 14);
  ctx.stroke();

  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(22, 22, w - 44, h - 44, 9);
  ctx.stroke();

  // Header text
  ctx.fillStyle = ink;
  ctx.font = '800 32px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SELF-ATTESTED', w / 2, 66);

  // Divider line under header
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(46, 82);
  ctx.lineTo(w - 46, 82);
  ctx.stroke();

  // Embedded drawn/uploaded signature or stylized fallback
  if (options.signatureDataUrl) {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Could not load signature preview.'));
      img.src = options.signatureDataUrl!;
    });
    const boxW = w - 120;
    const boxH = 148;
    const scale = Math.min(boxW / img.width, boxH / img.height);
    const drawW = img.width * scale;
    const drawH = img.height * scale;
    ctx.drawImage(img, (w - drawW) / 2, 90 + (boxH - drawH) / 2, drawW, drawH);
  } else {
    ctx.fillStyle = ink;
    ctx.font = 'italic 700 44px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(options.signerName.trim() || 'Authorized Signatory', w / 2, 182);
  }

  // Footer: Date + Optional Signer Name
  ctx.fillStyle = ink;
  ctx.font = '700 22px "JetBrains Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillText(`Date: ${options.dateText || getTodayFormatted()}`, 44, h - 38);

  if (options.signerName.trim() && options.signatureDataUrl) {
    ctx.textAlign = 'right';
    ctx.font = '600 20px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText(options.signerName.trim().slice(0, 26), w - 44, h - 38);
  }

  const url = canvas.toDataURL('image/png');
  canvas.width = 0;
  canvas.height = 0;
  return url;
}

const SignPdfTool: React.FC<SignPdfToolProps> = ({ onBack }) => {
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [docKind, setDocKind] = useState<'pdf' | 'image' | null>(null);
  const [pageCount, setPageCount] = useState(1);
  const [currentPage, setCurrentPage] = useState(0); // 0-based
  const [pagePreviewUrl, setPagePreviewUrl] = useState<string | null>(null);
  const [pageAspect, setPageAspect] = useState<number>(595 / 842);

  // Signature creation state
  const [sigTab, setSigTab] = useState<SigSourceTab>('draw');
  const [inkColor, setInkColor] = useState<InkColor>('blue');
  const [strokeWidth, setStrokeWidth] = useState<number>(3.5);
  const [hasDrawnSignature, setHasDrawnSignature] = useState(false);
  const [uploadedSigDataUrl, setUploadedSigDataUrl] = useState<string | null>(null);
  const [removePaperBg, setRemovePaperBg] = useState(true);

  // Self-attested stamp fields
  const [stampDate, setStampDate] = useState<string>(getTodayFormatted());
  const [signerName, setSignerName] = useState<string>('');
  const [applyAllPages, setApplyAllPages] = useState(false);

  // Placed overlays
  const [overlays, setOverlays] = useState<PlacedOverlay[]>([]);
  const [selectedOverlayId, setSelectedOverlayId] = useState<string | null>(null);

  // Export & progress
  const [isWorking, setIsWorking] = useState(false);
  const [progressState, setProgressState] = useState<{
    percent: number;
    stage: string;
    detail?: string;
  }>({ percent: 0, stage: 'Idle' });

  const [resultInfo, setResultInfo] = useState<{
    blob: Blob;
    filename: string;
    durationMs: number;
  } | null>(null);

  const [loadingSample, setLoadingSample] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const docInputRef = useRef<HTMLInputElement>(null);
  const sigInputRef = useRef<HTMLInputElement>(null);
  const padCanvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const previewUrlRef = useRef<string | null>(null);
  const pdfBytesRef = useRef<Uint8Array | null>(null);
  const runIdRef = useRef(0);

  // Drawing refs for smooth Bezier ink strokes
  const isDrawingRef = useRef(false);
  const lastPtRef = useRef<{ x: number; y: number } | null>(null);

  // Drag/resize state for placed overlays
  const dragOpRef = useRef<{
    type: 'move' | 'resize';
    id: string;
    startX: number;
    startY: number;
    origXNorm: number;
    origYNorm: number;
    origWNorm: number;
    origHNorm: number;
  } | null>(null);

  useEffect(() => {
    return () => {
      runIdRef.current++;
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    };
  }, []);

  // Render active PDF page preview whenever file or page changes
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

  const handleSelectDocument = async (file: File) => {
    setErrorMsg(null);
    setResultInfo(null);
    setOverlays([]);
    setSelectedOverlayId(null);

    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    const isImage = file.type.startsWith('image/');

    if (!isPdf && !isImage) {
      setErrorMsg('Please select a PDF or JPG/PNG/WebP document.');
      return;
    }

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
      setErrorMsg('Could not open this document. Ensure PDFs are unlocked before signing.');
    }
  };

  const handleChangePage = async (nextIdx: number) => {
    if (!pdfBytesRef.current || nextIdx < 0 || nextIdx >= pageCount) return;
    setCurrentPage(nextIdx);
    setSelectedOverlayId(null);
    try {
      await renderPdfPagePreview(pdfBytesRef.current, nextIdx);
    } catch {
      setErrorMsg('Could not render PDF page preview.');
    }
  };

  const handleTrySample = async () => {
    setLoadingSample(true);
    setErrorMsg(null);
    try {
      const files = await createSamplePdfFiles();
      await handleSelectDocument(files[0]);
    } catch {
      setErrorMsg('Could not generate sample PDF.');
    } finally {
      setLoadingSample(false);
    }
  };

  // Signature Pad Drawing Handlers
  const getPadCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = padCanvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handlePadPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = padCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    isDrawingRef.current = true;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const pt = getPadCoords(e);
    lastPtRef.current = pt;

    ctx.strokeStyle = inkColor === 'blue' ? '#1D4ED8' : '#0F172A';
    ctx.fillStyle = inkColor === 'blue' ? '#1D4ED8' : '#0F172A';
    ctx.lineWidth = strokeWidth * 1.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, (strokeWidth * 1.6) / 2, 0, Math.PI * 2);
    ctx.fill();
    setHasDrawnSignature(true);
  };

  const handlePadPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !lastPtRef.current) return;
    const canvas = padCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const pt = getPadCoords(e);
    const prev = lastPtRef.current;
    const midX = (prev.x + pt.x) / 2;
    const midY = (prev.y + pt.y) / 2;

    ctx.strokeStyle = inkColor === 'blue' ? '#1D4ED8' : '#0F172A';
    ctx.lineWidth = strokeWidth * 1.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(prev.x, prev.y);
    ctx.quadraticCurveTo(prev.x, prev.y, midX, midY);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();

    lastPtRef.current = pt;
  };

  const handlePadPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    isDrawingRef.current = false;
    lastPtRef.current = null;
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handleClearPad = () => {
    const canvas = padCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawnSignature(false);
  };

  const getActiveSignatureDataUrl = (): string | null => {
    if (sigTab === 'upload' && uploadedSigDataUrl) {
      return uploadedSigDataUrl;
    }
    if (hasDrawnSignature && padCanvasRef.current) {
      return padCanvasRef.current.toDataURL('image/png');
    }
    if (uploadedSigDataUrl) {
      return uploadedSigDataUrl;
    }
    return null;
  };

  const handleUploadSignature = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Please select a JPG or PNG image of your signature.');
      return;
    }
    setErrorMsg(null);
    try {
      const cleaned = await cleanSignatureFileToPng(file, removePaperBg);
      setUploadedSigDataUrl(cleaned);
    } catch {
      setErrorMsg('Could not process signature image.');
    }
  };

  const placeOverlayOnPage = async (dataUrl: string, label: string, defaultWNorm: number, aspectRatio: number) => {
    if (!sourceFile) {
      setErrorMsg('Upload a PDF or document image first before placing a signature or stamp.');
      return;
    }
    const bytes = await dataUrlToPngBytes(dataUrl);
    const wNorm = defaultWNorm;
    const hNorm = (wNorm * pageAspect) / aspectRatio;
    const id = `sig-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const next: PlacedOverlay = {
      id,
      pageIndex: currentPage,
      dataUrl,
      bytes,
      xNorm: Math.max(0.05, 0.5 - wNorm / 2),
      yNorm: Math.max(0.05, 0.72 - hNorm / 2),
      wNorm,
      hNorm: Math.min(0.45, hNorm),
      label,
    };
    setOverlays((prev) => [...prev, next]);
    setSelectedOverlayId(id);
    setResultInfo(null);
  };

  const handlePlaceSignature = async () => {
    const dataUrl = getActiveSignatureDataUrl();
    if (!dataUrl) {
      setErrorMsg('Draw a signature on the pad or upload a signature image first.');
      return;
    }
    setErrorMsg(null);
    await placeOverlayOnPage(dataUrl, 'Signature', 0.28, 2.3);
  };

  const handlePlaceSelfAttestedStamp = async () => {
    setErrorMsg(null);
    const sigUrl = getActiveSignatureDataUrl();
    const stampUrl = await buildSelfAttestedStampDataUrl({
      inkColor,
      dateText: stampDate,
      signerName,
      signatureDataUrl: sigUrl,
    });
    await placeOverlayOnPage(stampUrl, 'Self-Attested Stamp', 0.34, 720 / 340);
  };

  // Interactive Stage Drag & Resize
  const handleOverlayPointerDown = (
    e: React.PointerEvent,
    overlay: PlacedOverlay,
    type: 'move' | 'resize'
  ) => {
    e.stopPropagation();
    e.preventDefault();
    setSelectedOverlayId(overlay.id);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragOpRef.current = {
      type,
      id: overlay.id,
      startX: e.clientX,
      startY: e.clientY,
      origXNorm: overlay.xNorm,
      origYNorm: overlay.yNorm,
      origWNorm: overlay.wNorm,
      origHNorm: overlay.hNorm,
    };
  };

  const handleOverlayPointerMove = (e: React.PointerEvent) => {
    const op = dragOpRef.current;
    const stage = stageRef.current;
    if (!op || !stage) return;

    const rect = stage.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const dxNorm = (e.clientX - op.startX) / rect.width;
    const dyNorm = (e.clientY - op.startY) / rect.height;

    setOverlays((prev) =>
      prev.map((item) => {
        if (item.id !== op.id) return item;
        if (op.type === 'move') {
          return {
            ...item,
            xNorm: Math.max(0, Math.min(1 - item.wNorm, op.origXNorm + dxNorm)),
            yNorm: Math.max(0, Math.min(1 - item.hNorm, op.origYNorm + dyNorm)),
          };
        } else {
          const aspect = op.origWNorm / Math.max(0.01, op.origHNorm);
          const nextW = Math.max(0.1, Math.min(1 - item.xNorm, op.origWNorm + dxNorm));
          const nextH = nextW / aspect;
          if (item.yNorm + nextH > 1) return item;
          return { ...item, wNorm: nextW, hNorm: nextH };
        }
      })
    );
  };

  const handleOverlayPointerUp = (e: React.PointerEvent) => {
    dragOpRef.current = null;
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  // Export Signed Document
  const handleSaveSigned = async () => {
    if (!sourceFile) return;
    if (overlays.length === 0) {
      setErrorMsg('Place at least one signature or Self-Attested stamp onto the document first.');
      return;
    }

    const currentRun = ++runIdRef.current;
    const startTime = performance.now();
    setIsWorking(true);
    setErrorMsg(null);
    setResultInfo(null);
    setProgressState({
      percent: 10,
      stage: 'Preparing placed signatures & stamps…',
      detail: sourceFile.name,
    });
    await yieldFrame(16);

    try {
      if (docKind === 'pdf' && pdfBytesRef.current) {
        const pdfDoc = await PDFDocument.load(pdfBytesRef.current);
        const pages = pdfDoc.getPages();

        for (let i = 0; i < overlays.length; i++) {
          if (runIdRef.current !== currentRun) return;
          const ov = overlays[i];
          setProgressState({
            percent: Math.round(25 + ((i + 1) / overlays.length) * 55),
            stage: `Embedding stamp ${i + 1} of ${overlays.length}…`,
          });
          await yieldFrame(12);

          const embedded = await pdfDoc.embedPng(ov.bytes);
          const targetIndices = applyAllPages
            ? pages.map((_, idx) => idx)
            : [Math.min(pages.length - 1, ov.pageIndex)];

          for (const pIdx of targetIndices) {
            const page = pages[pIdx];
            const { width, height } = page.getSize();
            const drawW = ov.wNorm * width;
            const drawH = ov.hNorm * height;
            const drawX = ov.xNorm * width;
            const drawY = height - (ov.yNorm * height + drawH);

            page.drawImage(embedded, {
              x: drawX,
              y: drawY,
              width: drawW,
              height: drawH,
            });
          }
        }

        setProgressState({ percent: 90, stage: 'Saving signed PDF…' });
        await yieldFrame(14);

        const outBytes = await pdfDoc.save({ useObjectStreams: true });
        const copy = new Uint8Array(outBytes.byteLength);
        copy.set(outBytes);
        const outBlob = new Blob([copy], { type: 'application/pdf' });

        setProgressState({ percent: 100, stage: 'Signed PDF ready!' });
        await yieldFrame(14);

        setResultInfo({
          blob: outBlob,
          filename: `${stripExtension(sourceFile.name)}-signed.pdf`,
          durationMs: Math.round(performance.now() - startTime),
        });
      } else {
        // Image Document Export
        const decoded = await decodeImageFast(sourceFile);
        const canvas = document.createElement('canvas');
        canvas.width = decoded.width;
        canvas.height = decoded.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas 2D context unavailable.');
        ctx.drawImage(decoded.source, 0, 0);
        decoded.release();

        for (let i = 0; i < overlays.length; i++) {
          const ov = overlays[i];
          setProgressState({
            percent: Math.round(30 + ((i + 1) / overlays.length) * 55),
            stage: `Compositing stamp ${i + 1} of ${overlays.length}…`,
          });
          await yieldFrame(12);

          const img = new Image();
          await new Promise<void>((resolve, reject) => {
            img.onload = () => resolve();
            img.onerror = () => reject(new Error('Failed to load stamp layer.'));
            img.src = ov.dataUrl;
          });
          ctx.drawImage(
            img,
            ov.xNorm * canvas.width,
            ov.yNorm * canvas.height,
            ov.wNorm * canvas.width,
            ov.hNorm * canvas.height
          );
        }

        setProgressState({ percent: 92, stage: 'Encoding signed document…' });
        await yieldFrame(14);

        const blob = await canvasToBlob(canvas, 'image/jpeg', 0.93);
        canvas.width = 0;
        canvas.height = 0;

        setProgressState({ percent: 100, stage: 'Signed document ready!' });
        await yieldFrame(14);

        setResultInfo({
          blob,
          filename: `${stripExtension(sourceFile.name)}-signed.jpg`,
          durationMs: Math.round(performance.now() - startTime),
        });
      }
    } catch (err) {
      if (runIdRef.current === currentRun) {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to save signed document.');
      }
    } finally {
      if (runIdRef.current === currentRun) {
        setIsWorking(false);
      }
    }
  };

  const handleClearDoc = () => {
    runIdRef.current++;
    pdfBytesRef.current = null;
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setSourceFile(null);
    setDocKind(null);
    setPagePreviewUrl(null);
    setOverlays([]);
    setSelectedOverlayId(null);
    setResultInfo(null);
    setErrorMsg(null);
  };

  const pageOverlays = overlays.filter((o) => o.pageIndex === currentPage);

  return (
    <ToolShell
      toolId="sign-pdf"
      title="Sign, Fill & Self-Attest PDF"
      subtitle="Draw smooth signatures, upload a signature photo, or create a 1-tap Self-Attested ink stamp with date."
      accentColor="rose"
      onBack={onBack}
      onLoadSample={handleTrySample}
      sampleLabel="Try Sample PDF"
      loadingSample={loadingSample}
    >
      <input
        ref={docInputRef}
        type="file"
        accept="application/pdf,image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleSelectDocument(f);
          e.target.value = '';
        }}
      />
      <input
        ref={sigInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleUploadSignature(f);
          e.target.value = '';
        }}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Zone 1: Interactive Document Page Stage */}
        <div className="lg:col-span-7 space-y-4">
          {!sourceFile ? (
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const f = e.dataTransfer.files?.[0];
                if (f) void handleSelectDocument(f);
              }}
              className="rounded-2xl border-2 border-dashed border-[#E2E8F0] dark:border-white/[0.12] bg-white dark:bg-[#111623] p-8 sm:p-10 text-center transition-colors hover:border-rose-500/60 shadow-sm dark:shadow-none"
            >
              <div className="flex flex-col items-center gap-3">
                <div className="w-12 h-12 rounded-[14px] bg-rose-500/[0.12] text-rose-600 dark:text-rose-400 flex items-center justify-center">
                  <PenTool className="w-6 h-6" strokeWidth={1.75} />
                </div>
                <div className="space-y-1 max-w-md">
                  <p className="font-display font-bold text-base text-slate-900 dark:text-white">
                    Upload a PDF or document image to sign
                  </p>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                    Drag &amp; resize signatures or Self-Attested stamps directly on any page.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => docInputRef.current?.click()}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-semibold text-xs sm:text-sm inline-flex items-center gap-2 transition-all active:scale-[0.98]"
                >
                  <Upload className="w-4 h-4" strokeWidth={1.75} />
                  <span>Select PDF or Image</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Top Document Bar */}
              <div className="rounded-2xl bg-white dark:bg-[#111623] border border-[#E2E8F0] dark:border-white/[0.08] p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                    {sourceFile.name}
                  </p>
                  <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {docKind === 'pdf' ? `${pageCount} pages · ` : 'Image · '}
                    {formatBytes(sourceFile.size)} · {overlays.length} placed
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {docKind === 'pdf' && pageCount > 1 && (
                    <div className="inline-flex items-center gap-1 rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] p-1">
                      <button
                        type="button"
                        disabled={currentPage === 0}
                        onClick={() => void handleChangePage(currentPage - 1)}
                        className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 disabled:opacity-35"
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
                        onClick={() => void handleChangePage(currentPage + 1)}
                        className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 disabled:opacity-35"
                        aria-label="Next page"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => docInputRef.current?.click()}
                    className="min-h-[36px] px-3 rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#182032]"
                  >
                    Change
                  </button>
                  <button
                    type="button"
                    onClick={handleClearDoc}
                    aria-label="Clear document"
                    className="min-h-[36px] min-w-[36px] rounded-xl text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 flex items-center justify-center"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Interactive Page Canvas with Draggable Overlays */}
              {pagePreviewUrl && (
                <div className="rounded-2xl bg-slate-100 dark:bg-[#090D16] border border-[#E2E8F0] dark:border-white/[0.08] p-3 sm:p-4 flex justify-center overflow-hidden">
                  <div
                    ref={stageRef}
                    onClick={() => setSelectedOverlayId(null)}
                    className="relative w-full max-w-[540px] bg-white shadow-md select-none overflow-hidden rounded-lg"
                    style={{ aspectRatio: String(pageAspect) }}
                  >
                    <img
                      src={pagePreviewUrl}
                      alt={`Document page ${currentPage + 1}`}
                      draggable={false}
                      className="w-full h-full object-contain pointer-events-none"
                    />

                    {pageOverlays.map((ov) => {
                      const selected = selectedOverlayId === ov.id;
                      return (
                        <div
                          key={ov.id}
                          onPointerDown={(e) => handleOverlayPointerDown(e, ov, 'move')}
                          onPointerMove={handleOverlayPointerMove}
                          onPointerUp={handleOverlayPointerUp}
                          onPointerCancel={handleOverlayPointerUp}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedOverlayId(ov.id);
                          }}
                          style={{
                            left: `${ov.xNorm * 100}%`,
                            top: `${ov.yNorm * 100}%`,
                            width: `${ov.wNorm * 100}%`,
                            height: `${ov.hNorm * 100}%`,
                          }}
                          className={`absolute touch-none cursor-move rounded-md transition-shadow ${
                            selected
                              ? 'ring-2 ring-rose-500 bg-rose-500/[0.05]'
                              : 'hover:ring-1 hover:ring-rose-400/70'
                          }`}
                        >
                          <img
                            src={ov.dataUrl}
                            alt={ov.label}
                            draggable={false}
                            className="w-full h-full object-fill pointer-events-none"
                          />

                          {selected && (
                            <>
                              <button
                                type="button"
                                onPointerDown={(e) => e.stopPropagation()}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setOverlays((prev) => prev.filter((item) => item.id !== ov.id));
                                }}
                                aria-label="Remove stamp"
                                className="absolute -top-2.5 -right-2.5 w-6 h-6 rounded-full bg-rose-500 text-white shadow flex items-center justify-center hover:bg-rose-600"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>

                              <div
                                onPointerDown={(e) => handleOverlayPointerDown(e, ov, 'resize')}
                                onPointerMove={handleOverlayPointerMove}
                                onPointerUp={handleOverlayPointerUp}
                                title="Drag to resize"
                                className="absolute -bottom-2 -right-2 w-5 h-5 rounded-full bg-white border-2 border-rose-500 shadow cursor-nwse-resize"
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
                Tap a placed signature or stamp to drag its position or resize from the bottom-right corner.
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
              accentColor="rose"
            />
          )}

          {!isWorking && resultInfo && (
            <div className="rounded-2xl bg-white dark:bg-[#111623] border border-[#E2E8F0] dark:border-white/[0.08] shadow-sm dark:shadow-none p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <CompletionBadge
                toolId="sign-pdf"
                title="Document Signed Successfully"
                subtitle={`${formatBytes(resultInfo.blob.size)} · ${(resultInfo.durationMs / 1000).toFixed(2)}s`}
              />
              <button
                type="button"
                onClick={() =>
                  downloadBlob(resultInfo.blob, resultInfo.filename, {
                    toolLabel: 'Sign & Self-Attest PDF',
                  })
                }
                className="min-h-[46px] px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98] shrink-0"
              >
                <Download className="w-4 h-4" strokeWidth={1.75} />
                <span>Download Signed</span>
              </button>
            </div>
          )}
        </div>

        {/* Zone 2: Signature & Self-Attested Stamp Studio */}
        <div className="lg:col-span-5 lg:sticky lg:top-20 rounded-2xl bg-white dark:bg-[#111623] border border-[#E2E8F0] dark:border-white/[0.08] shadow-sm dark:shadow-none p-4 sm:p-5 space-y-5">
          {/* Ink Color & Tabs */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Ink Color
            </span>
            <div className="inline-flex items-center gap-1.5">
              {(
                [
                  { id: 'blue', label: 'Blue Ink', hex: '#1D4ED8' },
                  { id: 'black', label: 'Black Ink', hex: '#0F172A' },
                ] as const
              ).map((c) => {
                const active = inkColor === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setInkColor(c.id)}
                    className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-semibold border inline-flex items-center gap-1.5 transition-all ${
                      active
                        ? 'border-rose-500 bg-rose-500/[0.1] text-slate-900 dark:text-white'
                        : 'border-[#E2E8F0] dark:border-white/[0.08] text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <span className="w-3 h-3 rounded-full" style={{ backgroundColor: c.hex }} />
                    <span>{c.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-3 p-1 rounded-xl bg-[#F8FAFC] dark:bg-[#090D16] border border-[#E2E8F0] dark:border-white/[0.08]">
            {(
              [
                { id: 'draw', label: 'Draw Sign' },
                { id: 'upload', label: 'Upload Sign' },
                { id: 'self-attest', label: 'Self-Attest' },
              ] as { id: SigSourceTab; label: string }[]
            ).map((tab) => {
              const active = sigTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSigTab(tab.id)}
                  className={`relative min-h-[36px] px-2 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    active
                      ? 'text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="sign-pdf-tab-pill"
                      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                      className="absolute inset-0 rounded-lg bg-rose-500 shadow-xs"
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>

          {sigTab === 'draw' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-600 dark:text-slate-300">
                  Draw smoothly with mouse or finger
                </span>
                <button
                  type="button"
                  onClick={handleClearPad}
                  className="inline-flex items-center gap-1 text-rose-500 hover:underline font-semibold"
                >
                  <Eraser className="w-3.5 h-3.5" />
                  <span>Clear</span>
                </button>
              </div>

              <div className="rounded-xl border border-[#E2E8F0] dark:border-white/[0.12] bg-white overflow-hidden">
                <canvas
                  ref={padCanvasRef}
                  width={640}
                  height={240}
                  onPointerDown={handlePadPointerDown}
                  onPointerMove={handlePadPointerMove}
                  onPointerUp={handlePadPointerUp}
                  onPointerCancel={handlePadPointerUp}
                  className="w-full h-36 touch-none cursor-crosshair block"
                />
              </div>

              <div className="flex items-center justify-between gap-3">
                <label
                  htmlFor="sig-stroke-width"
                  className="text-xs font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap"
                >
                  Pen Weight
                </label>
                <input
                  id="sig-stroke-width"
                  type="range"
                  min={2}
                  max={6}
                  step={0.5}
                  value={strokeWidth}
                  onChange={(e) => setStrokeWidth(parseFloat(e.target.value))}
                  className="flex-1 pv-slider bg-slate-200 dark:bg-[#182032]"
                />
                <span className="font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                  {strokeWidth}px
                </span>
              </div>

              <button
                type="button"
                onClick={handlePlaceSignature}
                disabled={!sourceFile}
                className="min-h-[42px] w-full px-4 py-2 rounded-xl border border-rose-500/40 bg-rose-500/[0.1] hover:bg-rose-500/[0.18] text-rose-700 dark:text-rose-300 font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-45"
              >
                <Plus className="w-4 h-4" />
                <span>Place Signature on Page</span>
              </button>
            </div>
          )}

          {sigTab === 'upload' && (
            <div className="space-y-3">
              <label className="flex items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] px-3.5 py-2.5 cursor-pointer">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                  Clean White Paper Background
                </span>
                <input
                  type="checkbox"
                  checked={removePaperBg}
                  onChange={(e) => setRemovePaperBg(e.target.checked)}
                  className="w-4 h-4 accent-rose-500 rounded"
                />
              </label>

              {uploadedSigDataUrl && (
                <div className="rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-white p-3 flex items-center justify-center">
                  <img
                    src={uploadedSigDataUrl}
                    alt="Uploaded signature"
                    className="max-h-24 object-contain"
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => sigInputRef.current?.click()}
                  className="min-h-[42px] px-3 py-2 rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#182032] inline-flex items-center justify-center gap-1.5"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploadedSigDataUrl ? 'Replace Photo' : 'Upload Photo'}</span>
                </button>
                <button
                  type="button"
                  onClick={handlePlaceSignature}
                  disabled={!sourceFile || !uploadedSigDataUrl}
                  className="min-h-[42px] px-3 py-2 rounded-xl border border-rose-500/40 bg-rose-500/[0.1] hover:bg-rose-500/[0.18] text-rose-700 dark:text-rose-300 font-semibold text-xs inline-flex items-center justify-center gap-1.5 disabled:opacity-45"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Place on Page</span>
                </button>
              </div>
            </div>
          )}

          {sigTab === 'self-attest' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label
                    htmlFor="self-attest-date"
                    className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300"
                  >
                    Stamp Date
                  </label>
                  <input
                    id="self-attest-date"
                    type="text"
                    value={stampDate}
                    onChange={(e) => setStampDate(e.target.value)}
                    placeholder="DD/MM/YYYY"
                    className="w-full min-h-[38px] rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] px-3 py-1.5 font-mono text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="self-attest-name"
                    className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300"
                  >
                    Name / Note (Optional)
                  </label>
                  <input
                    id="self-attest-name"
                    type="text"
                    value={signerName}
                    onChange={(e) => setSignerName(e.target.value)}
                    placeholder="e.g. R. Sharma"
                    className="w-full min-h-[38px] rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] px-3 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                  />
                </div>
              </div>

              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                Uses your drawn or uploaded signature automatically inside a crisp{' '}
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  SELF-ATTESTED
                </span>{' '}
                stamp with today&apos;s date.
              </p>

              <button
                type="button"
                onClick={handlePlaceSelfAttestedStamp}
                disabled={!sourceFile}
                className="min-h-[44px] w-full px-4 py-2 rounded-xl border border-rose-500/40 bg-rose-500/[0.12] hover:bg-rose-500/[0.2] text-rose-700 dark:text-rose-300 font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-45"
              >
                <Stamp className="w-4 h-4" />
                <span>Add Self-Attested Stamp to Page</span>
              </button>
            </div>
          )}

          {docKind === 'pdf' && pageCount > 1 && (
            <label className="flex items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] px-3.5 py-2.5 cursor-pointer">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                Apply placed stamps to all {pageCount} PDF pages
              </span>
              <input
                type="checkbox"
                checked={applyAllPages}
                onChange={(e) => setApplyAllPages(e.target.checked)}
                className="w-4 h-4 accent-rose-500 rounded"
              />
            </label>
          )}

          <button
            type="button"
            onClick={handleSaveSigned}
            disabled={isWorking || !sourceFile || overlays.length === 0}
            className="min-h-[48px] w-full px-5 py-2.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-45 shadow-sm"
          >
            <PenTool className="w-4 h-4" strokeWidth={1.75} />
            <span>
              {isWorking
                ? 'Embedding Signatures…'
                : !sourceFile
                ? 'Select a Document to Start'
                : overlays.length === 0
                ? 'Place Signature or Stamp First'
                : `Save Signed ${docKind === 'pdf' ? 'PDF' : 'Document'}`}
            </span>
          </button>
        </div>
      </div>
    </ToolShell>
  );
};

export default SignPdfTool;
