// Volba jazyka na webu — v hlavičce a přepínač (valecms 2.0.0-beta.22,
// docs/I18N.md §8a). Mechanika je v knihovně (`@c3studium/valecms/language`),
// tady jen vzhled webu a načasování.
//
// Pořadí po úvodu: nejdřív jazyk, pak lišta cookies a otázka na pohyb —
// jinak by návštěvník dostal otázky v jazyce, který si ještě nevybral.
// Na jazyk se ale čeká jen tehdy, když se na něj hlavička ptá (prohlížeč
// mluví jiným jazykem webu než stránka). `useLanguageSettled` to řekne.
import { useCallback, useEffect, useRef, useSyncExternalStore, type PointerEvent } from "react";
import { LANGUAGE_EVENT, LanguageMenu, LanguageSwitcher, chosenLanguage, languageToOffer } from "@c3studium/valecms/language";
import { useInStudio } from "@c3studium/valecms/edit";
import { useGate } from "@/motion/LoadProvider";
import { useLang, useLanguageSynced, useSiteLanguages, useT } from "@/lib/i18n";
import { useRefRegistry } from "@/providers/RefContext";
import MeasureText from "@/components/common/measure-text";
import styles from "./styles.module.scss";

// Okraj teček kurzoru kolem tlačítka jazyka (jako odkazy patičky); řádky
// výběru ho nemají — jsou přes celou šířku boxu.
const PAD = 4;

/**
 * Kurzor webu (common/cursor) se nad tlačítky jazyka rozloží do čtyř teček
 * jako nad odkazy. Tlačítka kreslí knihovna, takže se registruje obal
 * a `rect()` vrací tlačítko, nad kterým myš právě je (i v rozbaleném výběru).
 */
function useCursorButtons(key: string) {
  const registry = useRefRegistry();
  const over = useRef<HTMLButtonElement | null>(null);
  const ref = useCallback(
    (root: HTMLElement | null) => {
      if (!root) return registry.register(key, null);
      registry.register(key, root, {
        rect: () => {
          const button = over.current;
          if (!button || button.disabled || !root.contains(button)) return null;
          const r = button.getBoundingClientRect();
          const pad = button.closest('[role="group"]') ? 0 : PAD;
          return { left: r.left - pad, top: r.top - pad, right: r.right + pad, bottom: r.bottom + pad };
        },
      });
    },
    [registry, key],
  );
  const onPointerOver = (event: PointerEvent) => {
    over.current = (event.target as Element).closest("button");
  };
  const onPointerLeave = () => {
    over.current = null;
  };
  return { ref, onPointerOver, onPointerLeave };
}

/**
 * Rámeček s rozměrem a drobky jako u odkazů navigace (MeasureText "lang").
 * Tlačítko kreslí knihovna a atributy nebere, tak se označí tady:
 * `data-measure-frame`, a dokud je výběr otevřený, i `data-measure-active` —
 * rámeček zůstane stát jako u aktivního odkazu. Hlídá se i tlačítko, které
 * knihovna vymění (nový render po synchronizaci jazyků).
 */
function useMeasureFrame(slot: { current: HTMLElement | null }) {
  useEffect(() => {
    const root = slot.current;
    if (!root) return;
    const sync = () => {
      const button = root.querySelector<HTMLButtonElement>("[data-valecms-language-menu] > button");
      if (!button) return;
      if (!button.hasAttribute("data-measure-frame")) button.setAttribute("data-measure-frame", "");
      const open = button.getAttribute("aria-expanded") === "true";
      if (open !== button.hasAttribute("data-measure-active")) button.toggleAttribute("data-measure-active", open);
    };
    sync();
    // Jen `aria-expanded` a výměna prvků — vlastní zápisy (data-measure-*)
    // filtr nepustí, takže se observer nezacyklí.
    const observer = new MutationObserver(sync);
    observer.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ["aria-expanded"] });
    return () => observer.disconnect();
  }, [slot]);
}

/** Jazyk v hlavičce — „CS ▾"; při první návštěvě se výběr otevře sám (po úvodu). */
export function SiteLanguageMenu({ className = "" }: { className?: string }) {
  const lang = useLang();
  const codes = useSiteLanguages();
  const { go } = useGate();
  const t = useT();
  const { ref: cursorRef, ...cursor } = useCursorButtons("header.lang");
  const slot = useRef<HTMLDivElement | null>(null);
  const ref = useCallback(
    (el: HTMLDivElement | null) => {
      slot.current = el;
      cursorRef(el);
    },
    [cursorRef],
  );
  useMeasureFrame(slot);
  return (
    <MeasureText variant="lang">
      <div className={styles.slot} ref={ref} {...cursor}>
        <LanguageMenu
          current={lang}
          languages={codes}
          ready={go}
          className={`${styles.menu} ${className}`}
          label={t({ cs: "Jazyk webu", en: "Site language" })}
        />
      </div>
    </MeasureText>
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

// Jazyky prohlížeče jako vnější úložiště. Snímek se drží v mezipaměti podle
// obsahu — `useSyncExternalStore` chce mezi změnami tentýž objekt.
let browserLanguages: { key: string; value: readonly string[] } | null = null;
const readBrowserLanguages = () => {
  const value = navigator.languages?.length ? navigator.languages : [navigator.language];
  const key = value.join(",");
  if (browserLanguages?.key !== key) browserLanguages = { key, value };
  return browserLanguages.value;
};
const subscribeBrowserLanguages = (onChange: () => void) => {
  window.addEventListener("languagechange", onChange);
  return () => window.removeEventListener("languagechange", onChange);
};

/** Jazyky prohlížeče — na serveru a při hydrataci null. */
function useBrowserLanguages() {
  return useSyncExternalStore(subscribeBrowserLanguages, readBrowserLanguages, () => null);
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
export function SiteLanguageSwitcher({ cursorKey, className = "" }: { cursorKey: string; className?: string }) {
  const lang = useLang();
  const codes = useSiteLanguages();
  const t = useT();
  const cursor = useCursorButtons(cursorKey);
  return (
    <div className={styles.slot} {...cursor}>
      <LanguageSwitcher
        current={lang}
        languages={codes}
        className={`${styles.switcher} ${className}`}
        label={t({ cs: "Jazyk webu", en: "Site language" })}
      />
    </div>
  );
}
