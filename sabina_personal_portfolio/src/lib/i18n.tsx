// Jazyk webu na straně komponent (valecms 2.0.0-beta.20, docs/I18N.md §8a).
//
// Obsah ze Studia chodí přeložený sám (stránky čtou s `lang`) — tohle je jen
// pro texty natvrdo v kódu (menu, lišty, aria popisky, hlášky formuláře) a pro
// to, aby komponenta věděla, v jakém jazyce je stránka.
//
//   const t = useT()
//   t({ cs: "O mně", en: "About me" })
//
// Jazyk určuje stránka: `pages/[lang]/…` ho vrací v `globals.language`
// (src/lib/site/globals.ts) a `_app` ho rozdá přes `LangProvider`. Adresa se
// nemění — `/about` je `/about` v obou jazycích, jazyk nese cookie
// `valecms-lang` a proxy (src/proxy.ts) podle ní vybere skrytou stránku.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/router";

export type Lang = "cs" | "en";

/** Výchozí jazyk = základní řádek dokumentů ve Studiu. */
export const DEFAULT_LANG: Lang = "cs";

/** Text v obou jazycích. Chybějící `en` padá na češtinu (jako obsah ze Studia). */
export type Pair<T = string> = { cs: T; en?: T };

/** Co nabídnout v otázce na jazyk a v přepínači (`getSiteLanguages()`). */
export type SiteLanguages = { current: Lang; codes: string[] };

export const isLang = (value: unknown): value is Lang => value === "cs" || value === "en";

/** Bez hooku — pro funkce mimo komponenty (formátování, validace). */
export const pick = <T,>(lang: Lang, pair: Pair<T>): T => (lang === "en" && pair.en !== undefined ? pair.en : pair.cs);

/**
 * `synced`: hodnota přišla ze stránky (globals), ne jen odhadem z routy.
 * Okna, která na jazyk čekají (lišta cookies), se podle toho rozhodují.
 */
type LangValue = { lang: Lang; codes: string[]; synced: boolean };

const LangContext = createContext<LangValue>({ lang: DEFAULT_LANG, codes: [DEFAULT_LANG], synced: false });
const SyncContext = createContext<(value: LangValue) => void>(() => {});

/**
 * Vnější poskytovatel — v `withStudio(App, { providers })`. Chrome webu
 * (lišta cookies, otázka na pohyb, preloader) stojí VEDLE `App`, ne v něm, a
 * pageProps nevidí. Do té doby, než `App` pošle jazyk stránky, odhadne ho
 * z parametru routy (`query.lang` stránek v pages/[lang]).
 */
export function LangRoot({ children }: { children: ReactNode }) {
  const { query } = useRouter();
  const routeLang = isLang(query.lang) ? query.lang : DEFAULT_LANG;
  const [synced, setSynced] = useState<LangValue | null>(null);
  const value = useMemo(() => synced ?? { lang: routeLang, codes: [DEFAULT_LANG], synced: false }, [synced, routeLang]);
  return (
    <SyncContext.Provider value={setSynced}>
      <LangContext.Provider value={value}>{children}</LangContext.Provider>
    </SyncContext.Provider>
  );
}

/**
 * Vnitřní poskytovatel — v `App` kolem stránky, s jazykem z pageProps.
 * Zároveň ho pošle nahoru do `LangRoot`, ať ho chrome vidí taky.
 * `codes` = jazyky, které web nabízí (build ∩ zapnuté v Nastavení).
 */
export function LangProvider({ lang, codes, children }: { lang: Lang; codes: string[]; children: ReactNode }) {
  const sync = useContext(SyncContext);
  const key = codes.join(",");
  // `codes` drží `key` — pole může přijít při každém renderu nové.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const value = useMemo(() => ({ lang, codes, synced: true }), [lang, key]);
  useEffect(() => sync(value), [sync, value]);
  return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
}

export const useLang = () => useContext(LangContext).lang;

/** Jazyky k nabídnutí (otázka na jazyk, přepínač). */
export const useSiteLanguages = () => useContext(LangContext).codes;

/** Přišel už jazyk ze stránky? Do té doby je `useSiteLanguages()` jen odhad. */
export const useLanguageSynced = () => useContext(LangContext).synced;

/** `t({ cs, en })` v jazyce stránky. */
export function useT() {
  const lang = useLang();
  return useCallback(<T,>(pair: Pair<T>) => pick(lang, pair), [lang]);
}

/**
 * Cesta stránky bez skryté složky jazyka: `/[lang]` → `/`,
 * `/[lang]/projects` → `/projects`. `router.pathname` je vzor routy, a ten od
 * přesunu stránek do `pages/[lang]` začíná `/[lang]` — všechno, co se ptá
 * „jsem na úvodní stránce?", se musí ptát tímhle.
 */
export const pagePath = (pathname: string | null | undefined) => {
  const path = pathname ?? "";
  if (path === "/[lang]") return "/";
  return path.startsWith("/[lang]/") ? path.slice("/[lang]".length) : path;
};

/**
 * Viditelná adresa z `router.asPath`: při statickém generování je to skutečná
 * stránka (`/en/about`), v prohlížeči adresa z řádku (`/about`). Kanonická
 * adresa a og:url musí být ta viditelná — `/cs/about` jako kanonická by
 * vyhledávačům ukázala jinou stránku než tu, kterou indexují.
 */
export const visiblePath = (asPath: string | null | undefined) => {
  const path = (asPath ?? "/").split(/[?#]/)[0] || "/";
  const [, head, ...rest] = path.split("/");
  if (!isLang(head)) return path;
  const tail = rest.join("/");
  return tail ? `/${tail}` : "/";
};

/** `pagePath(router.pathname)` jako hook. */
export const usePagePath = () => pagePath(useRouter().pathname);

/** Čísla a data v jazyce stránky (`cs-CZ` / `en-US`). */
export const localeOf = (lang: Lang) => (lang === "en" ? "en-US" : "cs-CZ");
