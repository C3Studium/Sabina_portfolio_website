// Volba jazyka na webu — v hlavičce a přepínač (valecms 2.0.0-beta.22,
// docs/I18N.md §8a). Mechanika je v knihovně (`@c3studium/valecms/language`),
// tady jen vzhled webu a načasování.
//
// Pořadí po úvodu: nejdřív jazyk, pak lišta cookies a otázka na pohyb —
// jinak by návštěvník dostal otázky v jazyce, který si ještě nevybral.
// Na jazyk se ale čeká jen tehdy, když se na něj hlavička ptá (prohlížeč
// mluví jiným jazykem webu než stránka). `useLanguageSettled` to řekne.
import { useEffect, useState, useSyncExternalStore } from "react";
import { LANGUAGE_EVENT, LanguageMenu, LanguageSwitcher, chosenLanguage, languageToOffer } from "@c3studium/valecms/language";
import { useInStudio } from "@c3studium/valecms/edit";
import { useGate } from "@/motion/LoadProvider";
import { useLang, useLanguageSynced, useSiteLanguages, useT } from "@/lib/i18n";
import styles from "./styles.module.scss";

/** Jazyk v hlavičce — „CS ▾"; při první návštěvě se výběr otevře sám (po úvodu). */
export function SiteLanguageMenu({ className = "" }: { className?: string }) {
  const lang = useLang();
  const codes = useSiteLanguages();
  const { go } = useGate();
  const t = useT();
  return (
    <LanguageMenu
      current={lang}
      languages={codes}
      ready={go}
      className={`${styles.menu} ${className}`}
      label={t({ cs: "Jazyk webu", en: "Site language" })}
    />
  );
}

/**
 * Je jazyk vyřízený? Ano, když se hlavička na jazyk neptá: web mluví jedním
 * jazykem, návštěvník už vybíral (cookie), prohlížeč mluví jazykem stránky,
 * nebo jsme ve Studiu. Do té doby ostatní okna čekají.
 */
export function useLanguageSettled() {
  const lang = useLang();
  const codes = useSiteLanguages();
  // Dokud stránka nepošle svoje jazyky, je seznam jen odhad — nerozhodovat.
  const synced = useLanguageSynced();
  const inStudio = useInStudio();
  const chosen = useChosenLanguage();
  const preferred = useBrowserLanguages();
  if (!synced || preferred === null) return false;
  return inStudio || languageToOffer({ codes, current: lang, chosen, preferred }) === null;
}

/** Jazyky prohlížeče — na serveru a při hydrataci null. */
function useBrowserLanguages() {
  const [preferred, setPreferred] = useState<readonly string[] | null>(null);
  useEffect(() => setPreferred(navigator.languages?.length ? navigator.languages : [navigator.language]), []);
  return preferred;
}

const subscribeLanguage = (onChange: () => void) => {
  window.addEventListener(LANGUAGE_EVENT, onChange);
  return () => window.removeEventListener(LANGUAGE_EVENT, onChange);
};

/**
 * Jazyk, který si návštěvník vybral (cookie `valecms-lang`), nebo null.
 * Na serveru a při hydrataci null; po volbě (událost knihovny) se překreslí.
 */
export const useChosenLanguage = () => useSyncExternalStore(subscribeLanguage, chosenLanguage, () => null);

/** CS · EN — patička a menu na telefonu. Barvu bere z okolí. */
export function SiteLanguageSwitcher({ className = "" }: { className?: string }) {
  const lang = useLang();
  const codes = useSiteLanguages();
  const t = useT();
  return (
    <LanguageSwitcher
      current={lang}
      languages={codes}
      className={`${styles.switcher} ${className}`}
      label={t({ cs: "Jazyk webu", en: "Site language" })}
    />
  );
}
