// Karta recenze nakreslená do 2D plátna — stejný vzhled jako DOM karta
// v CTA (.review), aby se dala jako textura ohýbat v ScrollBend (3D). Stejný
// postup jako text karet v galerii hera (FlexCarousel/hover.ts): DOM se
// nekopíruje, karta se nakreslí jeho rozměry a písmem; skutečný text je pro
// čtečky ve skrytém seznamu ScrollBend.
//
// Souřadnice v CSS px karty (kontext škálovaný na dpr), velikosti odvozené
// z výšky karty — karta vypadá stejně v každé velikosti okna.

import type { MarkedLine } from "../lines";
import { ACCENT, ACCENT_RGB, SNOW, SNOW_RGB } from "@/lib/palette";
import { QUOTE_PATH, skeletonShapes, STAR_PATH, STAT_ICONS, type SkeletonKind, type SkeletonTone } from "./review-skeleton";

export type ReviewCardData = {
  text: MarkedLine;
  name: string;
  role: string;
  stars: number;
  /** Monogram firmy (bez loga). */
  monogram: string;
  /** Načtené logo firmy — vyplní kroužek místo monogramu. */
  logo?: HTMLImageElement | null;
  stats: { value: string; label: string }[];
};

/* ---------- Vzhled (jako .review v styles.module.scss) ---------- */

const COLOR = {
  card: "#232323",
  text: SNOW,
  muted: SNOW,
  line: `rgba(${SNOW_RGB}, 0.15)`,
  accent: ACCENT,
};

// Nejmenší písmo textu recenze (CSS px) a nejtěsnější řádky — dál se text
// nezmenšuje, ale utne se třemi tečkami.
const TEXT_MIN = 9;
const LEADING = { loose: 1.62, tight: 1.4 };

type Ctx = CanvasRenderingContext2D & { letterSpacing?: string };

const font = (ctx: Ctx, family: string, size: number, weight = 400, spacing = 0) => {
  ctx.font = `${weight} ${size}px ${family}`;
  if ("letterSpacing" in ctx) ctx.letterSpacing = `${spacing}px`;
};

type Placed = { word: string; marked: boolean; x: number; w: number };

/** Text s barevnými úseky zalomený do šířky (písmo už je nastavené). */
function wrapRuns(ctx: Ctx, runs: MarkedLine, width: number) {
  const space = ctx.measureText(" ").width;
  const rows: Placed[][] = [[]];
  let x = 0;
  for (const [run, marked] of runs) {
    for (const word of run.split(/\s+/).filter(Boolean)) {
      const w = ctx.measureText(word).width;
      if (x > 0 && x + w > width) {
        rows.push([]);
        x = 0;
      }
      rows[rows.length - 1].push({ word, marked, x, w });
      x += w + space;
    }
  }
  return rows;
}

/**
 * Text recenze do místa `width` × `height`: když se nevejde, zmenší se písmo
 * (nejvýš na TEXT_MIN), pak se utne třemi tečkami — do autora pod ním
 * nikdy nevyjede.
 */
function drawRuns(ctx: Ctx, runs: MarkedLine, x: number, y: number, width: number, height: number, family: string, size: number) {
  const layout = (s: number) => {
    font(ctx, family, s, 300);
    const rows = wrapRuns(ctx, runs, width);
    const leading = rows.length * s * LEADING.loose <= height ? LEADING.loose : LEADING.tight;
    return { rows, line: s * leading };
  };
  const smallest = Math.min(size, TEXT_MIN);
  let s = size;
  let { rows, line } = layout(s);
  while (rows.length * line > height && s > smallest) {
    s = Math.max(smallest, s * 0.95);
    ({ rows, line } = layout(s));
  }
  const fit = Math.max(1, Math.floor(height / line));
  if (rows.length > fit) {
    rows = rows.slice(0, fit);
    const last = rows[fit - 1];
    const dots = ctx.measureText("…").width;
    while (last.length > 1 && last[last.length - 1].x + last[last.length - 1].w + dots > width) last.pop();
    last[last.length - 1].word = `${last[last.length - 1].word.replace(/[,.;:!?–-]+$/, "")}…`;
  }
  rows.forEach((row, i) => {
    for (const { word, marked, x: at } of row) {
      ctx.fillStyle = marked ? COLOR.accent : COLOR.text;
      ctx.fillText(word, x + at, y + i * line);
    }
  });
}

