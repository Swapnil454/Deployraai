"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { BarChart2 } from "lucide-react";
import { ProjectSelectorGate } from "@/components/dashboard/ProjectSelectorGate";

export default function AnalyticsPage() {
  const router = useRouter();
  return (
    <ProjectSelectorGate
      icon={<BarChart2 className="h-[18px] w-[18px] text-zinc-400" />}
      title="Continue to Analytics"
      subtitle="Choose a project to continue"
      onSelectProject={(p) => router.push(`/dashboard/analytics/${p._id}`)}
    />
  );
}
