import type { GetServerSideProps } from "next";
import { siteChrome } from "@c3studium/valecms";
import { PREVIEW_LANGUAGE_COOKIE } from "@c3studium/valecms/language";
import { viewFrom } from "@/lib/site/projects";
import Seo from "@/components/seo";
import { getGlobalCopy, type GlobalCopy } from "@/lib/site/globals";

// Náhled povrchu „Kontakt" pro Studio (src/lib/cms/layout.ts: defineSurface
// `preview` + `editor: 'split'`): stránka webu s otevřeným kontaktním modálem
// (_app ho na téhle adrese otevře sám). Studio ji ukazuje vpravo vedle
// formuláře bloku `global.contact` — živě a s dvojklikem na texty.
// Pod /studio/, ale stránka WEBU: siteChrome (hlavička, pozadí, modál).
//
// Na požádání (ne ISR): jazyk náhledu nese cookie Studia (`valecms-preview-lang`,
// výběr jazyka v editoru) a ta se dá přečíst jen z požadavku. Studio/ leží mimo
// src/proxy.ts, takže ji za stránku nikdo nepřepíše na pages/[lang].
type Props = { globals: GlobalCopy };

export const getServerSideProps: GetServerSideProps<Props> = async (context) => {
  // V rámu Studia s konceptem (draft mode) — bloky nesou id pro anotace.
  const draft = Boolean(context.draftMode);
  const lang = draft ? context.req.cookies[PREVIEW_LANGUAGE_COOKIE] : undefined;
  return { props: { globals: await getGlobalCopy(viewFrom({ ...context, params: { lang } })) } };
};

function ContactPreview() {
  return (
    <>
      <Seo title="Kontakt — náhled" description="Náhled kontaktního okna pro Studio." noindex />
      <main />
    </>
  );
}

export default siteChrome(ContactPreview);
