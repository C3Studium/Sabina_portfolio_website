import type { GetStaticProps } from "next";
import { languageParams } from "@c3studium/valecms/server/site";
import Seo from "@/components/seo";
import NotFound from "@/components/not-found";
import { getGlobalCopy, type GlobalCopy } from "@/lib/site/globals";
import { getProjects, viewFrom } from "@/lib/site/projects";
import { projectBanners } from "@/lib/site/project-banners";
import { useT } from "@/lib/i18n";

// Vlastní stránka 404. Globály (hlavička, patička, nastavení webu) čte jako
// každá jiná stránka — bez nich hlavička nabízela Reference i s vypnutým
// přepínačem ve Studiu (výchozí hodnota) a odkaz otevřel okno s recenzemi.
// Bannery za číslem z publikovaných projektů (skrytý projekt tu nebude).
// SEO na výchozích hodnotách webu.
const REVALIDATE_SECONDS = 600;

//
// 404 leží mimo pages/[lang] (Next ji chce v kořeni), takže neví, v jakém
// jazyce je. Pošle hlavičku a patičku v každém jazyce (`globalsByLang`) a _app
// vybere podle cookie návštěvníka; `globals` je výchozí jazyk pro první snímek.
type Props = { globals: GlobalCopy; globalsByLang: Record<string, GlobalCopy>; banners: string[] };

export const getStaticProps: GetStaticProps<Props> = async (context) => {
  const langs = languageParams().map(({ lang }) => lang);
  const [all, projects] = await Promise.all([
    Promise.all(langs.map((lang) => getGlobalCopy(viewFrom({ ...context, params: { lang } })))),
    getProjects(),
  ]);
  const globalsByLang = Object.fromEntries(langs.map((lang, index) => [lang, all[index]]));
  const globals = all[0] ?? (await getGlobalCopy(viewFrom(context)));
  return { props: { globals, globalsByLang, banners: projectBanners(projects) }, revalidate: REVALIDATE_SECONDS };
};

export default function NotFoundPage({ banners }: Props) {
  const t = useT();
  return (
    <>
      <Seo
        title={t({ cs: "Stránka nenalezena", en: "Page not found" })}
        description={t({
          cs: "Tahle stránka neexistuje. Zpět na úvod nebo k projektům grafické designérky Sabiny Hudrmentové.",
          en: "This page doesn't exist. Head back home or to the projects of graphic designer Sabina Hudrmentová.",
        })}
        noindex
      />
      <main>
        <NotFound banners={banners} />
      </main>
    </>
  );
}