// Delší jméno nebo pozice se zmenší nejvýš na tolik, pak se utne.
const FIT_MIN = 0.8;

/** Řádek, který se vejde do šířky: delší se trochu zmenší, pak utne. */
function drawFitted(ctx: Ctx, value: string, x: number, y: number, width: number, family: string, size: number, weight: number, spacing = 0) {
  font(ctx, family, size, weight, spacing);
  let shown = value;
  const wide = ctx.measureText(value).width;
  if (wide > width) {
    const k = Math.max(FIT_MIN, width / wide);
    font(ctx, family, size * k, weight, spacing * k);
    while (shown.length > 1 && ctx.measureText(shown).width > width) shown = `${shown.slice(0, -2).trimEnd()}…`;
  }
  ctx.fillText(shown, x, y);
}

/**
 * Nakreslí kartu do nového plátna (šířka × výška v CSS px).
 *
 * `textScale`: písmo (a řádky textu) větší než v základním rozvržení, které
 * počítá s vysokou kartou na šířku (pás na výšku). Telefon má kartu nízkou,
 * písmo podle výšky by tam mělo pár pixelů.
 */
export function drawReviewCard(data: ReviewCardData, width: number, height: number, family: string, dpr = 2, textScale = 1) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  const ctx = canvas.getContext("2d") as Ctx | null;
  if (!ctx) return canvas;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.textBaseline = "top";
  const QUOTE = new Path2D(QUOTE_PATH);
  const STAR = new Path2D(STAR_PATH);

  const u = height / 100; // 1 % výšky karty
  const t = u * textScale; // jednotka písma
  const padX = width * 0.07;
  const padY = u * 5.5;
  const inner = width - padX * 2;

  // Podklad (zaoblení dělá shader ScrollBend).
  ctx.fillStyle = COLOR.card;
  ctx.fillRect(0, 0, width, height);

  // Uvozovky.
  const quote = u * 5.4;
  ctx.save();
  ctx.translate(padX, padY);
  ctx.scale(quote / 24, quote / 24);
  ctx.fillStyle = COLOR.accent;
  ctx.fill(QUOTE);
  ctx.restore();

  // Text recenze — do místa nad autorem (linka v 66,5 % výšky).
  const textTop = padY + quote + u * 3.6;
  drawRuns(ctx, data.text, padX, textTop, inner, u * 64 - textTop, family, t * 2.65);

  // Čísla dole (dva sloupce s předělem).
  const statsTop = height - padY - u * 9.5;
  ctx.fillStyle = COLOR.line;
  ctx.fillRect(padX, statsTop - u * 4.5, inner, 1);
  const col = inner / Math.max(1, data.stats.length);
  data.stats.forEach((stat, i) => {
    const cx = padX + col * i + col / 2;
    ctx.textAlign = "center";
    if (stat.value) {
      font(ctx, family, u * 5, 200);
      ctx.fillStyle = COLOR.text;
      ctx.fillText(stat.value, cx, statsTop);
    } else {
      // Údaj bez čísla: ikona (StatIcon v DOM kartě).
      const size = u * 5.2;
      ctx.save();
      ctx.translate(cx - size / 2, statsTop);
      ctx.scale(size / 24, size / 24);
      ctx.lineWidth = Math.max(1.1, 24 / size);
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.strokeStyle = COLOR.text;
      for (const d of STAT_ICONS[i] ?? []) ctx.stroke(new Path2D(d));
      ctx.restore();
    }
    if (stat.label) {
      // Popisek se vejde do svého sloupce (větší písmo na telefonu).
      font(ctx, family, t * 1.7, 300, t * 0.27);
      const wide = ctx.measureText(stat.label.toUpperCase()).width;
      if (wide > col * 0.9) {
        const k = (col * 0.9) / wide;
        font(ctx, family, t * 1.7 * k, 300, t * 0.27 * k);
      }
      ctx.fillStyle = COLOR.muted;
      ctx.fillText(stat.label.toUpperCase(), cx, statsTop + u * 6.6);
    }
    if (i > 0) {
      ctx.fillStyle = COLOR.line;
      ctx.fillRect(padX + col * i, statsTop - u * 1.2, 1, u * 10);
    }
  });
  ctx.textAlign = "left";

  // Autor: kroužek s monogramem, jméno a pozice, hvězdičky.
  const authorTop = statsTop - u * 4.5 - u * 2.6 - u * 8.8;
  ctx.fillStyle = COLOR.line;
  ctx.fillRect(padX, authorTop - u * 2.6, inner, 1);
  const avatar = u * 4.4;
  const ay = authorTop + avatar;
  const star = u * 2.2 * Math.sqrt(textScale);
  if (data.logo) {
    // Jako .reviewLogo v DOM kartě: celé logo v kroužku.
    const k = Math.min((avatar * 2) / data.logo.naturalWidth, (avatar * 2) / data.logo.naturalHeight);
    const w = data.logo.naturalWidth * k;
    const h = data.logo.naturalHeight * k;
    ctx.save();
    ctx.beginPath();
    ctx.arc(padX + avatar, ay, avatar, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(data.logo, padX + avatar - w / 2, ay - h / 2, w, h);
    ctx.restore();
  }
  ctx.strokeStyle = `rgba(${SNOW_RGB}, 0.35)`;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(padX + avatar, ay, avatar, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = COLOR.text;
  if (!data.logo) {
    font(ctx, family, t * 1.7, 500, t * 0.2);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(data.monogram.toUpperCase(), padX + avatar, ay);
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
  }
  // Jméno a pozice končí před hvězdičkami.
  const nx = padX + avatar * 2 + width * 0.035;
  const room = padX + inner - data.stars * (star + u * 0.4) - u * 1.6 - nx;
  drawFitted(ctx, data.name.toUpperCase(), nx, ay - t * 2.6, room, family, t * 2.1, 600, t * 0.17);
  ctx.fillStyle = COLOR.muted;
  drawFitted(ctx, data.role, nx, ay + t * 0.5, room, family, t * 2.1, 300);
  ctx.fillStyle = COLOR.accent;
  for (let i = 0; i < data.stars; i++) {
    ctx.save();
    ctx.translate(padX + inner - (data.stars - i) * (star + u * 0.4), ay - star / 2);
    ctx.scale(star / 24, star / 24);
    ctx.fill(STAR);
    ctx.restore();
  }

  return canvas;
}

/* ---------- Kostra karty (review-skeleton.ts) ---------- */

/** Barvy kostry — tytéž má DOM karta ve Studiu (index.tsx SkeletonCard). */
export const SKELETON_COLOR: Record<SkeletonTone, string> = {
  bar: `rgba(${SNOW_RGB}, 0.15)`,
  soft: `rgba(${SNOW_RGB}, 0.09)`,
  mark: `rgba(${ACCENT_RGB}, 0.5)`,
  line: COLOR.line,
  outline: `rgba(${SNOW_RGB}, 0.34)`,
  accent: COLOR.accent,
  card: COLOR.card,
};

/** Karta bez recenze: kostra skutečné karty — ikony a pruhy místo textu. */
export function drawSkeletonCard(kind: SkeletonKind, width: number, height: number, dpr = 2) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = COLOR.card;
  ctx.fillRect(0, 0, width, height);

  const u = height / 100;
  ctx.scale(u, u);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  for (const shape of skeletonShapes(kind, width / height)) {
    if (shape.kind === "bar") {
      ctx.fillStyle = SKELETON_COLOR[shape.tone];
      ctx.beginPath();
      ctx.roundRect(shape.x, shape.y, shape.w, shape.h, shape.h / 2);
      ctx.fill();
      continue;
    }
    const path = new Path2D(shape.d);
    ctx.save();
    ctx.translate(shape.x, shape.y);
    ctx.scale(shape.k, shape.k);
    if (shape.fill) {
      ctx.fillStyle = SKELETON_COLOR[shape.fill];
      ctx.fill(path);
    }
    if (shape.stroke) {
      // Na malé kartě (telefon) nejmíň 1 px.
      ctx.lineWidth = Math.max(shape.width, (shape.width < 0.2 ? 0.7 : 1) / u) / shape.k;
      ctx.setLineDash(shape.dash?.map((v) => v / shape.k) ?? []);
      ctx.strokeStyle = SKELETON_COLOR[shape.stroke];
      ctx.stroke(path);
    }
    ctx.restore();
  }
  return canvas;
}
