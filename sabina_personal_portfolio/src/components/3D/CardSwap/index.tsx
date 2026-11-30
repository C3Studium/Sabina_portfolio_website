// CardSwap — balíček karet ve 3D, které se po čase vystřídají (přední
// odjede dolů a zařadí se dozadu), dají se táhnout a odhodit. Převzaté
// z CardSwap: pružinová fyzika per karta (x, y, z, natočení, pozice),
// perspektiva řízená kurzorem, rozestoupení při hoveru, ztmavení hloubky.
//
// VÝKON (30. 11. 2026): za běhu se mění jen transformy a průhlednost — žádný
// backdrop-filter, SVG filtr, mix-blend-mode ani animace, která by kartu znovu
// malovala. Každá karta je jedna vrstva (will-change) a PAMĚŤ je to hlavní:
// když grafice dojde, karty problikávají prázdné (ověřeno s Chrome
// --force-gpu-mem-available-mb). Proto se balíček zmenšuje přes `zoom` (vrstva
// má velikost, ve které je vidět, ne 880 × 1120 × hustota displeje), světlo
// a ztmavení jsou malé vrstvy zvětšené transformem a nic se neořezává (ořez
// zaobleným rohem = další plocha v paměti na každou kartu).
//
// Úprava pro web: `tilt` — každá karta je natočená kolem svislé osy (jako
// původní karty služeb v Info, rotateY -13°), jen vlastní karty
// (`children`), bez ukázkových položek. `fitBy="height"` přizpůsobí
// balíček jen výšce kontejneru (smí být i větší než 1 a přesáhnout do
// strany), `align="start"` ho ukotví k levé hraně místo středu, `align="end"`
// k pravé (poslední karta končí u pravé hrany boxu).
//
//     <CardSwap width={440} height={560} tilt={-13} cardDistance={70}>
//       <Card>…</Card>
//       <Card>…</Card>
//     </CardSwap>

