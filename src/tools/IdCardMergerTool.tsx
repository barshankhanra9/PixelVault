import React, { useEffect, useRef, useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import {
  ArrowLeftRight,
  CreditCard,
  Download,
  ImagePlus,
  Play,
  RotateCw,
  Trash2,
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

interface CardSlot {
  file: File;
  previewUrl: string;
  rotation: 0 | 90 | 180 | 270;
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

const IdCardMergerTool: React.FC<IdCardMergerToolProps> = ({ onBack }) => {
  const [frontSlot, setFrontSlot] = useState<CardSlot | null>(null);
  const [backSlot, setBackSlot] = useState<CardSlot | null>(null);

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
      setFrontSlot({ file, previewUrl: url, rotation: 0 });
    } else {
      if (trackedUrlsRef.current.back) URL.revokeObjectURL(trackedUrlsRef.current.back);
      trackedUrlsRef.current.back = url;
      setBackSlot({ file, previewUrl: url, rotation: 0 });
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
      prev ? { ...prev, rotation: ((prev.rotation + 90) % 360) as 0 | 90 | 180 | 270 } : null;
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

      const labelOffset = labelText ? Math.round(boxH * 0.08) : 0;
      const availH = boxH - labelOffset;
      const scale = Math.min(boxW / effW, availH / effH);
      const drawW = effW * scale;
      const drawH = effH * scale;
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
      ctx.translate(cx, cy);
      ctx.rotate((rot * Math.PI) / 180);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      const targetW = rot === 90 || rot === 270 ? drawH : drawW;
      const targetH = rot === 90 || rot === 270 ? drawW : drawH;
      ctx.drawImage(decoded.source, -targetW / 2, -targetH / 2, targetW, targetH);
      ctx.restore();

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

      {/* Front + Back Upload Slots */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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
            className="rounded-2xl bg-white dark:bg-[#131A2A] border border-slate-200 dark:border-slate-800 p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <span className="font-display font-bold text-sm text-slate-900 dark:text-white">
                {item.title}
              </span>
              {item.slot && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => rotateSlot(item.side)}
                    aria-label={`Rotate ${item.title}`}
                    className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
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
                    className="min-h-[36px] min-w-[36px] rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 flex items-center justify-center"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>

            {!item.slot ? (
              <button
                type="button"
                onClick={() => item.ref.current?.click()}
                className="w-full min-h-[180px] rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-[#0B0F19]/60 hover:border-amber-500/60 flex flex-col items-center justify-center gap-2.5 p-4 text-center transition-colors"
              >
                <div className="w-11 h-11 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                  <CreditCard className="w-5 h-5" />
                </div>
                <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                  Upload {item.title} Photo
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Aadhaar, PAN, Voter ID, or Driving License
                </span>
              </button>
            ) : (
              <div className="space-y-2">
                <div className="rounded-xl bg-slate-100 dark:bg-[#0B0F19] p-3 flex items-center justify-center h-[190px] overflow-hidden">
                  <img
                    src={item.slot.previewUrl}
                    alt={`${item.title} preview`}
                    style={{ transform: `rotate(${item.slot.rotation}deg)` }}
                    className="max-h-[160px] max-w-full object-contain rounded transition-transform duration-150"
                  />
                </div>
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span className="truncate">{item.slot.file.name}</span>
                  <button
                    type="button"
                    onClick={() => item.ref.current?.click()}
                    className="text-amber-600 dark:text-amber-400 font-semibold hover:underline shrink-0 ml-2 inline-flex items-center gap-1"
                  >
                    <ImagePlus className="w-3.5 h-3.5" />
                    <span>Replace</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Layout & Quality Controls */}
      <div className="rounded-2xl bg-white dark:bg-[#131A2A] border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              A4 Layout
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setLayout('top-bottom')}
                className={`min-h-[42px] px-2.5 rounded-xl border text-xs font-semibold transition-all active:scale-95 ${
                  layout === 'top-bottom'
                    ? 'border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                    : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                Top &amp; Bottom
              </button>
              <button
                type="button"
                onClick={() => setLayout('side-by-side')}
                className={`min-h-[42px] px-2.5 rounded-xl border text-xs font-semibold transition-all active:scale-95 ${
                  layout === 'side-by-side'
                    ? 'border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                    : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                Side-by-Side
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Output Quality
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'print-300', label: 'Print 300 DPI' },
                  { id: 'web', label: 'Web' },
                  { id: 'portal-200kb', label: 'Portal <200KB' },
                ] as const
              ).map((q) => (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setQuality(q.id)}
                  className={`min-h-[42px] px-2 rounded-xl border text-[11px] font-semibold transition-all active:scale-95 ${
                    quality === q.id
                      ? 'border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                      : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {q.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Export Format
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'pdf', label: 'A4 PDF' },
                  { id: 'jpg', label: 'A4 JPG' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setExportFormat(f.id)}
                  className={`min-h-[42px] px-3 rounded-xl border text-xs font-semibold transition-all active:scale-95 ${
                    exportFormat === f.id
                      ? 'border-amber-500 bg-amber-500 text-slate-950 font-bold'
                      : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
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
              className="min-h-[36px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              <span>Swap Front &amp; Back</span>
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={handleMerge}
          disabled={!frontSlot || !backSlot || isProcessing}
          className="min-h-[48px] w-full rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm inline-flex items-center justify-center gap-2 transition-all active:scale-95 disabled:opacity-50"
        >
          <Play className="w-4 h-4 fill-current" />
          <span>
            {isProcessing
              ? 'Merging onto A4 Canvas…'
              : resultBlob
              ? 'Re-Merge ID Cards'
              : 'Merge ID Cards'}
          </span>
        </button>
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
        <div className="rounded-2xl bg-white dark:bg-[#131A2A] border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-4">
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
              className="min-h-[46px] px-6 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm inline-flex items-center justify-center gap-2 transition-all active:scale-95"
            >
              <Download className="w-4 h-4" />
              <span>Download {exportFormat.toUpperCase()}</span>
            </button>
          </div>

          <div className="rounded-xl bg-slate-100 dark:bg-[#0B0F19] border border-slate-200 dark:border-slate-800 p-4 flex items-center justify-center">
            <img
              src={resultPreviewUrl}
              alt="Merged A4 ID card sheet preview"
              className="max-h-[460px] w-auto rounded-md shadow-md border border-slate-300/60"
            />
          </div>
        </div>
      )}
    </ToolShell>
  );
};

export default IdCardMergerTool;
