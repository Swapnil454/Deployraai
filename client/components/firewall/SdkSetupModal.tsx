"use client";

import React, { useState } from "react";
import { X, Copy, Check, GitPullRequest, Loader2, ExternalLink, Shield } from "lucide-react";

interface SdkSetupModalProps {
  open: boolean;
  onClose: () => void;
  projectId: string;
  onCreatePr: () => Promise<{ prUrl?: string; alreadyConfigured?: boolean; filePath?: string }>;
}

export function SdkSetupModal({ open, onClose, projectId, onCreatePr }: SdkSetupModalProps) {
  const [framework, setFramework] = useState<"nextjs" | "express">("nextjs");
  const [copied, setCopied] = useState(false);
  const [creatingPr, setCreatingPr] = useState(false);
  const [prResult, setPrResult] = useState<{ prUrl?: string; alreadyConfigured?: boolean; filePath?: string } | null>(
    null
  );
  const [prError, setPrError] = useState<string | null>(null);

  if (!open) return null;

  const snippet =
    framework === "nextjs"
      ? `// middleware.ts (or proxy.ts on Next.js 16)
import { NextResponse } from "next/server";
import { withFirewall } from "@swapnil454/tracepilot/firewall";

export const middleware = withFirewall(
  () => NextResponse.next(),
  {
    projectId: "${projectId}",
    policyRefreshMs: 15000,
    failOpen: true,
  }
);`
      : `// Express app entry
import { createFirewallMiddleware } from "@swapnil454/tracepilot/firewall";

app.use(createFirewallMiddleware({
  projectId: "${projectId}",
  policyRefreshMs: 15000,
  failOpen: true,
}));`;

  const copyCode = async () => {
    await navigator.clipboard.writeText(snippet);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleOpenPr = async () => {
    setCreatingPr(true);
    setPrError(null);
    try {
      const res = await onCreatePr();
      setPrResult(res);
    } catch (err: any) {
      setPrError(err?.message || "Could not create PR automatically");
    } finally {
      setCreatingPr(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 font-sans">
      <div className="w-full max-w-2xl rounded-xl border border-zinc-800 bg-[#141417] text-zinc-100 shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <Shield className="h-4 w-4 text-zinc-200" />
            <h2 className="text-[16px] font-semibold text-white">Enable Live Edge Firewall Enforcement</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-zinc-400 hover:bg-[#1e1e24] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          <p className="text-[14px] leading-relaxed text-zinc-300">
            Install <code className="rounded bg-[#1a1a20] px-1.5 py-0.5 text-zinc-100">@swapnil454/tracepilot</code> to enforce custom WAF rules, sliding-window rate limits, Attack Challenge Mode, and real-time bot telemetry directly in Next.js Middleware or Express.
          </p>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setFramework("nextjs")}
              className={`rounded-lg border px-3 py-1.5 text-[13px] font-medium ${
                framework === "nextjs"
                  ? "border-white bg-white text-black"
                  : "border-zinc-800 bg-[#101013] text-zinc-300 hover:bg-[#1a1a20]"
              }`}
            >
              Next.js Middleware
            </button>
            <button
              type="button"
              onClick={() => setFramework("express")}
              className={`rounded-lg border px-3 py-1.5 text-[13px] font-medium ${
                framework === "express"
                  ? "border-white bg-white text-black"
                  : "border-zinc-800 bg-[#101013] text-zinc-300 hover:bg-[#1a1a20]"
              }`}
            >
              Express / Node
            </button>
          </div>

          <div className="rounded-lg border border-zinc-800 bg-[#101013]">
            <div className="flex items-center justify-between border-b border-zinc-800 px-3.5 py-2">
              <span className="text-[12px] font-medium text-zinc-400">
                npm install @swapnil454/tracepilot@^0.2.18
              </span>
              <button
                type="button"
                onClick={copyCode}
                className="inline-flex items-center gap-1.5 rounded border border-zinc-700 bg-[#1a1a20] px-2.5 py-1 text-[12px] font-medium text-zinc-200 hover:bg-[#232329]"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? "Copied" : "Copy"}
              </button>
            </div>
            <pre className="overflow-x-auto p-3.5 text-[13px] leading-relaxed text-zinc-200">
              <code>{snippet}</code>
            </pre>
          </div>

          {prError && (
            <div className="rounded-lg border border-red-900 bg-red-950/60 px-3 py-2 text-[13px] text-red-200">
              {prError}
            </div>
          )}

          {prResult && (
            <div className="rounded-lg border border-emerald-900 bg-emerald-950/50 px-3.5 py-2.5 text-[13px] text-emerald-200">
              {prResult.alreadyConfigured ? (
                <span>Firewall middleware is already configured in {prResult.filePath}.</span>
              ) : (
                <div className="flex items-center justify-between gap-3">
                  <span>Opened Pull Request adding firewall middleware ({prResult.filePath}).</span>
                  {prResult.prUrl && (
                    <a
                      href={prResult.prUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-white underline"
                    >
                      View PR <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800 pt-4">
            <button
              type="button"
              onClick={handleOpenPr}
              disabled={creatingPr}
              className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-[14px] font-semibold text-black hover:bg-zinc-200 disabled:opacity-50"
            >
              {creatingPr ? <Loader2 className="h-4 w-4 animate-spin" /> : <GitPullRequest className="h-4 w-4" />}
              Open Setup PR in GitHub
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-zinc-800 bg-[#1a1a20] px-4 py-2 text-[14px] font-medium text-zinc-200 hover:bg-[#232329]"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
