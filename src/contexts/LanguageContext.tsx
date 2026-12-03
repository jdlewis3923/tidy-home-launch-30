import { createContext, useContext, useState, ReactNode, useCallback, useEffect } from "react";

type Language = "en" | "es";

let translations: Record<string, string> | null = null;
let translationRequest: Promise<void> | null = null;
function loadSpanish() {
  if (!translationRequest) translationRequest = import('./translations-es').then(module => { translations = module.default; });
  return translationRequest;
}





interface LanguageContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (text: string) => string;
}

const LanguageContext = createContext<LanguageContextType>({
  language: "en",
  setLanguage: () => {},
  t: (text) => text,
});

export const useLanguage = () => useContext(LanguageContext);

const STORAGE_KEY = "tidy.lang";

/**
 * Resolve the initial language. Order of precedence:
 *   1. ?lang=es / ?lang=en in the current URL (lets us share localized links)
 *   2. localStorage (so the toggle persists across page navigations + reloads)
 *   3. browser language (navigator.language → es if it starts with "es")
 *   4. fallback to "en"
 *
 * The URL param wins so a user clicking a /house-cleaning?lang=es link from
 * a Spanish-speaking neighbor lands in Spanish even if their browser is in EN.
 */
const resolveInitialLanguage = (): Language => {
  if (typeof window === "undefined") return "en";
  try {
    const params = new URLSearchParams(window.location.search);
    const fromUrl = params.get("lang");
    if (fromUrl === "es" || fromUrl === "en") return fromUrl;
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === "es" || stored === "en") return stored;
    const browserLang = navigator.language || (navigator as any).userLanguage || "en";
    return browserLang.startsWith("es") ? "es" : "en";
  } catch {
    return "en";
  }
};

export const LanguageProvider = ({ children }: { children: ReactNode }) => {
  const [language, setLanguageState] = useState<Language>(resolveInitialLanguage);

  // Persist preference + mirror to the URL so it survives pages + can be linked.
  // We rewrite the URL with replaceState (no history entry) — React Router
  // never re-renders on this because the path is unchanged.
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(STORAGE_KEY, language);
      const url = new URL(window.location.href);
      const current = url.searchParams.get("lang");
      // Only write ?lang= when ES (keep EN URLs clean — EN is the default).
      if (language === "es" && current !== "es") {
        url.searchParams.set("lang", "es");
        window.history.replaceState(null, "", url.toString());
      } else if (language === "en" && current) {
        url.searchParams.delete("lang");
        window.history.replaceState(null, "", url.toString());
      }
      // Sync <html lang> for SEO + Google Ads Quality Score on Spanish bids.
      if (typeof document !== "undefined") {
        document.documentElement.lang = language;
      }
    } catch {
      /* no-op */
    }
  }, [language]);

  const setLanguage = useCallback((lang: Language) => setLanguageState(lang), []);

  if (language === 'es' && !translations) throw loadSpanish();

  const t = useCallback(
    (text: string): string => {
      if (language === "en") return text;
      return translations?.[text] || text;
    },
    [language],
  );

  return <LanguageContext.Provider value={{ language, setLanguage, t }}>{children}</LanguageContext.Provider>;
};
