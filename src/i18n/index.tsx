import React, { createContext, useContext, useState, useCallback, useMemo } from 'react';
import en from './en.json';
import hi from './hi.json';

export type Locale = 'en' | 'hi';

type Dict = typeof en;

const dicts: Record<Locale, Dict> = { en, hi };

interface I18nContextValue {
  locale: Locale;
  setLocale: (loc: Locale) => void;
  t: (path: string) => string;
  pick: (enText: string | null | undefined, hiText?: string | null) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

function resolvePath(obj: unknown, path: string): string {
  const parts = path.split('.');
  let cur: unknown = obj;
  for (const p of parts) {
    if (cur && typeof cur === 'object' && p in cur) {
      cur = (cur as Record<string, unknown>)[p];
    } else {
      return path;
    }
  }
  return typeof cur === 'string' ? cur : path;
}

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(() => {
    const saved = typeof window !== 'undefined' ? window.localStorage.getItem('quizom_locale') : null;
    return saved === 'hi' ? 'hi' : 'en';
  });

  const setLocale = useCallback((loc: Locale) => {
    setLocaleState(loc);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('quizom_locale', loc);
    }
  }, []);

  const t = useCallback((path: string) => resolvePath(dicts[locale], path), [locale]);

  const pick = useCallback(
    (enText: string | null | undefined, hiText?: string | null) => {
      if (locale === 'hi' && hiText && hiText.trim().length > 0) {
        return hiText;
      }
      return enText ?? '';
    },
    [locale],
  );

  const value = useMemo(() => ({ locale, setLocale, t, pick }), [locale, setLocale, t, pick]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n must be used inside I18nProvider');
  }
  return ctx;
}
