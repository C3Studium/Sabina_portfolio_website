// Kostry karet v pásu recenzí. Dokud je ve Studiu méně než MIN_CARDS
// recenzí, pás se doplní na MIN_CARDS kartami bez obsahu — vymyšlená recenze
// na web nesmí (ani jako zástupná).
//
// Kostra má rozvržení skutečné karty (review-card.ts): ikona tam, kde jsou
// uvozovky, uprostřed pět podob recenze (citace, rozhovor, hodnocení,
// spolupráce, výsledek), dole autor a dvě čísla. Hvězdičky jsou jen obrysy —
// plné by se četly jako hodnocení.
//
// Souřadnice: výška karty = 100, šířka = 100 × poměr stran. Stejné tvary
// kreslí karta v plátně (drawSkeletonCard) i DOM karta ve Studiu (index.tsx).

/** Kolik karet má pás nejmíň (recenze + kostry). */
export const MIN_CARDS = 5;

/** Poměr stran DOM karty (.review: 29vw × 62vh na 16 : 9). */
export const SKELETON_ASPECT = 0.83;

export const SKELETONS = ["quote", "chat", "rating", "people", "result"] as const;
export type SkeletonKind = (typeof SKELETONS)[number];

/** Barva: pruhy textu, tlumené pruhy, zelené pruhy, linky, obrysy, zelené obrysy. */
export type SkeletonTone = "bar" | "soft" | "mark" | "line" | "outline" | "accent" | "card";

export type SkeletonShape =
  /** Pruh místo textu (zaoblený na půlkruh). */
  | { kind: "bar"; x: number; y: number; w: number; h: number; tone: SkeletonTone }
  /** Tah (a výplň) cesty posunuté na x, y a zvětšené `k`×. */
  | { kind: "path"; d: string; x: number; y: number; k: number; stroke?: SkeletonTone; fill?: SkeletonTone; width: number; dash?: number[] };

/* ---------- Tvary ---------- */

const circle = (cx: number, cy: number, r: number) =>
  `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0Z`;

const rect = (x: number, y: number, w: number, h: number, r: number) =>
  `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${-(w - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${-r}v${-(h - 2 * r)}a${r} ${r} 0 0 1 ${r} ${-r}Z`;

/** Bublina s ocáskem u spodní hrany. */
const bubble = (x: number, y: number, w: number, h: number, r: number, tail: "left" | "right") => {
  const t = 3.4;
  const foot = tail === "left" ? `h${-(w - 2 * r - t * 2)}l${-t} ${t}v${-t}h${-t}` : `h${-t}v${t}l${-t} ${-t}h${-(w - 2 * r - t * 2)}`;
  return `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}${foot}a${r} ${r} 0 0 1 ${-r} ${-r}v${-(h - 2 * r)}a${r} ${r} 0 0 1 ${r} ${-r}Z`;
};

// Ikony ve čtverci 24 × 24 (uvozovky 32 × 24, jako na kartě recenze).
export const QUOTE_PATH =
  "M0 24V13.4C0 6 3.9 1.3 11.2 0l1.3 3.9C8.2 5.3 6 7.7 5.8 11h5.4v13H0Zm18.8 0V13.4C18.8 6 22.7 1.3 30 0l1.3 3.9c-4.3 1.4-6.5 3.8-6.7 7.1H30v13H18.8Z";
export const STAR_PATH = "m12 2.6 2.9 5.9 6.5.9-4.7 4.6 1.1 6.4-5.8-3-5.8 3 1.1-6.4L2.6 9.4l6.5-.9z";
const PERSON = `${circle(12, 8, 3.7)}M4.6 20.2c.7-4.1 3.5-6.2 7.4-6.2s6.7 2.1 7.4 6.2`;
const PEOPLE = `${circle(9, 8, 3.4)}M2.6 19.4c.5-3.6 3-5.5 6.4-5.5s5.9 1.9 6.4 5.5M15.4 4.9a3.4 3.4 0 0 1 0 6.2M17.6 14.2c2.2.7 3.5 2.5 3.8 5.2`;
const CHAT = "M5 4.5h14a1.8 1.8 0 0 1 1.8 1.8v8.2a1.8 1.8 0 0 1-1.8 1.8h-6.6L8 20.2v-3.9H5a1.8 1.8 0 0 1-1.8-1.8V6.3A1.8 1.8 0 0 1 5 4.5ZM7.6 8.8h8.8M7.6 12h5.4";
const IMAGE = `${rect(3.2, 4.5, 17.6, 15, 1.8)}${circle(8.6, 9.4, 1.6)}`;
const HILLS = "m3.6 17.2 5-4.6 3.4 3 4-4.4 4.6 4.8";
const THUMB =
  "M7.4 10.6 11 3.6c1.5 0 2.5 1.1 2.5 2.6v3h5a1.9 1.9 0 0 1 1.9 2.2l-1 6.2a1.9 1.9 0 0 1-1.9 1.6H7.4M7.4 10.6v8.6M7.4 10.6H4.6a1 1 0 0 0-1 1v6.6a1 1 0 0 0 1 1h2.8";
