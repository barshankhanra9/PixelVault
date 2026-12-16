export type ToolId =
  | 'compressor'
  | 'exam-kit'
  | 'images-to-pdf'
  | 'merge-split-pdf'
  | 'pdf-compressor'
  | 'pdf-to-images'
  | 'social-cropper'
  | 'watermark-privacy';

export type NavTab = 'all' | 'exam' | 'pdf' | 'privacy';

export type ToolCategory = 'image' | 'exam' | 'pdf' | 'social';

export interface ToolFaqItem {
  question: string;
  answer: string;
}

export interface ToolMeta {
  id: ToolId;
  path: string;
  title: string;
  shortTitle: string;
  description: string;
  category: ToolCategory;
  metaLabel: string;
  tab: Exclude<NavTab, 'all' | 'privacy'> | 'all';
  seoTitle: string;
  seoDescription: string;
  ogImage: string;
  shareMessage: string;
  howToSteps: string[];
  faqs: ToolFaqItem[];
}

export const HOME_SEO = {
  path: '/',
  title: 'PixelVault — Offline Image & PDF Utility Suite',
  description:
    '100% client-side image compressor, SSC/UPSC exam photo resizer, PDF compressor, PDF to images, and EXIF privacy cleaner with zero server uploads.',
  ogImage: '/og/og-home.png',
  shareMessage:
    'Compress photos to exact KB, format Indian exam photos, and edit PDFs free on PixelVault — 100% offline & private!',
};

export const PRIVACY_SEO = {
  path: '/privacy',
  title: 'Offline Privacy Architecture — PixelVault',
  description:
    'Learn how PixelVault processes photos, Indian exam signatures, and PDFs 100% locally in your browser memory with zero server uploads.',
  ogImage: '/og/og-home.png',
  shareMessage:
    'PixelVault processes your photos, exam forms, and PDFs 100% offline in your browser with zero server uploads!',
};

