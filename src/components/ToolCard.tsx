import React from 'react';
import {
  ArrowUpRight,
  CreditCard,
  Crop,
  FileArchive,
  FileImage,
  FilePlus2,
  Files,
  FolderArchive,
  GraduationCap,
  Images,
  Layers,
  QrCode,
  ScanLine,
  ShieldCheck,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { ToolCategory, ToolId, ToolMeta } from '../types/tools';

interface ToolCardProps {
  tool: ToolMeta;
  onOpen: (id: ToolId) => void;
}

const CATEGORY_STYLES: Record<
  ToolCategory,
  {
    badge: string;
    hoverBorder: string;
    accentText: string;
    cornerGlow: string;
  }
> = {
  image: {
    badge: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/25',
    hoverBorder: 'hover:border-emerald-500/50 hover:shadow-emerald-500/10',
    accentText: 'text-emerald-600 dark:text-emerald-400',
    cornerGlow: 'from-emerald-500/14 via-emerald-500/4 to-transparent',
  },
  exam: {
    badge: 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/25',
    hoverBorder: 'hover:border-amber-500/50 hover:shadow-amber-500/10',
    accentText: 'text-amber-600 dark:text-amber-400',
    cornerGlow: 'from-amber-500/14 via-amber-500/4 to-transparent',
  },
  pdf: {
    badge: 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/25',
    hoverBorder: 'hover:border-rose-500/50 hover:shadow-rose-500/10',
    accentText: 'text-rose-600 dark:text-rose-400',
    cornerGlow: 'from-rose-500/14 via-rose-500/4 to-transparent',
  },
  social: {
    badge: 'bg-violet-500/15 text-violet-600 dark:text-violet-400 border-violet-500/25',
    hoverBorder: 'hover:border-violet-500/50 hover:shadow-violet-500/10',
    accentText: 'text-violet-600 dark:text-violet-400',
    cornerGlow: 'from-violet-500/14 via-violet-500/4 to-transparent',
  },
};

function ToolIcon({ id }: { id: ToolId }) {
  switch (id) {
    case 'compressor':
      return <FileImage className="w-5 h-5" />;
    case 'exam-kit':
      return <GraduationCap className="w-5 h-5" />;
    case 'doc-scanner':
      return <ScanLine className="w-5 h-5" />;
    case 'id-card-merger':
      return <CreditCard className="w-5 h-5" />;
    case 'images-to-pdf':
      return <FilePlus2 className="w-5 h-5" />;
    case 'merge-split-pdf':
      return <Files className="w-5 h-5" />;
    case 'organize-pdf':
      return <Layers className="w-5 h-5" />;
    case 'pdf-compressor':
      return <FileArchive className="w-5 h-5" />;
    case 'pdf-to-images':
      return <Images className="w-5 h-5" />;
    case 'qr-studio':
      return <QrCode className="w-5 h-5" />;
    case 'social-cropper':
      return <Crop className="w-5 h-5" />;
    case 'watermark-privacy':
      return <ShieldCheck className="w-5 h-5" />;
    case 'bulk-renamer':
      return <FolderArchive className="w-5 h-5" />;
  }
}

export const ToolCard: React.FC<ToolCardProps> = ({ tool, onOpen }) => {
  const { t } = useLanguage();
  const styles = CATEGORY_STYLES[tool.category];
  const localized = t.tools[tool.id];
  const displayTitle = localized?.title ?? tool.title;
  const displayDesc = localized?.description ?? tool.description;
  const displayMeta = localized?.metaLabel ?? tool.metaLabel;

  return (
    <a
      href={tool.path}
      onClick={(e) => {
        if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
          e.preventDefault();
          onOpen(tool.id);
        }
      }}
      className={`group relative overflow-hidden text-left rounded-2xl p-3.5 sm:p-5 bg-white dark:bg-[#131A2A] border border-slate-200/90 dark:border-slate-800/90 ${styles.hoverBorder} shadow-sm hover:shadow-lg hover:-translate-y-0.5 active:scale-[0.98] transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 flex flex-col justify-between gap-3.5 sm:gap-4`}
    >
      {/* Subtle radial corner tint matching tool category */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute -top-10 -right-10 w-36 h-36 rounded-full bg-gradient-to-bl ${styles.cornerGlow} blur-2xl opacity-75 group-hover:opacity-100 transition-opacity`}
      />

      <div className="relative flex items-start justify-between gap-2 w-full">
        <div
          className={`w-10 h-10 sm:w-11 sm:h-11 rounded-xl border flex items-center justify-center shrink-0 ${styles.badge}`}
        >
          <ToolIcon id={tool.id} />
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {tool.badge && (
            <span
              className={`px-2 py-0.5 rounded-md font-mono text-[10px] font-bold tracking-wider uppercase border ${
                tool.badge === 'POPULAR'
                  ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                  : 'bg-indigo-500/12 text-indigo-700 dark:text-indigo-300 border-indigo-500/30'
              }`}
            >
              {tool.badge}
            </span>
          )}
          <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-200 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 shrink-0" />
        </div>
      </div>

      <div className="relative space-y-1.5">
        <h3 className="font-display font-bold text-sm sm:text-base text-slate-900 dark:text-slate-100 leading-snug">
          {displayTitle}
        </h3>
        <p className="text-xs sm:text-[13px] text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-3">
          {displayDesc}
        </p>
      </div>

      <div className="relative pt-2 border-t border-slate-100 dark:border-slate-800/70 flex items-center justify-between gap-2 text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400">
        <span className="truncate">{displayMeta}</span>
        <span className={`${styles.accentText} font-semibold hidden sm:inline shrink-0`}>
          {t.card.open}
        </span>
      </div>
    </a>
  );
};
