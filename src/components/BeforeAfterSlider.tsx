import React, { useCallback, useRef, useState } from 'react';
import { MoveHorizontal } from 'lucide-react';
import { formatBytes } from '../utils/fileUtils';

interface BeforeAfterSliderProps {
  originalUrl: string;
  compressedUrl: string;
  originalBytes: number;
  compressedBytes: number;
  width?: number;
  height?: number;
  beforeLabel?: string;
  afterLabel?: string;
  checkerboardAfter?: boolean;
  afterBgColor?: string;
  hintText?: string;
}

export const BeforeAfterSlider: React.FC<BeforeAfterSliderProps> = ({
  originalUrl,
  compressedUrl,
  originalBytes,
  compressedBytes,
  width,
  height,
  beforeLabel = 'Original',
  afterLabel = 'Compressed',
  checkerboardAfter = false,
  afterBgColor,
  hintText = 'Drag slider left or right to inspect compression sharpness',
}) => {
  const [position, setPosition] = useState(50);
  const containerRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);

  const updateFromClientX = useCallback((clientX: number) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setPosition(Math.max(4, Math.min(96, pct)));
  }, []);

  const handlePointerDown = (e: React.PointerEvent) => {
    draggingRef.current = true;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    updateFromClientX(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!draggingRef.current) return;
    updateFromClientX(e.clientX);
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    draggingRef.current = false;
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      // ignore if already released
    }
  };

  const checkerboardStyle: React.CSSProperties | undefined = checkerboardAfter
    ? {
        backgroundColor: '#f1f5f9',
        backgroundImage:
          'linear-gradient(45deg, #cbd5e1 25%, transparent 25%), linear-gradient(-45deg, #cbd5e1 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #cbd5e1 75%), linear-gradient(-45deg, transparent 75%, #cbd5e1 75%)',
        backgroundSize: '20px 20px',
        backgroundPosition: '0 0, 0 10px, 10px -10px, -10px 0px',
      }
    : afterBgColor
    ? { backgroundColor: afterBgColor }
    : undefined;

  return (
    <div className="space-y-2">
      <div
        ref={containerRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        role="slider"
        tabIndex={0}
        aria-label="Before and after comparison slider"
        aria-valuemin={4}
        aria-valuemax={96}
        aria-valuenow={Math.round(position)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft') setPosition((p) => Math.max(4, p - 4));
          if (e.key === 'ArrowRight') setPosition((p) => Math.min(96, p + 4));
        }}
        className="relative w-full h-64 sm:h-80 rounded-2xl overflow-hidden select-none touch-none bg-[#F8FAFC] dark:bg-[#090D16] border border-[#E2E8F0] dark:border-white/[0.08] cursor-ew-resize"
      >
        {/* After Full Background */}
        <div className="absolute inset-0" style={checkerboardStyle}>
          <img
            src={compressedUrl}
            alt="Processed result"
            draggable={false}
            className="w-full h-full object-contain pointer-events-none"
          />
        </div>

        {/* Original (Before) Clipped Layer */}
        <div
          className="absolute inset-0 overflow-hidden pointer-events-none bg-[#F8FAFC] dark:bg-[#090D16]"
          style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}
        >
          <img
            src={originalUrl}
            alt="Original source"
            draggable={false}
            className="w-full h-full object-contain pointer-events-none"
          />
        </div>

        {/* Labels */}
        <div className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-slate-900/80 text-white text-[11px] font-mono tabular-nums backdrop-blur-sm pointer-events-none">
          {beforeLabel} · {formatBytes(originalBytes)}
        </div>
        <div className="absolute top-3 right-3 px-2.5 py-1 rounded-lg bg-emerald-600/90 text-white text-[11px] font-mono tabular-nums backdrop-blur-sm pointer-events-none">
          {afterLabel} · {formatBytes(compressedBytes)}
        </div>

        {/* Vertical Divider & Drag Handle */}
        <div
          className="absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_8px_rgba(0,0,0,0.6)] pointer-events-none"
          style={{ left: `${position}%` }}
        >
          <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-10 h-10 rounded-full bg-white text-slate-900 shadow-lg border border-slate-200 flex items-center justify-center">
            <MoveHorizontal className="w-4 h-4" />
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
        <span>{hintText}</span>
        {width && height && (
          <span className="font-mono tabular-nums">
            {width} × {height} px
          </span>
        )}
      </div>
    </div>
  );
};
