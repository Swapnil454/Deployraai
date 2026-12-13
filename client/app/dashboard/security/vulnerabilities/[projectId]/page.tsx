"use client";

import React from "react";
import { useParams } from "next/navigation";
import { VulnerabilitiesView } from "@/components/security/VulnerabilitiesView";

export default function SecurityVulnerabilitiesProjectPage() {
  const params = useParams<{ projectId: string }>();
  return <VulnerabilitiesView projectId={params?.projectId} />;
}
