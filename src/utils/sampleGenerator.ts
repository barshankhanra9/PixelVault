import { canvasToBlob } from './fileUtils';

/**
 * Creates a crisp, textured high-resolution architectural/landscape sample photo
 * (~600-900 KB PNG) so users can test compression & cropping immediately.
 */
export async function createSamplePhotoFile(
  filename = 'pixelvault_sample_photo.png'
): Promise<File> {
  const width = 1440;
  const height = 1080;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Rich sunset-dusk sky gradient
  const sky = ctx.createLinearGradient(0, 0, 0, height * 0.72);
  sky.addColorStop(0, '#0F172A');
  sky.addColorStop(0.45, '#1E3A5F');
  sky.addColorStop(0.8, '#D97706');
  sky.addColorStop(1, '#F59E0B');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);

  // Glowing sun disc
  const sunGrad = ctx.createRadialGradient(width * 0.68, height * 0.42, 12, width * 0.68, height * 0.42, 220);
  sunGrad.addColorStop(0, 'rgba(254, 243, 199, 0.98)');
  sunGrad.addColorStop(0.3, 'rgba(251, 191, 36, 0.55)');
  sunGrad.addColorStop(1, 'rgba(251, 191, 36, 0)');
  ctx.fillStyle = sunGrad;
  ctx.beginPath();
  ctx.arc(width * 0.68, height * 0.42, 220, 0, Math.PI * 2);
  ctx.fill();

  // Layered mountain ridges for realistic detail & file entropy
  const drawRidge = (baseY: number, amp: number, freq: number, color: string, seed: number) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, height);
    for (let x = 0; x <= width; x += 12) {
      const n =
        Math.sin(x * freq + seed) * amp +
        Math.cos(x * freq * 2.3 + seed * 1.7) * (amp * 0.45) +
        Math.sin(x * freq * 5.1) * (amp * 0.15);
      ctx.lineTo(x, baseY + n);
    }
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fill();
  };

  drawRidge(height * 0.56, 48, 0.004, '#1E293B', 1.2);
  drawRidge(height * 0.66, 38, 0.0055, '#0F172A', 3.4);
  drawRidge(height * 0.78, 22, 0.008, '#090D16', 5.1);

  // Fine architectural foreground pavilion silhouette + warm window highlights
  ctx.fillStyle = '#060911';
  ctx.fillRect(140, height * 0.58, 280, height * 0.42);
  ctx.fillRect(460, height * 0.64, 190, height * 0.36);

  ctx.fillStyle = 'rgba(251, 191, 36, 0.85)';
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 4; col++) {
      if ((row + col) % 2 === 0 || row === 1) {
        ctx.fillRect(172 + col * 58, height * 0.62 + row * 56, 34, 28);
      }
    }
  }

  // Subtle film grain texture so PNG/JPEG compression has realistic detail
  const imgData = ctx.getImageData(0, 0, width, height);
  const d = imgData.data;
  for (let i = 0; i < d.length; i += 4) {
    const grain = ((i * 2654435761) & 15) - 7;
    d[i] = Math.max(0, Math.min(255, d[i] + grain));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + grain));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + grain));
  }
  ctx.putImageData(imgData, 0, 0);

  const blob = await canvasToBlob(canvas, 'image/png');
  return new File([blob], filename, { type: 'image/png' });
}

/**
 * Generates a realistic studio passport portrait sample on light background.
 */
