"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import { ProjectSelectorGate } from "@/components/dashboard/ProjectSelectorGate";

export default function IssuesPage() {
  const router = useRouter();
  return (
    <ProjectSelectorGate
      icon={<ShieldAlert className="h-5 w-5 text-zinc-400" />}
      title="Continue to Issues"
      subtitle="Choose a project to continue"
      onSelectProject={(p) => router.push(`/dashboard/issues/${p._id}`)}
    />
  );
}
