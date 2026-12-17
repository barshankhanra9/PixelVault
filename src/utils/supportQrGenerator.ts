import QRCode from 'qrcode';

export const SUPPORT_UPI_ID = 'barshankhanra7@oksbi';
export const SUPPORT_PAYEE_NAME = 'Barshan Khanra';
export const SUPPORT_UPI_URL =
  'upi://pay?pa=barshankhanra7@oksbi&pn=Barshan%20Khanra&cu=INR';
export const SUPPORT_UPI_APP_URL =
  'upi://pay?pa=barshankhanra7@oksbi&pn=Barshan%20Khanra&am=50.00&cu=INR';

export interface QrVectorData {
  size: number;
  path: string;
}

export function createSupportQrVector(quietZone = 2): QrVectorData {
  const qr = QRCode.create(SUPPORT_UPI_URL, { errorCorrectionLevel: 'M' });
  const moduleCount = qr.modules.size;
  const totalSize = moduleCount + quietZone * 2;
  const segments: string[] = [];

  for (let row = 0; row < moduleCount; row++) {
    for (let col = 0; col < moduleCount; col++) {
      if (qr.modules.get(row, col)) {
        const x = col + quietZone;
        const y = row + quietZone;
        segments.push(`M${x},${y}h1v1h-1z`);
      }
    }
  }

  return {
    size: totalSize,
    path: segments.join(''),
  };
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export async function downloadSupportQrPng(): Promise<void> {
  const qr = QRCode.create(SUPPORT_UPI_URL, { errorCorrectionLevel: 'M' });
  const moduleCount = qr.modules.size;
  const quietZone = 3;
  const totalModules = moduleCount + quietZone * 2;

  const width = 960;
  const height = 1180;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize canvas context');
  }

  // Soft neutral canvas backdrop
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, width, height);

  // Crisp white card container
  const cardX = 56;
  const cardY = 56;
  const cardW = width - 112;
  const cardH = height - 112;

  ctx.save();
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 36);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#E2E8F0';
  ctx.stroke();
  ctx.clip();

  // Warm amber-to-rose top accent bar
  const grad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY);
  grad.addColorStop(0, '#F59E0B');
  grad.addColorStop(0.5, '#FB7185');
  grad.addColorStop(1, '#F59E0B');
  ctx.fillStyle = grad;
  ctx.fillRect(cardX, cardY, cardW, 12);
  ctx.restore();

  // Header text
  ctx.textAlign = 'center';
  ctx.fillStyle = '#0F172A';
  ctx.font = '700 42px system-ui, -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('Support PixelVault', width / 2, 148);

  ctx.fillStyle = '#64748B';
  ctx.font = '500 23px system-ui, -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('Keep 18 Privacy-First Tools 100% Free & Ad-Light', width / 2, 192);

  // Outer QR frame
  const frameSize = 620;
  const frameX = Math.round((width - frameSize) / 2);
  const frameY = 236;

  drawRoundedRect(ctx, frameX, frameY, frameSize, frameSize, 28);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#FCD34D';
  ctx.stroke();

  // Direct integer-pixel QR module rendering (guaranteed crisp, zero overlay)
  const targetQrArea = 564;
  const cellSize = Math.floor(targetQrArea / totalModules);
  const actualQrSize = cellSize * totalModules;
  const qrOriginX = Math.round((width - actualQrSize) / 2);
  const qrOriginY = Math.round(frameY + (frameSize - actualQrSize) / 2);

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(qrOriginX, qrOriginY, actualQrSize, actualQrSize);

  ctx.fillStyle = '#090D16';
  for (let row = 0; row < moduleCount; row++) {
    for (let col = 0; col < moduleCount; col++) {
      if (qr.modules.get(row, col)) {
        ctx.fillRect(
          qrOriginX + (col + quietZone) * cellSize,
          qrOriginY + (row + quietZone) * cellSize,
          cellSize,
          cellSize
        );
      }
    }
  }

  // Payee name
  ctx.fillStyle = '#0F172A';
  ctx.font = '700 30px system-ui, -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(SUPPORT_PAYEE_NAME, width / 2, 926);

  // UPI ID badge
  const pillW = 460;
  const pillH = 58;
  const pillX = (width - pillW) / 2;
  const pillY = 952;
  drawRoundedRect(ctx, pillX, pillY, pillW, pillH, pillH / 2);
  ctx.fillStyle = '#FFFBEB';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#FCD34D';
  ctx.stroke();

  ctx.fillStyle = '#92400E';
  ctx.font = '600 26px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(SUPPORT_UPI_ID, width / 2, pillY + 38);

  // Bottom scan instruction
  ctx.fillStyle = '#475569';
  ctx.font = '500 22px system-ui, -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('Scan with your payment app', width / 2, 1066);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (result) => {
        if (result) resolve(result);
        else reject(new Error('Failed to export QR PNG'));
      },
      'image/png',
      1
    );
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'pixelvault-upi-support-qr.png';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
