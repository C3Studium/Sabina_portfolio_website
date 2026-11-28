// CardSwap — balíček karet ve 3D, které se po čase vystřídají (přední
// odjede dolů a zařadí se dozadu), dají se táhnout a odhodit. Převzaté
// z CardSwap: pružinová fyzika per karta (x, y, z, natočení, pozice),
// perspektiva řízená kurzorem, rozestoupení při hoveru, ztmavení hloubky.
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
  useSyncExternalStore,
  type CSSProperties,
  type HTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import styles from "./styles.module.scss";
import { INK, SNOW, SNOW_RGB } from "@/lib/palette";
import { isWebKit } from "@/lib/device";
import { useT } from "@/lib/i18n";

const noSubscribe = () => () => {};

const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

// Zrnitost mléčného skla: jemný bílý šum (SVG feTurbulence) jako dlaždice.
const FROST_GRAIN = `url("data:image/svg+xml,${encodeURIComponent(
  "<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 0.11 0'/></filter><rect width='100%' height='100%' filter='url(#n)'/></svg>",
)}") 0 0 / 180px 180px`;

const THEMES: Record<"dark" | "light" | "grey", Record<string, string>> = {
  // Šedá karet služeb (jako karty na telefonu, rgb(54, 56, 57)) jako MLÉČNÉ
  // SKLO: průsvitná s jemným tónem a zrnem, podklad silně rozmazaný a po
  // okrajích zvlněný (styles .root[data-theme="grey"] .card, filtr
  // #swap-glass-warp) — karty za ní jsou jen měkké tvary, texty nečitelné.
  // Světlý odlesk shora a jemná vnitřní záře. Na dotyku (bez rozmazání) plná
  // varianta --swap-tile-solid, ať zadní karty neprosvítají ostře.
  grey: {
    "--swap-tile": `${FROST_GRAIN}, linear-gradient(160deg, rgba(255, 255, 255, 0.16) 0%, rgba(255, 255, 255, 0.05) 38%, rgba(255, 255, 255, 0) 60%), radial-gradient(125% 118% at 50% 44%, rgba(54, 56, 57, 0.66) 50%, rgba(54, 56, 57, 0.5) 80%, rgba(54, 56, 57, 0.3) 100%)`,
    "--swap-tile-solid": `${FROST_GRAIN}, linear-gradient(160deg, rgba(255, 255, 255, 0.14) 0%, rgba(255, 255, 255, 0.04) 38%, rgba(255, 255, 255, 0) 60%), rgb(54, 56, 57)`,
    "--swap-tile-edge": `rgba(${SNOW_RGB}, 0.22)`,
    "--swap-tile-highlight": `rgba(${SNOW_RGB}, 0.32)`,
    // Tloušťka skla: světlejší pruh pod horní hranou, tmavší nad spodní, jemný
    // vnitřní obrys a záře.
    "--swap-rim-extra":
      "inset 0 0 0 1px rgba(255, 255, 255, 0.05), inset 0 14px 22px -14px rgba(255, 255, 255, 0.2), inset 12px 0 22px -16px rgba(255, 255, 255, 0.08), inset 0 -16px 24px -16px rgba(0, 0, 0, 0.45), inset 0 0 30px rgba(255, 255, 255, 0.04)",
    "--swap-shadow": "0 30px 60px -24px rgba(0, 0, 0, 0.5), 0 10px 24px -12px rgba(0, 0, 0, 0.3)",
    "--swap-ink": SNOW,
    "--swap-shade": "#1f2022",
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
      {/* Odlesky světla scény (jen theme="grey", styles .glint). */}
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
   * Lehčí sklo (27. 11. 2026): plné dlaždice bez rozmazání, odlesky bez
   * zvlnění a nekonečných animací — jako v Safari (data-webkit). Pro slabší
   * zařízení a pro návštěvníka, který chce méně pohybu.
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
  /** Poslední zapsané hodnoty odlesků (write) — zapisuje se jen při změně. */
  glint?: string;
  /** Vrstva odlesků karty (.glint) — proměnné --glint-* se píšou na ni. */
  glintEl?: HTMLElement | null;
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
    // Safari / iOS (lib/device isWebKit): na serveru i v prvním renderu false,
    // pak skutečnost — bez nesouladu hydratace.
    const webkit = useSyncExternalStore(noSubscribe, isWebKit, () => false);
    const slotRefs = useRef<(HTMLDivElement | null)[]>([]);
    const shadeRefs = useRef<(HTMLSpanElement | null)[]>([]);
    // Lom podkladu u skla (theme="grey"): posun obrazu za kartou podle její
    // polohy — feOffset ve filtru každé karty (#swap-glass-warp-<index>).
    const refractRefs = useRef<(SVGFEOffsetElement | null)[]>([]);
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

      const write = (card: DeckCard, s: S) => {
        const { el, shade } = card;
        if (!el) return;
        el.style.transform = `translate3d(${card.x.toFixed(2)}px, ${card.y.toFixed(2)}px, ${card.z.toFixed(2)}px) rotateY(${s.tilt}deg) rotate(${card.r.toFixed(3)}deg) skewY(${s.skew}deg)`;
        el.style.zIndex = String(layerOf(card));
        const fade = clamp(s.visible - card.p, 0, 1);
        el.style.opacity = fade < 1 ? fade.toFixed(3) : "";
        el.style.visibility = fade <= 0.001 ? "hidden" : "";
        if (shade) {
          const depthT = clamp(card.p / Math.max(1, s.visible - 1), 0, 1);
          shade.style.opacity = (s.dim * 0.62 * depthT).toFixed(3);
        }
        el.style.cursor = card.phase === "drag" ? "grabbing" : card.pos > 0 ? "pointer" : s.draggable ? "grab" : "";
        if (card.pos === 0) el.setAttribute("data-front", "");
        else el.removeAttribute("data-front");

        // Odlesky (theme="grey") podle polohy karty: světlo stojí v prostoru,
        // karta se pod ním hýbe — posun od klidové polohy posune odlesky
        // opačně, natočení karty změní jejich úhel a v pohybu jsou jasnější.
        // Zapisuje se jen při změně (styl karty se jinak nepřepočítává).
        const rest = slot(Math.max(0, card.pos), s);
        const mx = (card.x - rest.x) / Math.max(1, s.width);
        const my = (card.y - rest.y) / Math.max(1, s.height);
        const shift = clamp(-mx * 70, -45, 45);
        const lift = clamp(-my * 40, -25, 25);
        const tilt = clamp(card.r * 2.4, -24, 24);
        const gain = clamp(Math.hypot(mx, my) * 1.6 + Math.abs(card.r) / 18, 0, 1);
        const glint = `${shift.toFixed(1)}|${lift.toFixed(1)}|${tilt.toFixed(1)}|${gain.toFixed(2)}`;
        if (glint !== card.glint) {
          card.glint = glint;
          // Na vrstvu odlesků, ne na slot: --glint-* se dědí a na slotu se
          // s každým snímkem přeskládání přepočítával styl celé karty (text,
          // kresba) — ~1 ms na snímek (27. 11. 2026). Čte je jen .glint.
          if (card.glintEl === undefined) card.glintEl = el.querySelector<HTMLElement>(`.${styles.glint}`);
          const target = card.glintEl ?? el;
          target.style.setProperty("--glint-shift", `${shift.toFixed(1)}%`);
          target.style.setProperty("--glint-lift", `${lift.toFixed(1)}%`);
          target.style.setProperty("--glint-tilt", `${tilt.toFixed(1)}deg`);
          target.style.setProperty("--glint-gain", gain.toFixed(2));
          // Světlo zezadu prochází sklem pod jiným úhlem: obraz za kartou se
          // posune (lom) proti pohybu karty.
          // Safari lom v backdrop-filter neumí — atributy by jen překreslovaly.
          const refract = isWebKit() ? null : refractRefs.current[card.index];
          if (refract) {
            refract.setAttribute("dx", (-mx * 46).toFixed(1));
            refract.setAttribute("dy", (-my * 30 + card.r * 0.6).toFixed(1));
          }
        }
      };

      const writeStage = (s: S) => {
        const ox = s.bounds.originX + state.px;
        const oy = s.bounds.originY + state.py;
        stage.style.perspectiveOrigin = `${ox.toFixed(2)}px ${oy.toFixed(2)}px`;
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
        stage.style.transform = `translate(${shift}, -50%) scale(${state.scale.toFixed(4)})`;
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
            if (el === card.el && shade === card.shade) return;
            card.el = el;
            card.shade = shade;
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
        // Safari / iOS: bez drahého skla (styles — [data-webkit]).
        data-webkit={webkit || undefined}
        data-lite={lite || undefined}
      >
        {/* Sklo (theme="grey"): zvlnění podkladu u průsvitných okrajů karty —
            backdrop-filter na .card odkazuje na tenhle filtr (styles). Šum
            s nízkou frekvencí posune podklad o pár px; střed karty je skoro
            plný, takže zvlnění je vidět hlavně po stranách. */}
        {theme === "grey" ? (
          <svg className={styles.glassDefs} aria-hidden="true" focusable="false">
            <filter id="swap-glass-warp" x="-10%" y="-10%" width="120%" height="120%" colorInterpolationFilters="sRGB">
              <feTurbulence type="fractalNoise" baseFrequency="0.006 0.011" numOctaves="2" seed="7" result="noise" />
              <feDisplacementMap in="SourceGraphic" in2="noise" scale="38" xChannelSelector="R" yChannelSelector="G" />
            </filter>
            {/* Filtr podkladu každé karty: zvlnění + posun (lom) podle toho, kam
                je karta vytažená — feOffset píše write() v efektu. */}
            {cards.map((_, i) => (
              <filter key={i} id={`swap-glass-warp-${i}`} x="-10%" y="-10%" width="120%" height="120%" colorInterpolationFilters="sRGB">
                <feTurbulence type="fractalNoise" baseFrequency="0.006 0.011" numOctaves="2" seed={7 + i} result="noise" />
                <feDisplacementMap in="SourceGraphic" in2="noise" scale="38" xChannelSelector="R" yChannelSelector="G" result="warped" />
                <feOffset
                  ref={(node) => {
                    refractRefs.current[i] = node;
                  }}
                  in="warped"
                  dx="0"
                  dy="0"
                />
              </filter>
            ))}
          </svg>
        ) : null}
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
            </div>
          ))}
        </div>
      </div>
    );
  },
);
CardSwap.displayName = "CardSwap";

export default CardSwap;
