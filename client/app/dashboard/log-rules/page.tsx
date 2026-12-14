"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { FileText } from "lucide-react";
import { ProjectSelectorGate } from "@/components/dashboard/ProjectSelectorGate";

export default function LogRulesSelectorPage() {
  const router = useRouter();
  return (
    <ProjectSelectorGate
      icon={<FileText className="h-5 w-5 text-zinc-400" />}
      title="Log Rules"
      subtitle="Choose a project to manage parsing rules"
      onSelectProject={(p) => router.push(`/dashboard/projects/${p._id}/logs/settings`)}
    />
  );
}
