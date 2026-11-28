// Otázka na pohyb — kartička nad lištou cookies při každém plném načtení,
// dokud návštěvník nezvolí. Web se neřídí systémovým „Omezit pohyb" (viz
// lib/motion-preference); kolik pohybu chce, řekne návštěvník tady:
//
//   Plný pohyb    všechno (výchozí, když nic nezvolí)
//   Méně pohybu   nic se nehýbe samo — částice, střídání bannerů, jízda
//                 scény a autoplay stojí; odpověď na ruku a scroll zůstává
//   Bez pohybu    jen nutný pohyb (klidnější verze)
//
// Jen na šířku (monitory, notebooky, tablety na šířku): na výšku je web
// zjednodušený sám a kartička by jen překážela. Stojí nad lištou cookies
// (měří si její výšku), ukáže se až s bránou `go` jako ona.

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useInStudio } from "@c3studium/valecms/edit";

import { useGate } from "@/motion/LoadProvider";
import { useLanguageSettled } from "@/components/layout/language";
import { useT } from "@/lib/i18n";
import { readMotionChoice, setMotionChoice, systemReducedMotion, type MotionChoice as Level } from "@/lib/motion-preference";
import styles from "./MotionChoice.module.scss";

const COOKIE_BANNER = "[data-cookie-banner]";
const LANDSCAPE = "(orientation: landscape)";

export default function MotionChoice() {
  const { go } = useGate();
  const inStudio = useInStudio();
  // Až po otázce na jazyk (components/layout/language), jako lišta cookies.
  const settled = useLanguageSettled();
  const [open, setOpen] = useState(false);
  const [system, setSystem] = useState(false);
  const [lift, setLift] = useState(0);
  const t = useT();

  // Jen na klientovi, jen bez uložené volby a jen na šířku.
  useEffect(() => {
    const landscape = window.matchMedia(LANDSCAPE);
    const decide = () => {
      setOpen(readMotionChoice() === null && landscape.matches);
      setSystem(systemReducedMotion());
    };
    decide();
    landscape.addEventListener("change", decide);
    return () => landscape.removeEventListener("change", decide);
  }, []);

  // Výška lišty cookies pod kartičkou (když stojí); lišta přichází a odchází,
  // tak se hledá znovu při každé změně DOMu.
  useEffect(() => {
    if (!open) return undefined;
    let ro: ResizeObserver | null = null;
    const attach = () => {
      const el = document.querySelector<HTMLElement>(COOKIE_BANNER);
      ro?.disconnect();
      ro = null;
      if (!el) {
        setLift(0);
        return;
      }
      const measure = () => setLift(el.getBoundingClientRect().height + 12);
      measure();
      ro = new ResizeObserver(measure);
      ro.observe(el);
    };
    attach();
    const mo = new MutationObserver(attach);
    // Lišta cookies není přímý potomek <body> — hlídat celý strom.
    mo.observe(document.body, { childList: true, subtree: true });
    return () => {
      mo.disconnect();
      ro?.disconnect();
    };
  }, [open]);

  const choose = (next: Level) => {
    setOpen(false);
    setMotionChoice(next);
  };

  return (
    <AnimatePresence>
      {/* Ve Studiu (náhled i snímky karet) volba animací nepatří. */}
      {open && go && !inStudio && settled && (
        <motion.div
          className={styles.wrap}
          style={{ "--lift": `${lift}px` } as React.CSSProperties}
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 24 }}
          transition={{ duration: 0.3, ease: "easeOut" }}
          role="dialog"
          aria-label={t({ cs: "Množství pohybu na webu", en: "Amount of motion on the site" })}
        >
          <div className={styles.card}>
            <p className={styles.text}>
              {t({
                cs: "Web je plný pohybu — 3D scény, přechody a animace. Kolik ho chcete?",
                en: "This site is full of motion — 3D scenes, transitions and animations. How much do you want?",
              })}
              {system ? (
                <span className={styles.note}>
                  {" "}
                  {t({
                    cs: "Váš systém má zapnuté omezení pohybu; web ho zatím nepoužívá.",
                    en: "Your system has reduced motion turned on; the site doesn't apply it yet.",
                  })}
                </span>
              ) : null}
            </p>
            <div className={styles.row}>
              <button type="button" className={`${styles.button} ${styles.primary}`} onClick={() => choose("full")}>
                {t({ cs: "Plný pohyb", en: "Full motion" })}
              </button>
              <button
                type="button"
                className={styles.button}
                onClick={() => choose("some")}
                title={t({ cs: "Nic se nehýbe samo od sebe — jen když na to sáhnete", en: "Nothing moves on its own — only when you interact" })}
              >
                {t({ cs: "Méně pohybu", en: "Less motion" })}
              </button>
              <button type="button" className={styles.button} onClick={() => choose("reduced")} title={t({ cs: "Jen nutný pohyb", en: "Only essential motion" })}>
                {t({ cs: "Bez pohybu", en: "No motion" })}
              </button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
