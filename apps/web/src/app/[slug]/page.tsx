import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CmsPageView, type CmsPageData } from "../../components/cms-page";

async function getPage(slug: string): Promise<CmsPageData | null> {
  const base = process.env.API_BASE_URL ?? process.env.NEXT_PUBLIC_API_BASE_URL;
  if (!base) return null;
  try {
    const response = await fetch(`${base.replace(/\/$/, "")}/website/pages/${encodeURIComponent(slug)}?locale=hi`, { cache: "no-store" });
    if (!response.ok) return null;
    return await response.json() as CmsPageData;
  } catch { return null; }
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const page = await getPage(slug);
  return page ? {
    title: page.seo_title || page.title,
    description: page.seo_description || page.description || undefined,
  } : {};
}

export default async function PublicCmsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const page = await getPage(slug);
  if (!page) notFound();
  return <CmsPageView page={page} />;
}
