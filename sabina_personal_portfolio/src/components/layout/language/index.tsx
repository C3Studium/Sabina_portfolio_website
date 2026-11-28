// Volba jazyka na webu — otázka při první návštěvě a přepínač (valecms
// 2.0.0-beta.20, docs/I18N.md §8a). Mechanika je v knihovně
// (`@c3studium/valecms/language`), tady jen vzhled webu a načasování.
//
// Pořadí oken po úvodu: nejdřív jazyk, pak lišta cookies a otázka na pohyb —
// obě by jinak stály ve stejném rohu přes sebe a v jazyce, který si návštěvník
// ještě nevybral. `useLanguageSettled` jim řekne, kdy je jazyk vyřízený.
import { useSyncExternalStore } from "react";
import { LANGUAGE_EVENT, LanguageChooser, LanguageSwitcher, chosenLanguage } from "@c3studium/valecms/language";
import { useInStudio } from "@c3studium/valecms/edit";
import { useGate } from "@/motion/LoadProvider";
import { useLang, useLanguageSynced, useSiteLanguages, useT } from "@/lib/i18n";
import styles from "./styles.module.scss";

/** Otázka na jazyk — po úvodu (brána `go`), jen dokud návštěvník nevybral. */
export function SiteLanguageChooser() {
  const lang = useLang();
  const codes = useSiteLanguages();
  const { go } = useGate();
  return <LanguageChooser current={lang} languages={codes} ready={go} className={styles.chooser} />;
}

/**
 * Je jazyk vyřízený? Ano, když web mluví jedním jazykem, návštěvník už
 * vybíral (cookie), nebo jsme ve Studiu (tam se otázka neukazuje). Do té doby
 * ostatní okna čekají.
 */
export function useLanguageSettled() {
  const codes = useSiteLanguages();
  // Dokud stránka nepošle svoje jazyky, je seznam jen odhad — nerozhodovat.
  const synced = useLanguageSynced();
  const inStudio = useInStudio();
  const chosen = useChosenLanguage() !== null;
  return synced && (codes.length < 2 || inStudio || chosen);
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

/** CS · EN — patička a menu. Barvu bere z okolí. */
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
