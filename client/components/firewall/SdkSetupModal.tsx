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
  ShieldCheck,
} from "lucide-react";
import type { FirewallStackAnalysis, FirewallVerificationResult } from "./types";

type RuntimeTab = "nextjs" | "express" | "python" | "java" | "go" | "frontend";

interface SdkSetupModalProps {
  open: boolean;
  onClose: () => void;
  projectId: string;
  apiBase: string;
  autoVerifyOnOpen?: boolean;
  onVerifiedSuccess?: () => void;
  onCreatePr: () => Promise<{
    prUrl?: string;
    alreadyConfigured?: boolean;
    alreadyOpenPr?: boolean;
    filePath?: string;
    analysis?: FirewallStackAnalysis;
  }>;
}

export function SdkSetupModal({
  open,
  onClose,
  projectId,
  apiBase,
  autoVerifyOnOpen = false,
  onVerifiedSuccess,
  onCreatePr,
}: SdkSetupModalProps) {
  const [framework, setFramework] = useState<RuntimeTab>("nextjs");
  const [copied, setCopied] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState<FirewallStackAnalysis | null>(null);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);

  const [verifying, setVerifying] = useState(false);
  const [verification, setVerification] = useState<FirewallVerificationResult | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  const [creatingPr, setCreatingPr] = useState(false);
  const [prResult, setPrResult] = useState<{
    prUrl?: string;
    alreadyConfigured?: boolean;
    alreadyOpenPr?: boolean;
    filePath?: string;
  } | null>(null);
  const [prError, setPrError] = useState<string | null>(null);

  const selectTabFromStrategy = (strategy?: string) => {
    if (!strategy) return;
    if (strategy.includes("express") || strategy.includes("node")) setFramework("express");
    else if (strategy.includes("python")) setFramework("python");
    else if (strategy.includes("java")) setFramework("java");
    else if (strategy.includes("go")) setFramework("go");
    else if (strategy.includes("frontend") || strategy.includes("spa")) setFramework("frontend");
    else if (strategy.includes("nextjs")) setFramework("nextjs");
  };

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
        selectTabFromStrategy(a.recommendedStrategy);
      }
    } catch (err: any) {
      setAnalyzeError(err?.message || "Could not analyze repository stack");
    } finally {
      setAnalyzing(false);
    }
  };

  const runVerification = async () => {
    if (!projectId) return;
    setVerifying(true);
    setVerifyError(null);
    try {
      const res = await fetch(`${apiBase}/api/firewall/${projectId}/verify`, {
        credentials: "include",
      });
      const data: FirewallVerificationResult & { error?: string } = await res.json();
      if (!res.ok) throw new Error(data?.error || "Failed to verify firewall setup");
      setVerification(data);
      if (data?.analysis) {
        setAnalysis(data.analysis);
        selectTabFromStrategy(data.analysis.recommendedStrategy);
      }
      if ((data.overallStatus === "verified" || data.checks?.telemetry?.verified) && onVerifiedSuccess) {
        onVerifiedSuccess();
      }
    } catch (err: any) {
      setVerifyError(err?.message || "Verification check failed");
    } finally {
      setVerifying(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    if (!analysis && !analyzing) {
      runAnalysis(false);
    }
    if (autoVerifyOnOpen && !verifying) {
      runVerification();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, projectId, autoVerifyOnOpen]);

  if (!open) return null;

  const snippets: Record<RuntimeTab, { cmd: string; code: string }> = {
    nextjs: {
      cmd: "npm install @swapnil454/tracepilot@^0.2.18",
      code: `// ${analysis?.targets?.nextTargetFile || "middleware.ts (or proxy.ts on Next.js 16)"}
import { NextResponse } from "next/server";
import { withFirewall } from "@swapnil454/tracepilot/firewall";

export const middleware = withFirewall(
  () => NextResponse.next(),
  { projectId: "${projectId}", policyRefreshMs: 15000, failOpen: true }
);`,
    },
    express: {
      cmd: "npm install @swapnil454/tracepilot@^0.2.18",
      code: `// ${analysis?.targets?.expressEntryPath || "Express app entry"}
import { createFirewallMiddleware } from "@swapnil454/tracepilot/firewall";

app.use(createFirewallMiddleware({
  projectId: "${projectId}",
  policyRefreshMs: 15000,
  failOpen: true,
}));`,
    },
    python: {
      cmd: "# Zero external pip dependencies (Python stdlib deployra_firewall.py)",
      code: `# FastAPI:
from deployra_firewall import DeployraFirewallASGI
app.add_middleware(DeployraFirewallASGI)

# Flask:
from deployra_firewall import init_deployra_firewall
init_deployra_firewall(app)`,
    },
    java: {
      cmd: "# Zero external Maven/Gradle dependencies (Java 11+ DeployraFirewallFilter.java)",
      code: `// Spring Boot (@Component @Order(1)) or Servlet Filter:
// Auto-generated DeployraFirewallFilter syncs policy every 15s (fail-open)
// and emits non-blocking HttpClient telemetry for projectId "${projectId}".`,
    },
    go: {
      cmd: "# Stdlib net/http wrapper (deployra_firewall.go)",
      code: `// Wrap your Go HTTP mux cleanly:
http.ListenAndServe(":8080", DeployraFirewall(mux))`,
    },
    frontend: {
      cmd: "npm install @swapnil454/tracepilot@^0.2.18",
      code: `// React / Vite / Static Frontend Entry (src/main.tsx)
import { initBrowserFirewallShield } from "@swapnil454/tracepilot/firewall";

initBrowserFirewallShield({
  projectId: "${projectId}",
});`,
    },
  };

  const activeSnippet = snippets[framework];

  const copyCode = async () => {
    await navigator.clipboard.writeText(activeSnippet.code);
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
      runVerification();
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
          <CheckCircle2 className="h-3.5 w-3.5" /> Compatible for Live Protection
        </span>
      );
    }
    if (analysis.suitability === "partial") {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-800 bg-amber-950/70 px-2.5 py-0.5 text-[12px] font-medium text-amber-300">
          <AlertTriangle className="h-3.5 w-3.5" /> Manual Policy API Setup
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-red-800 bg-red-950/70 px-2.5 py-0.5 text-[12px] font-medium text-red-300">
        <Ban className="h-3.5 w-3.5" /> Manual Integration Required
      </span>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 font-sans">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-zinc-800 bg-[#141417] text-zinc-100 shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <Shield className="h-4 w-4 text-zinc-200" />
            <h2 className="text-[16px] font-semibold text-white">Enable &amp; Verify Firewall Protection</h2>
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
                  Multi-Runtime Stack &amp; Compatibility Analysis
                </span>
              </div>
              <div className="flex items-center gap-2">
                {suitabilityBadge()}
                <button
                  type="button"
                  disabled={analyzing}
                  onClick={() => runAnalysis(true)}
                  className="inline-flex items-center gap-1 rounded border border-zinc-800 bg-[#141417] px-2 py-1 text-[11.5px] text-zinc-300 hover:bg-[#1c1c22] disabled:opacity-50"
                >
                  <RefreshCw className={`h-3 w-3 ${analyzing ? "animate-spin" : ""}`} />
                  Re-scan
                </button>
              </div>
            </div>

            {analyzing ? (
              <div className="flex items-center gap-2 py-2 text-[13px] text-zinc-400">
                <Loader2 className="h-4 w-4 animate-spin" />
                Inspecting Node.js, Python, Java, Go, Next.js &amp; Frontend SPA entrypoints...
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
                  <div className="flex flex-wrap gap-3 pt-0.5 text-[12px] text-zinc-400">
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
                        Target:{" "}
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
              </div>
            ) : null}
          </div>

          {/* 3-Layer Live Deployment Verification Panel */}
          {(verification || verifyError || verifying) && (
            <div className="rounded-xl border border-zinc-800 bg-[#101013] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldCheck
                    className={`h-4 w-4 ${
                      verification?.overallStatus === "verified"
                        ? "text-emerald-400"
                        : verification?.overallStatus === "active_awaiting_telemetry"
                          ? "text-blue-400"
                          : "text-amber-400"
                    }`}
                  />
                  <span className="text-[13.5px] font-semibold text-white">Live Firewall Verification</span>
                </div>
                {verification && (
                  <span
                    className={`rounded-md border px-2 py-0.5 text-[11.5px] font-medium ${
                      verification.overallStatus === "verified"
                        ? "border-emerald-800 bg-emerald-950/70 text-emerald-300"
                        : verification.overallStatus === "active_awaiting_telemetry"
                          ? "border-blue-800 bg-blue-950/70 text-blue-300"
                          : "border-amber-800 bg-amber-950/70 text-amber-300"
                    }`}
                  >
                    {verification.overallStatus === "verified"
                      ? "Verified & Live"
                      : verification.overallStatus === "active_awaiting_telemetry"
                        ? "Live Header Active"
                        : verification.overallStatus === "pending_merge"
                          ? "PR Pending Merge"
                          : verification.overallStatus === "pending_deploy"
                            ? "Pending Deploy"
                            : "Not Active Yet"}
                  </span>
                )}
              </div>

              {verifying ? (
                <div className="flex items-center gap-2 py-2 text-[13px] text-zinc-400">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Checking GitHub code, probing live backend/frontend headers, and querying ClickHouse WAF events...
                </div>
              ) : verifyError ? (
                <p className="text-[13px] text-red-300">{verifyError}</p>
              ) : verification ? (
                <div className="space-y-2.5 text-[13px]">
                  <p className="text-zinc-200">{verification.summary}</p>
                  <p className="text-[12.5px] text-zinc-400">
                    Next Step: <span className="text-zinc-200">{verification.nextStep}</span>
                  </p>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 pt-1">
                    <div className="rounded-lg border border-zinc-800 bg-[#141417] p-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[12px] font-medium text-zinc-300">1. Repo Code</span>
                        {verification.checks.repository.verified ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                        ) : (
                          <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
                        )}
                      </div>
                      <p className="mt-1 truncate text-[11.5px] text-zinc-400">
                        {verification.checks.repository.verified
                          ? verification.checks.repository.filePath || "Configured"
                          : verification.checks.repository.openPr
                            ? `PR #${verification.checks.repository.openPr.number} open`
                            : "Not merged yet"}
                      </p>
                      {verification.checks.repository.openPr && (
                        <a
                          href={verification.checks.repository.openPr.url}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-1 inline-flex items-center gap-1 text-[11px] text-blue-400 underline"
                        >
                          PR #{verification.checks.repository.openPr.number} <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>

                    <div className="rounded-lg border border-zinc-800 bg-[#141417] p-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[12px] font-medium text-zinc-300">2. Live Runtime</span>
                        {verification.checks.runtime.verified ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                        ) : (
                          <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
                        )}
                      </div>
                      <p className="mt-1 truncate text-[11.5px] text-zinc-400">
                        {verification.checks.runtime.verified
                          ? verification.checks.runtime.detectedUrl?.replace(/^https?:\/\//, "")
                          : verification.checks.runtime.probedUrls.length > 0
                            ? verification.checks.runtime.probedUrls
                                .map((u) => `${u.url.replace(/^https?:\/\//, "").split("/")[0]} (${u.status || "timeout"})`)
                                .slice(0, 2)
                                .join(", ")
                            : "No live URLs"}
                      </p>
                    </div>

                    <div className="rounded-lg border border-zinc-800 bg-[#141417] p-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[12px] font-medium text-zinc-300">3. WAF Telemetry</span>
                        {verification.checks.telemetry.verified ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                        ) : (
                          <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
                        )}
                      </div>
                      <p className="mt-1 truncate text-[11.5px] text-zinc-400">
                        {verification.checks.telemetry.verified
                          ? `${verification.checks.telemetry.totalEvents24h.toLocaleString()} live (${
                              verification.checks.telemetry.totalsByAction.allow || 0
                            } allowed · ${
                              (verification.checks.telemetry.totalsByAction.deny || 0) +
                              (verification.checks.telemetry.totalsByAction.challenge || 0) +
                              (verification.checks.telemetry.totalsByAction.rate_limit || 0)
                            } blocked)`
                          : `Source: ${verification.checks.telemetry.source}`}
                      </p>
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          )}

          {/* Runtime Snippets Selector */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "nextjs", label: "Next.js" },
                { id: "express", label: "Node / Express" },
                { id: "python", label: "Python" },
                { id: "java", label: "Java" },
                { id: "go", label: "Go" },
                { id: "frontend", label: "Frontend SPA" },
              ] as Array<{ id: RuntimeTab; label: string }>
            ).map((rt) => (
              <button
                key={rt.id}
                type="button"
                onClick={() => setFramework(rt.id)}
                className={`rounded-lg border px-2.5 py-1.5 text-[12.5px] font-medium ${
                  framework === rt.id
                    ? "border-white bg-white text-black"
                    : "border-zinc-800 bg-[#101013] text-zinc-300 hover:bg-[#1a1a20]"
                }`}
              >
                {rt.label}
              </button>
            ))}
          </div>

          <div className="rounded-lg border border-zinc-800 bg-[#101013]">
            <div className="flex items-center justify-between border-b border-zinc-800 px-3.5 py-2">
              <span className="truncate text-[12px] font-medium text-zinc-400">{activeSnippet.cmd}</span>
              <button
                type="button"
                onClick={copyCode}
                className="inline-flex items-center gap-1.5 rounded border border-zinc-700 bg-[#1a1a20] px-2.5 py-1 text-[12px] font-medium text-zinc-200 hover:bg-[#232329] shrink-0"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? "Copied" : "Copy"}
              </button>
            </div>
            <pre className="overflow-x-auto p-3.5 text-[12.5px] leading-relaxed text-zinc-200">
              <code>{activeSnippet.code}</code>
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
                <span>Firewall integration is already present in {prResult.filePath}.</span>
              ) : (
                <div className="flex items-center justify-between gap-3">
                  <span>
                    {prResult.alreadyOpenPr
                      ? `An open Firewall Setup PR already exists (${prResult.filePath}).`
                      : `Opened Pull Request adding non-destructive firewall integration (${prResult.filePath}).`}
                  </span>
                  {prResult.prUrl && (
                    <a
                      href={prResult.prUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-white underline shrink-0"
                    >
                      View PR <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800 pt-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleOpenPr}
                disabled={creatingPr || analyzing || (analysis ? !analysis.canAutoPr || analysis.alreadyConfigured : false)}
                className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-[14px] font-semibold text-black hover:bg-zinc-200 disabled:cursor-not-allowed disabled:opacity-45"
              >
                {creatingPr ? <Loader2 className="h-4 w-4 animate-spin" /> : <GitPullRequest className="h-4 w-4" />}
                {analysis?.alreadyConfigured ? "Already Configured" : "Open Setup PR in GitHub"}
              </button>

              <button
                type="button"
                onClick={runVerification}
                disabled={verifying}
                className="inline-flex items-center gap-2 rounded-lg border border-emerald-800 bg-emerald-950/60 px-4 py-2 text-[14px] font-medium text-emerald-200 hover:bg-emerald-950 disabled:opacity-50"
              >
                {verifying ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
                Verify Setup
              </button>
            </div>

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
