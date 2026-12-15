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
 * Triggers a browser file download and immediately revokes the object URL
 * after a short tick so budget mobile devices don't accumulate blob memory.
 */
export function downloadBlob(blob: Blob, filename: string): void {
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
  }, 1000);
}

export function loadImageFromBlob(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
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
  source: HTMLImageElement | HTMLCanvasElement,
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
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export interface TargetCompressResult {
  blob: Blob;
  width: number;
  height: number;
  qualityUsed: number;
  scaleUsed: number;
}

/**
 * Compresses an image canvas to hit <= targetBytes (and optionally >= minBytes
 * for Indian exam portals that enforce both min & max KB bounds).
 */
export async function compressCanvasToTargetKB(
  sourceCanvas: HTMLCanvasElement,
  mimeType: 'image/jpeg' | 'image/webp' | 'image/png',
  targetKB: number,
  minKB = 0
): Promise<TargetCompressResult> {
  const targetBytes = Math.max(1024, Math.round(targetKB * 1024));
  const minBytes = Math.max(0, Math.round(minKB * 1024));
  const fillBg = mimeType === 'image/jpeg' ? '#FFFFFF' : undefined;

  // PNG ignores quality parameter, so we step resolution down until under targetBytes
  if (mimeType === 'image/png') {
    let scale = 1;
    let bestBlob = await canvasToBlob(sourceCanvas, 'image/png');
    let bestWidth = sourceCanvas.width;
    let bestHeight = sourceCanvas.height;

    while (bestBlob.size > targetBytes && scale > 0.15) {
      scale *= 0.82;
      const scaled = drawScaledCanvas(
        sourceCanvas,
        sourceCanvas.width * scale,
        sourceCanvas.height * scale,
        fillBg
      );
      bestBlob = await canvasToBlob(scaled, 'image/png');
      bestWidth = scaled.width;
      bestHeight = scaled.height;
    }
    return {
      blob: bestBlob,
      width: bestWidth,
      height: bestHeight,
      qualityUsed: 1,
      scaleUsed: scale,
    };
  }

  // Binary search quality across progressive scales if needed
  const scales = [1, 0.85, 0.7, 0.55, 0.42, 0.3];
  let fallbackBlob: Blob | null = null;
  let fallbackW = sourceCanvas.width;
  let fallbackH = sourceCanvas.height;
  let fallbackQ = 0.5;
  let fallbackScale = 1;

  for (const scale of scales) {
    const workingCanvas =
      scale === 1
        ? sourceCanvas
        : drawScaledCanvas(
            sourceCanvas,
            sourceCanvas.width * scale,
            sourceCanvas.height * scale,
            fillBg
          );

    // Check max quality (0.96) first
    const maxBlob = await canvasToBlob(workingCanvas, mimeType, 0.96);
    if (maxBlob.size <= targetBytes && maxBlob.size >= minBytes) {
      return {
        blob: maxBlob,
        width: workingCanvas.width,
        height: workingCanvas.height,
        qualityUsed: 0.96,
        scaleUsed: scale,
      };
    }

    // Check min quality (0.12)
    const minBlob = await canvasToBlob(workingCanvas, mimeType, 0.12);
    fallbackBlob = minBlob;
    fallbackW = workingCanvas.width;
    fallbackH = workingCanvas.height;
    fallbackQ = 0.12;
    fallbackScale = scale;

    if (minBlob.size > targetBytes) {
      // Even at 0.12 quality it's too big; continue to smaller scale
      continue;
    }

    // Binary search between 0.12 and 0.96
    let low = 0.12;
    let high = 0.96;
    let bestUnder: { blob: Blob; q: number } | null = { blob: minBlob, q: 0.12 };

    for (let i = 0; i < 8; i++) {
      const mid = (low + high) / 2;
      const probe = await canvasToBlob(workingCanvas, mimeType, mid);
      if (probe.size <= targetBytes) {
        bestUnder = { blob: probe, q: mid };
        low = mid;
      } else {
        high = mid;
      }
    }

    if (bestUnder) {
      return {
        blob: bestUnder.blob,
        width: workingCanvas.width,
        height: workingCanvas.height,
        qualityUsed: bestUnder.q,
        scaleUsed: scale,
      };
    }
  }

  return {
    blob: fallbackBlob ?? (await canvasToBlob(sourceCanvas, mimeType, 0.5)),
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
