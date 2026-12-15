export type ToolId =
  | 'compressor'
  | 'exam-kit'
  | 'images-to-pdf'
  | 'merge-split-pdf'
  | 'social-cropper';

export type NavTab = 'all' | 'exam' | 'pdf' | 'privacy';

export type ToolCategory = 'image' | 'exam' | 'pdf' | 'social';

export interface ToolMeta {
  id: ToolId;
  title: string;
  shortTitle: string;
  description: string;
  category: ToolCategory;
  metaLabel: string;
  tab: Exclude<NavTab, 'all' | 'privacy'> | 'all';
}

export const TOOLS_CATALOG: ToolMeta[] = [
  {
    id: 'compressor',
    title: 'Smart Image Compressor',
    shortTitle: 'Image Compressor',
    description: 'Shrink JPG, PNG & WebP by quality slider or exact KB target with split comparison and bulk ZIP.',
    category: 'image',
    metaLabel: 'Exact KB · Bulk ZIP',
    tab: 'all',
  },
  {
    id: 'exam-kit',
    title: 'Indian Exam Photo & Signature Kit',
    shortTitle: 'Exam Photo & Sign',
    description: 'One-tap Passport (20–50 KB), Signature (10–20 KB), Name & Date strip, and white paper fixer.',
    category: 'exam',
    metaLabel: 'SSC · UPSC · PAN',
    tab: 'exam',
  },
  {
    id: 'images-to-pdf',
    title: 'Images to PDF',
    shortTitle: 'Images to PDF',
    description: 'Combine photos & certificates into one PDF with reordering and <500 KB / <1 MB size limits.',
    category: 'pdf',
    metaLabel: 'Reorder · Size Cap',
    tab: 'pdf',
  },
  {
    id: 'merge-split-pdf',
    title: 'Merge & Split PDF',
    shortTitle: 'Merge & Split PDF',
    description: 'Merge multiple PDFs together or extract specific page ranges locally with zero server upload.',
    category: 'pdf',
    metaLabel: 'Merge · Page Range',
    tab: 'pdf',
  },
  {
    id: 'social-cropper',
    title: 'Social Cropper & Format Converter',
    shortTitle: 'Social & Convert',
    description: 'Convert JPG, PNG & WebP or frame for 4:5, 9:16, 16:9, 1:1 with No-Crop blurred backdrop.',
    category: 'social',
    metaLabel: '4:5 · 9:16 · WebP',
    tab: 'all',
  },
];
