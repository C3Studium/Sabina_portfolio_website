import type { ComponentProps } from "react";
import type { GetStaticProps } from "next";
import { getPageContent } from "@c3studium/valecms/server/site";
import { viewFrom } from "@/lib/site/projects";
import Seo from "@/components/seo";
import PrivacyContent, { type LegalShipped } from "@/components/legal/privacy";
import { TermsSections } from "@/components/legal/terms";
import { getGlobalCopy, type GlobalCopy } from "@/lib/site/globals";
import { useT } from "@/lib/i18n";

// /obchodni-podminky — rozvržení stránky ochrany soukromí (převzaté z webu
// Procházka Group), vlastní texty (components/legal/terms.ts, Studio:
// bloky `obchodni-podminky.*`). NÁVRH — ověří právník.
const REVALIDATE_SECONDS = 600;

const SHIPPED: LegalShipped = {
  hero: {
    tag: "VOP",
    words: "Obchodní podmínky",
    heading: ["Jak spolu", "budeme pracovat", "od zadání po předání."],
    lead: "Objednávka, cena, korektury, předání a autorská práva",
    indexLabel: "Obsah",
  },
  sections: TermsSections,
};

type Props = { content: Record<string, unknown> | null; globals: GlobalCopy };
type ContentProps = ComponentProps<typeof PrivacyContent>;

// Kopie stránky pro každý jazyk webu (pages/[lang], src/proxy.ts).
export { languagePaths as getStaticPaths } from "@/lib/site/language";

export const getStaticProps: GetStaticProps<Props> = async (context) => {
  const view = viewFrom(context);
  const [content, globals] = await Promise.all([getPageContent("/obchodni-podminky", view), getGlobalCopy(view)]);
  return { props: { content: content ?? null, globals }, revalidate: REVALIDATE_SECONDS };
};

export default function Page({ content }: Props) {
  const t = useT();
  return (
    <>
      <Seo
        title={t({ cs: "Obchodní podmínky", en: "Terms and conditions" })}
        description={t({
          cs: "Obchodní podmínky spolupráce s grafickou designérkou Sabinou Hudrmentovou — objednávka, cena, korektury, předání a autorská práva.",
          en: "Terms of working with graphic designer Sabina Hudrmentová — ordering, pricing, revisions, handover and copyright.",
        })}
      />
      <main>
        <PrivacyContent
          hero={(content?.hero as ContentProps["hero"]) ?? null}
          sections={(content?.sections as ContentProps["sections"]) ?? null}
          shipped={SHIPPED}
        />
      </main>
    </>
  );
}
