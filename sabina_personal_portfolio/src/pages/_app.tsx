import "@/styles/globals.scss";
import { useEffect, useState } from "react";
import type { AppProps } from "next/app";
import { Poppins, Caveat } from "next/font/google";
import Lenis from "lenis";
import { cancelFrame, frame } from "framer-motion";
import Header from "@/components/layout/header";
import { SeoProvider, SiteHead } from "@/components/seo";
import Footer from "@/components/layout/footer";
import ContactModal from "@/components/layout/contact-modal";
import SectionPopups from "@/components/layout/section-popup";
import type { HomeContent } from "@/lib/site/home-content";
import { CONTACT_CLOSE_EVENT, CONTACT_OPEN_EVENT } from "@/components/layout/contact-modal/open";
import ShaderBackground from "@/components/layout/shader-background";
import Cursor from "@/components/common/cursor";
import Stats from "@/components/common/stats";
import Scrollbar from "@/components/common/scrollbar";
import { withStudio } from "@c3studium/valecms";
import LiveRefresh from "@c3studium/valecms/live";
import { DEFAULT_LANG, LangProvider, LangRoot, isLang, pagePath } from "@/lib/i18n";
import { useChosenLanguage } from "@/components/layout/language";
import type { GlobalCopy } from "@/lib/site/globals";
import { isScenePage } from "@/lib/scene-pages";
import Preloader from "@/motion/Preloader";
import PageTransition from "@/motion/PageTransition";
import ScenePreload from "@/motion/ScenePreload";
import CookieBanner from "@/providers/CookieBanner";
import MotionChoice from "@/providers/MotionChoice";
import Analytics from "@/providers/Analytics";
import { Toaster } from "sonner";
import { CookiesProvider } from "@/providers/CookiesProvider";
import { PerformanceProvider } from "@/providers/PerformanceProvider";
import { LoadProvider } from "@/motion/LoadProvider";
import { RefProvider } from "@/providers/RefContext";

// latin-ext je nutný kvůli české diakritice (ě, š, ž, í, ý, ú).
const poppins = Poppins({
  subsets: ["latin", "latin-ext"],
  weight: ["200", "300", "400", "500", "600", "700"],
  variable: "--font-poppins",
  display: "swap",
});

// Ručně psané anotace v sekci Process.
const caveat = Caveat({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500"],
  variable: "--font-caveat",
  display: "swap",
});

declare global {
  interface Window {
    // POZOR: `window.lenis` nepoužívat — od Lenisu 1.3 si ho knihovna
    // zabírá sama (`window.lenis = {}`) jako interní registr featur
    // (horizontal, snap, touch, version). Přepsat ho instancí by tu
    // detekci rozbilo, proto instance žije pod vlastním klíčem.
    lenisInstance?: Lenis;
  }
}

// Texty hlavičky, patičky a modálu cestují na propech KAŽDÉ stránky
// (`getGlobalCopy` v jejím getStaticProps → `props.globals`), protože `_app`
// vlastní načítání nemá: `App.getInitialProps` by celý web odhlásil ze
// statické generace. Stránka bez getStaticProps (404) nepředá nic a komponenty
// sáhnou po záloze z kódu.
//
// `globalsByLang`: stránka mimo pages/[lang] (404) neví, v jakém jazyce je —
// pošle globály všech jazyků a tady se vybere podle volby návštěvníka.
type GlobalPageProps = { globals?: GlobalCopy | null; globalsByLang?: Record<string, GlobalCopy> | null };

// Stránka náhledu povrchu Kontakt pro Studio (src/lib/cms/layout.ts `preview`).
const CONTACT_PREVIEW = "/studio/preview/contact";