import {
  Children,
  forwardRef,
  isValidElement,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  type CSSProperties,
  type HTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import styles from "./styles.module.scss";
import { ACCENT_RGB, INK, SNOW, SNOW_RGB } from "@/lib/palette";
import { isWebKit } from "@/lib/device";
import { useT } from "@/lib/i18n";

const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

// Zrnitost mléčného skla: jemný bílý šum (SVG feTurbulence) jako dlaždice.
const FROST_GRAIN = `url("data:image/svg+xml,${encodeURIComponent(
  "<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 0.11 0'/></filter><rect width='100%' height='100%' filter='url(#n)'/></svg>",
)}") 0 0 / 180px 180px`;

// Zvlněné pruhy světla na skle jako jeden obrázek (dřív přechody zvlněné živým
// SVG filtrem): hlavní pruh s ostrým jádrem, tenký vedle a vzdálený. Ke kraji
// mizí (maska), takže se při posunu nemusí ořezávat tvarem karty.
const STREAKS_SVG = [
  "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 880 1120' preserveAspectRatio='none'><defs>",
  "<filter id='a' x='-30%' y='-10%' width='160%' height='120%'><feGaussianBlur stdDeviation='16'/></filter>",
  "<filter id='b' x='-30%' y='-10%' width='160%' height='120%'><feGaussianBlur stdDeviation='2.4'/></filter>",
  "<linearGradient id='h'><stop offset='0' stop-color='#000'/><stop offset='.1' stop-color='#fff'/><stop offset='.9' stop-color='#fff'/><stop offset='1' stop-color='#000'/></linearGradient>",
  "<linearGradient id='v' x2='0' y2='1'><stop offset='0' stop-color='#000'/><stop offset='.08' stop-color='#000' stop-opacity='0'/><stop offset='.92' stop-color='#000' stop-opacity='0'/><stop offset='1' stop-color='#000'/></linearGradient>",
  "<mask id='m'><rect width='880' height='1120' fill='url(#h)'/><rect width='880' height='1120' fill='url(#v)'/></mask></defs>",
  "<g mask='url(#m)' fill='none' stroke='#fff' stroke-linecap='round'><g filter='url(#a)'>",
  "<path d='M376 -40C340 110 336 210 262 400S178 640 112 800 70 1010 40 1180' stroke-width='52' stroke-opacity='.08'/>",
  "<path d='M486 -40C452 150 438 250 384 420S300 700 246 830 180 1040 150 1180' stroke-width='34' stroke-opacity='.05'/>",
  "<path d='M900 360C826 520 800 640 742 780S650 1030 610 1180' stroke-width='58' stroke-opacity='.04'/></g><g filter='url(#b)'>",
  "<path d='M374 -40C338 110 334 210 260 400S176 640 110 800 68 1010 38 1180' stroke-width='6' stroke-opacity='.24'/>",
  "<path d='M484 -40C450 150 436 250 382 420S298 700 244 830 178 1040 148 1180' stroke-width='3' stroke-opacity='.08'/></g></g></svg>",
].join("");
const STREAKS = `url("data:image/svg+xml,${encodeURIComponent(STREAKS_SVG)}")`;

const THEMES: Record<"dark" | "light" | "grey", Record<string, string>> = {
  // Šedá karet služeb (jako karty na telefonu, rgb(54, 56, 57)) jako MLÉČNÉ
  // SKLO — ZAPEČENÉ do plné dlaždice (30. 11. 2026). Dřív bylo živé: rozmazaný
  // podklad (backdrop-filter) přes SVG šum (feTurbulence, počítá ho procesor)
  // na čtyřech 3D kartách, v každém snímku znovu. Grafika nestíhala obsah karet
  // a ty problikávaly do prázdna; saturace se přes tři karty sčítala do modra.
  // Teď: zrno, světlo shora a měkký tvar karty, která za touhle stojí
  // (rozmazaný okraj a šmouhy textů) — namaluje se jednou a karta se už jen
  // posouvá.
  grey: {
    "--swap-tile": [
      FROST_GRAIN,
      "linear-gradient(160deg, rgba(255, 255, 255, 0.15) 0%, rgba(255, 255, 255, 0.045) 38%, rgba(255, 255, 255, 0) 60%)",
      // Šmouhy textů a ilustrace karty vzadu.
      "radial-gradient(21% 3.4% at 64% 30%, rgba(255, 255, 255, 0.075), transparent)",
      `radial-gradient(17% 3.6% at 62% 36.5%, rgba(${ACCENT_RGB}, 0.13), transparent)`,
      "radial-gradient(26% 4% at 68% 46%, rgba(255, 255, 255, 0.04), transparent)",
      `radial-gradient(7% 5% at 72% 80%, rgba(${ACCENT_RGB}, 0.1), transparent)`,
      `radial-gradient(6% 2.4% at 92% 75%, rgba(${ACCENT_RGB}, 0.1), transparent)`,
      // Její levý okraj (měkký stín) a plocha o chlup světlejší.
      "radial-gradient(5% 46% at 43% 56%, rgba(0, 0, 0, 0.12), transparent)",
      "radial-gradient(58% 50% at 98% 55%, rgba(255, 255, 255, 0.07) 70%, rgba(255, 255, 255, 0) 100%)",
      "linear-gradient(172deg, rgb(66, 68, 70) 0%, rgb(57, 59, 61) 42%, rgb(54, 56, 58) 100%)",
    ].join(", "),
    "--swap-tile-edge": `rgba(${SNOW_RGB}, 0.22)`,
    "--swap-tile-highlight": `rgba(${SNOW_RGB}, 0.32)`,
    // Tloušťka skla: světlejší pruh pod horní hranou, tmavší nad spodní, jemný
    // vnitřní obrys a záře.
    "--swap-rim-extra":
      "inset 0 0 0 1px rgba(255, 255, 255, 0.05), inset 0 14px 22px -14px rgba(255, 255, 255, 0.2), inset 12px 0 22px -16px rgba(255, 255, 255, 0.08), inset 0 -16px 24px -16px rgba(0, 0, 0, 0.45), inset 0 0 30px rgba(255, 255, 255, 0.04)",
    "--swap-shadow": "0 30px 60px -24px rgba(0, 0, 0, 0.5), 0 10px 24px -12px rgba(0, 0, 0, 0.3)",
    "--swap-ink": SNOW,
    "--swap-shade": "#1f2022",
    "--swap-streaks": STREAKS,
  },
  dark: {
    "--swap-tile": "linear-gradient(180deg, #3a3644 0%, #27242f 100%)",
    "--swap-tile-edge": `rgba(${SNOW_RGB}, 0.07)`,
    "--swap-tile-highlight": `rgba(${SNOW_RGB}, 0.12)`,
    "--swap-shadow": "0 30px 60px -24px rgba(0, 0, 0, 0.8), 0 10px 24px -12px rgba(0, 0, 0, 0.55)",
    "--swap-ink": SNOW,
    "--swap-shade": "#100e15",
  },
  light: {
    // Plná světle šedá (jako balíček na výšku přes tmavé pozadí). Dřív sněhová
    // s 92% krytím — zadní karta prosvítala skrz přední („Sociální sítě"
    // přes „Reklamní grafika").
    "--swap-tile": "rgb(226, 230, 237)",
    "--swap-tile-edge": `rgba(${SNOW_RGB}, 0.7)`,
    "--swap-tile-highlight": `rgba(${SNOW_RGB}, 1)`,
    "--swap-shadow": "0 30px 60px -28px rgba(24, 24, 27, 0.35), 0 10px 24px -14px rgba(24, 24, 27, 0.2)",
    "--swap-ink": INK,
    "--swap-shade": "#d9d9d9",
  },
};

const PERSPECTIVE = 900;
// Pruhy světla jsou měkké — vrstva je tolikrát menší a zvětší se transformem
// (styles .streaks; musí sedět). Na paměti grafiky 9× méně.
const LIGHT_SCALE = 3;
const TAU = Math.PI * 2;
const STEP = 1 / 240;
const PAD = 32;
const AXES = ["x", "y", "z", "r", "p"] as const;
const DOWN = { x: 0, y: 1 };

type Axis = (typeof AXES)[number];
type Vec = Record<Axis, number>;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const stackBounds = ({
  width,
  height,
  cardDistance,
  verticalDistance,
  depth,
  skewAmount,
  visible,
  hoverSpread,
}: {
  width: number;
  height: number;
  cardDistance: number;
  verticalDistance: number;
  depth: number;
  skewAmount: number;
  visible: number;
  hoverSpread: number;
}) => {
  const slope = Math.tan((skewAmount * Math.PI) / 180);
  const spread = 1 + Math.max(0, hoverSpread);
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < visible; i++) {
    const scale = PERSPECTIVE / (PERSPECTIVE + i * depth);
    for (const u of [-width / 2, width / 2]) {
      for (const v of [-height / 2, height / 2]) {
        const x = (i * cardDistance * spread + u) * scale;
        const y = (-i * verticalDistance * spread + v + u * slope) * scale;
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minY = Math.min(minY, y);
        maxY = Math.max(maxY, y);
      }
    }
  }
  return {
    width: Math.ceil(maxX - minX + PAD * 2),
    height: Math.ceil(maxY - minY + PAD * 2),
    originX: PAD - minX,
    originY: PAD - minY,
  };
};

