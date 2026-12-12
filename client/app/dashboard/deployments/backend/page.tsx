"use client";

import React, { Suspense } from "react";
import { Loader2 } from "lucide-react";
import { DeploymentCategoryView } from "@/components/dashboard/DeploymentCategoryView";

export default function BackendDeploymentsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-1 justify-center items-center py-20 bg-black">
          <Loader2 className="h-6 w-6 animate-spin text-zinc-500" />
        </div>
      }
    >
      <DeploymentCategoryView
        deploymentType="backend"
        title="Backend Deployments"
        subtitle="Track API service rollouts across Render & Railway, health status, and commit revisions."
      />
    </Suspense>
  );
}
