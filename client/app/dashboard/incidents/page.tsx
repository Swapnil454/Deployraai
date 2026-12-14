"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle } from "lucide-react";
import { ProjectSelectorGate } from "@/components/dashboard/ProjectSelectorGate";

export default function IncidentsPage() {
  const router = useRouter();
  return (
    <ProjectSelectorGate
      icon={<AlertTriangle className="h-5 w-5 text-zinc-400" />}
      title="Continue to Incidents"
      subtitle="Choose a project to continue"
      onSelectProject={(p) => router.push(`/dashboard/incidents/${p._id}`)}
    />
  );
}