export const TOOLS_CATALOG: ToolMeta[] = [
  {
    id: 'compressor',
    path: '/image-compressor',
    title: 'Smart Image Compressor',
    shortTitle: 'Image Compressor',
    description:
      'Shrink JPG, PNG & WebP by quality slider or exact KB target with split comparison and bulk ZIP.',
    category: 'image',
    metaLabel: 'Exact KB · Bulk ZIP',
    tab: 'all',
    seoTitle: 'Smart Image Compressor to Exact KB — PixelVault',
    seoDescription:
      'Compress JPG, PNG, and WebP images to exact KB sizes (20KB, 50KB, 100KB) offline in your browser with before/after preview and bulk ZIP download.',
    ogImage: '/og/og-image-compressor.png',
    shareMessage:
      'Compress JPG, PNG & WebP photos to exact KB sizes free on PixelVault — 100% offline & private!',
    howToSteps: [
      'Choose Exact Target (KB) or Quality Slider and select JPG, WebP, or Auto format.',
      'Tap Select Images or Try Sample File to compress photos locally in under 1.5 seconds.',
      'Inspect clarity with the split comparison slider and download individually or as a .ZIP.',
    ],
    faqs: [
      {
        question: 'How does Exact Target KB compression work without losing clarity?',
        answer:
          'PixelVault runs a fast 6-step binary search on JPEG/WebP quality and only steps down dimensions if needed, keeping text and faces crisp under your exact KB limit.',
      },
      {
        question: 'Are my compressed photos uploaded to a server?',
        answer:
          'No. All decoding, resizing, and ZIP packaging happen locally in your browser via HTML5 Canvas, even in Airplane Mode.',
      },
      {
        question: 'Can I compress multiple images at once on a budget Android phone?',
        answer:
          'Yes. Images are queued sequentially one by one and temporary Blob URLs are revoked immediately to prevent memory crashes.',
      },
    ],
  },
  {
    id: 'exam-kit',
    path: '/exam-photo-resizer',
    title: 'Indian Exam Photo & Signature Kit',
    shortTitle: 'Exam Photo & Sign',
    description:
      'One-tap Passport (20–50 KB), Signature (10–20 KB), Name & Date strip, and white paper fixer.',
    category: 'exam',
    metaLabel: 'SSC · UPSC · PAN',
    tab: 'exam',
    seoTitle: 'SSC & UPSC Exam Photo & Signature Resizer (20KB–50KB) — PixelVault',
    seoDescription:
      'Resize passport photos to 20KB–50KB (3.5×4.5 cm) and signatures to 10KB–20KB for SSC, UPSC, IBPS, NEET, and PAN forms with white paper cleanup.',
    ogImage: '/og/og-exam-photo-resizer.png',
    shareMessage:
      'Shrink photos to exact KB & format Indian exam photos free on PixelVault — 100% offline & private!',
    howToSteps: [
      'Pick Passport Photo (20–50 KB), Signature (10–20 KB), or PAN/Aadhaar Doc (< 200 KB).',
      'Upload your photo or signature and optionally add a Name & Date printed strip or Clean White Paper Fixer.',
      'Download the exact-KB JPG ready for SSC, UPSC, IBPS, or NTA portals.',
    ],
    faqs: [
      {
        question: 'What are the SSC and UPSC photo and signature size rules?',
        answer:
          'Most SSC, UPSC, IBPS, and NEET portals require a 3.5 × 4.5 cm passport photograph in JPG format between 20KB and 50KB, and a black/blue ink signature on white paper between 10KB and 20KB.',
      },
      {
        question: 'How do I fix grey shadows behind a phone-captured signature?',
        answer:
          'Select the Signature preset and adjust the Clean White Paper Fixer slider. It removes uneven paper shadows to pure #FFFFFF while keeping your ink sharp.',
      },
      {
        question: 'Can I add Name and Date of Photo (DOP) directly on the passport image?',
        answer:
          'Yes. Enable the Name & Date Strip option, enter your full name and photo date, and PixelVault stamps a clean white footer band automatically before hitting the 20KB–50KB target.',
      },
    ],
  },
  {
    id: 'images-to-pdf',
    path: '/images-to-pdf',
    title: 'Images to PDF',
    shortTitle: 'Images to PDF',
    description:
      'Combine photos & certificates into one PDF with reordering and <500 KB / <1 MB size limits.',
    category: 'pdf',
    metaLabel: 'Reorder · Size Cap',
    tab: 'pdf',
    seoTitle: 'Images to PDF Converter with Size Limit (<500KB / <1MB) — PixelVault',
    seoDescription:
      'Convert JPG, PNG, and WebP certificates or notes into a single A4 PDF locally with drag reordering and automatic <500 KB or <1 MB size caps.',
    ogImage: '/og/og-images-to-pdf.png',
    shareMessage:
      'Convert certificates & photos into a size-capped PDF (<500KB / <1MB) free on PixelVault — 100% offline & private!',
    howToSteps: [
      'Add two or more photos, certificates, or mark-sheets in any order.',
      'Reorder pages with the up/down arrows and pick A4 Fit or a <500 KB / <1 MB size limit.',
      'Generate and download your combined PDF directly from your browser.',
    ],
    faqs: [
      {
        question: 'How does the <500 KB or <1 MB PDF size limit work?',
        answer:
          'PixelVault calculates a per-page byte budget and tunes image encoding automatically so your final multi-page PDF fits strict government and college portal upload caps.',
      },
      {
        question: 'Does it support mixed JPG, PNG, and WebP files?',
        answer:
          'Yes. Every image is normalized via Canvas and embedded cleanly into standard A4 or exact-image-aspect PDF pages.',
      },
    ],
  },
  {
    id: 'merge-split-pdf',
    path: '/merge-split-pdf',
    title: 'Merge & Split PDF',
    shortTitle: 'Merge & Split PDF',
    description:
      'Merge multiple PDFs together or extract specific page ranges locally with zero server upload.',
    category: 'pdf',
    metaLabel: 'Merge · Page Range',
    tab: 'pdf',
    seoTitle: 'Merge & Split PDF Offline in Browser — PixelVault',
    seoDescription:
      'Combine multiple PDF files in custom order or extract exact page ranges (e.g. 1-3, 5) into one PDF or split ZIP locally with zero uploads.',
    ogImage: '/og/og-merge-split-pdf.png',
    shareMessage:
      'Merge PDFs or extract exact page ranges directly in your browser on PixelVault — 100% offline & private!',
    howToSteps: [
      'Switch between Merge PDFs or Split / Extract mode.',
      'Upload your PDF documents, reorder files or pick exact page numbers (e.g. 1-3, 5).',
      'Export the merged PDF, extracted PDF, or individual pages inside a .ZIP file.',
    ],
    faqs: [
      {
        question: 'Does merging or splitting degrade PDF text sharpness?',
        answer:
          'No. Merge & Split PDF copies vector pages directly using pdf-lib, preserving crisp selectable text, fonts, and vector graphics.',
      },
      {
        question: 'Can I split every page of a PDF into separate files at once?',
        answer:
          'Yes. In Split / Extract mode, select all pages and click Split Each Page (.zip) to download every page as its own PDF inside one archive.',
      },
    ],
  },
  {
    id: 'pdf-compressor',
    path: '/pdf-compressor',
    title: 'PDF Compressor',
    shortTitle: 'PDF Compressor',
    description:
      'Shrink oversized PDFs with Low, Medium, High presets or an exact target KB/MB size in your browser.',
    category: 'pdf',
    metaLabel: 'Presets · Target KB/MB',
    tab: 'pdf',
    seoTitle: 'Offline PDF Compressor (Presets & Target KB/MB) — PixelVault',
    seoDescription:
      'Compress large PDF files locally in your browser with Low, Medium, and High presets or an exact target KB/MB size limit with zero server uploads.',
    ogImage: '/og/og-pdf-compressor.png',
    shareMessage:
      'Shrink oversized PDFs to exact KB or MB sizes free on PixelVault — 100% offline & zero server uploads!',
    howToSteps: [
      'Upload an oversized PDF or click Try Sample File to test immediately.',
      'Pick Low, Medium, or High compression—or switch to Target Size and set a KB/MB cap.',
      'Track real-time per-page compression progress and download your smaller PDF.',
    ],
    faqs: [
      {
        question: 'How does browser-based PDF compression shrink huge scanned PDFs?',
        answer:
          'PixelVault renders each page sequentially with PDF.js and re-encodes page graphics cleanly with pdf-lib at an optimized resolution and JPEG quality.',
      },
      {
        question: 'Can I compress a PDF under 200 KB or 1 MB for job/exam portals?',
        answer:
          'Yes. Choose the Target Size tab, enter your required KB or MB limit (such as 200 KB, 500 KB, or 1 MB), and PixelVault budgets each page to fit underneath it.',
      },
      {
        question: 'Will compressing a 20-page PDF crash my phone browser?',
        answer:
          'Pages are rendered and cleaned up one at a time, releasing canvas memory after every single page so budget Android devices stay smooth.',
      },
    ],
  },
  {
    id: 'pdf-to-images',
    path: '/pdf-to-images',
    title: 'PDF to Images',
    shortTitle: 'PDF to Images',
    description:
      'Convert every page of a PDF into sharp JPG or PNG images with 1-click Download All (.ZIP).',
    category: 'pdf',
    metaLabel: 'JPG / PNG · Bulk ZIP',
    tab: 'pdf',
    seoTitle: 'PDF to JPG & PNG Image Converter (With ZIP) — PixelVault',
    seoDescription:
      'Render every PDF page into sharp JPG or PNG images offline in your browser. Download individual pages or all pages together in one .ZIP file.',
    ogImage: '/og/og-pdf-to-images.png',
    shareMessage:
      'Turn every PDF page into crisp JPG or PNG images (plus bulk ZIP) free on PixelVault — 100% offline!',
    howToSteps: [
      'Select any PDF document or tap Try Sample File.',
      'Choose JPG or PNG output and pick 1x, 2x, or 3x render sharpness.',
      'Preview all rendered pages and download single images or click Download All (.ZIP).',
    ],
    faqs: [
      {
        question: 'Should I choose JPG or PNG when converting PDF pages?',
        answer:
          'Choose PNG for crisp black-and-white text, diagrams, or screenshots, and choose JPG for smaller file sizes on photo-heavy brochures or scanned forms.',
      },
      {
        question: 'How high-resolution are the exported PDF page images?',
        answer:
          'You can choose 1x (72 DPI) for fast sharing, 2x (144 DPI) for sharp everyday use, or 3x (216 DPI) for high-detail prints.',
      },
    ],
  },
  {
    id: 'social-cropper',
    path: '/social-cropper',
    title: 'Social Cropper & Format Converter',
    shortTitle: 'Social & Convert',
    description:
      'Convert JPG, PNG & WebP or frame for 4:5, 9:16, 16:9, 1:1 with No-Crop blurred backdrop.',
    category: 'social',
    metaLabel: '4:5 · 9:16 · WebP',
    tab: 'all',
    seoTitle: 'Social Media Cropper (4:5, 9:16) & Format Converter — PixelVault',
    seoDescription:
      'Frame photos for Instagram 4:5, Stories/Reels 9:16, YouTube 16:9, and 1:1 with No-Crop blurred backdrop or convert between JPG, PNG, and WebP.',
    ogImage: '/og/og-social-cropper.png',
    shareMessage:
      'Frame photos for Instagram 4:5 & Reels 9:16 with No-Crop blur or convert to WebP free on PixelVault — 100% offline!',
    howToSteps: [
      'Upload a photo and pick a social aspect ratio (4:5, 9:16, 16:9, 1:1, or Original).',
      'Toggle No-Crop Blurred Backdrop to fit the entire image without cutting off edges.',
      'Choose JPG, PNG, or WebP output and download your framed image.',
    ],
    faqs: [
      {
        question: 'What is No-Crop Blurred Backdrop mode?',
        answer:
          'Instead of slicing off the sides of a wide or tall photo, PixelVault centers the full photo inside your target social ratio over a smooth blurred copy of the image.',
      },
      {
        question: 'Can I use this to convert PNG or WebP images to JPG offline?',
        answer:
          'Yes. Select Original Ratio, choose your desired output format (JPG, PNG, or WebP), and download instantly.',
      },
    ],
  },
  {
    id: 'watermark-privacy',
    path: '/watermark-privacy',
    title: 'Bulk Watermark & EXIF Privacy Cleaner',
    shortTitle: 'Watermark & EXIF',
    description:
      'Stamp custom text watermarks across multiple photos and strip hidden EXIF/GPS camera metadata.',
    category: 'image',
    metaLabel: 'Watermark · Strip EXIF',
    tab: 'all',
    seoTitle: 'Bulk Photo Watermark & EXIF GPS Privacy Cleaner — PixelVault',
    seoDescription:
      'Add customizable text watermarks to single or multiple photos and strip hidden EXIF, GPS location, and camera metadata offline via Canvas re-encoding.',
    ogImage: '/og/og-watermark-privacy.png',
    shareMessage:
      'Strip hidden GPS/EXIF metadata & watermark KYC photos free on PixelVault — 100% offline & private!',
    howToSteps: [
      'Upload one or more photos (or KYC documents) and check detected EXIF/GPS metadata.',
      'Toggle Strip EXIF & GPS Metadata and/or customize your text watermark (opacity, size, color, position).',
      'Download cleaned photos individually or together as a .ZIP archive.',
    ],
    faqs: [
      {
        question: 'How does PixelVault remove GPS location and camera EXIF metadata?',
        answer:
          'Re-encoding your image through an HTML5 Canvas creates a fresh pixel buffer containing only visual image data—completely stripping GPS coordinates, device serials, timestamps, and XMP tags.',
      },
      {
        question: 'Can I watermark Aadhaar, PAN, or KYC copies safely?',
        answer:
          'Yes. Because nothing is ever uploaded to any server, you can safely stamp tiled or corner text like "FOR KYC VERIFICATION ONLY" across sensitive documents offline.',
      },
      {
        question: 'Can I process multiple photos in one batch?',
        answer:
          'Yes. Upload multiple photos, adjust your watermark style once, and download all cleaned/watermarked images in a single .ZIP file.',
      },
    ],
  },
];

export function getToolById(id: ToolId): ToolMeta {
  return TOOLS_CATALOG.find((t) => t.id === id) ?? TOOLS_CATALOG[0];
}

export function getToolByPath(pathname: string): ToolMeta | null {
  const clean = pathname.replace(/\/+$/, '') || '/';
  return TOOLS_CATALOG.find((t) => t.path === clean) ?? null;
}