const CHECK = "m7.4 12.4 3.2 3.2 6-6.8";

/** Ikony dvou údajů pod recenzí (bannery, klienti) — když údaj nemá číslo. */
export const STAT_ICONS = [[IMAGE, HILLS], [PEOPLE]];

/** Tloušťka obrysů (výška karty = 100). */
const W = 0.26;

/* ---------- Rozvržení ---------- */

/** Tvary kostry pro kartu daného poměru stran (šířka / výška). */
export function skeletonShapes(kind: SkeletonKind, aspect: number): SkeletonShape[] {
  const width = 100 * aspect;
  const pad = width * 0.07;
  const inner = width - pad * 2;
  const right = pad + inner;
  const shapes: SkeletonShape[] = [];

  const bar = (x: number, y: number, w: number, h: number, tone: SkeletonTone = "bar") => shapes.push({ kind: "bar", x, y, w, h, tone });
  const draw = (d: string, stroke: SkeletonTone, more: Partial<Extract<SkeletonShape, { kind: "path" }>> = {}) =>
    shapes.push({ kind: "path", d, x: 0, y: 0, k: 1, stroke, width: W, ...more });
  /** Ikona 24 × 24 se středem v (cx, cy). */
  const icon = (d: string, cx: number, cy: number, size: number, stroke: SkeletonTone, w = W) =>
    draw(d, stroke, { x: cx - size / 2, y: cy - size / 2, k: size / 24, width: w });
  /** Řádky „textu": úseky jako podíl šířky, zelené jsou zvýrazněná slova. */
  const lines = (rows: [number, SkeletonTone][][], y: number, step: number, align: "left" | "center" = "left") =>
    rows.forEach((row, i) => {
      const gap = 1.8;
      const total = row.reduce((sum, [w]) => sum + w * inner, 0) + gap * (row.length - 1);
      let x = align === "center" ? pad + (inner - total) / 2 : pad;
      for (const [w, tone] of row) {
        bar(x, y + i * step, w * inner, 2.1, tone);
        x += w * inner + gap;
      }
    });

  // Ikona podoby — kde mají recenze uvozovky.
  if (kind === "quote") draw(QUOTE_PATH, "accent", { x: pad, y: 5.5, k: 5.4 / 24, stroke: undefined, fill: "accent" });
  else {
    const size = 7.6;
    const badge = { chat: CHAT, rating: STAR_PATH, people: PEOPLE, result: IMAGE }[kind];
    icon(badge, pad + size / 2 - 0.6, 8.2, size, "accent", 0.42);
    if (kind === "result") icon(HILLS, pad + size / 2 - 0.6, 8.2, size, "accent", 0.42);
  }

  if (kind === "quote") {
    lines(
      [
        [[1, "bar"]],
        [[0.93, "bar"]],
        [[0.34, "bar"], [0.5, "mark"]],
        [[0.97, "bar"]],
        [[0.26, "mark"], [0.56, "bar"]],
        [[0.9, "bar"]],
        [[0.44, "bar"]],
      ],
      18,
      6.5,
    );
  }

  if (kind === "chat") {
    const a = { x: pad, y: 18, w: inner * 0.78, h: 18 };
    const b = { x: right - inner * 0.68, y: 43, w: inner * 0.68, h: 13.5 };
    draw(bubble(a.x, a.y, a.w, a.h, 2.4, "left"), "outline");
    [0.86, 0.94, 0.5].forEach((w, i) => bar(a.x + 4, a.y + 3.6 + i * 4.9, (a.w - 8) * w, 2, i === 2 ? "mark" : "bar"));
    draw(bubble(b.x, b.y, b.w, b.h, 2.4, "right"), "accent");
    [0.92, 0.56].forEach((w, i) => bar(b.x + 4, b.y + 3.5 + i * 4.6, (b.w - 8) * w, 2));
  }

  if (kind === "rating") {
    const step = inner / 5;
    const size = Math.min(step * 0.96, 14);
    for (let i = 0; i < 5; i++) icon(STAR_PATH, pad + step * (i + 0.5), 27, size, "accent");
    lines([[[0.94, "bar"]], [[0.5, "mark"], [0.3, "bar"]], [[0.86, "bar"]], [[0.4, "bar"]]], 41, 6.2, "center");
  }

  if (kind === "people") {
    const r = Math.min(inner * 0.155, 11);
    const y = 31;
    const ax = pad + inner * 0.19;
    const bx = right - inner * 0.19;
    draw(`M${ax + r + 1.6} ${y}H${bx - r - 1.6}`, "outline", { dash: [1.2, 1.4] });
    draw(circle(ax, y, r), "outline");
    icon(PERSON, ax, y, r * 1.16, "outline");
    draw(circle(bx, y, r), "accent");
    icon(PERSON, bx, y, r * 1.16, "accent");
    draw(circle(pad + inner / 2, y, 3.5), "accent", { fill: "card" });
    icon(CHECK, pad + inner / 2, y, 5, "accent", 0.42);
    lines([[[0.9, "bar"]], [[0.28, "bar"], [0.42, "mark"]], [[0.5, "bar"]]], 48, 6.2, "center");
  }

  if (kind === "result") {
    const f = { x: pad, y: 18, w: inner, h: 28 };
    draw(rect(f.x, f.y, f.w, f.h, 1.2), "outline");
    draw(circle(f.x + f.w * 0.2, f.y + 8, 3.2), "outline");
    draw(
      `M${f.x} ${f.y + f.h * 0.86}l${f.w * 0.26} ${-f.h * 0.34}l${f.w * 0.18} ${f.h * 0.22}l${f.w * 0.26} ${-f.h * 0.46}l${f.w * 0.3} ${f.h * 0.5}`,
      "accent",
    );
    // Úchyty rámečku jako při výběru v grafickém programu.
    for (const x of [f.x, f.x + f.w]) for (const y of [f.y, f.y + f.h]) draw(rect(x - 0.9, y - 0.9, 1.8, 1.8, 0.2), "accent", { fill: "card" });
    const badge = { x: right - 9, y: f.y + f.h };
    draw(circle(badge.x, badge.y, 5.4), "accent", { fill: "card" });
    icon(THUMB, badge.x, badge.y, 5.6, "accent", 0.36);
    lines([[[0.7, "bar"]], [[0.28, "mark"], [0.34, "bar"]]], 53.4, 6.2);
  }

  // Autor: kroužek, jméno, pozice a obrysy hvězdiček.
  draw(`M${pad} 66.5H${right}`, "line", { width: 0.18 });
  const avatar = 4.4;
  const ay = 73.5;
  draw(circle(pad + avatar, ay, avatar), "outline");
  icon(PERSON, pad + avatar, ay, 5.4, "outline");
  const nx = pad + avatar * 2 + width * 0.035;
  bar(nx, ay - 2.7, inner * 0.26, 1.9);
  bar(nx, ay + 1.1, inner * 0.38, 1.5, "soft");
  for (let i = 0; i < 5; i++) icon(STAR_PATH, right - (4 - i) * 2.7 - 1.2, ay, 2.5, "accent", 0.2);

  // Dvě čísla: ikona a pruh.
  draw(`M${pad} 80.5H${right}`, "line", { width: 0.18 });
  draw(`M${pad + inner / 2} 83.8V93.8`, "line", { width: 0.18 });
  STAT_ICONS.forEach((paths, i) => {
    const cx = pad + inner * (i + 0.5) * 0.5;
    for (const d of paths) icon(d, cx, 86.6, 5.4, "outline");
    bar(cx - inner * 0.11, 91.9, inner * 0.22, 1.5, "soft");
  });

  return shapes;
}