/** Karta balíčku — obsah je libovolný. */
export const Card = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement> & { children?: ReactNode }>(
  ({ className, children, ...rest }, ref) => (
    <div ref={ref} {...rest} className={[styles.card, className].filter(Boolean).join(" ")}>
      {children}
      <span className={styles.rim} aria-hidden="true" />
      {/* Stálé světlo a hrana skla (jen theme="grey", styles .glint). */}
      <span className={styles.glint} aria-hidden="true" />
    </div>
  ),
);
Card.displayName = "Card";

export type CardSwapHandle = { next: () => void; prev: () => void };

// Dotyk (viz onTouchStart): jak dlouho držet prst, než se karta chytí (ms),
// a o kolik px se prst pohne, než se rozhodne scroll / tah do strany.
const HOLD_MS = 220;
const TOUCH_SLOP = 8;

type CardSwapProps = {
  width?: number;
  height?: number;
  cardDistance?: number;
  verticalDistance?: number;
  depth?: number;
  skewAmount?: number;
  /** Natočení každé karty kolem svislé osy (°). */
  tilt?: number;
  visibleCards?: number;
  delay?: number;
  autoplay?: boolean;
  pauseOnHover?: boolean;
  draggable?: boolean;
  speed?: number;
  bounce?: number;
  parallax?: number;
  hoverSpread?: number;
  dim?: number;
  cardRadius?: number;
  intro?: boolean;
  /** "both" = vejde se celý (max 1×), "height" = podle výšky, i větší, přesah do strany. */
  fitBy?: "both" | "height";
  /** Kotva balíčku v kontejneru: střed, nebo levá hrana. */
  align?: "center" | "start" | "end";
  theme?: "dark" | "light" | "grey";
  /**
   * Bez pohyblivého světla (přejíždějící odlesk) — pro slabší zařízení a pro
   * návštěvníka, který chce méně pohybu.
   */
  lite?: boolean;
  onCardClick?: (index: number) => void;
  onChange?: (index: number) => void;
  className?: string;
  children: ReactNode;
};

type DeckCard = {
  el: HTMLDivElement | null;
  shade: HTMLSpanElement | null;
  index: number;
  pos: number;
  from: number;
  hold: number;
  nudge: number;
  phase: "rest" | "exit" | "enter" | "drag";
  dir: { x: number; y: number };
  tilt: number;
  top: number;
  under: boolean;
  v: Vec;
  /** Pruhy odlesků — vlastní vrstva, hýbe se jen transformem. */
  streaks: HTMLSpanElement | null;
  /** Poslední zapsané styly (write) — píše se jen, co se změnilo. */
  last: Record<string, string>;
} & Vec;

