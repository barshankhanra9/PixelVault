import React from 'react';
import {
  ArrowUpRight,
  CreditCard,
  Crop,
  Eraser,
  EyeOff,
  FileArchive,
  FileImage,
  FilePlus2,
  Files,
  FolderArchive,
  GraduationCap,
  Images,
  KeyRound,
  Layers,
  PenTool,
  QrCode,
  ScanLine,
  ShieldCheck,
  Stamp,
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
    iconBox: string;
    accentText: string;
  }
> = {
  image: {
    iconBox: 'bg-emerald-500/[0.12] text-emerald-600 dark:text-emerald-400',
    accentText: 'text-emerald-600 dark:text-emerald-400',
  },
  exam: {
    iconBox: 'bg-amber-500/[0.12] text-amber-600 dark:text-amber-400',
    accentText: 'text-amber-600 dark:text-amber-400',
  },
  pdf: {
    iconBox: 'bg-rose-500/[0.12] text-rose-600 dark:text-rose-400',
    accentText: 'text-rose-600 dark:text-rose-400',
  },
  social: {
    iconBox: 'bg-violet-500/[0.12] text-violet-600 dark:text-violet-400',
    accentText: 'text-violet-600 dark:text-violet-400',
  },
};

function ToolIcon({ id }: { id: ToolId }) {
  const iconProps = { className: 'w-5 h-5', strokeWidth: 1.75 };
  switch (id) {
    case 'compressor':
      return <FileImage {...iconProps} />;
    case 'bg-remover':
      return <Eraser {...iconProps} />;
    case 'exam-kit':
      return <GraduationCap {...iconProps} />;
    case 'doc-scanner':
      return <ScanLine {...iconProps} />;
    case 'id-card-merger':
      return <CreditCard {...iconProps} />;
    case 'images-to-pdf':
      return <FilePlus2 {...iconProps} />;
    case 'merge-split-pdf':
      return <Files {...iconProps} />;
    case 'organize-pdf':
      return <Layers {...iconProps} />;
    case 'pdf-compressor':
      return <FileArchive {...iconProps} />;
    case 'pdf-to-images':
      return <Images {...iconProps} />;
    case 'pdf-password':
      return <KeyRound {...iconProps} />;
    case 'sign-pdf':
      return <PenTool {...iconProps} />;
    case 'pdf-stamp':
      return <Stamp {...iconProps} />;
    case 'qr-studio':
      return <QrCode {...iconProps} />;
    case 'social-cropper':
      return <Crop {...iconProps} />;
    case 'watermark-privacy':
      return <ShieldCheck {...iconProps} />;
    case 'blur-redact':
      return <EyeOff {...iconProps} />;
    case 'bulk-renamer':
      return <FolderArchive {...iconProps} />;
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
      className="group relative text-left rounded-2xl p-4 sm:p-5 bg-white dark:bg-[#111623] border border-[#E2E8F0] dark:border-white/[0.08] shadow-sm dark:shadow-none hover:bg-slate-50/70 dark:hover:bg-[#182032] hover:border-slate-300 dark:hover:border-white/[0.16] hover:-translate-y-0.5 active:scale-[0.98] transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 flex flex-col justify-between gap-4"
    >
      <div className="flex items-start justify-between gap-2 w-full">
        <div
          className={`w-10 h-10 sm:w-11 sm:h-11 rounded-[12px] flex items-center justify-center shrink-0 ${styles.iconBox}`}
        >
          <ToolIcon id={tool.id} />
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {tool.badge && (
            <span className="px-2 py-0.5 rounded-md font-mono text-[10px] font-semibold tracking-wider uppercase bg-emerald-500/[0.12] text-emerald-700 dark:text-emerald-300">
              {tool.badge}
            </span>
          )}
          <ArrowUpRight
            className="w-4 h-4 text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-200 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 shrink-0"
            strokeWidth={1.75}
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <h3 className="font-display font-bold text-sm sm:text-base tracking-[-0.025em] text-slate-900 dark:text-slate-100 leading-snug">
          {displayTitle}
        </h3>
        <p className="text-xs sm:text-[13px] text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-3">
          {displayDesc}
        </p>
      </div>

      <div className="pt-2.5 border-t border-[#E2E8F0]/80 dark:border-white/[0.06] flex items-center justify-between gap-2 text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400">
        <span className="truncate">{displayMeta}</span>
        <span className={`${styles.accentText} font-semibold hidden sm:inline shrink-0`}>
          {t.card.open}
        </span>
      </div>
    </a>
  );
};
