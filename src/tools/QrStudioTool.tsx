import React, { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import jsQR from 'jsqr';
import { motion } from 'motion/react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  ImagePlus,
  Play,
  QrCode,
  ScanSearch,
  Trash2,
  Upload,
} from 'lucide-react';
import { CompletionBadge } from '../components/CompletionBadge';
import { ProcessingProgressBar } from '../components/ProcessingProgressBar';
import { ToolShell } from '../components/ToolShell';
import {
  canvasToBlob,
  decodeImageFast,
  downloadBlob,
  yieldFrame,
} from '../utils/fileUtils';

type StudioTab = 'generate' | 'scan';
type PayloadKind = 'url' | 'upi' | 'wifi' | 'whatsapp';
type WifiSecurity = 'WPA' | 'WEP' | 'nopass';

interface QrStudioToolProps {
  onBack: () => void;
}

const COLOR_PRESETS = [
  { label: 'Classic', fg: '#0B0F19', bg: '#FFFFFF' },
  { label: 'Emerald', fg: '#065F46', bg: '#ECFDF5' },
  { label: 'Indigo', fg: '#312E81', bg: '#EEF2FF' },
  { label: 'Crimson', fg: '#881337', bg: '#FFF1F2' },
];

function escapeWifiField(val: string): string {
  return val.replace(/([\\;,:"])/g, '\\$1');
}

function escapeXmlAttr(val: string): string {
  return val.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode logo image.'));
    img.src = src;
  });
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read logo file.'));
    reader.readAsDataURL(file);
  });
}

