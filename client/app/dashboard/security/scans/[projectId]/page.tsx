"use client";

import React from "react";
import { useParams } from "next/navigation";
import { ScansView } from "@/components/security/ScansView";

export default function SecurityScansProjectPage() {
  const params = useParams<{ projectId: string }>();
  return <ScansView projectId={params?.projectId} />;
}
