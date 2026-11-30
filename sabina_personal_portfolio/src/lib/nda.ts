// Co web NESMÍ prozradit z klientské práce (NDA Sabiny s klienty): názvy
// a přesné parametry písem, přesné barvy (kódy) — ani nástroj, kterým by je
// šlo z vizuálu vyčíst. Všechna místa, kterých se to týká, čtou odsud.

import { ACCENT, INK, SNOW } from "./palette";

/**
 * „Rozbalit detail" (Vrstvy / Pixely) na klientských vizuálech v Procesu.
 * Odděluje klientovu sazbu do samostatné vrstvy a jde v něm přibližovat.
 */
export const PROCESS_DETAIL = false;

/**
 * Paleta v kroku 02 Procesu: barvy WEBU, ne klienta. Z dokumentu se
 * nebere (lib/site/home.ts hodnoty kroku 02 zahazuje).
 */
export const CONCEPT_PALETTE = [ACCENT, INK, "#8b929b", SNOW];
