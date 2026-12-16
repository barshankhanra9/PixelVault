export type ExamPortalCategory = 'central' | 'banking-rail' | 'entrance' | 'state-id';

export interface ExamPortalPreset {
  id: string;
  name: string;
  fullName: string;
  category: ExamPortalCategory;
  searchKeywords: string[];
  photo: {
    dimensionsCm: string;
    dimensionsPx: string;
    widthPx: number;
    heightPx: number;
    minKB: number;
    maxKB: number;
    targetKB: number;
    kbRangeLabel: string;
    background: string;
    nameDateRequired: boolean;
    nameDateNote: string;
  };
  signature: {
    dimensionsCm: string;
    dimensionsPx: string;
    widthPx: number;
    heightPx: number;
    minKB: number;
    maxKB: number;
    targetKB: number;
    kbRangeLabel: string;
    inkAndPaper: string;
  };
}

export const INDIAN_EXAM_PRESETS: ExamPortalPreset[] = [
  {
    id: 'upsc',
    name: 'UPSC',
    fullName: 'Union Public Service Commission (CSE, NDA, CDS, OTR)',
    category: 'central',
    searchKeywords: ['upsc', 'ias', 'ips', 'cse', 'nda', 'cds', 'otr', 'civil services'],
    photo: {
      dimensionsCm: '3.5 × 4.5 cm',
      dimensionsPx: '500 × 640 px',
      widthPx: 500,
      heightPx: 640,
      minKB: 20,
      maxKB: 300,
      targetKB: 48,
      kbRangeLabel: '20–300 KB (48 KB target)',
      background: 'Plain white background, 3/4th face coverage',
      nameDateRequired: true,
      nameDateNote: 'Name & Date of Photo (DOP) required in recent CSE/OTR notices',
    },
    signature: {
      dimensionsCm: '4.0 × 2.0 cm',
      dimensionsPx: '500 × 250 px',
      widthPx: 500,
      heightPx: 250,
      minKB: 20,
      maxKB: 300,
      targetKB: 35,
      kbRangeLabel: '20–300 KB (35 KB target)',
      inkAndPaper: 'Black ink on clean white unruled paper',
    },
  },
  {
    id: 'ssc',
    name: 'SSC (CGL / CHSL / MTS)',
    fullName: 'Staff Selection Commission (CGL, CHSL, MTS, GD, CPO)',
    category: 'central',
    searchKeywords: ['ssc', 'cgl', 'chsl', 'mts', 'gd', 'cpo', 'stenographer'],
    photo: {
      dimensionsCm: '3.5 × 4.5 cm',
      dimensionsPx: '413 × 531 px',
      widthPx: 413,
      heightPx: 531,
      minKB: 20,
      maxKB: 50,
      targetKB: 42,
      kbRangeLabel: '20–50 KB',
      background: 'Light / white background, no cap or spectacles',
      nameDateRequired: false,
      nameDateNote: 'Optional (enable Name & DOP if specified in notice)',
    },
    signature: {
      dimensionsCm: '4.0 × 2.0 cm',
      dimensionsPx: '472 × 236 px',
      widthPx: 472,
      heightPx: 236,
      minKB: 10,
      maxKB: 20,
      targetKB: 16,
      kbRangeLabel: '10–20 KB',
      inkAndPaper: 'Black or blue ink on pure white paper',
    },
  },
  {
    id: 'ibps-sbi',
    name: 'IBPS / SBI Banking',
    fullName: 'IBPS PO, Clerk, RRB & SBI Recruitment Portals',
    category: 'banking-rail',
    searchKeywords: ['ibps', 'sbi', 'po', 'clerk', 'so', 'bank', 'banking'],
    photo: {
      dimensionsCm: '4.5 × 3.5 cm',
      dimensionsPx: '200 × 230 px',
      widthPx: 200,
      heightPx: 230,
      minKB: 20,
      maxKB: 50,
      targetKB: 36,
      kbRangeLabel: '20–50 KB',
      background: 'Plain light-colored or white background',
      nameDateRequired: false,
      nameDateNote: 'Not required (keep photo border-free)',
    },
    signature: {
      dimensionsCm: '3.5 × 1.5 cm',
      dimensionsPx: '140 × 60 px',
      widthPx: 140,
      heightPx: 60,
      minKB: 10,
      maxKB: 20,
      targetKB: 15,
      kbRangeLabel: '10–20 KB',
      inkAndPaper: 'Black ink on white paper (avoid ALL CAPS)',
    },
  },
  {
    id: 'rrb',
    name: 'RRB Railway',
    fullName: 'Railway Recruitment Board (NTPC, Group D, ALP, JE)',
    category: 'banking-rail',
    searchKeywords: ['rrb', 'railway', 'ntpc', 'group d', 'alp', 'technician'],
    photo: {
      dimensionsCm: '3.5 × 4.5 cm',
      dimensionsPx: '320 × 412 px',
      widthPx: 320,
      heightPx: 412,
      minKB: 30,
      maxKB: 70,
      targetKB: 48,
      kbRangeLabel: '30–70 KB',
      background: 'Plain white background, clear front-facing portrait',
      nameDateRequired: false,
      nameDateNote: 'Optional unless specified in CEN notification',
    },
    signature: {
      dimensionsCm: '3.5 × 1.5 cm',
      dimensionsPx: '350 × 150 px',
      widthPx: 350,
      heightPx: 150,
      minKB: 30,
      maxKB: 70,
      targetKB: 42,
      kbRangeLabel: '30–70 KB',
      inkAndPaper: 'Running hand in black/blue ink on white paper',
    },
  },
  {
    id: 'neet-ug',
    name: 'NEET UG (NTA)',
    fullName: 'National Eligibility cum Entrance Test (Undergraduate)',
    category: 'entrance',
    searchKeywords: ['neet', 'ug', 'nta', 'medical', 'mbbs', 'postcard'],
    photo: {
      dimensionsCm: '3.5 × 4.5 cm',
      dimensionsPx: '413 × 531 px',
      widthPx: 413,
      heightPx: 531,
      minKB: 10,
      maxKB: 200,
      targetKB: 68,
      kbRangeLabel: '10–200 KB (68 KB target)',
      background: 'White background with 80% face visibility & ears visible',
      nameDateRequired: true,
      nameDateNote: 'Name & Date of Photo (DOP) strip mandatory at bottom',
    },
    signature: {
      dimensionsCm: '3.5 × 1.5 cm',
      dimensionsPx: '420 × 180 px',
      widthPx: 420,
      heightPx: 180,
      minKB: 4,
      maxKB: 30,
      targetKB: 20,
      kbRangeLabel: '4–30 KB (20 KB target)',
      inkAndPaper: 'Full running handwriting in black ink on white paper',
    },
  },
  {
    id: 'jee-main',
    name: 'JEE Main (NTA)',
    fullName: 'Joint Entrance Examination (Main) — B.E./B.Tech & B.Arch',
    category: 'entrance',
    searchKeywords: ['jee', 'main', 'nta', 'iit', 'nit', 'engineering', 'btech'],
    photo: {
      dimensionsCm: '3.5 × 4.5 cm',
      dimensionsPx: '413 × 531 px',
      widthPx: 413,
      heightPx: 531,
      minKB: 10,
      maxKB: 300,
      targetKB: 55,
      kbRangeLabel: '10–300 KB (55 KB target)',
      background: 'White background, 80% face coverage without mask',
      nameDateRequired: false,
      nameDateNote: 'Recommended if requested; clear face without spectacles',
    },
    signature: {
      dimensionsCm: '3.5 × 1.5 cm',
      dimensionsPx: '420 × 180 px',
      widthPx: 420,
      heightPx: 180,
      minKB: 4,
      maxKB: 30,
      targetKB: 18,
      kbRangeLabel: '4–30 KB (18 KB target)',
      inkAndPaper: 'Black ink on clean white paper',
    },
  },
  {
    id: 'wbpsc',
    name: 'WBPSC',
    fullName: 'West Bengal Public Service Commission (WBCS, Clerkship, Misc)',
    category: 'state-id',
    searchKeywords: ['wbpsc', 'wbcs', 'west bengal', 'clerkship', 'miscellaneous', 'psc'],
    photo: {
      dimensionsCm: '3.5 × 4.5 cm',
      dimensionsPx: '413 × 531 px',
      widthPx: 413,
      heightPx: 531,
      minKB: 20,
      maxKB: 100,
      targetKB: 45,
      kbRangeLabel: '20–100 KB (45 KB target)',
      background: 'Light or white background, recent color photograph',
      nameDateRequired: false,
      nameDateNote: 'Optional unless mentioned in specific WBPSC notice',
    },
    signature: {
      dimensionsCm: '6.0 × 2.0 cm',
      dimensionsPx: '450 × 150 px',
      widthPx: 450,
      heightPx: 150,
      minKB: 10,
      maxKB: 20,
      targetKB: 16,
      kbRangeLabel: '10–20 KB',
      inkAndPaper: 'Black/blue ink on plain white paper',
    },
  },
  {
    id: 'pan-passport',
    name: 'PAN / Passport',
    fullName: 'NSDL / UTIITSL PAN Card & Passport Seva Online',
    category: 'state-id',
    searchKeywords: ['pan', 'nsdl', 'uti', 'utiitsl', 'passport', 'seva', 'kyc'],
    photo: {
      dimensionsCm: '3.5 × 2.5 cm (PAN)',
      dimensionsPx: '295 × 413 px',
      widthPx: 295,
      heightPx: 413,
      minKB: 15,
      maxKB: 50,
      targetKB: 38,
      kbRangeLabel: '20–50 KB (<50 KB)',
      background: 'Plain white background, 200 DPI sharp portrait',
      nameDateRequired: false,
      nameDateNote: 'Not required (keep face centered on white background)',
    },
    signature: {
      dimensionsCm: '2.0 × 4.5 cm',
      dimensionsPx: '420 × 180 px',
      widthPx: 420,
      heightPx: 180,
      minKB: 10,
      maxKB: 50,
      targetKB: 22,
      kbRangeLabel: '10–50 KB (22 KB target)',
      inkAndPaper: 'Black ink on white unruled paper (600 DPI crisp)',
    },
  },
];

export function getExamPortalPresetById(id: string | null | undefined): ExamPortalPreset | null {
  if (!id) return null;
  return INDIAN_EXAM_PRESETS.find((p) => p.id === id) ?? null;
}
