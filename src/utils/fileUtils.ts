import { saveRecentFile } from './recentVault';

export function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) {
    return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`;
  }
  const mb = kb / 1024;
  return `${mb.toFixed(2)} MB`;
}

export function calcSavingsPercent(originalBytes: number, compressedBytes: number): number {
  if (originalBytes <= 0) return 0;
  return Math.round(((originalBytes - compressedBytes) / originalBytes) * 100);
}

/**
 * Yields a short browser frame so progress bars and UI animations render smoothly
 * at 60fps before heavy synchronous or GPU/canvas operations.
 */
export function yieldFrame(ms = 16): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export interface DownloadBlobOptions {
  skipRecent?: boolean;
  toolLabel?: string;
}

/**
 * Triggers a browser file download and immediately revokes the temporary Blob URL
 * to prevent memory accumulation on budget Android phones.
 * Automatically caches the output in the local IndexedDB Recent Files Vault unless skipRecent is set.
 */
export function downloadBlob(
  blob: Blob,
  filename: string,
  options?: DownloadBlobOptions
): void {
  if (!options?.skipRecent) {
    void saveRecentFile(blob, filename, options?.toolLabel);
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 500);
}

export function recordProcessedOutput(blob: Blob, filename: string, toolLabel?: string): void {
  void saveRecentFile(blob, filename, toolLabel);
}

export interface DecodedImage {
  source: ImageBitmap | HTMLImageElement;
  width: number;
  height: number;
  release: () => void;
}

/**
 * Decodes an image file asynchronously using hardware-accelerated createImageBitmap
 * when supported, falling back to HTMLImageElement if needed. Always call release()
 * after drawing to a canvas to immediately free decoded bitmap memory.
 */
export async function decodeImageFast(blob: Blob): Promise<DecodedImage> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(blob);
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        release: () => {
          try {
            bitmap.close();
          } catch {
            // ignore if already closed
          }
        },
      };
    } catch {
      // Fallback to HTMLImageElement below
    }
  }

  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve({
        source: img,
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        release: () => {
          img.src = '';
        },
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not decode image file.'));
    };
    img.src = url;
  });
}

export function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality?: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Failed to encode image canvas.'));
          return;
        }
        resolve(blob);
      },
      mimeType,
      quality
    );
  });
}

export function drawScaledCanvas(
  source: CanvasImageSource,
  srcWidth: number,
  srcHeight: number,
  targetWidth: number,
  targetHeight: number,
  fillBackground?: string
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(targetWidth));
  canvas.height = Math.max(1, Math.round(targetHeight));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');
  if (fillBackground) {
    ctx.fillStyle = fillBackground;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, srcWidth, srcHeight, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/**
 * Computes smart initial dimensions for oversized camera photos (> 2560px)
 * so high-resolution photos process quickly while preserving full clarity up to 2560px.
 */
export function computeSmartScaledDims(
  width: number,
  height: number,
  options: { lockOriginal?: boolean; targetKB?: number; maxDimension?: number }
): { width: number; height: number; wasScaled: boolean } {
  if (options.lockOriginal) {
    return { width, height, wasScaled: false };
  }
  const longest = Math.max(width, height);
  const cap = options.maxDimension ?? 2560;

  if (longest <= cap) {
    return { width, height, wasScaled: false };
  }
  const ratio = cap / longest;
  return {
    width: Math.max(1, Math.round(width * ratio)),
    height: Math.max(1, Math.round(height * ratio)),
    wasScaled: true,
  };
}

export interface TargetCompressResult {
  blob: Blob;
  width: number;
  height: number;
  qualityUsed: number;
  scaleUsed: number;
}

/**
 * High-precision 8-step Binary Search (quality 0.25 -> 0.96) at full/high resolution first.
 * Only steps dimensions down by 20% (0.8x) per pass if quality 0.25 still exceeds targetKB.
 */
export async function compressCanvasToTargetKB(
  sourceCanvas: HTMLCanvasElement,
  mimeType: 'image/jpeg' | 'image/webp' | 'image/png',
  targetKB: number,
  minKB = 0,
  onProgress?: (pct: number, stage: string) => void
): Promise<TargetCompressResult> {
  const targetBytes = Math.max(1024, Math.round(targetKB * 1024));
  const minBytes = Math.max(0, Math.round(minKB * 1024));
  const fillBg = mimeType === 'image/jpeg' ? '#FFFFFF' : undefined;

  // PNG ignores quality parameter, so step dimensions down by 20% cleanly
  if (mimeType === 'image/png') {
    let scale = 1;
    let working = sourceCanvas;
    let bestBlob = await canvasToBlob(working, 'image/png');
    let pass = 0;

    while (bestBlob.size > targetBytes && scale > 0.12 && pass < 8) {
      pass++;
      onProgress?.(Math.min(92, 55 + pass * 5), 'Scaling PNG to fit KB…');
      await yieldFrame(12);
      scale *= 0.8;
      working = drawScaledCanvas(
        sourceCanvas,
        sourceCanvas.width,
        sourceCanvas.height,
        sourceCanvas.width * scale,
        sourceCanvas.height * scale,
        fillBg
      );
      bestBlob = await canvasToBlob(working, 'image/png');
    }
    return {
      blob: bestBlob,
      width: working.width,
      height: working.height,
      qualityUsed: 1,
      scaleUsed: scale,
    };
  }

  let scale = 1;
  let workingCanvas = sourceCanvas;
  let fallbackBlob: Blob | null = null;
  let fallbackW = sourceCanvas.width;
  let fallbackH = sourceCanvas.height;
  let fallbackQ = 0.5;
  let fallbackScale = 1;

  for (let dimPass = 0; dimPass < 7; dimPass++) {
    if (dimPass > 0) {
      scale *= 0.8; // 20% dimension step-down only when quality 0.25 still exceeds targetKB
      workingCanvas = drawScaledCanvas(
        sourceCanvas,
        sourceCanvas.width,
        sourceCanvas.height,
        sourceCanvas.width * scale,
        sourceCanvas.height * scale,
        fillBg
      );
      onProgress?.(Math.min(88, 60 + dimPass * 4), 'Resizing & re-optimizing…');
      await yieldFrame(12);
    }

    const maxQuality = 0.96;
    const minQuality = dimPass >= 6 ? 0.14 : 0.25;

    const maxBlob = await canvasToBlob(workingCanvas, mimeType, maxQuality);
    if (maxBlob.size <= targetBytes && maxBlob.size >= minBytes) {
      return {
        blob: maxBlob,
        width: workingCanvas.width,
        height: workingCanvas.height,
        qualityUsed: maxQuality,
        scaleUsed: scale,
      };
    }

    const minBlob = await canvasToBlob(workingCanvas, mimeType, minQuality);
    fallbackBlob = minBlob;
    fallbackW = workingCanvas.width;
    fallbackH = workingCanvas.height;
    fallbackQ = minQuality;
    fallbackScale = scale;

    if (minBlob.size > targetBytes) {
      // Even at 0.25 quality it exceeds targetKB; step down 20% and retry
      continue;
    }

    // Precision 8-step binary search between minQuality and maxQuality
    let low = minQuality;
    let high = maxQuality;
    let bestUnder: { blob: Blob; q: number } = { blob: minBlob, q: minQuality };

    for (let step = 0; step < 8; step++) {
      const mid = (low + high) / 2;
      const probe = await canvasToBlob(workingCanvas, mimeType, mid);
      if (probe.size <= targetBytes) {
        bestUnder = { blob: probe, q: mid };
        low = mid;
      } else {
        high = mid;
      }
    }

    return {
      blob: bestUnder.blob,
      width: workingCanvas.width,
      height: workingCanvas.height,
      qualityUsed: bestUnder.q,
      scaleUsed: scale,
    };
  }

  return {
    blob: fallbackBlob ?? (await canvasToBlob(workingCanvas, mimeType, 0.5)),
    width: fallbackW,
    height: fallbackH,
    qualityUsed: fallbackQ,
    scaleUsed: fallbackScale,
  };
}

export function getExtensionForMime(mime: string): string {
  if (mime === 'image/png') return 'png';
  if (mime === 'image/webp') return 'webp';
  return 'jpg';
}

export function stripExtension(filename: string): string {
  const idx = filename.lastIndexOf('.');
  return idx > 0 ? filename.slice(0, idx) : filename;
}
