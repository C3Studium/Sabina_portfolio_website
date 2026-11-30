import type { GetServerSideProps } from "next";
import { siteUrl } from "@/components/seo";
import { projectsOrFallback } from "@/components/projects/fallback";
import { getProjects } from "@/lib/site/projects";

// /sitemap.xml — stránky webu a všechny projekty (ze Studia, jinak záloha).
export const getServerSideProps: GetServerSideProps = async ({ res, req }) => {
  const base = siteUrl() || `https://${req.headers.host ?? "localhost"}`;
  let projects: { slug: string }[] = [];
  try {
    projects = projectsOrFallback(await getProjects());
  } catch {
    projects = projectsOrFallback([]);
  }
  // Jen projekty, které mají stránku (stejný seznam jako pages/[lang]/projects/[slug]).
  // Studie z kódu se nepřidávají: skrytý projekt by byl v mapě a vracel 404.
  const slugs = [...new Set(projects.map((p) => p.slug))];
  const urls = [
    { loc: "/", priority: "1.0" },
    { loc: "/projects", priority: "0.9" },
    { loc: "/about", priority: "0.7" },
    { loc: "/ochrana-soukromi", priority: "0.3" },
    { loc: "/cookies", priority: "0.3" },
    { loc: "/obchodni-podminky", priority: "0.3" },
    ...slugs.map((slug) => ({ loc: `/projects/${slug}`, priority: "0.8" })),
  ];
  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls.map((u) => `  <url><loc>${base}${u.loc}</loc><priority>${u.priority}</priority></url>`),
    "</urlset>",
    "",
  ].join("\n");
  res.setHeader("Content-Type", "application/xml; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate");
  res.write(xml);
  res.end();
  return { props: {} };
};

export default function Sitemap() {
  return null;
}
