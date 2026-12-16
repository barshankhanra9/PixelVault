import React from 'react';
import {
  ArrowUpRight,
  Crop,
  FileArchive,
  FileImage,
  FilePlus2,
  Files,
  GraduationCap,
  Images,
  ShieldCheck,
} from 'lucide-react';
import { ToolCategory, ToolId, ToolMeta } from '../types/tools';

interface ToolCardProps {
  tool: ToolMeta;
  featured?: boolean;
  fullWidthMobile?: boolean;
  onOpen: (id: ToolId) => void;
}

const CATEGORY_STYLES: Record<
  ToolCategory,
  { badge: string; hoverBorder: string; accentText: string }
> = {
  image: {
    badge: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/25',
    hoverBorder: 'hover:border-emerald-500/50',
    accentText: 'text-emerald-600 dark:text-emerald-400',
  },
  exam: {
    badge: 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/25',
    hoverBorder: 'hover:border-amber-500/50',
    accentText: 'text-amber-600 dark:text-amber-400',
  },
  pdf: {
    badge: 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/25',
    hoverBorder: 'hover:border-rose-500/50',
    accentText: 'text-rose-600 dark:text-rose-400',
  },
  social: {
    badge: 'bg-violet-500/15 text-violet-600 dark:text-violet-400 border-violet-500/25',
    hoverBorder: 'hover:border-violet-500/50',
    accentText: 'text-violet-600 dark:text-violet-400',
  },
};

function ToolIcon({ id }: { id: ToolId }) {
  switch (id) {
    case 'compressor':
      return <FileImage className="w-5 h-5" />;
    case 'exam-kit':
      return <GraduationCap className="w-5 h-5" />;
    case 'images-to-pdf':
      return <FilePlus2 className="w-5 h-5" />;
    case 'merge-split-pdf':
      return <Files className="w-5 h-5" />;
    case 'pdf-compressor':
      return <FileArchive className="w-5 h-5" />;
    case 'pdf-to-images':
      return <Images className="w-5 h-5" />;
    case 'social-cropper':
      return <Crop className="w-5 h-5" />;
    case 'watermark-privacy':
      return <ShieldCheck className="w-5 h-5" />;
  }
}

export const ToolCard: React.FC<ToolCardProps> = ({
  tool,
  featured = false,
  fullWidthMobile = false,
  onOpen,
}) => {
  const styles = CATEGORY_STYLES[tool.category];

  const spanClass = featured
    ? 'col-span-2 lg:col-span-2'
    : fullWidthMobile
    ? 'col-span-2 lg:col-span-1'
    : 'col-span-1';

  return (
    <a
      href={tool.path}
      onClick={(e) => {
        if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
          e.preventDefault();
          onOpen(tool.id);
        }
      }}
      className={`group text-left rounded-2xl p-4 sm:p-5 bg-white dark:bg-[#131A2A] border border-slate-200/90 dark:border-slate-800/90 ${styles.hoverBorder} transition-all duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 flex flex-col justify-between gap-4 ${spanClass}`}
    >
      <div className="flex items-start justify-between gap-2 w-full">
        <div
          className={`w-10 h-10 sm:w-11 sm:h-11 rounded-xl border flex items-center justify-center shrink-0 ${styles.badge}`}
        >
          <ToolIcon id={tool.id} />
        </div>
        <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-200 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 shrink-0" />
      </div>

      <div className="space-y-1.5">
        <h3 className="font-display font-bold text-sm sm:text-base text-slate-900 dark:text-slate-100 leading-snug">
          {tool.title}
        </h3>
        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-3">
          {tool.description}
        </p>
      </div>

      <div className="pt-1 border-t border-slate-100 dark:border-slate-800/70 flex items-center justify-between text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400">
        <span>{tool.metaLabel}</span>
        <span className={`${styles.accentText} font-semibold hidden sm:inline`}>Open</span>
      </div>
    </a>
  );
};
