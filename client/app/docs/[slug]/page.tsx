import React from "react";
import { notFound } from "next/navigation";
import { DocsPortalShell } from "@/components/docs/DocsPortalShell";
import { DOC_PAGES, DOC_PAGE_MAP } from "@/lib/docsData";

export function generateStaticParams() {
  return DOC_PAGES.filter((p) => p.slug !== "introduction").map((p) => ({
    slug: p.slug,
  }));
}

export default async function DocsGuideSlugPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  if (slug === "introduction") {
    return <DocsPortalShell doc={DOC_PAGE_MAP.get("introduction")!} />;
  }
  const page = DOC_PAGE_MAP.get(slug);
  if (!page) {
    notFound();
  }
  return <DocsPortalShell doc={page} />;
}
