"use client";

import React from "react";
import { DocsIntegrationsFrame } from "@/components/docs/DocsPortalShell";

export default function IntegrationsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <DocsIntegrationsFrame>{children}</DocsIntegrationsFrame>;
}
