"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { ProjectSelectorGate } from "@/components/dashboard/ProjectSelectorGate";

const VercelLogsIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" className="h-[18px] w-[18px] text-zinc-400">
    <path d="M10 7h10 M10 12h10 M10 17h10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    <rect x="4" y="6" width="2.5" height="2.5" rx="0.5" fill="currentColor" />
    <rect x="4" y="11" width="2.5" height="2.5" rx="0.5" fill="currentColor" />
    <rect x="4" y="16" width="2.5" height="2.5" rx="0.5" fill="currentColor" />
  </svg>
);

export default function LogsPage() {
  const router = useRouter();
  return (
    <ProjectSelectorGate
      icon={<VercelLogsIcon />}
      title="Continue to Logs"
      subtitle="Choose a project to continue"
      onSelectProject={(p) => router.push(`/dashboard/logs/${p._id}`)}
    />
  );
}
