"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { Server } from "lucide-react";
import { ProjectSelectorGate } from "@/components/dashboard/ProjectSelectorGate";

export default function InfrastructureSelectorPage() {
  const router = useRouter();
  return (
    <ProjectSelectorGate
      icon={<Server className="h-5 w-5 text-zinc-400" />}
      title="Infrastructure Metrics"
      subtitle="Choose a project to view metrics"
      onSelectProject={(p) => router.push(`/dashboard/projects/${p._id}/infrastructure`)}
    />
  );
}
