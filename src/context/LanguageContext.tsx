import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { AppLang, TRANSLATIONS, TranslationDict } from '../i18n/translations';

const STORAGE_KEY = 'pixelvault_lang';

interface LanguageContextValue {
  lang: AppLang;
  setLang: (next: AppLang) => void;
  t: TranslationDict;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

function readSavedLang(): AppLang {
  if (typeof window === 'undefined') return 'en';
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === 'hi' || raw === 'bn' || raw === 'en') {
      return raw;
    }
  } catch {
    // ignore storage access issues
  }
  return 'en';
}

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<AppLang>(readSavedLang);

  const setLang = useCallback((next: AppLang) => {
    setLangState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore storage quota errors
    }
  }, []);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = lang;
    }
  }, [lang]);

  return (
    <LanguageContext.Provider
      value={{
        lang,
        setLang,
        t: TRANSLATIONS[lang],
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
};

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return ctx;
}
