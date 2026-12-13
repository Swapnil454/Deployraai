"use client";

import React, { Suspense } from "react";
import { SandboxesSnapshotsView } from "@/components/sandboxes/SandboxesSnapshotsView";

export default function SandboxSnapshotsPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-zinc-400">Loading snapshots...</div>}>
      <SandboxesSnapshotsView />
    </Suspense>
  );
}
