import { HOME_SEO, ToolCategory, ToolMeta } from '../types/tools';
import { canvasToBlob, downloadBlob } from './fileUtils';

const CATEGORY_HEX: Record<ToolCategory, string> = {
  image: '#10B981',
  exam: '#F59E0B',
  pdf: '#F43F5E',
  social: '#8B5CF6',
};

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

/**
 * Generates a sleek 1080x1920 (9:16) Instagram Story / WhatsApp Status promo card PNG
 * for the selected tool (or PixelVault Home) 100% locally on Canvas and immediately
 * downloads & revokes its temporary Blob URL.
 */
export async function generateAndDownloadShareCard(
  tool: ToolMeta | null,
  shareUrl: string
): Promise<void> {
  const W = 1080;
  const H = 1920;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  const accent = tool ? CATEGORY_HEX[tool.category] : '#10B981';

  // Background gradient
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#0B0F19');
  bg.addColorStop(0.55, '#111827');
  bg.addColorStop(1, '#090D16');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Soft radial accent glow top-right & bottom-left
  const glowTop = ctx.createRadialGradient(W * 0.85, H * 0.16, 40, W * 0.85, H * 0.16, 560);
  glowTop.addColorStop(0, `${accent}36`);
  glowTop.addColorStop(1, 'rgba(11, 15, 25, 0)');
  ctx.fillStyle = glowTop;
  ctx.fillRect(0, 0, W, H);

  const glowBottom = ctx.createRadialGradient(W * 0.18, H * 0.86, 40, W * 0.18, H * 0.86, 520);
  glowBottom.addColorStop(0, `${accent}22`);
  glowBottom.addColorStop(1, 'rgba(11, 15, 25, 0)');
  ctx.fillStyle = glowBottom;
  ctx.fillRect(0, 0, W, H);

  // Outer subtle border frame
  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = 3;
  drawRoundedRect(ctx, 44, 44, W - 88, H - 88, 44);
  ctx.stroke();

  // Top Header: PixelVault Logo + Wordmark
  const lx = 96;
  const ly = 112;
  ctx.fillStyle = '#131A2A';
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 3;
  drawRoundedRect(ctx, lx, ly, 84, 84, 20);
  ctx.fill();
  ctx.stroke();

  const tileColors = [
    { x: lx + 16, y: ly + 16, c: '#10B981' },
    { x: lx + 46, y: ly + 16, c: '#F59E0B' },
    { x: lx + 16, y: ly + 46, c: '#F43F5E' },
    { x: lx + 46, y: ly + 46, c: '#8B5CF6' },
  ];
  for (const t of tileColors) {
    ctx.fillStyle = t.c;
    drawRoundedRect(ctx, t.x, t.y, 22, 22, 5);
    ctx.fill();
  }

  ctx.fillStyle = '#F8FAFC';
  ctx.font = '700 44px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('PixelVault', lx + 108, ly + 42);

  // Top Privacy Badge
  ctx.fillStyle = 'rgba(16, 185, 129, 0.14)';
  ctx.strokeStyle = 'rgba(16, 185, 129, 0.45)';
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, 96, 240, 410, 56, 28);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#6EE7B7';
  ctx.font = '700 22px "JetBrains Mono", monospace';
  ctx.fillText('100% OFFLINE & PRIVATE', 128, 269);

  // Main Tool Kicker & Headline
  const kicker = tool ? tool.metaLabel.toUpperCase() : '12 FREE OFFLINE UTILITIES';
  ctx.fillStyle = accent;
  ctx.font = '700 28px "JetBrains Mono", monospace';
  ctx.fillText(kicker, 96, 390);

  const mainTitle = tool ? tool.title : 'Private Image & PDF Suite';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 74px "Plus Jakarta Sans", system-ui, sans-serif';
  const titleLines = wrapText(ctx, mainTitle, W - 192);
  let cursorY = 480;
  for (const line of titleLines) {
    ctx.fillText(line, 96, cursorY);
    cursorY += 92;
  }

  // Subtitle
  const sub = tool ? tool.description : HOME_SEO.description;
  ctx.fillStyle = '#94A3B8';
  ctx.font = '400 34px "DM Sans", system-ui, sans-serif';
  const subLines = wrapText(ctx, sub, W - 192);
  cursorY += 20;
  for (const line of subLines) {
    ctx.fillText(line, 96, cursorY);
    cursorY += 48;
  }

  // Feature Highlights Card
  const cardTop = Math.max(cursorY + 60, 860);
  const steps = tool
    ? tool.howToSteps
    : [
        'Compress JPG, PNG & WebP to exact 20KB–50KB limits in < 1.5s.',
        'Format Indian exam photos & signatures (SSC, UPSC, IBPS, NEET).',
        'Scan documents, merge ID cards, edit PDFs & generate custom QR codes.',
      ];

  ctx.fillStyle = '#131A2A';
  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = 2.5;
  drawRoundedRect(ctx, 96, cardTop, W - 192, 540, 32);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = accent;
  ctx.font = '700 24px "JetBrains Mono", monospace';
  ctx.fillText(tool ? 'HOW IT WORKS IN YOUR BROWSER' : 'INCLUDED TOOLS', 140, cardTop + 64);

  let stepY = cardTop + 136;
  steps.slice(0, 3).forEach((stepText, idx) => {
    ctx.fillStyle = accent;
    ctx.font = '700 30px "JetBrains Mono", monospace';
    ctx.fillText(`0${idx + 1}`, 140, stepY);

    ctx.fillStyle = '#E2E8F0';
    ctx.font = '500 29px "DM Sans", system-ui, sans-serif';
    const sLines = wrapText(ctx, stepText, W - 340);
    for (const sl of sLines.slice(0, 2)) {
      ctx.fillText(sl, 212, stepY);
      stepY += 42;
    }
    stepY += 36;
  });

  // Bottom Link & CTA Banner
  const cleanHostUrl = shareUrl.replace(/^https?:\/\//, '');
  const ctaY = 1560;
  ctx.fillStyle = '#131A2A';
  ctx.strokeStyle = accent;
  ctx.lineWidth = 3;
  drawRoundedRect(ctx, 96, ctaY, W - 192, 200, 32);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 26px "DM Sans", system-ui, sans-serif';
  ctx.fillText('TRY IT FREE — ZERO SERVER UPLOADS', 144, ctaY + 66);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 32px "JetBrains Mono", monospace';
  const urlDisplay =
    cleanHostUrl.length > 42 ? `${cleanHostUrl.slice(0, 41)}…` : cleanHostUrl;
  ctx.fillText(urlDisplay, 144, ctaY + 132);

  try {
    const blob = await canvasToBlob(canvas, 'image/png');
    const slug = tool ? tool.id : 'home';
    downloadBlob(blob, `pixelvault-${slug}-story-card.png`, { skipRecent: true });
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

/**
 * Downloads the exact 1200x630 editorial typography promo card PNG shown in the Share modal,
 * falling back to local Canvas story card generation if offline and uncached.
 */
export async function downloadPromoCardImage(
  tool: ToolMeta | null,
  shareUrl: string
): Promise<void> {
  const slug = tool ? tool.id : 'home';
  const ogPath = tool ? tool.ogImage : HOME_SEO.ogImage;

  try {
    const res = await fetch(ogPath, { cache: 'force-cache' });
    if (res.ok) {
      const blob = await res.blob();
      if (blob.size > 1000) {
        downloadBlob(blob, `pixelvault-${slug}-promo-card.png`, { skipRecent: true });
        return;
      }
    }
  } catch {
    // Fallback to offline canvas generator below
  }

  await generateAndDownloadShareCard(tool, shareUrl);
}
