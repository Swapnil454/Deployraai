"use client";

import React from "react";
import { useParams } from "next/navigation";
import { CodeReviewsView } from "@/components/agent/CodeReviewsView";

export default function AgentProjectCodeReviewsPage() {
  const params = useParams<{ projectId: string }>();
  return <CodeReviewsView projectId={params?.projectId} />;
}
