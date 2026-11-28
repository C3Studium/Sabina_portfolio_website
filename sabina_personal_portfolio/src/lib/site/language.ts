// Jazyky stránek — SERVER ONLY (import jen z getStaticPaths / getStaticProps).
//
// Stránky webu leží ve skryté složce `pages/[lang]` (valecms 2.0.0-beta.20,
// docs/I18N.md §8a): `/about` je pořád `/about`, jazyk vybírá src/proxy.ts
// podle cookie a uvnitř přepíše na `/en/about`. Build tedy musí vyrobit
// každou stránku v každém jazyce, který zná `defineSite({ languages })`.
import type { GetStaticPaths } from 'next'
import { languageParams } from '@c3studium/valecms/server/site'

/** `[{ params: { lang: 'cs' } }, { params: { lang: 'en' } }]` */
export const languagePathParams = () => languageParams().map((params) => ({ params }))

/** Stránka bez dalších parametrů: jedna kopie na jazyk, jiný jazyk = 404. */
export const languagePaths: GetStaticPaths = async () => ({ paths: languagePathParams(), fallback: false })
