export type ToolId =
  | 'compressor'
  | 'bg-remover'
  | 'exam-kit'
  | 'doc-scanner'
  | 'id-card-merger'
  | 'images-to-pdf'
  | 'merge-split-pdf'
  | 'organize-pdf'
  | 'pdf-compressor'
  | 'pdf-to-images'
  | 'pdf-password'
  | 'sign-pdf'
  | 'pdf-stamp'
  | 'qr-studio'
  | 'social-cropper'
  | 'watermark-privacy'
  | 'blur-redact'
  | 'bulk-renamer';

export type NavTab = 'all' | 'exam-presets' | 'recent' | 'privacy';

export type ToolCategory = 'image' | 'exam' | 'pdf' | 'social';

export type HomeFilterId = 'all' | 'popular' | 'exam' | 'pdf' | 'image-qr';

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
  categoryLabel: string;
  metaLabel: string;
  badge?: 'POPULAR' | 'NEW';
  tab: 'exam' | 'pdf' | 'all';
  filterGroups: Exclude<HomeFilterId, 'all'>[];
  searchKeywords: string[];
  seoTitle: string;
  seoDescription: string;
  ogTitle: string;
  ogSubtitle: string;
  ogImage: string;
  shareMessage: string;
  howToSteps: string[];
  faqs: ToolFaqItem[];
}

export const SITE_URL = 'https://pixelvault.barshankhanra9.workers.dev';

export const HOME_SEO = {
  path: '/',
  title: 'PixelVault — 18 Offline Image, Exam & PDF Tools',
  description:
    '100% client-side AI background remover, image compressor, SSC/UPSC exam photo resizer, PDF unlock/protect, sign & self-attest PDF, watermark, and Aadhaar redactor with zero uploads.',
  ogTitle: '18 Offline Image, Exam & PDF Utilities',
  ogSubtitle: 'AI background remover, exact KB compressor, SSC/UPSC exam kit & full offline PDF suite.',
  ogImage: '/og/og-home.png',
  shareMessage:
    'Remove backgrounds with AI, compress photos to exact KB, unlock/sign PDFs & mask Aadhaar cards free on PixelVault — 100% offline & private!',
};

export const EXAM_PRESETS_SEO = {
  path: '/exam-presets',
  title: 'Indian Exam Photo & Signature Rules Directory — PixelVault',
  description:
    'Exact photo dimensions, KB ranges, signature sizes, and Name/Date rules for UPSC, SSC, IBPS/SBI, RRB, NEET UG, JEE Main, WBPSC, and PAN/Passport.',
  ogTitle: 'Indian Exam Portal Presets',
  ogSubtitle: 'UPSC, SSC, IBPS, RRB, NEET, JEE & WBPSC exact photo & signature specs with 1-tap load.',
  ogImage: '/og/og-exam-presets.png',
  shareMessage:
    'Check exact UPSC, SSC, IBPS, NEET, JEE & WBPSC photo/signature size rules and auto-resize in 1 tap on PixelVault!',
};

export const PRIVACY_SEO = {
  path: '/privacy',
  title: 'Offline Privacy Architecture — PixelVault',
  description:
    'Learn how PixelVault processes photos, Indian exam signatures, Aadhaar/PAN cards, and PDFs 100% locally in your browser memory with zero server uploads.',
  ogImage: '/og/og-home.png',
  shareMessage:
    'PixelVault processes your photos, exam forms, ID cards, and PDFs 100% offline in your browser with zero server uploads!',
};