const CardSwap = forwardRef<CardSwapHandle, CardSwapProps>(
  (
    {
      width = 460,
      height = 340,
      cardDistance = 60,
      verticalDistance = 70,
      depth = 90,
      skewAmount = 6,
      tilt = 0,
      visibleCards = 4,
      delay = 4000,
      autoplay = true,
      pauseOnHover = true,
      draggable = true,
      speed = 1,
      bounce = 0.35,
      parallax = 0.5,
      hoverSpread = 0.12,
      dim = 0.5,
      cardRadius = 18,
      intro = true,
      fitBy = "both",
      align = "center",
      theme = "dark",
      lite = false,
      onCardClick,
      onChange,
      className = "",
      children,
    },
    ref,
  ) => {
    const t = useT();
    const rootRef = useRef<HTMLDivElement>(null);
    const stageRef = useRef<HTMLDivElement>(null);
    const slotRefs = useRef<(HTMLDivElement | null)[]>([]);
    const shadeRefs = useRef<(HTMLSpanElement | null)[]>([]);
    const streakRefs = useRef<(HTMLSpanElement | null)[]>([]);
    const apiRef = useRef<{ next: () => void; prev: () => void; refresh: () => void } | null>(null);

    const cards = useMemo(() => Children.toArray(children).filter(isValidElement), [children]);
    const count = cards.length;
    const cardWidth = Math.max(40, Number(width) || 460);
    const cardHeight = Math.max(40, Number(height) || 340);
    const visible = clamp(Math.round(visibleCards), 1, Math.max(1, count));

    const bounds = useMemo(
      () =>
        stackBounds({
          width: cardWidth,
          height: cardHeight,
          cardDistance,
          verticalDistance,
          depth: Math.max(0, depth),
          skewAmount,
          visible,
          hoverSpread,
        }),
      [cardWidth, cardHeight, cardDistance, verticalDistance, depth, skewAmount, visible, hoverSpread],
    );

    const settings = {
      width: cardWidth,
      height: cardHeight,
      dx: cardDistance,
      dy: verticalDistance,
      dz: Math.max(0, depth),
      skew: skewAmount,
      tilt,
      visible,
      delay,
      autoplay,
      pauseOnHover,
      draggable,
      speed: clamp(speed, 0.1, 4),
      bounce: clamp(bounce, 0, 1),
      parallax: clamp(parallax, 0, 1),
      hoverSpread: Math.max(0, hoverSpread),
      dim: clamp(dim, 0, 1),
      fitBy,
      align,
      bounds,
      onCardClick,
      onChange,
    };
    const settingsRef = useRef(settings);
    useIsomorphicLayoutEffect(() => {
      settingsRef.current = settings;
    });

    useImperativeHandle(
      ref,
      () => ({
        next: () => apiRef.current?.next(),
        prev: () => apiRef.current?.prev(),
      }),
      [],
    );

    useIsomorphicLayoutEffect(() => {
      const root = rootRef.current;
      const stage = stageRef.current;
      if (!root || !stage || !count) return undefined;
      const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
      const now = performance.now();
      const s0 = settingsRef.current;

      const zero = (): Vec => ({ x: 0, y: 0, z: 0, r: 0, p: 0 });
      const deck: DeckCard[] = Array.from({ length: count }, (_, index) => ({
        el: slotRefs.current[index],
        shade: shadeRefs.current[index],
        streaks: streakRefs.current[index],
        last: {},
        index,
        pos: index,
        from: index,
        hold: 0,
        nudge: 0,
        phase: "rest",
        dir: { x: 0, y: 1 },
        tilt: 0,
        top: 0,
        under: false,
        ...zero(),
        v: zero(),
      }));
      const state = {
        order: deck.map((card) => card.index),
        raf: 0,
        last: 0,
        timer: 0,
        queue: [] as number[],
        layers: 0,
        scale: 1,
        hovered: false,
        overCard: false,
        inView: true,
        drag: null as null | {
          id: number;
          index: number;
          startX: number;
          startY: number;
          active: boolean;
          samples: { x: number; y: number; t: number }[];
        },
        spread: 0,
        spreadV: 0,
        px: 0,
        py: 0,
        pvx: 0,
        pvy: 0,
        tx: 0,
        ty: 0,
        dragged: false,
        autoplay: s0.autoplay,
        delay: s0.delay,
      };
      type S = typeof s0;

      const slot = (position: number, s: S): Vec => {
        const q = Math.min(position, s.visible);
        const spread = 1 + state.spread;
        return { x: q * s.dx * spread, y: -q * s.dy * spread, z: -q * s.dz, r: 0, p: q };
      };

      const clearance = (s: S, dir: { x: number; y: number }) =>
        Math.abs(dir.x) * s.width + Math.abs(dir.y) * s.height + 12;

      const targetOf = (card: DeckCard, s: S, time: number): Vec => {
        if (card.phase === "exit") {
          const base = slot(0, s);
          const reach = clearance(s, card.dir) * 1.3;
          return { x: base.x + card.dir.x * reach, y: base.y + card.dir.y * reach, z: base.z, r: card.tilt, p: 0 };
        }
        if (card.phase === "enter") {
          const base = slot(0, s);
          return { x: base.x, y: base.y + clearance(s, DOWN) * 1.3, z: base.z, r: 0, p: card.p };
        }
        const position = (time < card.hold ? card.from : card.pos) + card.nudge;
        return slot(Math.max(0, position), s);
      };

      const layerOf = (card: DeckCard) => {
        if (card.top) return 1000 + card.top;
        if (card.under) return 1;
        return 10 + (count - card.pos) * 2;
      };

      // Zápis stylu jen při změně: stejná hodnota by každý snímek zbytečně
      // zneplatnila styl karty (a pořadí / kurzor se mění jen při přeskládání).
      const put = (card: DeckCard, key: string, node: HTMLElement | null, prop: "transform" | "zIndex" | "opacity" | "visibility" | "cursor", value: string) => {
        if (!node || card.last[key] === value) return;
        card.last[key] = value;
        node.style[prop] = value;
      };

      const write = (card: DeckCard, s: S) => {
        const { el, shade } = card;
        if (!el) return;
        put(card, "t", el, "transform", `translate3d(${card.x.toFixed(2)}px, ${card.y.toFixed(2)}px, ${card.z.toFixed(2)}px) rotateY(${s.tilt}deg) rotate(${card.r.toFixed(3)}deg) skewY(${s.skew}deg)`);
        put(card, "z", el, "zIndex", String(layerOf(card)));
        const fade = clamp(s.visible - card.p, 0, 1);
        put(card, "o", el, "opacity", fade < 1 ? fade.toFixed(3) : "");
        put(card, "v", el, "visibility", fade <= 0.001 ? "hidden" : "");
        const depthT = clamp(card.p / Math.max(1, s.visible - 1), 0, 1);
        put(card, "s", shade, "opacity", (s.dim * 0.62 * depthT).toFixed(3));
        put(card, "c", el, "cursor", card.phase === "drag" ? "grabbing" : card.pos > 0 ? "pointer" : s.draggable ? "grab" : "");
        const front = card.pos === 0 ? "1" : "0";
        if (card.last.f !== front) {
          card.last.f = front;
          el.toggleAttribute("data-front", card.pos === 0);
        }

        // Odlesky (theme="grey") podle polohy karty: světlo stojí v prostoru,
        // karta se pod ním hýbe — pruhy odjedou opačně, natočí se s kartou
        // a v pohybu zesílí. Jen transform a průhlednost jejich vlastní vrstvy,
        // nic se znovu nemaluje.
        const rest = slot(Math.max(0, card.pos), s);
        const mx = (card.x - rest.x) / Math.max(1, s.width);
        const my = (card.y - rest.y) / Math.max(1, s.height);
        // Procenta z malé vrstvy (LIGHT_SCALE× menší než karta).
        const shift = clamp(-mx * 14, -9, 9) * LIGHT_SCALE;
        const lift = clamp(-my * 10, -6, 6) * LIGHT_SCALE;
        const turn = clamp(card.r * 0.5, -5, 5);
        const gain = clamp(Math.hypot(mx, my) * 1.6 + Math.abs(card.r) / 18, 0, 1);
        put(card, "gt", card.streaks, "transform", `translate3d(${shift.toFixed(2)}%, ${lift.toFixed(2)}%, 0) scale(${LIGHT_SCALE}) rotate(${turn.toFixed(2)}deg)`);
        put(card, "go", card.streaks, "opacity", (0.72 + gain * 0.28).toFixed(2));
      };

      let origin = "";
      const writeStage = (s: S) => {
        const next = `${(s.bounds.originX + state.px).toFixed(2)}px ${(s.bounds.originY + state.py).toFixed(2)}px`;
        if (next === origin) return;
        origin = next;
        stage.style.perspectiveOrigin = next;
      };

      const integrate = (card: DeckCard, target: Vec, omega: number, zeta: number, dt: number) => {
        const k = omega * omega;
        const d = 2 * zeta * omega;
        const steps = Math.max(1, Math.ceil(dt / STEP));
        const h = dt / steps;
        for (let i = 0; i < steps; i++) {
          for (const axis of AXES) {
            const velocity = card.v[axis] + (k * (target[axis] - card[axis]) - d * card.v[axis]) * h;
            card.v[axis] = velocity;
            card[axis] += velocity * h;
          }
        }
      };

      const scalar = (value: number, velocity: number, target: number, omega: number, zeta: number, dt: number) => {
        const k = omega * omega;
        const d = 2 * zeta * omega;
        const steps = Math.max(1, Math.ceil(dt / STEP));
        const h = dt / steps;
        let x = value;
        let v = velocity;
        for (let i = 0; i < steps; i++) {
          v += (k * (target - x) - d * v) * h;
          x += v * h;
        }
        return [x, v] as const;
      };

      const frame = (time: number) => {
        state.raf = 0;
        const s = settingsRef.current;
        const dt = state.last ? Math.min(0.05, (time - state.last) / 1000) : 1 / 60;
        state.last = time;
        const restOmega = TAU * 1.7 * s.speed;
        const restZeta = reduce ? 1 : 1 - 0.72 * s.bounce;
        const exitOmega = TAU * 1.9 * s.speed;
        let busy = false;

        const spreadTarget = state.hovered && !reduce ? s.hoverSpread : 0;
        [state.spread, state.spreadV] = scalar(state.spread, state.spreadV, spreadTarget, TAU * 1.4, 0.9, dt);
        [state.px, state.pvx] = scalar(state.px, state.pvx, reduce ? 0 : state.tx, TAU * 1.1, 1, dt);
        [state.py, state.pvy] = scalar(state.py, state.pvy, reduce ? 0 : state.ty, TAU * 1.1, 1, dt);
        if (
          Math.abs(state.spread - spreadTarget) > 0.0005 ||
          Math.abs(state.spreadV) > 0.0005 ||
          Math.abs(state.px - state.tx) > 0.05 ||
          Math.abs(state.py - state.ty) > 0.05 ||
          Math.abs(state.pvx) + Math.abs(state.pvy) > 0.05
        ) {
          busy = true;
        }
        writeStage(s);

        for (const card of deck) {
          if (card.phase === "drag") {
            busy = true;
            write(card, s);
            continue;
          }
          const target = targetOf(card, s, time);
          const moving = card.phase === "exit" || card.phase === "enter";
          integrate(card, target, moving ? exitOmega : restOmega, moving ? 1 : restZeta, dt);
          if (card.phase === "exit") {
            const base = slot(0, s);
            const travelled = (card.x - base.x) * card.dir.x + (card.y - base.y) * card.dir.y;
            if (travelled >= clearance(s, card.dir)) {
              card.phase = "rest";
              card.top = 0;
              card.hold = 0;
            }
          } else if (card.phase === "enter") {
            const base = slot(0, s);
            if (card.y - base.y >= clearance(s, DOWN)) {
              card.phase = "rest";
              card.under = false;
              card.hold = 0;
            }
          }
          if (card.hold > time || card.phase !== "rest") busy = true;
          for (const axis of AXES) {
            const limit = axis === "p" ? 0.001 : 0.02;
            if (Math.abs(target[axis] - card[axis]) > limit || Math.abs(card.v[axis]) > limit) busy = true;
          }
          write(card, s);
        }

        if (busy) {
          state.raf = requestAnimationFrame(frame);
        } else {
          state.last = 0;
          for (const card of deck) {
            if (card.top && card.phase === "rest") card.top = 0;
          }
        }
      };

      const wake = () => {
        if (!state.raf) state.raf = requestAnimationFrame(frame);
      };

      const paused = () => {
        const s = settingsRef.current;
        return (
          !s.autoplay ||
          count < 2 ||
          (s.pauseOnHover && state.overCard) ||
          Boolean(state.drag) ||
          !state.inView ||
          document.visibilityState === "hidden"
        );
      };

      const schedule = () => {
        window.clearTimeout(state.timer);
        state.timer = 0;
        if (paused()) return;
        state.timer = window.setTimeout(
          () => {
            state.timer = 0;
            shift(1);
          },
          Math.max(400, settingsRef.current.delay),
        );
      };

      const settleOrder = (time: number, stagger: number) => {
        state.order.forEach((index, position) => {
          const card = deck[index];
          if (card.pos === position) return;
          card.from = card.pos;
          card.pos = position;
          card.hold = time + Math.max(0, position) * stagger;
        });
      };

      const shift = (
        direction: number,
        options: { dir?: { x: number; y: number }; tilt?: number; velocity?: { x: number; y: number } } = {},
      ) => {
        if (count < 2) return;
        const s = settingsRef.current;
        const time = performance.now();
        const stagger = 0.05 / s.speed;
        if (direction > 0) {
          const front = deck[state.order[0]];
          state.order = [...state.order.slice(1), front.index];
          settleOrder(time, stagger * 1000);
          front.phase = "exit";
          front.dir = options.dir ?? DOWN;
          front.tilt = options.tilt ?? 0;
          front.top = ++state.layers;
          front.under = false;
          front.nudge = 0;
          front.hold = 0;
          if (options.velocity) {
            front.v.x = options.velocity.x;
            front.v.y = options.velocity.y;
          }
        } else {
          const back = deck[state.order[count - 1]];
          state.order = [back.index, ...state.order.slice(0, count - 1)];
          settleOrder(time, stagger * 1000);
          back.phase = "enter";
          back.top = 0;
          back.under = true;
          back.nudge = 0;
          back.hold = 0;
        }
        deck.forEach((card) => {
          if (card.phase === "rest") card.nudge = 0;
        });
        s.onChange?.(state.order[0]);
        wake();
        schedule();
      };

      const goTo = (position: number) => {
        state.queue.forEach((id) => window.clearTimeout(id));
        state.queue = [];
        const gap = 110 / settingsRef.current.speed;
        for (let i = 0; i < position; i++) {
          state.queue.push(window.setTimeout(() => shift(1), i * gap));
        }
      };

      const fit = () => {
        const s = settingsRef.current;
        const w = root.clientWidth;
        const h = root.clientHeight;
        const scale =
          s.fitBy === "height" && h > 0
            ? h / s.bounds.height
            : Math.min(1, w / s.bounds.width, h > 0 ? h / s.bounds.height : 1);
        state.scale = scale > 0 ? scale : 1;
        const shift = s.align === "start" ? "0" : s.align === "end" ? "-100%" : "-50%";
        // `zoom`, ne `scale()`: vrstvy karet se drží ve velikosti na obrazovce.
        // Safari zůstává u `scale()` — `zoom` tam jednotky okna uvnitř karty
        // počítá jinak (posunuté číslo karty).
        const zoom = !isWebKit();
        stage.style.zoom = zoom ? state.scale.toFixed(4) : "";
        stage.style.transform = `translate(${shift}, -50%)${zoom ? "" : ` scale(${state.scale.toFixed(4)})`}`;
      };

      const local = (event: PointerEvent) => {
        const box = root.getBoundingClientRect();
        return { x: event.clientX - box.left, y: event.clientY - box.top, w: box.width, h: box.height };
      };

      const onMove = (event: PointerEvent) => {
        const s = settingsRef.current;
        if (event.pointerType !== "touch") {
          // Bez paralaxy (Služby: parallax 0) se poloha myši nečte a smyčka
          // se při každém pohybu nebudí — dřív getBoundingClientRect + wake()
          // na každý pointermove, i když se nic nehnulo.
          if (s.parallax > 0) {
            const point = local(event);
            const nx = clamp((point.x / Math.max(1, point.w)) * 2 - 1, -1, 1);
            const ny = clamp((point.y / Math.max(1, point.h)) * 2 - 1, -1, 1);
            state.tx = nx * s.parallax * 0.35 * s.bounds.width;
            state.ty = ny * s.parallax * 0.35 * s.bounds.height;
          }
          const wasHovered = state.hovered;
          state.hovered = true;
          const overCard = Boolean((event.target as Element | null)?.closest?.("[data-swap-index]"));
          if (overCard !== state.overCard) {
            state.overCard = overCard;
            schedule();
          }
          if (s.parallax > 0 || !wasHovered) wake();
        }
        const drag = state.drag;
        if (!drag || drag.id !== event.pointerId) return;
        const dx = (event.clientX - drag.startX) / state.scale;
        const dy = (event.clientY - drag.startY) / state.scale;
        if (!drag.active) {
          if (Math.hypot(dx, dy) < 5) return;
          // Prst táhne kartu, až když to dotyk rozhodl (onTouchMove níž):
          // podržením nebo tahem do strany. Jinak je to scroll stránky.
          if (event.pointerType === "touch" && touch?.mode !== "drag") return;
          drag.active = true;
          state.dragged = true;
          const card = deck[drag.index];
          card.phase = "drag";
          card.v = zero();
          root.setPointerCapture?.(event.pointerId);
          root.style.cursor = "grabbing";
        }
        const card = deck[drag.index];
        const base = slot(0, s);
        card.x = base.x + dx;
        card.y = base.y + dy;
        card.z = base.z;
        card.r = clamp(dx * 0.035, -9, 9);
        card.p = 0;
        const time = performance.now();
        drag.samples.push({ x: card.x, y: card.y, t: time });
        while (drag.samples.length > 2 && time - drag.samples[0].t > 90) drag.samples.shift();
        const progress = clamp(Math.hypot(dx, dy) / (Math.min(s.width, s.height) * 0.3), 0, 1);
        const next = deck[state.order[1]];
        if (next && next.phase === "rest") next.nudge = -0.22 * progress;
        wake();
      };

      const onLeave = (event: PointerEvent) => {
        if (event.pointerType === "touch") return;
        if (state.drag?.active) return;
        state.hovered = false;
        state.overCard = false;
        state.tx = 0;
        state.ty = 0;
        schedule();
        wake();
      };

      const onDown = (event: PointerEvent) => {
        const s = settingsRef.current;
        state.dragged = false;
        if (!s.draggable || event.button > 0 || count < 2) return;
        const target = (event.target as Element | null)?.closest?.("[data-swap-index]");
        if (!target || !root.contains(target)) return;
        const index = Number(target.getAttribute("data-swap-index"));
        if (index !== state.order[0] || deck[index].phase !== "rest") return;
        state.drag = { id: event.pointerId, index, startX: event.clientX, startY: event.clientY, active: false, samples: [] };
        schedule();
      };

      const onUp = (event: PointerEvent) => {
        const drag = state.drag;
        if (!drag || drag.id !== event.pointerId) return;
        state.drag = null;
        root.style.cursor = "";
        if (!drag.active) {
          schedule();
          return;
        }
        root.releasePointerCapture?.(event.pointerId);
        const s = settingsRef.current;
        const card = deck[drag.index];
        const base = slot(0, s);
        const first = drag.samples[0];
        const lastSample = drag.samples[drag.samples.length - 1];
        const span = first && lastSample ? Math.max(0.016, (lastSample.t - first.t) / 1000) : 1;
        const velocity =
          first && lastSample && lastSample !== first
            ? { x: (lastSample.x - first.x) / span, y: (lastSample.y - first.y) / span }
            : { x: 0, y: 0 };
        const offset = { x: card.x - base.x, y: card.y - base.y };
        const distance = Math.hypot(offset.x, offset.y);
        const fling = Math.hypot(velocity.x, velocity.y);
        const next = deck[state.order[1]];
        if (next) next.nudge = 0;
        if (event.type !== "pointercancel" && (distance > Math.min(s.width, s.height) * 0.3 || fling > 700)) {
          const aim = { x: offset.x + velocity.x * 0.12, y: offset.y + velocity.y * 0.12 };
          const length = Math.hypot(aim.x, aim.y) || 1;
          card.phase = "rest";
          shift(1, { dir: { x: aim.x / length, y: aim.y / length }, tilt: card.r, velocity });
        } else {
          card.phase = "rest";
          card.v.x = velocity.x;
          card.v.y = velocity.y;
          wake();
          schedule();
        }
      };

      const onClick = (event: MouseEvent) => {
        if (state.dragged) {
          state.dragged = false;
          return;
        }
        const target = (event.target as Element | null)?.closest?.("[data-swap-index]");
        if (!target || !root.contains(target)) return;
        const index = Number(target.getAttribute("data-swap-index"));
        settingsRef.current.onCardClick?.(index);
        const position = state.order.indexOf(index);
        if (position > 0) goTo(position);
      };

      const onVisibility = () => schedule();

      // Dotyk: prst na přední kartě ji po chvíli držení (HOLD_MS) „chytí" —
      // stránka pak nescrolluje a karta jde táhnout kamkoli. Rychlý tah do
      // strany ji chytí hned, rychlý tah nahoru/dolů je scroll stránky.
      // Rozhoduje se v touchmove (jen tam jde scroll zastavit, pointer
      // události to neumí — touch-action se mění až s dalším dotykem).
      let touch: null | { x: number; y: number; timer: number; mode: "wait" | "drag" | "scroll" } = null;
      const grab = () => {
        if (!touch) return;
        touch.mode = "drag";
        root.setAttribute("data-holding", "");
      };
      const onTouchStart = (event: TouchEvent) => {
        if (touch) window.clearTimeout(touch.timer);
        touch = null;
        const s = settingsRef.current;
        if (event.touches.length !== 1 || !s.draggable || count < 2) return;
        const target = (event.target as Element | null)?.closest?.("[data-swap-index]");
        if (!target || Number(target.getAttribute("data-swap-index")) !== state.order[0]) return;
        const point = event.touches[0];
        touch = { x: point.clientX, y: point.clientY, mode: "wait", timer: 0 };
        touch.timer = window.setTimeout(() => {
          if (touch?.mode !== "wait") return;
          grab();
          navigator.vibrate?.(8);
        }, HOLD_MS);
      };
      const onTouchMove = (event: TouchEvent) => {
        if (!touch || touch.mode === "scroll") return;
        if (touch.mode === "drag") {
          if (event.cancelable) event.preventDefault();
          return;
        }
        const point = event.touches[0];
        const dx = point.clientX - touch.x;
        const dy = point.clientY - touch.y;
        if (Math.hypot(dx, dy) < TOUCH_SLOP) return;
        window.clearTimeout(touch.timer);
        if (Math.abs(dx) > Math.abs(dy)) {
          grab();
          if (event.cancelable) event.preventDefault();
        } else {
          touch.mode = "scroll";
        }
      };
      const onTouchEnd = () => {
        if (touch) window.clearTimeout(touch.timer);
        touch = null;
        root.removeAttribute("data-holding");
      };
      // Dlouhý stisk by jinak otevřel kontextovou nabídku.
      const onContextMenu = (event: Event) => {
        if (touch) event.preventDefault();
      };

      apiRef.current = {
        next: () => shift(1),
        prev: () => shift(-1),
        refresh: () => {
          const s = settingsRef.current;
          deck.forEach((card) => {
            const el = slotRefs.current[card.index];
            const shade = shadeRefs.current[card.index];
            const streaks = streakRefs.current[card.index];
            if (el === card.el && shade === card.shade && streaks === card.streaks) return;
            card.el = el;
            card.shade = shade;
            card.streaks = streaks;
            card.last = {};
            write(card, s);
          });
          if (s.autoplay !== state.autoplay || s.delay !== state.delay) {
            state.autoplay = s.autoplay;
            state.delay = s.delay;
            schedule();
          }
          fit();
          wake();
        },
      };

      if (intro && !reduce) {
        deck.forEach((card) => {
          card.from = 0;
          card.hold = now + (card.pos * 70) / s0.speed;
        });
        stage.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 420, easing: "ease-out" });
      } else {
        deck.forEach((card) => {
          Object.assign(card, slot(card.pos, s0));
        });
      }
      fit();
      writeStage(s0);
      deck.forEach((card) => write(card, s0));
      wake();

      const resizeObserver = new ResizeObserver(fit);
      resizeObserver.observe(root);
      const intersectionObserver = new IntersectionObserver((entries) => {
        state.inView = entries[entries.length - 1]?.isIntersecting ?? true;
        // Mimo výhled stojí i CSS animace odlesků (styles: data-out).
        root.toggleAttribute("data-out", !state.inView);
        schedule();
      });
      intersectionObserver.observe(root);
      // Daleko od výhledu (víc než půl obrazovky) se 3D scéna karet vypne
      // (`data-away` → display: none). Každá karta je 3D vrstva v plném
      // rozlišení (na iPhonu ~44 MB) a Safari je drží i daleko pod sekcí —
      // na zbytku úvodní stránky to bylo +176 MB paměti GPU.
      const awayObserver = new IntersectionObserver(
        (entries) => {
          const near = entries[entries.length - 1]?.isIntersecting ?? true;
          root.toggleAttribute("data-away", !near);
        },
        { rootMargin: "50% 0px" },
      );
      awayObserver.observe(root);
      root.addEventListener("pointermove", onMove);
      root.addEventListener("pointerleave", onLeave);
      root.addEventListener("pointerdown", onDown);
      root.addEventListener("pointerup", onUp);
      root.addEventListener("pointercancel", onUp);
      root.addEventListener("click", onClick);
      root.addEventListener("touchstart", onTouchStart, { passive: true });
      root.addEventListener("touchmove", onTouchMove, { passive: false });
      root.addEventListener("touchend", onTouchEnd);
      root.addEventListener("touchcancel", onTouchEnd);
      root.addEventListener("contextmenu", onContextMenu);
      document.addEventListener("visibilitychange", onVisibility);
      schedule();

      return () => {
        cancelAnimationFrame(state.raf);
        window.clearTimeout(state.timer);
        state.queue.forEach((id) => window.clearTimeout(id));
        resizeObserver.disconnect();
        intersectionObserver.disconnect();
        awayObserver.disconnect();
        root.removeEventListener("pointermove", onMove);
        root.removeEventListener("pointerleave", onLeave);
        root.removeEventListener("pointerdown", onDown);
        root.removeEventListener("pointerup", onUp);
        root.removeEventListener("pointercancel", onUp);
        root.removeEventListener("click", onClick);
        root.removeEventListener("touchstart", onTouchStart);
        root.removeEventListener("touchmove", onTouchMove);
        root.removeEventListener("touchend", onTouchEnd);
        root.removeEventListener("touchcancel", onTouchEnd);
        root.removeEventListener("contextmenu", onContextMenu);
        if (touch) window.clearTimeout(touch.timer);
        document.removeEventListener("visibilitychange", onVisibility);
        apiRef.current = null;
      };
    }, [count]);

    useIsomorphicLayoutEffect(() => {
      apiRef.current?.refresh();
    });

    const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
      if (event.key === "ArrowRight" || event.key === "ArrowDown") {
        event.preventDefault();
        apiRef.current?.next();
      } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
        event.preventDefault();
        apiRef.current?.prev();
      }
    };

    const rootStyle = {
      ...THEMES[theme],
      "--swap-w": `${cardWidth}px`,
      "--swap-h": `${cardHeight}px`,
      "--swap-ox": `${bounds.originX}px`,
      "--swap-oy": `${bounds.originY}px`,
      "--swap-stage-w": `${bounds.width}px`,
      "--swap-stage-h": `${bounds.height}px`,
      "--swap-radius": `${Math.max(0, cardRadius)}px`,
    } as CSSProperties;

    return (
      <div
        ref={rootRef}
        className={[styles.root, className].filter(Boolean).join(" ")}
        style={rootStyle}
        tabIndex={0}
        role="region"
        aria-roledescription="carousel"
        aria-label={t({ cs: "Karty", en: "Cards" })}
        onKeyDown={onKeyDown}
        data-theme={theme}
        data-lite={lite || undefined}
      >
        <div ref={stageRef} className={styles.stage} data-align={align}>
          {cards.map((card, index) => (
            <div
              key={index}
              ref={(node) => {
                slotRefs.current[index] = node;
              }}
              className={styles.slot}
              data-swap-index={index}
            >
              {card}
              <span
                ref={(node) => {
                  shadeRefs.current[index] = node;
                }}
                className={styles.shade}
                aria-hidden="true"
              />
              {/* Světlo na skle (theme="grey"): pruhy, které se s tahem karty
                  posunou, a odlesk, který přes přední kartu občas přejede. */}
              {theme === "grey" ? (
                <>
                  <span
                    ref={(node) => {
                      streakRefs.current[index] = node;
                    }}
                    className={styles.streaks}
                    aria-hidden="true"
                  />
                  {lite ? null : <span className={styles.sheen} aria-hidden="true" />}
                </>
              ) : null}
            </div>
          ))}
        </div>
      </div>
    );
  },
);
CardSwap.displayName = "CardSwap";

export default CardSwap;
