"use client";

import React from "react";
import { useParams } from "next/navigation";
import { SandboxesOverview } from "@/components/sandboxes/SandboxesOverview";

export default function ProjectSandboxesPage() {
  const params = useParams();
  const projectId = typeof params?.projectId === "string" ? params.projectId : "";
  return <SandboxesOverview projectId={projectId} />;
}