export const TOOLS_CATALOG: ToolMeta[] = [
  {
    id: 'compressor',
    path: '/image-compressor',
    title: 'Smart Image Compressor',
    shortTitle: 'Image Compressor',
    description:
      'Shrink JPG, PNG & WebP by quality slider or exact KB/MB target with split comparison and bulk ZIP.',
    category: 'image',
    categoryLabel: 'IMAGE UTILITY',
    metaLabel: 'Exact KB · Bulk ZIP',
    badge: 'POPULAR',
    tab: 'all',
    filterGroups: ['popular', 'exam', 'image-qr'],
    searchKeywords: ['compress', 'kb', 'mb', '500kb', '20kb', '50kb', 'jpg', 'webp', 'png', 'zip', 'shrink'],
    seoTitle: 'Smart Image Compressor to Exact KB/MB — PixelVault',
    seoDescription:
      'Compress JPG, PNG, and WebP images to exact KB or MB sizes (20KB, 50KB, 500KB) offline in your browser with before/after preview and bulk ZIP download.',
    ogTitle: 'Smart Image Compressor',
    ogSubtitle: 'Compress JPG, PNG & WebP to exact KB or MB limits without losing sharpness.',
    ogImage: '/og/og-image-compressor.png',
    shareMessage:
      'Compress JPG, PNG & WebP photos to exact KB sizes free on PixelVault — 100% offline & private!',
    howToSteps: [
      'Select JPG, PNG, or WebP images or tap Try Sample File to preview your queue.',
      'Pick Exact Target (KB/MB) or Quality Slider, then click Compress Image to start.',
      'Inspect clarity with the split comparison slider and download individually or as a .ZIP.',
    ],
    faqs: [
      {
        question: 'How does Exact Target KB compression keep photos sharp?',
        answer:
          'PixelVault runs an 8-step binary search at full/high resolution (up to 2560px) first and only steps down dimensions if quality 0.25 still exceeds your target KB.',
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
    id: 'bg-remover',
    path: '/bg-remover',
    title: 'AI Background Remover',
    shortTitle: 'BG Remover',
    description:
      'Studio-quality client-side AI cutout with smooth 0–4px edge feathering, transparent PNG, or White/Sky Blue backdrops.',
    category: 'image',
    categoryLabel: 'IMAGE & CREATOR',
    metaLabel: 'AI Cutout · Edge Feather',
    badge: 'NEW',
    tab: 'all',
    filterGroups: ['popular', 'exam', 'image-qr'],
    searchKeywords: [
      'remove background',
      'bg remover',
      'background remover',
      'transparent png',
      'cutout',
      'passport white background',
      'ai',
      'feather',
    ],
    seoTitle: 'Offline AI Background Remover & Edge Feathering — PixelVault',
    seoDescription:
      'Remove photo backgrounds 100% locally in your browser with client-side AI segmentation, smooth 0–4px alpha edge feathering, and Transparent PNG or White/Blue passport backdrops.',
    ogTitle: 'AI Background Remover',
    ogSubtitle: 'Client-side AI cutout with smooth edge feathering and Transparent, White, or Custom backdrops.',
    ogImage: '/og/og-bg-remover.png',
    shareMessage:
      'Remove photo backgrounds with smooth AI edge feathering (Transparent PNG or Passport White) free & offline on PixelVault!',
    howToSteps: [
      'Upload a portrait, product photo, or tap Try Sample Portrait.',
      'Click Remove Background to run local AI segmentation with live 0%–100% progress.',
      'Tune the 0–4px Edge Softness / Feather slider, choose Transparent or White/Blue/Custom backdrop, and export.',
    ],
    faqs: [
      {
        question: 'Does the AI Background Remover upload my photos to a cloud server?',
        answer:
          'No. The neural segmentation model downloads once into your browser cache and processes every pixel locally on your CPU/WebGPU with zero image uploads.',
      },
      {
        question: 'How does Edge Softness / Feather prevent harsh cutout edges?',
        answer:
          'PixelVault applies a smooth alpha-channel feathering and anti-aliasing kernel (adjustable from 0px to 4px) plus edge halo decontamination so hair, glasses, and shoulders blend naturally.',
      },
      {
        question: 'Can I make a Pure White (#FFFFFF) passport photo background?',
        answer:
          'Yes. After AI segmentation completes, select Pure White (#FFFFFF - Passport/Exam) or Light Sky Blue (#DCEBFF) and download instantly as PNG or JPG.',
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
    categoryLabel: 'INDIAN EXAM KIT',
    metaLabel: 'SSC · UPSC · PAN',
    badge: 'POPULAR',
    tab: 'exam',
    filterGroups: ['popular', 'exam'],
    searchKeywords: ['ssc', 'upsc', 'ibps', 'neet', 'jee', 'pan', 'passport', 'signature', '20kb', '50kb', '10kb', 'dop', 'exam'],
    seoTitle: 'SSC & UPSC Exam Photo & Signature Resizer (20KB–50KB) — PixelVault',
    seoDescription:
      'Resize passport photos to 20KB–50KB (3.5×4.5 cm) and signatures to 10KB–20KB for SSC, UPSC, IBPS, NEET, and PAN forms with white paper cleanup.',
    ogTitle: 'Exam Photo & Signature Kit',
    ogSubtitle: 'One-tap SSC, UPSC, IBPS & NEET passport (20–50 KB) and signature (10–20 KB) formatting.',
    ogImage: '/og/og-exam-photo-resizer.png',
    shareMessage:
      'Format SSC/UPSC passport photos (20-50 KB) & clean signatures (10-20 KB) free on PixelVault — 100% offline!',
    howToSteps: [
      'Pick Passport Photo (20–50 KB), Signature (10–20 KB), or PAN/Aadhaar Doc (< 200 KB).',
      'Upload your photo, set Name & Date Strip or Clean White Paper Fixer, and click Generate Exam Photo.',
      'Download the portal-compliant JPG ready for SSC, UPSC, IBPS, or NTA uploads.',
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
          'Select the Signature preset, adjust the Clean White Paper Fixer slider, and click Process. It lifts paper shadows to pure #FFFFFF while keeping your ink sharp.',
      },
      {
        question: 'Can I add Name and Date of Photo (DOP) directly on the passport image?',
        answer:
          'Yes. Enable the Name & Date Strip option, enter your full name and photo date, and PixelVault stamps a clean white footer band automatically before hitting the 20KB–50KB target.',
      },
    ],
  },
  {
    id: 'doc-scanner',
    path: '/doc-scanner',
    title: 'Document Scanner & Clean-Up',
    shortTitle: 'Doc Scanner',
    description:
      '4-corner perspective warp, Magic Color / Crisp B&W paper filters, and high-res JPG or PDF export.',
    category: 'exam',
    categoryLabel: 'DOCUMENT SCANNER',
    metaLabel: '4-Corner Warp · B&W',
    tab: 'exam',
    filterGroups: ['popular', 'exam', 'image-qr'],
    searchKeywords: ['scan', 'scanner', 'document', 'receipt', 'notes', 'perspective', 'warp', 'crop', 'bw', 'magic color', 'clean'],
    seoTitle: 'Offline Document Scanner & Perspective Cropper — PixelVault',
    seoDescription:
      'Turn phone photos of notes, receipts, and forms into flat high-res scans with 4-corner perspective warp, Magic Color & Crisp B&W filters, and PDF/JPG export.',
    ogTitle: 'Document Scanner & Clean-Up',
    ogSubtitle: '4-corner perspective warp with Magic Color & Crisp B&W filters — export JPG or PDF.',
    ogImage: '/og/og-doc-scanner.png',
    shareMessage:
      'Scan notes & documents with 4-corner perspective crop and B&W cleanup directly in your browser on PixelVault!',
    howToSteps: [
      'Upload a photo of a document, receipt, or handwritten notes.',
      'Drag the 4 corner handles to align page edges, choose Magic Color or Crisp B&W, and pick Quality.',
      'Click Generate Scan to warp and clean your page, then export as high-res JPG or PDF.',
    ],
    faqs: [
      {
        question: 'How does the 4-corner perspective crop work offline?',
        answer:
          'PixelVault computes an exact 3×3 projective homography matrix in your browser and resamples the tilted document onto a straight flat rectangle with bilinear interpolation.',
      },
      {
        question: 'Which filter is best for printed forms or handwritten notes?',
        answer:
          'Choose Crisp B&W Document for stark black text on pure white paper, or Magic Color to brighten shadowed pages while preserving colored stamps and blue ink.',
      },
    ],
  },
  {
    id: 'id-card-merger',
    path: '/id-card-merger',
    title: 'ID Card Front + Back Merger',
    shortTitle: 'ID Card Merger',
    description:
      'Place Front & Back of Aadhaar, PAN, or Voter ID onto one clean A4 sheet and export PDF or JPG.',
    category: 'exam',
    categoryLabel: 'ID CARD UTILITY',
    metaLabel: 'A4 Sheet · <200KB Portal',
    tab: 'exam',
    filterGroups: ['popular', 'exam'],
    searchKeywords: ['aadhaar', 'aadhar', 'pan', 'voter', 'id', 'card', 'front', 'back', 'merge', 'a4', '200kb', 'kyc'],
    seoTitle: 'Aadhaar & PAN Card Front + Back Merger on A4 (PDF/JPG) — PixelVault',
    seoDescription:
      'Merge Front and Back photos of Aadhaar, PAN, or Voter ID onto one standard A4 sheet (Side-by-Side or Top & Bottom) and export 300 DPI PDF or <200KB JPG locally.',
    ogTitle: 'ID Card Front + Back Merger',
    ogSubtitle: 'Combine Aadhaar, PAN or Voter ID front & back onto a clean A4 sheet locally.',
    ogImage: '/og/og-id-card-merger.png',
    shareMessage:
      'Merge Aadhaar & PAN Front + Back onto one A4 PDF/JPG 100% privately in your browser on PixelVault!',
    howToSteps: [
      'Upload your Front and Back ID card photos and rotate if needed.',
      'Choose Side-by-Side or Top & Bottom A4 layout plus Print 300 DPI, Web, or Portal <200 KB.',
      'Click Merge ID Cards and download your combined A4 PDF or JPG.',
    ],
    faqs: [
      {
        question: 'Is it safe to merge my Aadhaar or PAN card here?',
        answer:
          'Yes. Nothing is ever sent to any server—both card photos are composited strictly inside your local browser memory.',
      },
      {
        question: 'Can I keep the merged ID card file under 200 KB for government portals?',
        answer:
          'Yes. Select Portal < 200 KB in the Quality Selector and PixelVault automatically optimizes the A4 export to fit beneath 200 KB.',
      },
    ],
  },
  {
    id: 'images-to-pdf',
    path: '/images-to-pdf',
    title: 'Images to PDF',
    shortTitle: 'Images to PDF',
    description:
      'Combine photos & certificates into a crisp high-quality PDF or cap under <500 KB / <1 MB.',
    category: 'pdf',
    categoryLabel: 'PDF SUITE',
    metaLabel: 'Print / High / Size Cap',
    tab: 'pdf',
    filterGroups: ['popular', 'exam', 'pdf'],
    searchKeywords: ['images to pdf', 'jpg to pdf', 'png to pdf', 'photos to pdf', 'certificate', 'a4', '500kb', '1mb'],
    seoTitle: 'Images to PDF Converter (Print Quality & Size Cap) — PixelVault',
    seoDescription:
      'Convert JPG, PNG, and WebP certificates or photos into a sharp A4 PDF with Print Quality (95%), High Quality (85%), or <500 KB / <1 MB size caps locally.',
    ogTitle: 'Images to PDF Converter',
    ogSubtitle: 'Combine photos into Print-Quality PDFs or exact <500 KB / <1 MB portal files.',
    ogImage: '/og/og-images-to-pdf.png',
    shareMessage:
      'Convert certificates & photos into a sharp or size-capped PDF free on PixelVault — 100% offline & private!',
    howToSteps: [
      'Add two or more photos, certificates, or mark-sheets and reorder pages.',
      'Pick Quality (High 85%, Print 95%, Balanced, or Custom Size Limit) and A4 or Fit layout.',
      'Click Create PDF to generate and download your combined PDF locally.',
    ],
    faqs: [
      {
        question: 'Why does High Quality (85% - 2400px) keep large photos sharp?',
        answer:
          'Unlike aggressive auto-compressors, High Quality preserves up to 2400px resolution at 85% JPEG clarity so scanned certificates and text stay crisp for printing.',
      },
      {
        question: 'How does Custom Target Size Limit (<500 KB / <1 MB) work?',
        answer:
          'When you select Custom Target Size Limit, PixelVault tunes page dimensions and encoding iteratively so your multi-page PDF fits strict portal upload caps.',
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
    categoryLabel: 'PDF SUITE',
    metaLabel: 'Merge · Page Range',
    tab: 'pdf',
    filterGroups: ['pdf'],
    searchKeywords: ['merge pdf', 'split pdf', 'combine pdf', 'extract pages', 'page range'],
    seoTitle: 'Merge & Split PDF Offline in Browser — PixelVault',
    seoDescription:
      'Combine multiple PDF files in custom order or extract exact page ranges (e.g. 1-3, 5) into one PDF or split ZIP locally with zero uploads.',
    ogTitle: 'Merge & Split PDF',
    ogSubtitle: 'Combine multiple PDFs or extract exact page ranges without losing vector text quality.',
    ogImage: '/og/og-merge-split-pdf.png',
    shareMessage:
      'Merge PDFs or extract exact page ranges directly in your browser on PixelVault — 100% offline & private!',
    howToSteps: [
      'Switch between Merge PDFs or Split / Extract mode.',
      'Upload your PDF documents, reorder files or pick exact page numbers (e.g. 1-3, 5).',
      'Click Merge PDFs or Extract to download your new PDF or split .ZIP archive.',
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
    id: 'organize-pdf',
    path: '/organize-pdf',
    title: 'PDF Page Organizer',
    shortTitle: 'Organize PDF',
    description:
      'Visual page thumbnails to reorder, rotate 90°, and delete unwanted PDF pages without quality loss.',
    category: 'pdf',
    categoryLabel: 'PDF SUITE',
    metaLabel: 'Reorder · Rotate · Delete',
    tab: 'pdf',
    filterGroups: ['pdf'],
    searchKeywords: ['organize pdf', 'reorder pdf', 'rotate pdf', 'delete pdf pages', 'rearrange pdf'],
    seoTitle: 'PDF Page Organizer — Reorder, Rotate & Delete Pages — PixelVault',
    seoDescription:
      'Preview all PDF page thumbnails, drag or move pages to reorder, rotate pages 90°, delete unwanted pages, and save lossless PDFs 100% offline.',
    ogTitle: 'PDF Page Organizer',
    ogSubtitle: 'Visual thumbnails to reorder, rotate 90° & delete PDF pages without quality loss.',
    ogImage: '/og/og-organize-pdf.png',
    shareMessage:
      'Reorder, rotate, and delete PDF pages visually with zero quality loss on PixelVault — 100% offline!',
    howToSteps: [
      'Upload any multi-page PDF to render crisp visual page thumbnails locally.',
      'Drag pages or use move arrows, rotate individual pages 90°, or delete unwanted pages.',
      'Click Save Organized PDF to export your updated document with original vector quality.',
    ],
    faqs: [
      {
        question: 'Does organizing pages re-compress or blur the PDF text?',
        answer:
          'No. Thumbnails are used only for visual preview; pdf-lib copies and rotates the original PDF page objects directly with zero quality loss.',
      },
      {
        question: 'Can I restore a page if I delete it by mistake?',
        answer:
          'Yes. Use the Reset Original Order button anytime before saving to restore all original pages and rotations.',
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
    categoryLabel: 'PDF SUITE',
    metaLabel: 'Presets · Target KB/MB',
    tab: 'pdf',
    filterGroups: ['popular', 'pdf'],
    searchKeywords: ['compress pdf', 'reduce pdf size', 'pdf kb', 'pdf mb', 'shrink pdf'],
    seoTitle: 'Offline PDF Compressor (Presets & Target KB/MB) — PixelVault',
    seoDescription:
      'Compress large PDF files locally in your browser with Low, Medium, and High presets or an exact target KB/MB size limit with zero server uploads.',
    ogTitle: 'Offline PDF Compressor',
    ogSubtitle: 'Shrink oversized PDFs with Low/Medium/High presets or exact KB/MB size caps.',
    ogImage: '/og/og-pdf-compressor.png',
    shareMessage:
      'Shrink oversized PDFs to exact KB or MB sizes free on PixelVault — 100% offline & zero server uploads!',
    howToSteps: [
      'Upload an oversized PDF or click Try Sample File to preview page count and size.',
      'Pick Low, Medium, or High compression—or switch to Target Size and set a KB/MB cap.',
      'Click Compress PDF and track real-time per-page progress before downloading.',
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
    categoryLabel: 'PDF SUITE',
    metaLabel: 'JPG / PNG · Bulk ZIP',
    tab: 'pdf',
    filterGroups: ['pdf'],
    searchKeywords: ['pdf to jpg', 'pdf to png', 'pdf to images', 'extract images', 'zip'],
    seoTitle: 'PDF to JPG & PNG Image Converter (With ZIP) — PixelVault',
    seoDescription:
      'Render every PDF page into sharp JPG or PNG images offline in your browser. Download individual pages or all pages together in one .ZIP file.',
    ogTitle: 'PDF to JPG & PNG Converter',
    ogSubtitle: 'Render every PDF page at 1×, 2×, or 3× sharpness with one-click .ZIP export.',
    ogImage: '/og/og-pdf-to-images.png',
    shareMessage:
      'Turn every PDF page into crisp JPG or PNG images (plus bulk ZIP) free on PixelVault — 100% offline!',
    howToSteps: [
      'Select any PDF document or tap Try Sample File.',
      'Choose JPG or PNG output, pick 1×, 2×, or 3× sharpness, and click Convert PDF to Images.',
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
          'You can choose 1× (72 DPI) for fast sharing, 2× (144 DPI) for sharp everyday use, or 3× (216 DPI) for high-detail prints.',
      },
    ],
  },
  {
    id: 'pdf-password',
    path: '/pdf-password',
    title: 'Unlock & Protect PDF',
    shortTitle: 'Unlock / Protect PDF',
    description:
      'Unlock e-Aadhaar, PAN & bank statement PDFs locally or encrypt any PDF with a strong password.',
    category: 'pdf',
    categoryLabel: 'PDF SECURITY',
    metaLabel: 'Unlock · AES Encrypt',
    badge: 'NEW',
    tab: 'pdf',
    filterGroups: ['popular', 'pdf', 'exam'],
    searchKeywords: [
      'unlock pdf',
      'remove pdf password',
      'protect pdf',
      'encrypt pdf',
      'aadhaar pdf password',
      'e-aadhaar',
      'pan pdf',
      'bank statement',
    ],
    seoTitle: 'Unlock & Password Protect PDF Offline (e-Aadhaar, PAN) — PixelVault',
    seoDescription:
      'Remove passwords from e-Aadhaar, PAN, and bank statement PDFs or encrypt PDFs with AES-256 passwords 100% locally in your browser with zero uploads.',
    ogTitle: 'Unlock & Protect PDF',
    ogSubtitle: 'Remove e-Aadhaar/bank PDF passwords locally or lock any PDF with AES-256 encryption.',
    ogImage: '/og/og-pdf-password.png',
    shareMessage:
      'Unlock e-Aadhaar/bank PDFs or password-protect sensitive PDFs 100% offline in your browser on PixelVault!',
    howToSteps: [
      'Choose Unlock PDF to remove a password, or Protect PDF to add password encryption.',
      'Select your PDF and enter the document password locally in your browser.',
      'Click Unlock PDF or Protect PDF to process offline and download your unlocked or encrypted file.',
    ],
    faqs: [
      {
        question: 'Is it safe to unlock my e-Aadhaar or bank statement PDF here?',
        answer:
          'Yes. Both the PDF file and the password you type stay strictly inside your browser RAM and never touch any network or server.',
      },
      {
        question: 'What is the password format for Indian e-Aadhaar PDFs?',
        answer:
          'UIDAI e-Aadhaar passwords are 8 characters: the first 4 letters of your name in CAPITAL letters followed by your 4-digit birth year (e.g., RAVI1998).',
      },
    ],
  },
  {
    id: 'sign-pdf',
    path: '/sign-pdf',
    title: 'Sign, Fill & Self-Attest PDF',
    shortTitle: 'Sign & Self-Attest',
    description:
      'Draw or upload a signature, generate a 1-tap Self-Attested ink stamp with date, and place on any PDF.',
    category: 'pdf',
    categoryLabel: 'PDF SIGN & STAMP',
    metaLabel: 'Draw Sign · Self-Attest',
    badge: 'NEW',
    tab: 'pdf',
    filterGroups: ['popular', 'pdf', 'exam'],
    searchKeywords: [
      'sign pdf',
      'self attested',
      'self-attested stamp',
      'signature pdf',
      'fill pdf',
      'aadhaar self attest',
      'esigner',
    ],
    seoTitle: 'Sign PDF & One-Tap Self-Attested Stamp Generator — PixelVault',
    seoDescription:
      'Draw smooth signatures, upload signature photos, or create an instant Indian Self-Attested ink stamp with today’s date and drag/resize onto any PDF page offline.',
    ogTitle: 'Sign, Fill & Self-Attest PDF',
    ogSubtitle: 'Draw/upload signatures or generate a crisp Self-Attested ink stamp with date on any PDF.',
    ogImage: '/og/og-sign-pdf.png',
    shareMessage:
      'Sign PDFs or stamp "Self-Attested" with your signature & date in 1 tap — 100% offline on PixelVault!',
    howToSteps: [
      'Upload a PDF or document image, then draw a smooth signature or upload a signature photo.',
      'Optionally tap Self-Attested Stamp to generate a crisp blue/black ink stamp with today’s date.',
      'Drag and resize your stamp onto any page and click Save Signed Document.',
    ],
    faqs: [
      {
        question: 'How does the One-Tap Self-Attested Stamp work?',
        answer:
          'PixelVault combines a crisp blue or black ink stamp border, "SELF-ATTESTED" header, your drawn or uploaded signature, and today’s date into a sharp transparent overlay ready for government and bank photocopies.',
      },
      {
        question: 'Can I sign multi-page PDFs without losing text sharpness?',
        answer:
          'Yes. Signatures are embedded onto exact PDF page coordinates via pdf-lib, keeping the original PDF text and vector graphics untouched.',
      },
    ],
  },
  {
    id: 'pdf-stamp',
    path: '/pdf-stamp',
    title: 'PDF Watermark & Page Numbering',
    shortTitle: 'Watermark & Numbers',
    description:
      'Add Page 1 of N numbering and semi-transparent text watermarks across all PDF pages via pdf-lib.',
    category: 'pdf',
    categoryLabel: 'PDF SUITE',
    metaLabel: 'Page Numbers · Watermark',
    badge: 'NEW',
    tab: 'pdf',
    filterGroups: ['pdf'],
    searchKeywords: [
      'pdf watermark',
      'page numbers pdf',
      'number pdf pages',
      'confidential watermark',
      'draft stamp',
      'pdf stamp',
    ],
    seoTitle: 'PDF Watermark & Page Numbering Tool Offline — PixelVault',
    seoDescription:
      'Add customizable page numbers (Page 1 of 10) and semi-transparent text watermarks (CONFIDENTIAL, DRAFT) across every page of a PDF locally using pdf-lib.',
    ogTitle: 'PDF Watermark & Page Numbers',
    ogSubtitle: 'Stamp vector page numbering and semi-transparent watermarks across every PDF page.',
    ogImage: '/og/og-pdf-stamp.png',
    shareMessage:
      'Add crisp page numbers (Page 1 of 10) and CONFIDENTIAL/DRAFT watermarks to PDFs offline on PixelVault!',
    howToSteps: [
      'Upload a multi-page PDF or tap Try Sample PDF to preview your first page.',
      'Configure Page Numbering (format & corner) and/or Text Watermark (angle, opacity, color).',
      'Click Apply Watermark & Numbers to stamp every vector page cleanly and download.',
    ],
    faqs: [
      {
        question: 'Does adding page numbers or watermarks convert PDF pages into blurry images?',
        answer:
          'No. PixelVault uses pdf-lib to draw native vector text directly onto each PDF page, keeping existing text selectable and crystal sharp.',
      },
      {
        question: 'Can I skip numbering the cover page (Page 1)?',
        answer:
          'Yes. Toggle Skip First Page (Cover) and numbering automatically starts from Page 2.',
      },
    ],
  },
  {
    id: 'qr-studio',
    path: '/qr-studio',
    title: 'QR Code Studio',
    shortTitle: 'QR Studio',
    description:
      'Generate 1024px PNG & vector SVG QR codes for URLs, UPI, Wi-Fi & WhatsApp, plus scan QR images.',
    category: 'social',
    categoryLabel: 'QR CODE STUDIO',
    metaLabel: '1024px PNG · SVG · Scan',
    tab: 'all',
    filterGroups: ['image-qr'],
    searchKeywords: ['qr', 'qr code', 'upi', 'wifi', 'whatsapp', 'svg', 'png', 'scan qr', 'generator'],
    seoTitle: 'Custom QR Code Generator (UPI, Wi-Fi, SVG) & Scanner — PixelVault',
    seoDescription:
      'Create high-res 1024×1024 PNG and vector SVG QR codes for URLs, UPI payments, Wi-Fi, and WhatsApp with custom colors & logos, plus scan QR images offline.',
    ogTitle: 'QR Code Studio',
    ogSubtitle: 'Generate 1024px PNG & vector SVG codes for URLs, UPI, Wi-Fi & WhatsApp + local scanner.',
    ogImage: '/og/og-qr-studio.png',
    shareMessage:
      'Generate custom UPI, Wi-Fi & URL QR codes (1024px PNG + SVG) or scan QR images offline on PixelVault!',
    howToSteps: [
      'Pick URL, UPI Payment, Wi-Fi, or WhatsApp and enter your details.',
      'Customize foreground/background colors or add an optional center logo, then click Generate QR Code.',
      'Download a crisp 1024×1024 PNG or vector SVG—or switch to Scan QR Image to decode local photos.',
    ],
    faqs: [
      {
        question: 'Do UPI Payment QR codes work with GPay, PhonePe, and Paytm?',
        answer:
          'Yes. PixelVault generates standard NPCI upi://pay links with Payee VPA, Name, optional fixed Amount, and Note that work across all major UPI apps.',
      },
      {
        question: 'Can I add my business or brand logo in the center without breaking scanning?',
        answer:
          'Yes. Adding a center logo automatically enables High (H - 30%) error correction and pads the logo cleanly so phones scan reliably.',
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
    categoryLabel: 'CREATOR TOOLS',
    metaLabel: '4:5 · 9:16 · WebP',
    tab: 'all',
    filterGroups: ['image-qr'],
    searchKeywords: ['crop', 'instagram', '4:5', '9:16', '16:9', '1:1', 'reel', 'story', 'blur', 'webp', 'convert'],
    seoTitle: 'Social Media Cropper (4:5, 9:16) & Format Converter — PixelVault',
    seoDescription:
      'Frame photos for Instagram 4:5, Stories/Reels 9:16, YouTube 16:9, and 1:1 with No-Crop blurred backdrop or convert between JPG, PNG, and WebP.',
    ogTitle: 'Social Cropper & Converter',
    ogSubtitle: 'Frame 4:5, 9:16 & 16:9 with No-Crop blurred backdrops or convert JPG, PNG & WebP.',
    ogImage: '/og/og-social-cropper.png',
    shareMessage:
      'Frame photos for Instagram 4:5 & Reels 9:16 with No-Crop blur or convert to WebP free on PixelVault — 100% offline!',
    howToSteps: [
      'Upload a photo and pick a social aspect ratio (4:5, 9:16, 16:9, 1:1, or Original).',
      'Toggle No-Crop Blurred Backdrop or adjust pan sliders and output format (JPG, PNG, WebP).',
      'Click Apply Crop & Convert to render at full resolution and download.',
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
          'Yes. Select Original Ratio, choose your desired output format (JPG, PNG, or WebP), click Apply, and download instantly.',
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
    categoryLabel: 'PRIVACY & WATERMARK',
    metaLabel: 'Watermark · Strip EXIF',
    tab: 'all',
    filterGroups: ['image-qr'],
    searchKeywords: ['watermark', 'exif', 'gps', 'metadata', 'privacy', 'kyc', 'confidential', 'strip'],
    seoTitle: 'Bulk Photo Watermark & EXIF GPS Privacy Cleaner — PixelVault',
    seoDescription:
      'Add customizable text watermarks to single or multiple photos and strip hidden EXIF, GPS location, and camera metadata offline via Canvas re-encoding.',
    ogTitle: 'Watermark & EXIF Cleaner',
    ogSubtitle: 'Stamp bulk KYC/copyright watermarks and strip hidden GPS & camera EXIF metadata.',
    ogImage: '/og/og-watermark-privacy.png',
    shareMessage:
      'Strip hidden GPS/EXIF metadata & watermark KYC photos free on PixelVault — 100% offline & private!',
    howToSteps: [
      'Upload one or more photos (or KYC documents) to inspect queued files.',
      'Toggle Strip EXIF & GPS Metadata and/or customize your text watermark.',
      'Click Apply Privacy & Watermark and download cleaned photos individually or as a .ZIP.',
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
    ],
  },
  {
    id: 'blur-redact',
    path: '/blur-redact',
    title: 'Privacy Redactor & Aadhaar Masker',
    shortTitle: 'Redact & Mask',
    description:
      'Drag-to-draw Gaussian Blur, Pixelate, or Solid Black Bar boxes—plus 1-tap Aadhaar 8-digit mask.',
    category: 'image',
    categoryLabel: 'PRIVACY REDACTOR',
    metaLabel: 'Blur · Pixelate · Aadhaar',
    badge: 'NEW',
    tab: 'all',
    filterGroups: ['popular', 'exam', 'image-qr'],
    searchKeywords: [
      'redact',
      'blur',
      'pixelate',
      'censor',
      'mask aadhaar',
      'aadhaar mask',
      'black bar',
      'hide number',
      'privacy',
    ],
    seoTitle: 'Offline Privacy Redactor, Blur & Aadhaar Number Masker — PixelVault',
    seoDescription:
      'Blur, pixelate, or permanently black-bar sensitive numbers, faces, or the first 8 digits of Aadhaar on images and PDFs locally in your browser.',
    ogTitle: 'Privacy Redactor & Aadhaar Masker',
    ogSubtitle: 'Drag-to-draw Gaussian Blur, Pixelate, or Solid Black Bars + 1-tap Aadhaar 8-digit mask.',
    ogImage: '/og/og-blur-redact.png',
    shareMessage:
      'Mask Aadhaar digits, blur faces & permanently redact sensitive documents 100% offline on PixelVault!',
    howToSteps: [
      'Upload an ID card photo or PDF page, or tap Try Sample ID Card.',
      'Drag on the canvas to draw Blur, Pixelate, or Black Bar boxes—or tap Mask First 8 Digits of Aadhaar.',
      'Click Apply Redaction & Export to permanently bake redactions into a clean PNG, JPG, or PDF.',
    ],
    faqs: [
      {
        question: 'Can someone undo or reveal a blurred or black-barred area after export?',
        answer:
          'No. PixelVault permanently overwrites the underlying pixels on the exported raster canvas or flattened PDF page so masked numbers or faces cannot be recovered.',
      },
      {
        question: 'Why mask the first 8 digits of an Aadhaar card?',
        answer:
          'UIDAI recommends sharing Masked Aadhaar (hiding the first 8 digits while keeping only the last 4 digits visible) for KYC and hotel/travel verification.',
      },
    ],
  },
  {
    id: 'bulk-renamer',
    path: '/bulk-renamer',
    title: 'Batch File Renamer & ZIP Organizer',
    shortTitle: 'Batch Renamer',
    description:
      'Rename multiple files with sequential numbers, prefix/suffix or underscore cleanup and bundle into a .ZIP.',
    category: 'image',
    categoryLabel: 'UTILITY & ARCHIVE',
    metaLabel: 'Sequential · Prefix · ZIP',
    tab: 'all',
    filterGroups: ['image-qr'],
    searchKeywords: ['rename', 'batch', 'bulk', 'renamer', 'zip', 'prefix', 'suffix', 'underscore', 'sequential', 'organize'],
    seoTitle: 'Batch File Renamer & ZIP Organizer Offline — PixelVault',
    seoDescription:
      'Bulk rename photos, PDFs, and certificates with sequential numbering (Doc_01), prefix/suffix, or underscore cleanup and download in one .ZIP locally.',
    ogTitle: 'Batch File Renamer & ZIP',
    ogSubtitle: 'Rename files with sequential numbers, prefix/suffix & underscores, then bundle into a .ZIP.',
    ogImage: '/og/og-bulk-renamer.png',
    shareMessage:
      'Bulk rename files (Doc_01, prefix/suffix, underscores) & download a clean .ZIP 100% offline on PixelVault!',
    howToSteps: [
      'Drop or select multiple photos, PDFs, or certificates into the renamer queue.',
      'Choose Sequential Numbering (e.g. Doc_01) or Prefix/Suffix plus space-to-underscore cleanup.',
      'Review the live filename preview and click Rename & Download ZIP.',
    ],
    faqs: [
      {
        question: 'Are file extensions preserved when batch renaming?',
        answer:
          'Yes. PixelVault automatically keeps each file’s original extension (.jpg, .png, .pdf) intact while updating only the base filename.',
      },
      {
        question: 'What happens if two files produce the same renamed filename?',
        answer:
          'PixelVault detects filename collisions in the live preview and automatically appends _1, _2 suffixes so nothing is ever overwritten inside the .ZIP archive.',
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
