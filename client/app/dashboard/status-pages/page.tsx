"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { Radio } from "lucide-react";
import { ProjectSelectorGate } from "@/components/dashboard/ProjectSelectorGate";

export default function StatusPagesSelectorPage() {
  const router = useRouter();
  return (
    <ProjectSelectorGate
      icon={<Radio className="h-5 w-5 text-zinc-400" />}
      title="Continue to Status Pages"
      subtitle="Choose a project to continue"
      onSelectProject={(p) => router.push(`/dashboard/status-pages/${p._id}`)}
    />
  );
}