function App({ Component, pageProps, router }: AppProps) {
  // Cesta bez skryté složky jazyka (pages/[lang]): `/[lang]/projects` → `/projects`.
  const path = pagePath(router.pathname);
  const scenePage = isScenePage(path);
  // Stav kontaktního modalu žije tady: otevírá ho tlačítko v hlavičce,
  // ale modal je její sourozenec, ne potomek.
  const [contactOpen, setContactOpen] = useState(false);
  const { globals: pageGlobals = null, globalsByLang = null } = pageProps as GlobalPageProps;
  // Volba návštěvníka (cookie) — jen pro stránku s `globalsByLang` (404).
  const chosen = useChosenLanguage();
  const globals = (globalsByLang && chosen && globalsByLang[chosen]) || pageGlobals;
  const current = globals?.language?.current;
  const lang = isLang(current) ? current : DEFAULT_LANG;
  const codes = globals?.language?.codes ?? [DEFAULT_LANG];

  // `<html lang>` podle stránky — _document ho vykreslí z parametru routy,
  // tady se srovná po navigaci na stránku mimo [lang] (404) a po volbě.
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  // Ostatní výzvy (CTA na homepage) modal otevírají událostí — openContact().
  useEffect(() => {
    const open = () => setContactOpen(true);
    window.addEventListener(CONTACT_OPEN_EVENT, open);
    return () => window.removeEventListener(CONTACT_OPEN_EVENT, open);
  }, []);

  // Hlavička zůstává nad otevřeným modalem — odkaz z ní (jiná stránka nebo
  // okno sekce) modal zavře.
  useEffect(() => {
    const close = () => setContactOpen(false);
    router.events.on("routeChangeStart", close);
    window.addEventListener(CONTACT_CLOSE_EVENT, close);
    return () => {
      router.events.off("routeChangeStart", close);
      window.removeEventListener(CONTACT_CLOSE_EVENT, close);
    };
  }, [router.events]);

  // Proměnné písem i na <html>: opona a závoj (chrome z withStudio) stojí
  // MIMO obal níž, takže by `--font-poppins` nezdědily a padly na serif.
  // Až v efektu, protože `<html>` server nevykresluje a na obalu zůstávají
  // třídy kvůli prvnímu snímku stránky.
  useEffect(() => {
    const classes = [poppins.variable, caveat.variable, poppins.className];
    document.documentElement.classList.add(...classes);
    return () => document.documentElement.classList.remove(...classes);
  }, []);

  useEffect(() => {
    // Jen dotyk (telefon, tablet bez myši): žádný Lenis. Prstem se stejně
    // scrolluje nativně (syncTouch je vypnutý), Lenis by jen přidal
    // nepasivní touch listenery na window — iOS pak před každým tahem čeká
    // na hlavní vlákno a scroll se při práci stránky „chytá". Všechna místa,
    // která Lenis používají, mají nativní náhradu (scrollTo, overflow).
    if (window.matchMedia("(hover: none) and (pointer: coarse)").matches) return;

    // Initialize Lenis for smooth scrolling
    const lenis = new Lenis({
      duration: 1.2,
      easing: (t: number) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      lerp: 0.8,
      smoothWheel: true,
      wheelMultiplier: 1,
      touchMultiplier: 1,
      autoRaf: false,
    });

    window.lenisInstance = lenis;

    // Během preloaderu (`html[data-preload]`) se nescrolluje. Engine opony
    // Lenis zastaví sám, ale jen instanci, kterou najde při startu — ve
    // vývoji StrictMode tenhle efekt pustí dvakrát a druhá instance by
    // jela. Proto si to hlídá každá instance sama: stojí, dokud atribut
    // nezmizí. (`overflow: hidden` z opony Lenisu nebrání — scrolluje
    // programově.)
    const html = document.documentElement;
    let preloadWatch: MutationObserver | null = null;
    if (html.getAttribute("data-preload") === "1") {
      lenis.stop();
      preloadWatch = new MutationObserver(() => {
        if (html.getAttribute("data-preload") === "1") return;
        preloadWatch?.disconnect();
        lenis.start();
      });
      preloadWatch.observe(html, { attributes: true, attributeFilter: ["data-preload"] });
    }

    // Lenis jede ve smyčce framer-motion, v kroku `setup` — před `read`,
    // kde useScroll měří. Posun i scroll animace tak sedí na stejný snímek
    // (vlastní rAF by mohl běžet až po framer a animace by o snímek
    // zaostávaly za scrollem). Návod: motion.dev/docs/lenis.
    const raf = (data: { timestamp: number }) => lenis.raf(data.timestamp);
    frame.setup(raf, true);

    return () => {
      cancelFrame(raf);
      preloadWatch?.disconnect();
      lenis.destroy();
      if (window.lenisInstance === lenis) {
        window.lenisInstance = undefined;
      }
    };
  }, []);

  return (
    <LangProvider lang={lang} codes={codes}>
    <SeoProvider seo={globals?.seo}>
    <div className={`${poppins.variable} ${caveat.variable} ${poppins.className}`}>
      <SiteHead />
      <ShaderBackground />
      {/* Tečka za myší. Jen pro jemný ukazatel; na dotyku se nespustí. */}
      <Cursor />
      {/* `?stats=1`: čísla o plynulosti do rohu (hlášení z Macu). */}
      <Stats />
      {/* Po publikování ve Studiu se otevřená stránka obnoví sama (bez znovunačtení). */}
      <LiveRefresh />
      <Header
        onContactClick={() => setContactOpen(true)}
        onContactClose={() => setContactOpen(false)}
        contactOpen={contactOpen}
        copy={globals?.header}
        showReviews={globals?.settings?.showReviews ?? true}
        hasReviews={globals?.settings?.hasReviews ?? false}
      />
      <Component {...pageProps} />
      {/* Stránka se scénou (/projects) je jedna obrazovka — bez posuvníku
          a patičky (lib/scene-pages). */}
      {scenePage ? null : (
        <>
          {/* Posuvník stránky (lišta čárek vpravo) — jen pro myš. */}
          <Scrollbar />
          <Footer copy={globals?.footer} socials={globals?.socials ?? null} />
        </>
      )}
      {/* Reference / Služby / Spolupráce z hlavičky jako samostatná okna.
          Obsah úvodní stránky z pageProps jen na ní (jiné stránky mají pod
          `content` svůj); jinde si ho okno načte z /api/home-content. */}
      {/* 3D scéna Portfolia se na pozadí předehřeje (kód + obrázky), ať je
          přechod na /projects plynulý. */}
      <ScenePreload />
      <SectionPopups
        content={path === "/" ? ((pageProps as { content?: HomeContent }).content ?? null) : null}
        showReviews={globals?.settings?.showReviews ?? true}
        hasReviews={globals?.settings?.hasReviews ?? false}
      />
      <ContactModal
        // Náhled povrchu Kontakt ve Studiu (pages/studio/preview/contact): modál otevřený sám.
        open={contactOpen || path === CONTACT_PREVIEW}
        onClose={() => setContactOpen(false)}
        copy={globals?.contact}
        brief={globals?.brief ?? null}
      />
    </div>
    </SeoProvider>
    </LangProvider>
  );
}

export default withStudio(App, { chrome: [Preloader, PageTransition, CookieBanner, MotionChoice, Analytics, Toaster], providers: [LangRoot, CookiesProvider, PerformanceProvider, LoadProvider, RefProvider] })
