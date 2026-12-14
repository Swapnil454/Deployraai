"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { Shield } from "lucide-react";
import { ProjectSelectorGate } from "@/components/dashboard/ProjectSelectorGate";

export default function FirewallProjectSelectorPage() {
  const router = useRouter();
  return (
    <ProjectSelectorGate
      icon={<Shield className="h-[18px] w-[18px] text-zinc-400" />}
      title="Firewall & WAF"
      subtitle="Choose a project to continue"
      onSelectProject={(p) => router.push(`/dashboard/firewall/${p._id}`)}
    />
  );
}
