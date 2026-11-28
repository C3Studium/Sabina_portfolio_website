import type { GetStaticProps } from "next";
import { getPageContent } from "@c3studium/valecms/server/site";
import { viewFrom } from "@/lib/site/projects";
import Seo from "@/components/seo";
import PrivacyContent from "@/components/legal/privacy";
import type { ComponentProps } from "react";

type PrivacyProps = ComponentProps<typeof PrivacyContent>;
import { getGlobalCopy, type GlobalCopy } from "@/lib/site/globals";
import { useT } from "@/lib/i18n";

// /ochrana-soukromi — převzaté z webu Procházka Group (komponenta, obsah i model ve
// Studiu: src/lib/cms/legal.ts). ISR: právní text se mění párkrát za rok
// a `revalidate` je to, čím publikace ze Studia dorazí bez nasazení.
const REVALIDATE_SECONDS = 600;

type Props = { content: Record<string, unknown> | null; globals: GlobalCopy };

// Kopie stránky pro každý jazyk webu (pages/[lang], src/proxy.ts).
export { languagePaths as getStaticPaths } from "@/lib/site/language";

export const getStaticProps: GetStaticProps<Props> = async (context) => {
  const view = viewFrom(context);
  const [content, globals] = await Promise.all([getPageContent("/ochrana-soukromi", view), getGlobalCopy(view)]);
  return { props: { content: content ?? null, globals }, revalidate: REVALIDATE_SECONDS };
};

export default function Page({ content }: Props) {
  const t = useT();
  return (
    <>
      <Seo
        title={t({ cs: "Ochrana osobních údajů", en: "Privacy policy" })}
        description={t({
          cs: "Jak Sabina Hudrmentová zpracovává a chrání vaše osobní údaje, na jakém právním základě a jaká máte práva podle GDPR.",
          en: "How Sabina Hudrmentová processes and protects your personal data, on what legal basis, and what rights you have under the GDPR.",
        })}
      />
      <main>
        <PrivacyContent hero={(content?.hero as PrivacyProps["hero"]) ?? null} sections={(content?.sections as PrivacyProps["sections"]) ?? null} />
      </main>
    </>
  );
}