function detectPayloadType(text: string): string {
  const trimmed = text.trim();
  if (/^https?:\/\//i.test(trimmed)) return 'Website Link (URL)';
  if (/^upi:\/\/pay/i.test(trimmed)) return 'UPI Payment Link';
  if (/^WIFI:/i.test(trimmed)) return 'Wi-Fi Credentials';
  if (/^mailto:/i.test(trimmed)) return 'Email Address';
  if (/^tel:/i.test(trimmed)) return 'Phone Number';
  return 'Plain Text';
}

const QrStudioTool: React.FC<QrStudioToolProps> = ({ onBack }) => {
  const [studioTab, setStudioTab] = useState<StudioTab>('generate');

  // Create QR state
  const [payloadKind, setPayloadKind] = useState<PayloadKind>('url');
  const [urlText, setUrlText] = useState('https://pixelvault.barshankhanra9.workers.dev');

  const [upiId, setUpiId] = useState('merchant@upi');
  const [upiName, setUpiName] = useState('PixelVault Store');
  const [upiAmount, setUpiAmount] = useState('');
  const [upiNote, setUpiNote] = useState('');

  const [wifiSsid, setWifiSsid] = useState('MyHomeWiFi');
  const [wifiPass, setWifiPass] = useState('SecurePass2026');
  const [wifiSec, setWifiSec] = useState<WifiSecurity>('WPA');
  const [wifiHidden, setWifiHidden] = useState(false);

  const [waPhone, setWaPhone] = useState('919876543210');
  const [waMessage, setWaMessage] = useState('Hi! Connecting via QR code.');

  const [fgColor, setFgColor] = useState('#0B0F19');
  const [bgColor, setBgColor] = useState('#FFFFFF');
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoDataUrl, setLogoDataUrl] = useState<string | null>(null);

  const [isGenerating, setIsGenerating] = useState(false);
  const [genProgress, setGenProgress] = useState<{ percent: number; stage: string }>({
    percent: 0,
    stage: 'Idle',
  });
  const [generatedQr, setGeneratedQr] = useState<{
    pngBlob: Blob;
    pngUrl: string;
    svgBlob: Blob;
    payloadUsed: string;
  } | null>(null);

  // Scan QR state
  const [scanFile, setScanFile] = useState<File | null>(null);
  const [scanPreviewUrl, setScanPreviewUrl] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState<{ percent: number; stage: string }>({
    percent: 0,
    stage: 'Idle',
  });
  const [scannedText, setScannedText] = useState<string | null>(null);
  const [copiedScanned, setCopiedScanned] = useState(false);

  const [loadingSample, setLoadingSample] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const logoInputRef = useRef<HTMLInputElement>(null);
  const scanInputRef = useRef<HTMLInputElement>(null);
  const genUrlRef = useRef<string | null>(null);
  const scanUrlRef = useRef<string | null>(null);
  const runIdRef = useRef(0);

  useEffect(() => {
    return () => {
      runIdRef.current++;
      if (genUrlRef.current) URL.revokeObjectURL(genUrlRef.current);
      if (scanUrlRef.current) URL.revokeObjectURL(scanUrlRef.current);
    };
  }, []);

  const currentPayload = useMemo(() => {
    switch (payloadKind) {
      case 'url':
        return urlText.trim();
      case 'upi': {
        const pa = upiId.trim();
        if (!pa) return '';
        const params = new URLSearchParams();
        params.set('pa', pa);
        if (upiName.trim()) params.set('pn', upiName.trim());
        if (upiAmount.trim() && Number(upiAmount) > 0) {
          params.set('am', Number(upiAmount).toFixed(2));
        }
        if (upiNote.trim()) params.set('tn', upiNote.trim());
        params.set('cu', 'INR');
        return `upi://pay?${params.toString()}`;
      }
      case 'wifi': {
        const ssid = wifiSsid.trim();
        if (!ssid) return '';
        const pass = wifiSec === 'nopass' ? '' : wifiPass;
        return `WIFI:T:${wifiSec};S:${escapeWifiField(ssid)};P:${escapeWifiField(
          pass
        )};H:${wifiHidden ? 'true' : 'false'};;`;
      }
      case 'whatsapp': {
        const digits = waPhone.replace(/[^\d]/g, '');
        if (!digits) return '';
        const msg = waMessage.trim();
        return msg
          ? `https://wa.me/${digits}?text=${encodeURIComponent(msg)}`
          : `https://wa.me/${digits}`;
      }
    }
  }, [
    payloadKind,
    urlText,
    upiId,
    upiName,
    upiAmount,
    upiNote,
    wifiSsid,
    wifiPass,
    wifiSec,
    wifiHidden,
    waPhone,
    waMessage,
  ]);

  const handleSelectLogo = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Please select an image file for the center logo.');
      return;
    }
    setErrorMsg(null);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setLogoFile(file);
      setLogoDataUrl(dataUrl);
      setGeneratedQr(null);
    } catch {
      setErrorMsg('Could not read center logo image.');
    }
  };

  const handleGenerateQr = async () => {
    if (!currentPayload) {
      setErrorMsg('Please enter the required QR details first.');
      return;
    }
    const currentRun = ++runIdRef.current;
    setErrorMsg(null);
    setIsGenerating(true);
    setGenProgress({ percent: 15, stage: 'Encoding QR matrix…' });
    await yieldFrame(16);

    try {
      const SIZE = 1024;
      const canvas = document.createElement('canvas');
      canvas.width = SIZE;
      canvas.height = SIZE;

      await QRCode.toCanvas(canvas, currentPayload, {
        width: SIZE,
        margin: 3,
        errorCorrectionLevel: logoDataUrl ? 'H' : 'M',
        color: {
          dark: fgColor,
          light: bgColor,
        },
      });

      if (runIdRef.current !== currentRun) return;
      setGenProgress({ percent: 58, stage: 'Rendering 1024×1024 PNG & Vector SVG…' });
      await yieldFrame(14);

      if (logoDataUrl) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const logoImg = await loadHtmlImage(logoDataUrl);
          const padSize = Math.round(SIZE * 0.23);
          const padX = Math.round((SIZE - padSize) / 2);
          const padY = Math.round((SIZE - padSize) / 2);
          const radius = Math.round(padSize * 0.22);

          ctx.fillStyle = bgColor;
          ctx.beginPath();
          ctx.roundRect(padX, padY, padSize, padSize, radius);
          ctx.fill();

          const innerSize = Math.round(padSize * 0.76);
          const innerX = Math.round((SIZE - innerSize) / 2);
          const innerY = Math.round((SIZE - innerSize) / 2);
          ctx.save();
          ctx.beginPath();
          ctx.roundRect(innerX, innerY, innerSize, innerSize, Math.round(radius * 0.7));
          ctx.clip();
          ctx.drawImage(logoImg, innerX, innerY, innerSize, innerSize);
          ctx.restore();
        }
      }

      const pngBlob = await canvasToBlob(canvas, 'image/png');
      canvas.width = 0;
      canvas.height = 0;

      let svgMarkup = await QRCode.toString(currentPayload, {
        type: 'svg',
        margin: 3,
        errorCorrectionLevel: logoDataUrl ? 'H' : 'M',
        color: {
          dark: fgColor,
          light: bgColor,
        },
      });

      if (logoDataUrl) {
        const vbMatch = svgMarkup.match(/viewBox="0 0 (\d+) (\d+)"/);
        const vbSize = vbMatch ? Number(vbMatch[1]) : 45;
        const pad = +(vbSize * 0.23).toFixed(2);
        const padPos = +((vbSize - pad) / 2).toFixed(2);
        const logoS = +(pad * 0.76).toFixed(2);
        const logoPos = +((vbSize - logoS) / 2).toFixed(2);
        const rx = +(pad * 0.2).toFixed(2);
        const overlay = `<rect x="${padPos}" y="${padPos}" width="${pad}" height="${pad}" rx="${rx}" fill="${escapeXmlAttr(
          bgColor
        )}"/><image href="${escapeXmlAttr(
          logoDataUrl
        )}" x="${logoPos}" y="${logoPos}" width="${logoS}" height="${logoS}" preserveAspectRatio="xMidYMid slice"/>`;
        svgMarkup = svgMarkup.replace('</svg>', `${overlay}</svg>`);
      }

      const svgBlob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });

      if (runIdRef.current !== currentRun) return;
      setGenProgress({ percent: 100, stage: 'QR Ready!' });
      await yieldFrame(12);

      if (genUrlRef.current) URL.revokeObjectURL(genUrlRef.current);
      const pngUrl = URL.createObjectURL(pngBlob);
      genUrlRef.current = pngUrl;

      setGeneratedQr({
        pngBlob,
        pngUrl,
        svgBlob,
        payloadUsed: currentPayload,
      });
    } catch (err) {
      if (runIdRef.current === currentRun) {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to generate QR code.');
      }
    } finally {
      if (runIdRef.current === currentRun) {
        setIsGenerating(false);
      }
    }
  };

  const setScanImageFile = (file: File) => {
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Please select a JPG, PNG, or WebP image containing a QR code.');
      return;
    }
    setErrorMsg(null);
    setScannedText(null);
    if (scanUrlRef.current) URL.revokeObjectURL(scanUrlRef.current);
    const url = URL.createObjectURL(file);
    scanUrlRef.current = url;
    setScanPreviewUrl(url);
    setScanFile(file);
  };

  const handleScanQrImage = async () => {
    if (!scanFile) return;
    const currentRun = ++runIdRef.current;
    setErrorMsg(null);
    setScannedText(null);
    setIsScanning(true);
    setScanProgress({ percent: 15, stage: 'Decoding image pixels…' });
    await yieldFrame(16);

    try {
      const decoded = await decodeImageFast(scanFile);
      const widthsToTry = [
        Math.min(1200, decoded.width),
        Math.min(800, decoded.width),
        Math.min(480, decoded.width),
      ];

      let found: string | null = null;
      for (let i = 0; i < widthsToTry.length; i++) {
        if (runIdRef.current !== currentRun) return;
        const targetW = Math.max(120, widthsToTry[i]);
        const targetH = Math.max(120, Math.round((decoded.height * targetW) / decoded.width));

        setScanProgress({
          percent: 35 + i * 20,
          stage: `Scanning QR pattern (${targetW}×${targetH})…`,
        });
        await yieldFrame(12);

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) continue;

        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.drawImage(decoded.source, 0, 0, targetW, targetH);
        const imgData = ctx.getImageData(0, 0, targetW, targetH);
        canvas.width = 0;
        canvas.height = 0;

        const qr = jsQR(imgData.data, imgData.width, imgData.height, {
          inversionAttempts: 'attemptBoth',
        });
        if (qr?.data) {
          found = qr.data;
          break;
        }
      }

      decoded.release();

      if (runIdRef.current !== currentRun) return;
      if (!found) {
        setErrorMsg(
          'No readable QR code detected in this image. Try cropping closer to the QR square with even lighting.'
        );
      } else {
        setScanProgress({ percent: 100, stage: 'QR Decoded!' });
        setScannedText(found);
      }
    } catch (err) {
      if (runIdRef.current === currentRun) {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to scan QR image.');
      }
    } finally {
      if (runIdRef.current === currentRun) {
        setIsScanning(false);
      }
    }
  };

  const handleTrySample = async () => {
    setLoadingSample(true);
    setErrorMsg(null);
    try {
      if (studioTab === 'scan') {
        const c = document.createElement('canvas');
        c.width = 640;
        c.height = 640;
        await QRCode.toCanvas(c, 'https://pixelvault.barshankhanra9.workers.dev/qr-studio', {
          width: 640,
          margin: 4,
          color: { dark: '#0B0F19', light: '#FFFFFF' },
        });
        const blob = await canvasToBlob(c, 'image/png');
        c.width = 0;
        c.height = 0;
        const sampleFile = new File([blob], 'sample_qr_code.png', { type: 'image/png' });
        setScanImageFile(sampleFile);
      } else {
        setPayloadKind('upi');
        setUpiId('pixelvault@okaxis');
        setUpiName('PixelVault Sample');
        setUpiAmount('100');
        setUpiNote('Offline Demo Payment');
        setGeneratedQr(null);
      }
    } catch {
      setErrorMsg('Could not prepare sample QR.');
    } finally {
      setLoadingSample(false);
    }
  };

  const handleCopyScanned = async () => {
    if (!scannedText) return;
    try {
      await navigator.clipboard.writeText(scannedText);
      setCopiedScanned(true);
      setTimeout(() => setCopiedScanned(false), 2000);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const isStale = Boolean(generatedQr && generatedQr.payloadUsed !== currentPayload);
  const isSafeWebUrl = Boolean(scannedText && /^https?:\/\//i.test(scannedText.trim()));

  return (
    <ToolShell
      toolId="qr-studio"
      title="QR Code Studio"
      subtitle="Generate crisp 1024×1024 PNG & vector SVG QR codes for URLs, UPI, Wi-Fi & WhatsApp—or scan QR images offline."
      accentColor="violet"
      onBack={onBack}
      onLoadSample={handleTrySample}
      loadingSample={loadingSample}
    >
      {/* Top Studio Mode Switcher */}
      <div className="rounded-xl bg-[#F8FAFC] dark:bg-[#090D16] border border-[#E2E8F0] dark:border-white/[0.08] p-1 inline-flex gap-1 self-start">
        {(
          [
            { id: 'generate' as StudioTab, label: 'Create QR Code', Icon: QrCode },
            { id: 'scan' as StudioTab, label: 'Scan QR Image', Icon: ScanSearch },
          ] as const
        ).map((tab) => {
          const active = studioTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setStudioTab(tab.id);
                setErrorMsg(null);
              }}
              className={`relative min-h-[40px] px-4 py-1.5 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors ${
                active
                  ? 'text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="qr-tab-pill"
                  transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                  className="absolute inset-0 rounded-lg bg-violet-500 shadow-sm"
                />
              )}
              <tab.Icon className="w-4 h-4 relative z-10" strokeWidth={1.75} />
              <span className="relative z-10">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {studioTab === 'generate' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Zone 1: Stage (Live QR Preview & Download Card) */}
          <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#111623] border border-[#E2E8F0] dark:border-white/[0.08] shadow-sm dark:shadow-none p-4 sm:p-5 space-y-4">
            {isGenerating && (
              <ProcessingProgressBar
                percent={genProgress.percent}
                stage={genProgress.stage}
                accentColor="violet"
              />
            )}

            {generatedQr ? (
              <>
                <CompletionBadge
                  title="QR Code Generated"
                  subtitle="1024×1024 PNG & crisp Vector SVG ready"
                />
                {isStale && (
                  <p className="text-xs font-medium text-amber-600 dark:text-amber-400">
                    Inputs changed — tap &ldquo;Regenerate QR Code&rdquo; to update this preview.
                  </p>
                )}
                <div className="rounded-2xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] p-6 flex items-center justify-center">
                  <img
                    src={generatedQr.pngUrl}
                    alt="Generated QR code preview"
                    className="w-56 h-56 sm:w-64 sm:h-64 rounded-xl shadow-md object-contain"
                  />
                </div>
                <div className="rounded-xl bg-[#F8FAFC] dark:bg-[#090D16] border border-[#E2E8F0] dark:border-white/[0.08] px-3 py-2 font-mono text-[11px] text-slate-600 dark:text-slate-400 break-all max-h-20 overflow-y-auto">
                  {generatedQr.payloadUsed}
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => downloadBlob(generatedQr.pngBlob, `pixelvault-qr-1024.png`)}
                    className="min-h-[46px] px-3 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 transition-all active:scale-[0.98]"
                  >
                    <Download className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                    <span>PNG (1024px)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadBlob(generatedQr.svgBlob, `pixelvault-qr-vector.svg`)}
                    className="min-h-[46px] px-3 py-2.5 rounded-xl bg-violet-500 hover:bg-violet-400 text-white font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 transition-all active:scale-[0.98]"
                  >
                    <Download className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                    <span>Vector SVG</span>
                  </button>
                </div>
              </>
            ) : (
              <div className="py-12 px-4 text-center space-y-3.5">
                <div className="w-14 h-14 mx-auto rounded-[12px] bg-violet-500/[0.12] text-violet-500 flex items-center justify-center">
                  <QrCode className="w-7 h-7" strokeWidth={1.75} />
                </div>
                <div className="space-y-1">
                  <p className="font-display font-bold text-sm sm:text-base text-slate-900 dark:text-white tracking-[-0.02em]">
                    Ready to Build Your QR Code
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Configure your link, UPI ID, Wi-Fi, or WhatsApp details in the dock and generate.
                  </p>
                </div>
                {currentPayload && (
                  <div className="rounded-xl bg-[#F8FAFC] dark:bg-[#090D16] border border-[#E2E8F0] dark:border-white/[0.08] px-3 py-2 font-mono text-[11px] text-slate-500 dark:text-slate-400 break-all text-left">
                    {currentPayload}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Zone 2: Control Dock (Builder Form) */}
          <div className="lg:col-span-7 lg:sticky lg:top-20 rounded-2xl bg-white dark:bg-[#111623] border border-[#E2E8F0] dark:border-white/[0.08] shadow-sm dark:shadow-none p-4 sm:p-5 space-y-5">
            {/* Payload Selector */}
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                1. QR Content Type
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 rounded-xl bg-[#F8FAFC] dark:bg-[#090D16] border border-[#E2E8F0] dark:border-white/[0.08]">
                {(
                  [
                    { id: 'url', label: 'URL / Link' },
                    { id: 'upi', label: 'UPI Payment' },
                    { id: 'wifi', label: 'Wi-Fi Login' },
                    { id: 'whatsapp', label: 'WhatsApp' },
                  ] as { id: PayloadKind; label: string }[]
                ).map((item) => {
                  const active = payloadKind === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setPayloadKind(item.id);
                        setErrorMsg(null);
                      }}
                      className={`relative min-h-[38px] px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                        active
                          ? 'text-white'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="qr-kind-pill"
                          transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                          className="absolute inset-0 rounded-lg bg-violet-500 shadow-sm"
                        />
                      )}
                      <span className="relative z-10">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Dynamic Inputs */}
            {payloadKind === 'url' && (
              <div className="space-y-1.5">
                <label
                  htmlFor="qr-url-input"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Website URL or Custom Text
                </label>
                <input
                  id="qr-url-input"
                  type="text"
                  value={urlText}
                  onChange={(e) => setUrlText(e.target.value)}
                  placeholder="https://example.com"
                  className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] px-3.5 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
                />
              </div>
            )}

            {payloadKind === 'upi' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label
                    htmlFor="qr-upi-id"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    UPI ID (VPA) *
                  </label>
                  <input
                    id="qr-upi-id"
                    type="text"
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    placeholder="name@okaxis"
                    className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] px-3.5 py-2 font-mono text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="qr-upi-name"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    Payee Name
                  </label>
                  <input
                    id="qr-upi-name"
                    type="text"
                    value={upiName}
                    onChange={(e) => setUpiName(e.target.value)}
                    placeholder="Business or Personal Name"
                    className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] px-3.5 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="qr-upi-amount"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    Amount (INR · Optional)
                  </label>
                  <input
                    id="qr-upi-amount"
                    type="number"
                    min="0"
                    step="0.01"
                    value={upiAmount}
                    onChange={(e) => setUpiAmount(e.target.value)}
                    placeholder="e.g. 250"
                    className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] px-3.5 py-2 font-mono tabular-nums text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="qr-upi-note"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    Payment Note (Optional)
                  </label>
                  <input
                    id="qr-upi-note"
                    type="text"
                    value={upiNote}
                    onChange={(e) => setUpiNote(e.target.value)}
                    placeholder="Invoice #104"
                    className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] px-3.5 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
                  />
                </div>
              </div>
            )}

            {payloadKind === 'wifi' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label
                    htmlFor="qr-wifi-ssid"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    Network Name (SSID) *
                  </label>
                  <input
                    id="qr-wifi-ssid"
                    type="text"
                    value={wifiSsid}
                    onChange={(e) => setWifiSsid(e.target.value)}
                    placeholder="Home_WiFi_5G"
                    className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] px-3.5 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="qr-wifi-sec"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    Encryption
                  </label>
                  <select
                    id="qr-wifi-sec"
                    value={wifiSec}
                    onChange={(e) => setWifiSec(e.target.value as WifiSecurity)}
                    className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
                  >
                    <option value="WPA">WPA / WPA2 / WPA3</option>
                    <option value="WEP">WEP</option>
                    <option value="nopass">Open (No Password)</option>
                  </select>
                </div>
                {wifiSec !== 'nopass' && (
                  <div className="space-y-1.5 sm:col-span-2">
                    <label
                      htmlFor="qr-wifi-pass"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
                    >
                      Wi-Fi Password
                    </label>
                    <input
                      id="qr-wifi-pass"
                      type="text"
                      value={wifiPass}
                      onChange={(e) => setWifiPass(e.target.value)}
                      placeholder="Network password"
                      className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] px-3.5 py-2 font-mono text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
                    />
                  </div>
                )}
                <label className="sm:col-span-2 inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={wifiHidden}
                    onChange={(e) => setWifiHidden(e.target.checked)}
                    className="w-4 h-4 accent-violet-500 rounded"
                  />
                  <span>Hidden SSID network</span>
                </label>
              </div>
            )}

            {payloadKind === 'whatsapp' && (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <label
                    htmlFor="qr-wa-phone"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    Phone Number with Country Code *
                  </label>
                  <input
                    id="qr-wa-phone"
                    type="tel"
                    value={waPhone}
                    onChange={(e) => setWaPhone(e.target.value)}
                    placeholder="919876543210"
                    className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] px-3.5 py-2 font-mono tabular-nums text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="qr-wa-msg"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    Pre-filled Message (Optional)
                  </label>
                  <input
                    id="qr-wa-msg"
                    type="text"
                    value={waMessage}
                    onChange={(e) => setWaMessage(e.target.value)}
                    placeholder="Hello!"
                    className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] px-3.5 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
                  />
                </div>
              </div>
            )}

            {/* Colors & Optional Center Logo */}
            <div className="pt-3 border-t border-[#E2E8F0] dark:border-white/[0.08] space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  2. Style &amp; Center Logo
                </p>
                <div className="flex flex-wrap items-center gap-1.5">
                  {COLOR_PRESETS.map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => {
                        setFgColor(p.fg);
                        setBgColor(p.bg);
                        setGeneratedQr(null);
                      }}
                      className="min-h-[32px] px-2.5 py-1 rounded-lg border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] text-[11px] font-semibold inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#182032] active:scale-[0.98] transition-all"
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full border border-black/15"
                        style={{ backgroundColor: p.fg }}
                      />
                      <span>{p.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <label className="flex items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] px-3 py-2 cursor-pointer">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    QR Color
                  </span>
                  <input
                    type="color"
                    value={fgColor}
                    onChange={(e) => {
                      setFgColor(e.target.value);
                      setGeneratedQr(null);
                    }}
                    className="w-8 h-8 rounded border-0 bg-transparent cursor-pointer"
                  />
                </label>
                <label className="flex items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] px-3 py-2 cursor-pointer">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Backdrop
                  </span>
                  <input
                    type="color"
                    value={bgColor}
                    onChange={(e) => {
                      setBgColor(e.target.value);
                      setGeneratedQr(null);
                    }}
                    className="w-8 h-8 rounded border-0 bg-transparent cursor-pointer"
                  />
                </label>

                <div className="col-span-2 sm:col-span-1 flex items-center gap-1.5">
                  <input
                    ref={logoInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleSelectLogo(f);
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => logoInputRef.current?.click()}
                    className="flex-1 min-h-[44px] px-3 py-2 rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] hover:border-violet-500/50 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-1.5 transition-all active:scale-[0.98]"
                  >
                    <ImagePlus className="w-4 h-4 text-violet-500 shrink-0" strokeWidth={1.75} />
                    <span className="truncate">{logoFile ? 'Change Logo' : 'Add Logo'}</span>
                  </button>
                  {logoFile && (
                    <button
                      type="button"
                      onClick={() => {
                        setLogoFile(null);
                        setLogoDataUrl(null);
                        setGeneratedQr(null);
                      }}
                      aria-label="Remove center logo"
                      className="min-h-[44px] min-w-[44px] rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] text-slate-400 hover:text-rose-500 flex items-center justify-center"
                    >
                      <Trash2 className="w-4 h-4" strokeWidth={1.75} />
                    </button>
                  )}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleGenerateQr}
              disabled={isGenerating || !currentPayload}
              className="min-h-[48px] w-full px-5 py-2.5 rounded-xl bg-violet-500 hover:bg-violet-400 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-60 shadow-sm shadow-violet-500/20"
            >
              <Play className="w-4 h-4 fill-current" strokeWidth={1.75} />
              <span>
                {isGenerating
                  ? 'Generating 1024px PNG & Vector SVG…'
                  : generatedQr
                  ? 'Regenerate QR Code'
                  : 'Generate QR Code'}
              </span>
            </button>
          </div>
        </div>
      ) : (
        /* Tab 2: Local QR Scanner (Structured 2-Zone) */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <input
            ref={scanInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) setScanImageFile(f);
              e.target.value = '';
            }}
          />

          {/* Zone 1: Scan Stage */}
          <div className="lg:col-span-7 space-y-5">
            {!scanFile ? (
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const f = e.dataTransfer.files?.[0];
                  if (f) setScanImageFile(f);
                }}
                className="rounded-2xl border-2 border-dashed border-[#E2E8F0] dark:border-white/[0.12] bg-white dark:bg-[#111623] p-8 sm:p-12 text-center shadow-sm dark:shadow-none transition-colors hover:border-violet-500/60"
              >
                <div className="flex flex-col items-center gap-3.5 max-w-md mx-auto">
                  <div className="w-12 h-12 rounded-[12px] bg-violet-500/[0.12] text-violet-600 dark:text-violet-400 flex items-center justify-center">
                    <ScanSearch className="w-6 h-6" strokeWidth={1.75} />
                  </div>
                  <div>
                    <p className="font-display font-semibold text-sm sm:text-base text-slate-900 dark:text-white tracking-[-0.02em]">
                      Upload any QR Code screenshot or photo
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      Decodes UPI links, Wi-Fi passwords, and URLs 100% offline with zero uploads.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => scanInputRef.current?.click()}
                    className="min-h-[44px] px-5 py-2.5 rounded-xl bg-violet-500 hover:bg-violet-400 text-white font-semibold text-sm inline-flex items-center gap-2 transition-all active:scale-[0.98] shadow-sm shadow-violet-500/20"
                  >
                    <Upload className="w-4 h-4" strokeWidth={1.75} />
                    <span>Select QR Image</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl bg-white dark:bg-[#111623] border border-[#E2E8F0] dark:border-white/[0.08] shadow-sm dark:shadow-none p-4 sm:p-5 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <p className="font-display font-bold text-sm text-slate-900 dark:text-white truncate">
                    {scanFile.name}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      if (scanUrlRef.current) URL.revokeObjectURL(scanUrlRef.current);
                      scanUrlRef.current = null;
                      setScanFile(null);
                      setScanPreviewUrl(null);
                      setScannedText(null);
                    }}
                    disabled={isScanning}
                    aria-label="Remove QR image"
                    className="min-h-[38px] min-w-[38px] rounded-xl text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 flex items-center justify-center transition-colors shrink-0"
                  >
                    <Trash2 className="w-4 h-4" strokeWidth={1.75} />
                  </button>
                </div>
                {scanPreviewUrl && (
                  <div className="rounded-xl bg-[#F8FAFC] dark:bg-[#090D16] border border-[#E2E8F0] dark:border-white/[0.08] p-4 flex items-center justify-center">
                    <img
                      src={scanPreviewUrl}
                      alt="Uploaded QR code preview"
                      className="max-h-[300px] w-auto rounded-lg object-contain"
                    />
                  </div>
                )}
              </div>
            )}

            {isScanning && (
              <ProcessingProgressBar
                percent={scanProgress.percent}
                stage={scanProgress.stage}
                accentColor="violet"
              />
            )}

            {!isScanning && scannedText && (
              <div className="rounded-2xl bg-white dark:bg-[#111623] border border-[#E2E8F0] dark:border-white/[0.08] shadow-sm dark:shadow-none p-4 sm:p-5 space-y-3">
                <CompletionBadge
                  title="QR Code Decoded"
                  subtitle={detectPayloadType(scannedText)}
                />
                <div className="rounded-xl bg-[#F8FAFC] dark:bg-[#090D16] border border-[#E2E8F0] dark:border-white/[0.08] p-3.5 font-mono text-xs sm:text-sm text-slate-900 dark:text-white break-all select-all">
                  {scannedText}
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleCopyScanned}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs sm:text-sm inline-flex items-center gap-2 transition-all active:scale-[0.98]"
                  >
                    {copiedScanned ? (
                      <Check className="w-4 h-4" strokeWidth={1.75} />
                    ) : (
                      <Copy className="w-4 h-4" strokeWidth={1.75} />
                    )}
                    <span>{copiedScanned ? 'Copied!' : 'Copy Decoded Text'}</span>
                  </button>
                  {isSafeWebUrl && (
                    <a
                      href={scannedText.trim()}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[44px] px-4 py-2 rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] text-slate-800 dark:text-slate-100 font-semibold text-xs sm:text-sm inline-flex items-center gap-2 hover:bg-slate-100 dark:hover:bg-[#182032] transition-all active:scale-[0.98]"
                    >
                      <ExternalLink className="w-4 h-4" strokeWidth={1.75} />
                      <span>Open Link</span>
                    </a>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Zone 2: Scan Control Dock */}
          <div className="lg:col-span-5 lg:sticky lg:top-20 rounded-2xl bg-white dark:bg-[#111623] border border-[#E2E8F0] dark:border-white/[0.08] shadow-sm dark:shadow-none p-4 sm:p-5 space-y-4">
            <div className="space-y-1">
              <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white tracking-[-0.02em]">
                Offline QR Decoder
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Inspects multiple pixel scales locally to decode UPI, Wi-Fi, and URLs cleanly.
              </p>
            </div>

            {scanFile && (
              <button
                type="button"
                onClick={() => scanInputRef.current?.click()}
                disabled={isScanning}
                className="min-h-[42px] w-full px-3.5 py-2 rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#182032] transition-all active:scale-[0.98]"
              >
                Change QR Image
              </button>
            )}

            <button
              type="button"
              onClick={scanFile ? handleScanQrImage : () => scanInputRef.current?.click()}
              disabled={isScanning}
              className="min-h-[48px] w-full px-5 py-2.5 rounded-xl bg-violet-500 hover:bg-violet-400 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-60 shadow-sm shadow-violet-500/20"
            >
              <Play className="w-4 h-4 fill-current" strokeWidth={1.75} />
              <span>
                {!scanFile
                  ? 'Select QR Image'
                  : isScanning
                  ? 'Scanning QR Pixels…'
                  : 'Scan QR Code'}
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

export default QrStudioTool;
