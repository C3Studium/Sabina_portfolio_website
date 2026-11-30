// Karty s ikonou v pásu recenzí. Dokud je ve Studiu méně než MIN_CARDS
// recenzí, pás se doplní na MIN_CARDS kartami s kresbou místo textu —
// vymyšlená recenze na web nesmí (ani jako zástupná).
//
// Vzhled jako karty na /about (about-me/cards.tsx): kroužek s ikonou vlevo
// nahoře a velká linková kresba přes kartu. Kresby jsou jen tahy (Path2D /
// SVG `d`), aby je uměla nakreslit karta v plátně (review-card.ts) i DOM
// karta ve Studiu (index.tsx).

/** Kolik karet má pás nejmíň (recenze + karty s ikonou). */
export const MIN_CARDS = 5;

export type ReviewIcon = {
  key: string;
  /** Velká kresba, souřadnice 120 × 120. */
  art: string[];
  /** Čárkované tahy kresby, 120 × 120. */
  dashed?: string[];
  /** Ikona v kroužku, 24 × 24. */
  badge: string[];
};

const circle = (cx: number, cy: number, r: number) =>
  `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0Z`;

const star = (cx: number, cy: number, outer: number, inner = outer * 0.46) => {
  const points = Array.from({ length: 10 }, (_, i) => {
    const r = i % 2 ? inner : outer;
    const a = (Math.PI / 5) * i - Math.PI / 2;
    return `${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`;
  });
  return `M${points.join("L")}Z`;
};

// Srdce kolem středu (60, 60), velikost k.
const heart = (k: number) => {
  const p = (x: number, y: number) => `${(60 + x * k).toFixed(2)} ${(60 + y * k).toFixed(2)}`;
  return `M${p(0, 42)}C${p(-34, 18)} ${p(-46, 2)} ${p(-46, -14)}C${p(-46, -32)} ${p(-32, -40)} ${p(-21, -40)}C${p(-11, -40)} ${p(-4, -34)} ${p(0, -25)}C${p(4, -34)} ${p(11, -40)} ${p(21, -40)}C${p(32, -40)} ${p(46, -32)} ${p(46, -14)}C${p(46, 2)} ${p(34, 18)} ${p(0, 42)}Z`;
};

/** Pět kreseb: hodnocení, slova, radost, spolupráce, výsledky. */
export const REVIEW_ICONS: ReviewIcon[] = [
  {
    key: "star",
    art: [star(60, 62, 46), star(60, 62, 31), star(60, 62, 16)],
    dashed: [circle(60, 60, 52)],
    badge: ["m12 3.4 2.7 5.6 6.1.8-4.4 4.3 1 6-5.4-2.8-5.4 2.8 1-6-4.4-4.3 6.1-.8L12 3.4Z"],
  },
  {
    key: "bubble",
    art: [
      "M24 20h72a12 12 0 0 1 12 12v42a12 12 0 0 1-12 12H62L40 106V86H24a12 12 0 0 1-12-12V32a12 12 0 0 1 12-12Z",
      "M27 28h66a7 7 0 0 1 7 7v36a7 7 0 0 1-7 7H27a7 7 0 0 1-7-7V35a7 7 0 0 1 7-7Z",
      "M32 43h42M32 53h56M32 63h30",
    ],
    badge: ["M5 4.5h14a1.8 1.8 0 0 1 1.8 1.8v8.2a1.8 1.8 0 0 1-1.8 1.8h-6.6L8 20.2v-3.9H5a1.8 1.8 0 0 1-1.8-1.8V6.3A1.8 1.8 0 0 1 5 4.5Z"],
  },
  {
    key: "heart",
    art: [heart(1), heart(0.68), heart(0.36)],
    dashed: [circle(60, 60, 54)],
    badge: ["M12 20.2C6 16 3.4 13 3.4 9.4 3.4 6.8 5.4 5 7.6 5c1.9 0 3.4 1 4.4 2.9C13 6 14.5 5 16.4 5c2.2 0 4.2 1.8 4.2 4.4 0 3.6-2.6 6.6-8.6 10.8Z"],
  },
  {
    key: "rings",
    art: [circle(43, 60, 33), circle(77, 60, 33), circle(43, 60, 22), circle(77, 60, 22), "M10 60h100M60 18v84"],
    badge: [circle(8.8, 12, 5.8), circle(15.2, 12, 5.8)],
  },
  {
    key: "growth",
    art: [
      "M14 104h94",
      "M22 104V82h14v22M46 104V68h14v36M70 104V52h14v52M94 104V34h14v70",
      "M18 72C34 68 42 56 54 50s24-10 46-34",
      "M86 14l15 1-1 15",
      circle(54, 50, 3),
    ],
    badge: ["M3.4 17.2 9.6 11l4 4 7-8", "M15.2 7h5.4v5.4"],
  },
];
