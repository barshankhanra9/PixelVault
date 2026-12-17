import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, PenTool, Search, UserSquare2, X } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import {
  ExamPortalCategory,
  ExamPortalPreset,
  INDIAN_EXAM_PRESETS,
} from '../data/examPresets';

const TRANSITION_EASE = [0.22, 1, 0.36, 1] as const;

interface ExamPresetsViewProps {
  onUsePreset: (preset: ExamPortalPreset) => void;
}

type CategoryFilter = 'all' | ExamPortalCategory;

export const ExamPresetsView: React.FC<ExamPresetsViewProps> = ({ onUsePreset }) => {
  const { t } = useLanguage();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<CategoryFilter>('all');

  const filterChips: { id: CategoryFilter; label: string }[] = [
    { id: 'all', label: t.examPresetsPage.filterAll },
    { id: 'central', label: t.examPresetsPage.filterCentral },
    { id: 'banking-rail', label: t.examPresetsPage.filterBankingRail },
    { id: 'entrance', label: t.examPresetsPage.filterEntrance },
    { id: 'state-id', label: t.examPresetsPage.filterStateId },
  ];

  const filteredPresets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return INDIAN_EXAM_PRESETS.filter((preset) => {
      if (category !== 'all' && preset.category !== category) return false;
      if (!q) return true;
      const haystack = [
        preset.name,
        preset.fullName,
        preset.photo.kbRangeLabel,
        preset.photo.dimensionsCm,
        preset.signature.kbRangeLabel,
        ...preset.searchKeywords,
      ]
        .join(' ')
        .toLowerCase();
      return q.split(/\s+/).every((token) => haystack.includes(token));
    });
  }, [search, category]);

  return (
    <div className="space-y-6">
      {/* Header & Search Card */}
      <section className="rounded-2xl border border-[#E2E8F0] dark:border-white/[0.08] bg-white dark:bg-[#111623] px-5 py-6 sm:px-7 sm:py-7 shadow-sm dark:shadow-none space-y-5">
        <div className="space-y-1.5 max-w-2xl">
          <h1 className="font-display font-extrabold text-xl sm:text-3xl tracking-[-0.025em] text-slate-900 dark:text-white text-balance">
            {t.examPresetsPage.title}
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            {t.examPresetsPage.subtitle}
          </p>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-1">
          <div className="relative w-full lg:max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.examPresetsPage.searchPlaceholder}
              aria-label={t.examPresetsPage.searchPlaceholder}
              className="w-full min-h-[42px] rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] pl-10 pr-9 py-2 text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/70 transition-shadow"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div
            role="tablist"
            aria-label="Filter exam portals"
            className="inline-flex items-center gap-1 rounded-xl border border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090D16] p-1 overflow-x-auto no-scrollbar max-w-full"
          >
            {filterChips.map((chip) => {
              const selected = category === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setCategory(chip.id)}
                  className={`relative min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors active:scale-[0.98] shrink-0 ${
                    selected
                      ? 'text-slate-950'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {selected && (
                    <motion.span
                      layoutId="exam-filter-pill"
                      transition={{ duration: 0.24, ease: TRANSITION_EASE }}
                      className="absolute inset-0 rounded-lg bg-amber-500 shadow-xs"
                    />
                  )}
                  <span className="relative z-10">{chip.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Portal Grid */}
      {filteredPresets.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredPresets.map((preset) => (
            <article
              key={preset.id}
              className="rounded-2xl bg-white dark:bg-[#111623] border border-[#E2E8F0] dark:border-white/[0.08] p-4 sm:p-5 flex flex-col justify-between gap-4 shadow-sm dark:shadow-none hover:border-slate-300 dark:hover:border-white/[0.16] transition-colors"
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="font-display font-bold text-base sm:text-lg text-slate-900 dark:text-white leading-snug">
                      {preset.name}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                      {preset.fullName}
                    </p>
                  </div>
                  <span className="font-mono text-[11px] font-semibold text-amber-600 dark:text-amber-400 whitespace-nowrap shrink-0">
                    {preset.photo.nameDateRequired
                      ? t.examPresetsPage.required
                      : t.examPresetsPage.optional}
                  </span>
                </div>

                {/* Clean hairline spec table (no nested card sandwiches) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-100 dark:border-slate-800/80">
                  {/* Photo Rules */}
                  <div className="space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                      <UserSquare2 className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                      <span>{t.examPresetsPage.photoRules}</span>
                    </div>
                    <dl className="space-y-1 text-xs text-slate-600 dark:text-slate-400">
                      <div className="flex justify-between gap-2">
                        <dt className="text-slate-500 dark:text-slate-500">
                          {t.examPresetsPage.dimensions}:
                        </dt>
                        <dd className="font-mono font-medium text-slate-800 dark:text-slate-200 text-right tabular-nums">
                          {preset.photo.dimensionsCm} · {preset.photo.dimensionsPx}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="text-slate-500 dark:text-slate-500">
                          {t.examPresetsPage.fileSize}:
                        </dt>
                        <dd className="font-mono font-semibold text-amber-600 dark:text-amber-400 text-right tabular-nums">
                          {preset.photo.kbRangeLabel}
                        </dd>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed pt-0.5">
                        {preset.photo.background}
                      </p>
                    </dl>
                  </div>

                  {/* Signature Rules */}
                  <div className="space-y-2 sm:border-l sm:border-slate-100 dark:sm:border-slate-800/80 sm:pl-4">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                      <PenTool className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      <span>{t.examPresetsPage.signatureRules}</span>
                    </div>
                    <dl className="space-y-1 text-xs text-slate-600 dark:text-slate-400">
                      <div className="flex justify-between gap-2">
                        <dt className="text-slate-500 dark:text-slate-500">
                          {t.examPresetsPage.dimensions}:
                        </dt>
                        <dd className="font-mono font-medium text-slate-800 dark:text-slate-200 text-right tabular-nums">
                          {preset.signature.dimensionsCm} · {preset.signature.dimensionsPx}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="text-slate-500 dark:text-slate-500">
                          {t.examPresetsPage.fileSize}:
                        </dt>
                        <dd className="font-mono font-semibold text-emerald-600 dark:text-emerald-400 text-right tabular-nums">
                          {preset.signature.kbRangeLabel}
                        </dd>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed pt-0.5">
                        {preset.signature.inkAndPaper}
                      </p>
                    </dl>
                  </div>
                </div>

                {preset.leftThumb && (
                  <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      Left Thumb Impression:
                    </span>
                    <span className="font-mono text-slate-700 dark:text-slate-300 tabular-nums">
                      {preset.leftThumb.dimensionsPx} ·{' '}
                      <span className="font-semibold text-amber-600 dark:text-amber-400">
                        {preset.leftThumb.kbRangeLabel}
                      </span>
                    </span>
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-3">
                <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {t.examPresetsPage.nameDate}: {preset.photo.nameDateNote}
                </span>
                <button
                  type="button"
                  onClick={() => onUsePreset(preset)}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 transition-all active:scale-95 whitespace-nowrap shrink-0"
                >
                  <span>{t.examPresetsPage.usePreset}</span>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                </button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="rounded-2xl bg-white dark:bg-[#111623] border border-[#E2E8F0] dark:border-white/[0.08] shadow-sm dark:shadow-none p-8 text-center space-y-3">
          <p className="font-display font-bold text-base text-slate-900 dark:text-white">
            {t.examPresetsPage.noResults}
          </p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setCategory('all');
            }}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs sm:text-sm transition-all active:scale-95"
          >
            {t.hero.resetFilters}
          </button>
        </div>
      )}
    </div>
  );
};
