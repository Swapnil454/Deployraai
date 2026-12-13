"use client";

import React from "react";
import { useParams } from "next/navigation";
import { AgentChatWorkspace } from "@/components/agent/AgentChatWorkspace";

export default function AgentChatThreadPage() {
  const params = useParams<{ threadId: string }>();
  return <AgentChatWorkspace initialThreadId={params?.threadId} />;
}
