"use client";

import React, { useEffect, useState } from "react";
import {
  X,
  Copy,
  Check,
  GitPullRequest,
  Loader2,
  ExternalLink,
  Shield,
  Sparkles,
  AlertTriangle,
  CheckCircle2,
  Ban,
  RefreshCw,
} from "lucide-react";
import type { FirewallStackAnalysis } from "./types";

interface SdkSetupModalProps {
  open: boolean;
  onClose: () => void;
  projectId: string;
  apiBase: string;
  onCreatePr: () => Promise<{
    prUrl?: string;
    alreadyConfigured?: boolean;
    filePath?: string;
    analysis?: FirewallStackAnalysis;
  }>;
}

export function SdkSetupModal({ open, onClose, projectId, apiBase, onCreatePr }: SdkSetupModalProps) {
  const [framework, setFramework] = useState<"nextjs" | "express">("nextjs");
  const [copied, setCopied] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState<FirewallStackAnalysis | null>(null);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);

  const [creatingPr, setCreatingPr] = useState(false);
  const [prResult, setPrResult] = useState<{
    prUrl?: string;
    alreadyConfigured?: boolean;
    filePath?: string;
  } | null>(null);
  const [prError, setPrError] = useState<string | null>(null);

  const runAnalysis = async (force = false) => {
    if (!projectId) return;
    setAnalyzing(true);
    setAnalyzeError(null);
    try {
      const res = await fetch(
        `${apiBase}/api/firewall/${projectId}/analyze${force ? "?force=1" : ""}`,
        { credentials: "include" }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Failed to inspect project repository");
      if (data?.analysis) {
        const a: FirewallStackAnalysis = data.analysis;
        setAnalysis(a);
        if (a.recommendedStrategy?.includes("express")) {
          setFramework("express");
        } else if (a.recommendedStrategy?.includes("nextjs")) {
          setFramework("nextjs");
        }
      }
    } catch (err: any) {
      setAnalyzeError(err?.message || "Could not analyze repository stack");
    } finally {
      setAnalyzing(false);
    }
  };

  useEffect(() => {
    if (open && !analysis && !analyzing) {
      runAnalysis(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, projectId]);

  if (!open) return null;

  const snippet =
    framework === "nextjs"
      ? `// ${analysis?.targets?.nextTargetFile || "middleware.ts (or proxy.ts on Next.js 16)"}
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
      : `// ${analysis?.targets?.expressEntryPath || "Express app entry"}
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
      if (res?.analysis) setAnalysis(res.analysis);
    } catch (err: any) {
      setPrError(err?.message || "Could not create PR automatically");
    } finally {
      setCreatingPr(false);
    }
  };

  const suitabilityBadge = () => {
    if (!analysis) return null;
    if (analysis.suitability === "suitable") {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-800 bg-emerald-950/70 px-2.5 py-0.5 text-[12px] font-medium text-emerald-300">
          <CheckCircle2 className="h-3.5 w-3.5" /> Compatible for Live Enforcement
        </span>
      );
    }
    if (analysis.suitability === "partial") {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-800 bg-amber-950/70 px-2.5 py-0.5 text-[12px] font-medium text-amber-300">
          <AlertTriangle className="h-3.5 w-3.5" /> Manual Integration Recommended
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-red-800 bg-red-950/70 px-2.5 py-0.5 text-[12px] font-medium text-red-300">
        <Ban className="h-3.5 w-3.5" /> Not Suitable for SDK Firewall
      </span>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 font-sans">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-zinc-800 bg-[#141417] text-zinc-100 shadow-2xl">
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
          {/* Deep Repository + AI Stack Compatibility Check */}
          <div className="rounded-xl border border-zinc-800 bg-[#101013] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-blue-400" />
                <span className="text-[13.5px] font-semibold text-white">
                  Repository Stack & Compatibility Analysis
                </span>
              </div>
              <div className="flex items-center gap-2">
                {suitabilityBadge()}
                <button
                  type="button"
                  disabled={analyzing}
                  onClick={() => runAnalysis(true)}
                  className="inline-flex items-center gap-1 rounded border border-zinc-800 bg-[#141417] px-2 py-1 text-[11.5px] text-zinc-300 hover:bg-[#1c1c22] disabled:opacity-50"
                  title="Re-scan GitHub repository"
                >
                  <RefreshCw className={`h-3 w-3 ${analyzing ? "animate-spin" : ""}`} />
                  Re-scan
                </button>
              </div>
            </div>

            {analyzing ? (
              <div className="flex items-center gap-2 py-2 text-[13px] text-zinc-400">
                <Loader2 className="h-4 w-4 animate-spin" />
                Inspecting repository tree, package dependencies, and middleware entrypoints...
              </div>
            ) : analyzeError ? (
              <p className="text-[13px] text-amber-300">{analyzeError}</p>
            ) : analysis ? (
              <div className="space-y-2.5 text-[13px]">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-zinc-400">Detected Stack:</span>
                  <span className="rounded bg-[#1a1a20] px-2 py-0.5 font-medium text-zinc-100 border border-zinc-800">
                    {analysis.stackSummary}
                  </span>
                  {analysis.aiPowered && (
                    <span className="rounded bg-blue-950/60 border border-blue-800/70 px-2 py-0.5 text-[11px] font-medium text-blue-300">
                      AI Verified
                    </span>
                  )}
                </div>

                <p className="leading-relaxed text-zinc-300">{analysis.explanation}</p>

                {(analysis.targets.packageJsonPath || analysis.targets.targetFilePath) && (
                  <div className="flex flex-wrap gap-2 pt-0.5 text-[12px] text-zinc-400">
                    {analysis.targets.packageJsonPath && (
                      <span>
                        Manifest:{" "}
                        <code className="rounded bg-[#18181d] px-1.5 py-0.5 text-zinc-200">
                          {analysis.targets.packageJsonPath}
                        </code>
                      </span>
                    )}
                    {analysis.targets.targetFilePath && (
                      <span>
                        Entrypoint:{" "}
                        <code className="rounded bg-[#18181d] px-1.5 py-0.5 text-zinc-200">
                          {analysis.targets.targetFilePath}
                        </code>
                      </span>
                    )}
                  </div>
                )}

                {analysis.warnings.length > 0 && (
                  <div className="space-y-1 rounded-lg border border-amber-900/70 bg-amber-950/30 p-2.5 text-[12.5px] text-amber-200">
                    {analysis.warnings.map((w, i) => (
                      <p key={i}>• {w}</p>
                    ))}
                  </div>
                )}

                {analysis.recommendedSteps.length > 0 && (
                  <div className="space-y-1 text-[12.5px] text-zinc-400">
                    <p className="font-medium text-zinc-300">Recommended Steps:</p>
                    {analysis.recommendedSteps.map((step, i) => (
                      <p key={i}>
                        {i + 1}. {step}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            ) : null}
          </div>

          {analysis?.suitability !== "unsuitable" && (
            <>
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
            </>
          )}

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
              disabled={creatingPr || analyzing || (analysis ? !analysis.canAutoPr : false)}
              title={
                analysis && !analysis.canAutoPr
                  ? "Automatic PR disabled — see compatibility analysis above"
                  : "Open Pull Request with exact middleware changes"
              }
              className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-[14px] font-semibold text-black hover:bg-zinc-200 disabled:cursor-not-allowed disabled:opacity-45"
            >
              {creatingPr ? <Loader2 className="h-4 w-4 animate-spin" /> : <GitPullRequest className="h-4 w-4" />}
              {analysis?.alreadyConfigured
                ? "Already Configured"
                : analysis && !analysis.canAutoPr
                  ? "Auto PR Unsupported for Stack"
                  : "Open Setup PR in GitHub"}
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
