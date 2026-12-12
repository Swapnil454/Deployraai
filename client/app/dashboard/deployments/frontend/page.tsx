"use client";

import React, { Suspense } from "react";
import { Loader2 } from "lucide-react";
import { DeploymentCategoryView } from "@/components/dashboard/DeploymentCategoryView";

export default function FrontendDeploymentsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-1 justify-center items-center py-20 bg-black">
          <Loader2 className="h-6 w-6 animate-spin text-zinc-500" />
        </div>
      }
    >
      <DeploymentCategoryView
        deploymentType="frontend"
        title="Frontend Deployments"
        subtitle="Inspect edge and static frontend builds, production promotions, and instant rollbacks."
      />
    </Suspense>
  );
}
