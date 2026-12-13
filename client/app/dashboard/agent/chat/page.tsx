"use client";

import React, { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { AgentChatWorkspace } from "@/components/agent/AgentChatWorkspace";

function AgentChatNewInner() {
  const searchParams = useSearchParams();
  const projectId = searchParams?.get("projectId") || undefined;
  return <AgentChatWorkspace initialProjectId={projectId} />;
}

export default function AgentChatNewPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-black flex items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-zinc-400" />
        </div>
      }
    >
      <AgentChatNewInner />
    </Suspense>
  );
}
