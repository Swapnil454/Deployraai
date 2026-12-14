"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Activity,
  BarChart3,
  Bot,
  CheckCircle2,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Sparkles,
} from "lucide-react";

const FEATURE_LABELS: Record<string, string> = {
  pr_code_review: "PR Code Reviews",
  agent_chat: "Agent Chat",
  auto_pr_fix: "Auto Fix PRs",
  deployment_analysis: "Deployment Diagnostics",
  analytics_insight: "Analytics Insights",
  patch_validation: "Patch Verification",
};

function AgentUsageInner() {
  const searchParams = useSearchParams();
  const projectId = searchParams?.get("projectId") || "";

  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [chartMetric, setChartMetric] = useState<"tokens" | "runs">("tokens");
  const [recentTab, setRecentTab] = useState<"reviews" | "events">("reviews");

  const fetchUsage = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const q = projectId ? `?projectId=${encodeURIComponent(projectId)}` : "";
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || ""}/api/agent/usage${q}`, {
        credentials: "include",
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load usage");
      setData(json);
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    fetchUsage();
  }, [fetchUsage]);

  const dailySeries = data?.dailySeries || [];
  const maxDailyMetric = useMemo(() => {
    const vals = dailySeries.map((d: any) =>
      chartMetric === "tokens" ? Number(d.tokens || 0) : Number(d.runs || 0)
    );
    return Math.max(1, ...vals);
  }, [dailySeries, chartMetric]);

  const summary = data?.summary || {};
  const maxFeatureRuns = useMemo(
    () => Math.max(1, ...(data?.byFeature || []).map((f: any) => Number(f.runs || 0))),
    [data]
  );

  return (
    <div className="min-h-screen bg-black text-zinc-100 font-sans">
      <div className="max-w-[1440px] mx-auto px-5 sm:px-8 py-7 space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-[28px] font-semibold text-white tracking-tight">Agent Usage</h1>
            <p className="text-[15px] text-zinc-400 mt-1">
              Live database metering across PR code reviews, Agent chat sessions, and AI diagnostics.
            </p>
          </div>
          <div className="flex items-center gap-2 flex-nowrap shrink-0 self-start sm:self-auto">
            <Link
              href={projectId ? `/dashboard/agent/${projectId}` : "/dashboard/agent"}
              className="h-9 xl:h-10 px-3 xl:px-3.5 rounded-lg border border-zinc-700 bg-[#18181f] hover:bg-[#22222b] text-[12.5px] xl:text-[13.5px] font-medium text-zinc-100 flex items-center gap-2 whitespace-nowrap transition-colors"
            >
              View Code Reviews
            </Link>
            <button
              type="button"
              onClick={fetchUsage}
              title="Refresh"
              aria-label="Refresh"
              className="h-9 w-9 xl:h-10 xl:w-10 rounded-lg border border-zinc-700 bg-[#18181f] hover:bg-[#22222b] text-zinc-100 flex items-center justify-center shrink-0 transition-colors"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="rounded-xl border border-red-900/70 bg-red-950/45 px-4 py-3 text-[14px] text-red-200">
            {errorMsg}
          </div>
        )}

        {loading && !data ? (
          <div className="rounded-xl border border-zinc-800 bg-[#111115] py-16 flex justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-zinc-400" />
          </div>
        ) : (
          <>
            {/* Top KPI Strip */}
            <div className="grid grid-cols-2 md:grid-cols-5 gap-2.5 xl:gap-3.5">
              {[
                {
                  label: "Total Executions",
                  value: summary.totalRuns || 0,
                  sub: `${summary.totalChatThreads || 0} chat thread(s)`,
                  icon: Sparkles,
                },
                {
                  label: "Tokens Metered",
                  value: Number(summary.totalTokens || 0).toLocaleString(),
                  sub:
                    (summary.totalPromptTokens || 0) > 0
                      ? `${Number(summary.totalPromptTokens).toLocaleString()} in · ${Number(
                          summary.totalCompletionTokens || 0
                        ).toLocaleString()} out`
                      : "PR Reviews & Chat",
                  icon: BarChart3,
                },
                {
                  label: "PR Code Reviews",
                  value: summary.totalReviews || 0,
                  sub: "Deep framework audits",
                  icon: Bot,
                },
                {
                  label: "Validated Patches",
                  value: summary.verifiedFindings || 0,
                  sub: "Syntax & hunk verified",
                  icon: CheckCircle2,
                },
                {
                  label: "Filtered Unverified",
                  value: summary.rejectedHallucinations || 0,
                  sub: "Blocked before delivery",
                  icon: ShieldAlert,
                },
              ].map((card) => {
                const Icon = card.icon;
                return (
                  <div
                    key={card.label}
                    className="rounded-xl border border-zinc-800 bg-[#111115] p-3 xl:p-4 flex flex-col justify-between min-w-0"
                  >
                    <div className="flex items-center justify-between gap-1.5 text-[11.5px] xl:text-[13px] font-medium text-zinc-400">
                      <span className="truncate">{card.label}</span>
                      <Icon className="h-3.5 w-3.5 xl:h-4 xl:w-4 text-zinc-500 shrink-0" />
                    </div>
                    <div className="mt-1.5 xl:mt-2">
                      <div className="text-[20px] xl:text-[26px] font-semibold text-white leading-tight tabular-nums">{card.value}</div>
                      <div className="text-[11px] xl:text-[12px] text-zinc-500 mt-1 truncate">{card.sub}</div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* 14-Day Activity Chart + Capability Breakdown */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              <div className="lg:col-span-2 rounded-xl border border-zinc-800 bg-[#111115] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-[16px] font-semibold text-white">14-Day Activity</h2>
                    <p className="text-[12.5px] text-zinc-400">
                      Daily {chartMetric === "tokens" ? "token volume" : "AI execution count"} across the last 14 days
                    </p>
                  </div>

                  <div className="inline-flex rounded-lg border border-zinc-800 bg-[#0b0b0e] p-1">
                    <button
                      type="button"
                      onClick={() => setChartMetric("tokens")}
                      className={`px-3 py-1 rounded-md text-[12.5px] font-medium transition-colors ${
                        chartMetric === "tokens"
                          ? "bg-[#22222c] text-white"
                          : "text-zinc-400 hover:text-zinc-200"
                      }`}
                    >
                      Tokens
                    </button>
                    <button
                      type="button"
                      onClick={() => setChartMetric("runs")}
                      className={`px-3 py-1 rounded-md text-[12.5px] font-medium transition-colors ${
                        chartMetric === "runs"
                          ? "bg-[#22222c] text-white"
                          : "text-zinc-400 hover:text-zinc-200"
                      }`}
                    >
                      Runs
                    </button>
                  </div>
                </div>

                <div className="relative pt-4">
                  {/* Subtle horizontal guide lines */}
                  <div className="pointer-events-none absolute inset-x-0 top-4 bottom-7 flex flex-col justify-between">
                    <div className="border-t border-zinc-800/70 flex justify-end">
                      <span className="text-[11px] text-zinc-500 -mt-2.5 bg-[#111115] pl-1.5">
                        {maxDailyMetric.toLocaleString()}
                      </span>
                    </div>
                    <div className="border-t border-dashed border-zinc-800/50 flex justify-end">
                      <span className="text-[11px] text-zinc-500 -mt-2.5 bg-[#111115] pl-1.5">
                        {Math.round(maxDailyMetric / 2).toLocaleString()}
                      </span>
                    </div>
                    <div className="border-t border-zinc-800/80" />
                  </div>

                  <div className="relative h-48 flex items-end gap-2 pt-2 pb-1">
                    {dailySeries.map((day: any, idx: number) => {
                      const val =
                        chartMetric === "tokens" ? Number(day.tokens || 0) : Number(day.runs || 0);
                      const heightPct = val > 0 ? Math.max(6, Math.round((val / maxDailyMetric) * 100)) : 0;
                      const showLabel = idx % 2 === 0 || idx === dailySeries.length - 1;

                      return (
                        <div key={day._id} className="flex-1 flex flex-col items-center gap-2 min-w-0 group">
                          <div className="w-full h-36 flex items-end justify-center relative">
                            {val > 0 ? (
                              <div
                                title={`${day._id}: ${day.runs} run(s) · ${Number(day.tokens || 0).toLocaleString()} tokens`}
                                style={{ height: `${heightPct}%` }}
                                className="w-full max-w-[26px] rounded-t-md bg-zinc-200 group-hover:bg-white transition-colors"
                              />
                            ) : (
                              <div
                                title={`${day._id}: 0 ${chartMetric}`}
                                className="w-full max-w-[26px] h-[2px] rounded-full bg-zinc-800"
                              />
                            )}
                          </div>
                          <span className="text-[11px] text-zinc-500 truncate w-full text-center h-4">
                            {showLabel ? day._id.slice(5) : ""}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-zinc-800 bg-[#111115] p-5 space-y-4">
                <div>
                  <h2 className="text-[16px] font-semibold text-white">By Capability</h2>
                  <p className="text-[12.5px] text-zinc-400">Tracked executions across DeployAI</p>
                </div>

                {(data?.byFeature || []).length === 0 ? (
                  <p className="text-[13.5px] text-zinc-500">No tracked Agent usage yet.</p>
                ) : (
                  <div className="space-y-3">
                    {(data?.byFeature || []).map((f: any) => {
                      const pct = Math.max(6, Math.round(((f.runs || 0) / maxFeatureRuns) * 100));
                      return (
                        <div
                          key={f._id}
                          className="rounded-lg border border-zinc-800 bg-[#15151a] p-3 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[13.5px] font-medium text-white">
                              {FEATURE_LABELS[f._id] || f._id}
                            </span>
                            <span className="text-[12.5px] font-semibold text-zinc-200 shrink-0">
                              {(f.tokens || 0) > 0
                                ? `${Number(f.tokens).toLocaleString()} tokens`
                                : `${f.runs} run${f.runs === 1 ? "" : "s"}`}
                            </span>
                          </div>
                          <div className="flex items-center gap-2.5">
                            <div className="flex-1 h-1.5 rounded-full bg-zinc-800 overflow-hidden">
                              <div
                                style={{ width: `${pct}%` }}
                                className="h-full rounded-full bg-zinc-300"
                              />
                            </div>
                            <span className="text-[11.5px] text-zinc-400 shrink-0">
                              {f.runs} run{f.runs === 1 ? "" : "s"}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Recent Activity Ledger */}
            <div className="rounded-xl border border-zinc-800 bg-[#111115] overflow-hidden">
              <div className="px-5 py-3.5 border-b border-zinc-800 bg-[#16161c] flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Activity className="h-4 w-4 text-zinc-400" />
                  <h2 className="text-[15.5px] font-semibold text-white">Recent Executions</h2>
                </div>

                <div className="inline-flex rounded-lg border border-zinc-800 bg-[#0d0d10] p-1">
                  <button
                    type="button"
                    onClick={() => setRecentTab("reviews")}
                    className={`px-3 py-1 rounded-md text-[12.5px] font-medium transition-colors ${
                      recentTab === "reviews" ? "bg-[#22222c] text-white" : "text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    PR Reviews ({(data?.recentRuns || []).length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setRecentTab("events")}
                    className={`px-3 py-1 rounded-md text-[12.5px] font-medium transition-colors ${
                      recentTab === "events" ? "bg-[#22222c] text-white" : "text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    All AI Events ({(data?.recentUsageEvents || []).length})
                  </button>
                </div>
              </div>

              {recentTab === "reviews" ? (
                (data?.recentRuns || []).length === 0 ? (
                  <div className="px-5 py-10 text-center text-[13.5px] text-zinc-500">
                    No PR code reviews executed yet.
                  </div>
                ) : (
                  <div className="divide-y divide-zinc-800/80">
                    {(data?.recentRuns || []).map((r: any) => (
                      <div
                        key={r._id}
                        className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-[13.5px] hover:bg-[#15151b] transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-white truncate">
                            {r.repoFullName} · #{r.prNumber} — {r.prTitle}
                          </div>
                          <div className="text-[12.5px] text-zinc-400 mt-0.5">
                            {r.modelUsed || "gemini"} · {r.durationMs ? `${(r.durationMs / 1000).toFixed(1)}s` : "—"} ·{" "}
                            {r.createdAt ? new Date(r.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : ""}
                          </div>
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <span className="px-2.5 py-0.5 rounded bg-[#1a1a22] border border-zinc-800 text-[12px] text-zinc-200">
                            Risk {r.riskScore}/100
                          </span>
                          <span className="text-zinc-200 font-semibold">
                            {Number(r.tokensUsed || 0).toLocaleString()} tokens
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )
              ) : (data?.recentUsageEvents || []).length === 0 ? (
                <div className="px-5 py-10 text-center text-[13.5px] text-zinc-500">
                  No AI usage events recorded yet.
                </div>
              ) : (
                <div className="divide-y divide-zinc-800/80">
                  {(data?.recentUsageEvents || []).map((ev: any) => (
                    <div
                      key={ev._id}
                      className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-[13.5px] hover:bg-[#15151b] transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-white">
                          {FEATURE_LABELS[ev.feature] || ev.feature}
                          {ev.projectId?.repoName ? (
                            <span className="text-zinc-400 font-normal"> · {ev.projectId.repoName}</span>
                          ) : null}
                        </div>
                        <div className="text-[12px] text-zinc-500">
                          {ev.model ? `${ev.model} · ` : ""}
                          {ev.createdAt ? new Date(ev.createdAt).toLocaleString() : ""}
                        </div>
                      </div>
                      <span className="text-[13px] font-medium text-zinc-300 shrink-0">
                        {(ev.tokensUsed || 0) > 0
                          ? `${Number(ev.tokensUsed).toLocaleString()} tokens`
                          : "1 run (unmetered legacy)"}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default function AgentUsagePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-black flex items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-zinc-400" />
        </div>
      }
    >
      <AgentUsageInner />
    </Suspense>
  );
}
