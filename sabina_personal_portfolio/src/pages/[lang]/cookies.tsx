import type { GetStaticProps } from "next";
import { getPageContent } from "@c3studium/valecms/server/site";
import { viewFrom } from "@/lib/site/projects";
import Seo from "@/components/seo";
import CookiesContent, { type CookiesCopy } from "@/components/legal/cookies";
import { getGlobalCopy, type GlobalCopy } from "@/lib/site/globals";
import { useT } from "@/lib/i18n";

// /cookies — převzaté z webu Procházka Group (komponenta, obsah i model ve
// Studiu: src/lib/cms/legal.ts). ISR: právní text se mění párkrát za rok
// a `revalidate` je to, čím publikace ze Studia dorazí bez nasazení.
const REVALIDATE_SECONDS = 600;

type Props = { content: Record<string, unknown> | null; globals: GlobalCopy };

// Kopie stránky pro každý jazyk webu (pages/[lang], src/proxy.ts).
export { languagePaths as getStaticPaths } from "@/lib/site/language";

export const getStaticProps: GetStaticProps<Props> = async (context) => {
  const view = viewFrom(context);
  const [content, globals] = await Promise.all([getPageContent("/cookies", view), getGlobalCopy(view)]);
  return { props: { content: content ?? null, globals }, revalidate: REVALIDATE_SECONDS };
};

export default function Page({ content }: Props) {
  const t = useT();
  return (
    <>
      <Seo
        title={t({ cs: "Zásady používání cookies", en: "Cookie policy" })}
        description={t({
          cs: "Jaké cookies web Sabiny Hudrmentové používá, k čemu slouží a jak si jejich nastavení můžete kdykoli změnit.",
          en: "Which cookies Sabina Hudrmentová's site uses, what they're for, and how you can change your settings at any time.",
        })}
      />
      <main>
        <CookiesContent content={content as CookiesCopy | null} />
      </main>
    </>
  );
}
