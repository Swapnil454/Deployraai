"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { Zap } from "lucide-react";
import { ProjectSelectorGate } from "@/components/dashboard/ProjectSelectorGate";

export default function SpeedInsightsProjectSelectorPage() {
  const router = useRouter();
  return (
    <ProjectSelectorGate
      icon={<Zap className="h-[18px] w-[18px] text-zinc-400" />}
      title="Speed Insights"
      subtitle="Choose a project to continue"
      onSelectProject={(p) => router.push(`/dashboard/speed-insights/${p._id}`)}
    />
  );
}