export async function createSamplePortraitFile(): Promise<File> {
  const width = 700;
  const height = 900;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Soft studio off-white background
  const bg = ctx.createRadialGradient(width / 2, height * 0.38, 60, width / 2, height * 0.45, 520);
  bg.addColorStop(0, '#F8FAFC');
  bg.addColorStop(1, '#E2E8F0');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Shoulders & formal navy blazer + collared shirt
  ctx.fillStyle = '#1E293B';
  ctx.beginPath();
  ctx.moveTo(80, height);
  ctx.quadraticCurveTo(100, 620, 265, 595);
  ctx.lineTo(435, 595);
  ctx.quadraticCurveTo(600, 620, 620, height);
  ctx.closePath();
  ctx.fill();

  // Crisp white collar V
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.moveTo(285, 595);
  ctx.lineTo(350, 725);
  ctx.lineTo(415, 595);
  ctx.closePath();
  ctx.fill();

  // Neck
  ctx.fillStyle = '#D69E76';
  ctx.fillRect(305, 505, 90, 115);
  ctx.fillStyle = 'rgba(120, 60, 25, 0.18)';
  ctx.beginPath();
  ctx.ellipse(350, 525, 48, 22, 0, 0, Math.PI * 2);
  ctx.fill();

  // Head
  const faceGrad = ctx.createRadialGradient(340, 355, 25, 350, 375, 165);
  faceGrad.addColorStop(0, '#E8B690');
  faceGrad.addColorStop(1, '#CE9167');
  ctx.fillStyle = faceGrad;
  ctx.beginPath();
  ctx.ellipse(350, 370, 122, 155, 0, 0, Math.PI * 2);
  ctx.fill();

  // Ears
  ctx.fillStyle = '#D49870';
  ctx.beginPath();
  ctx.ellipse(226, 380, 16, 32, -0.1, 0, Math.PI * 2);
  ctx.ellipse(474, 380, 16, 32, 0.1, 0, Math.PI * 2);
  ctx.fill();

  // Hair
  ctx.fillStyle = '#18181B';
  ctx.beginPath();
  ctx.ellipse(350, 260, 128, 86, 0, Math.PI, Math.PI * 2);
  ctx.quadraticCurveTo(485, 290, 470, 355);
  ctx.quadraticCurveTo(455, 280, 350, 275);
  ctx.quadraticCurveTo(245, 280, 230, 355);
  ctx.quadraticCurveTo(215, 290, 222, 260);
  ctx.fill();

  // Eyes & eyebrows
  ctx.fillStyle = '#1E293B';
  ctx.beginPath();
  ctx.ellipse(302, 362, 14, 9, 0, 0, Math.PI * 2);
  ctx.ellipse(398, 362, 14, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(306, 359, 3.5, 0, Math.PI * 2);
  ctx.arc(402, 359, 3.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#18181B';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(276, 334);
  ctx.quadraticCurveTo(302, 324, 328, 334);
  ctx.moveTo(372, 334);
  ctx.quadraticCurveTo(398, 324, 424, 334);
  ctx.stroke();

  // Nose & gentle expression
  ctx.strokeStyle = 'rgba(130, 72, 40, 0.45)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(350, 368);
  ctx.lineTo(343, 416);
  ctx.quadraticCurveTo(352, 424, 364, 417);
  ctx.stroke();

  ctx.strokeStyle = '#9F5849';
  ctx.lineWidth = 5.5;
  ctx.beginPath();
  ctx.moveTo(318, 456);
  ctx.quadraticCurveTo(350, 472, 382, 456);
  ctx.stroke();

  const blob = await canvasToBlob(canvas, 'image/jpeg', 0.92);
  return new File([blob], 'sample_passport_photo.jpg', { type: 'image/jpeg' });
}

/**
 * Generates a realistic phone-captured signature photo on shadowed warm grey paper
 * so the Clean White Paper Fixer slider clearly turns it into crisp ink on pure white.
 */
export async function createSampleSignatureFile(): Promise<File> {
  const width = 900;
  const height = 380;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Uneven grey/warm phone shadow across paper
  const paperGrad = ctx.createLinearGradient(0, 0, width, height);
  paperGrad.addColorStop(0, '#B8BDC4');
  paperGrad.addColorStop(0.45, '#CED2D8');
  paperGrad.addColorStop(1, '#9FA5AE');
  ctx.fillStyle = paperGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle diagonal phone shadow band
  const shadow = ctx.createRadialGradient(width * 0.25, height * 0.3, 40, width * 0.35, height * 0.4, 420);
  shadow.addColorStop(0, 'rgba(90, 95, 105, 0.28)');
  shadow.addColorStop(1, 'rgba(90, 95, 105, 0)');
  ctx.fillStyle = shadow;
  ctx.fillRect(0, 0, width, height);

  // Crisp realistic cursive ink signature strokes
  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(150, 240);
  ctx.bezierCurveTo(175, 105, 250, 90, 225, 225);
  ctx.bezierCurveTo(210, 290, 275, 175, 315, 185);
  ctx.bezierCurveTo(355, 195, 320, 245, 370, 215);
  ctx.bezierCurveTo(420, 185, 455, 120, 440, 220);
  ctx.bezierCurveTo(430, 270, 495, 180, 535, 195);
  ctx.bezierCurveTo(585, 212, 560, 240, 625, 200);
  ctx.bezierCurveTo(675, 170, 695, 195, 755, 180);
  ctx.stroke();

  // Underline flourish
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(190, 278);
  ctx.quadraticCurveTo(460, 252, 725, 266);
  ctx.stroke();

  const blob = await canvasToBlob(canvas, 'image/jpeg', 0.9);
  return new File([blob], 'sample_signature_phone.jpg', { type: 'image/jpeg' });
}

/**
 * Creates two sample document/certificate images for Images-to-PDF.
 */
export async function createSampleCertificateFiles(): Promise<File[]> {
  const docs = [
    { title: 'ACADEMIC TRANSCRIPT — PAGE 1', subtitle: 'National Institute Sample Record', accent: '#10B981', code: 'DOC-2026-A1' },
    { title: 'IDENTITY & ADDRESS PROOF — PAGE 2', subtitle: 'Verified Local Sample Attachment', accent: '#F59E0B', code: 'DOC-2026-B2' },
  ];

  const files: File[] = [];
  for (let i = 0; i < docs.length; i++) {
    const doc = docs[i];
    const canvas = document.createElement('canvas');
    canvas.width = 1000;
    canvas.height = 1350;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle border frame
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 6;
    ctx.strokeRect(48, 48, canvas.width - 96, canvas.height - 96);

    // Header band
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(88, 96, canvas.width - 176, 130);
    ctx.fillStyle = doc.accent;
    ctx.fillRect(88, 96, 14, 130);

    ctx.fillStyle = '#F8FAFC';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText(doc.title, 128, 158);
    ctx.fillStyle = '#94A3B8';
    ctx.font = '22px sans-serif';
    ctx.fillText(doc.subtitle, 128, 198);

    // Mock form rows
    ctx.fillStyle = '#1E293B';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(`Document Reference: ${doc.code}`, 96, 310);

    for (let r = 0; r < 8; r++) {
      const y = 375 + r * 105;
      ctx.fillStyle = r % 2 === 0 ? '#F8FAFC' : '#F1F5F9';
      ctx.fillRect(96, y, canvas.width - 192, 74);
      ctx.fillStyle = '#475569';
      ctx.font = '22px sans-serif';
      ctx.fillText(`Record Field 0${r + 1}`, 124, y + 45);
      ctx.fillStyle = '#0F172A';
      ctx.font = 'bold 22px monospace';
      ctx.fillText(`VERIFIED-${1040 + r * 17}`, 660, y + 45);
    }

    const blob = await canvasToBlob(canvas, 'image/jpeg', 0.9);
    files.push(new File([blob], `sample_document_page_${i + 1}.jpg`, { type: 'image/jpeg' }));
  }

  return files;
}

/**
 * Generates sample multi-page PDF files locally using pdf-lib.
 */
export async function createSamplePdfFiles(): Promise<File[]> {
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');

  const buildPdf = async (name: string, label: string, pagesCount: number, accentRgb: [number, number, number]) => {
    const pdfDoc = await PDFDocument.create();
    const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
    const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

    for (let p = 1; p <= pagesCount; p++) {
      const page = pdfDoc.addPage([595, 842]);
      page.drawRectangle({
        x: 40,
        y: 740,
        width: 515,
        height: 62,
        color: rgb(0.06, 0.09, 0.16),
      });
      page.drawRectangle({
        x: 40,
        y: 740,
        width: 8,
        height: 62,
        color: rgb(accentRgb[0], accentRgb[1], accentRgb[2]),
      });
      page.drawText(`${label} — Page ${p} of ${pagesCount}`, {
        x: 64,
        y: 765,
        size: 18,
        font: fontBold,
        color: rgb(0.97, 0.98, 0.99),
      });
      page.drawText('Generated 100% locally in your browser by PixelVault for offline testing.', {
        x: 40,
        y: 690,
        size: 12,
        font: fontRegular,
        color: rgb(0.25, 0.3, 0.4),
      });
      for (let line = 0; line < 6; line++) {
        page.drawRectangle({
          x: 40,
          y: 620 - line * 54,
          width: 515,
          height: 36,
          color: rgb(0.95, 0.96, 0.98),
        });
        page.drawText(`Sample Section ${p}.${line + 1} — Local Document Verification Line`, {
          x: 56,
          y: 634 - line * 54,
          size: 11,
          font: fontRegular,
          color: rgb(0.2, 0.25, 0.35),
        });
      }
    }

    const bytes = await pdfDoc.save();
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    return new File([copy], name, { type: 'application/pdf' });
  };

  return [
    await buildPdf('application_form_part1.pdf', 'Application Form', 3, [0.96, 0.25, 0.37]),
    await buildPdf('certificates_bundle_part2.pdf', 'Certificates Bundle', 2, [0.06, 0.72, 0.51]),
  ];
}

/**
 * Generates a realistic 3-page illustrated PDF (~350-550 KB) with embedded
 * high-resolution raster graphics so PDF Compressor and PDF to Images show
 * crisp visual output and real measurable byte reduction.
 */
export async function createRichSamplePdfFile(
  filename = 'pixelvault_sample_brochure.pdf'
): Promise<File> {
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
  const pdfDoc = await PDFDocument.create();
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

  const themes = [
    { title: 'PORTFOLIO REPORT — PAGE 1', sub: 'High-Resolution Visual Overview', c1: '#0F172A', c2: '#F59E0B' },
    { title: 'FIELD SURVEY — PAGE 2', sub: 'Scanned Attachment Preview', c1: '#1E293B', c2: '#10B981' },
    { title: 'SUMMARY SHEET — PAGE 3', sub: 'Offline Browser Export', c1: '#172554', c2: '#F43F5E' },
  ];

  for (let i = 0; i < themes.length; i++) {
    const t = themes[i];
    const canvas = document.createElement('canvas');
    canvas.width = 1100;
    canvas.height = 680;
    const ctx = canvas.getContext('2d')!;

    const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    grad.addColorStop(0, t.c1);
    grad.addColorStop(1, t.c2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Architectural geometric illustration + subtle grain for realistic raster size
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath();
    ctx.arc(820, 260, 190, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(15,23,42,0.45)';
    ctx.fillRect(60, 380, 980, 220);

    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = imgData.data;
    for (let p = 0; p < d.length; p += 4) {
      const grain = ((p * 1103515245) & 15) - 7;
      d[p] = Math.max(0, Math.min(255, d[p] + grain));
      d[p + 1] = Math.max(0, Math.min(255, d[p + 1] + grain));
      d[p + 2] = Math.max(0, Math.min(255, d[p + 2] + grain));
    }
    ctx.putImageData(imgData, 0, 0);

    const jpgBlob = await canvasToBlob(canvas, 'image/jpeg', 0.96);
    canvas.width = 0;
    canvas.height = 0;

    const jpgBytes = new Uint8Array(await jpgBlob.arrayBuffer());
    const embedded = await pdfDoc.embedJpg(jpgBytes);

    const page = pdfDoc.addPage([595, 842]);
    page.drawText(t.title, {
      x: 42,
      y: 790,
      size: 18,
      font: fontBold,
      color: rgb(0.08, 0.11, 0.18),
    });
    page.drawText(`${t.sub} · Generated locally by PixelVault`, {
      x: 42,
      y: 766,
      size: 11,
      font: fontRegular,
      color: rgb(0.35, 0.4, 0.5),
    });

    page.drawImage(embedded, {
      x: 42,
      y: 410,
      width: 511,
      height: 316,
    });

    for (let row = 0; row < 5; row++) {
      const y = 340 - row * 56;
      page.drawRectangle({
        x: 42,
        y,
        width: 511,
        height: 38,
        color: rgb(0.95, 0.96, 0.98),
      });
      page.drawText(`Document Record ${i + 1}.${row + 1} — Verified Offline Sample Content`, {
        x: 56,
        y: y + 14,
        size: 11,
        font: fontRegular,
        color: rgb(0.2, 0.25, 0.35),
      });
    }
  }

  const bytes = await pdfDoc.save();
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new File([copy], filename, { type: 'application/pdf' });
}

/**
 * Generates a realistic sample JPEG photo containing a synthetic APP1 Exif + GPS
 * segment so the Watermark & EXIF Privacy Cleaner immediately demonstrates detection
 * and 100% metadata removal.
 */
export async function createSamplePhotoWithExifFile(
  filename = 'sample_camera_with_exif.jpg'
): Promise<File> {
  const basePng = await createSamplePhotoFile('temp.png');
  const bitmap = await createImageBitmap(basePng);
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();

  const jpgBlob = await canvasToBlob(canvas, 'image/jpeg', 0.9);
  canvas.width = 0;
  canvas.height = 0;

  const raw = new Uint8Array(await jpgBlob.arrayBuffer());
  // Build minimal APP1 Exif segment with ASCII payload + 0x8825 GPS tag marker
  const payloadStr = 'Exif\0\0MM\0*\0\0\0\x08\x88\x25PixelPhone Camera PV-200 GPS Latitude/Longitude Sample';
  const payloadBytes = new Uint8Array(payloadStr.length);
  for (let i = 0; i < payloadStr.length; i++) {
    payloadBytes[i] = payloadStr.charCodeAt(i) & 0xff;
  }
  const segLen = payloadBytes.length + 2;
  const app1 = new Uint8Array(2 + 2 + payloadBytes.length);
  app1[0] = 0xff;
  app1[1] = 0xe1;
  app1[2] = (segLen >> 8) & 0xff;
  app1[3] = segLen & 0xff;
  app1.set(payloadBytes, 4);

  // Splice APP1 right after JPEG SOI (0xFF, 0xD8)
  const out = new Uint8Array(raw.length + app1.length);
  out.set(raw.subarray(0, 2), 0);
  out.set(app1, 2);
  out.set(raw.subarray(2), 2 + app1.length);

  return new File([out], filename, { type: 'image/jpeg' });
}

