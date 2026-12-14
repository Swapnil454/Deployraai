import React from "react";
import { DocsPortalShell } from "@/components/docs/DocsPortalShell";
import { DOC_PAGE_MAP, DOC_PAGES } from "@/lib/docsData";

export default function DocsIndexPage() {
  const introDoc = DOC_PAGE_MAP.get("introduction") || DOC_PAGES[0];
  return <DocsPortalShell doc={introDoc} />;
}
