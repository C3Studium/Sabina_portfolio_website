// Jazyk návštěvníka bez jazyka v adrese (valecms 2.0.0-beta.20, docs/I18N.md §8a).
//
// `/about` zůstává `/about`. Podle cookie `valecms-lang` (volba v otázce na
// jazyk nebo v přepínači; ve Studiu `valecms-preview-lang`) se požadavek uvnitř
// přepíše na stránku ve skryté složce `pages/[lang]` — `/en/about`. Bez cookie
// výchozí jazyk, takže vyhledávače vidí češtinu.
//
// Seznam jazyků je tentýž jako `defineSite({ languages })` v src/lib/valecms.config.ts
// — build zná jen stránky těch jazyků. Edge: žádný Node, žádná databáze.
import { languageMiddleware } from "@c3studium/valecms/language/middleware";

export default languageMiddleware(["cs", "en"]);

export const config = {
  matcher: ["/((?!api|studio|_next/static|_next/image|.*\\..*).*)"],
};
