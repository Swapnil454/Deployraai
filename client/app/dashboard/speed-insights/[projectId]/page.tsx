"use client";

import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useParams } from "next/navigation";
import {
  Zap,
  Monitor,
  Smartphone,
  RefreshCw,
  Copy,
  Check,
  GitPullRequest,
  ExternalLink,
  Loader2,
  BookOpen,
  Globe,
  Search,
  Activity,
  Gauge,
  AlertCircle,
} from "lucide-react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  ResponsiveContainer,
} from "recharts";

type DeviceFilter = "all" | "desktop" | "mobile";
type EnvFilter = "all" | "production" | "preview";
type PercentileFilter = "p75" | "p90" | "p95";
type WindowFilter = "1h" | "24h" | "7d" | "30d";
type VitalName = "LCP" | "INP" | "CLS" | "FCP" | "TTFB";

interface VitalSummary {
  metric: VitalName;
  value: number;
  rating: "good" | "needs-improvement" | "poor";
  sampleCount: number;
  goodPct: number;
  needsWorkPct: number;
  poorPct: number;
}

interface OverviewPayload {
  percentile: string;
  realExperienceScore: number | null;
  totalSamples: number;
  uniqueRoutes: number;
  lastEventAt: string | null;
  deviceCounts: { desktop: number; mobile: number; tablet: number; unknown?: number };
  vitals: VitalSummary[];
  source?: string;
}

interface RouteRow {
  route: string;
  samples: number;
  score: number | null;
  topAttribution: string;
  metrics: Partial<Record<VitalName, { value: number; rating: string; count: number }>>;
}

interface BreakdownRow {
  name: string;
  samples: number;
  sharePct: number;
  lcp: number | null;
  inp: number | null;
  cls: number | null;
  score: number | null;
}

const METRIC_META: Record<
  VitalName,
  { title: string; subtitle: string; goodLimit: number; poorLimit: number; unit: string }
> = {
  LCP: { title: "Largest Contentful Paint", subtitle: "Loading performance", goodLimit: 2500, poorLimit: 4000, unit: "ms" },
  INP: { title: "Interaction to Next Paint", subtitle: "Responsiveness", goodLimit: 200, poorLimit: 500, unit: "ms" },
  CLS: { title: "Cumulative Layout Shift", subtitle: "Visual stability", goodLimit: 0.1, poorLimit: 0.25, unit: "" },
  FCP: { title: "First Contentful Paint", subtitle: "Initial paint latency", goodLimit: 1800, poorLimit: 3000, unit: "ms" },
  TTFB: { title: "Time to First Byte", subtitle: "Server + edge response", goodLimit: 800, poorLimit: 1800, unit: "ms" },
};

function formatMetricValue(metric: string, val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return "—";
  if (metric === "CLS") return val.toFixed(3);
  if (val >= 1000 && metric === "LCP") return `${(val / 1000).toFixed(2)}s`;
  return `${Math.round(val)}ms`;
}

function getSolidScoreBadge(score: number | null) {
  if (score === null) return "bg-zinc-800 text-zinc-300";
  if (score >= 90) return "bg-emerald-600 text-white";
  if (score >= 50) return "bg-amber-500 text-black";
  return "bg-red-600 text-white";
}

function getSolidRatingBadge(rating: string) {
  if (rating === "good") return "bg-emerald-600 text-white";
  if (rating === "needs-improvement") return "bg-amber-500 text-black";
  if (rating === "poor") return "bg-red-600 text-white";
  return "bg-zinc-800 text-zinc-200";
}

function getRatingLabel(rating: string) {
  if (rating === "good") return "Good";
  if (rating === "needs-improvement") return "Needs Work";
  if (rating === "poor") return "Poor";
  return "N/A";
}

function ResGauge({ score }: { score: number | null }) {
  const display = score ?? 0;
  const radius = 52;
  const circ = 2 * Math.PI * radius;
  const offset = circ - (display / 100) * circ;
  const strokeColor =
    score === null ? "#3f3f46" : score >= 90 ? "#10b981" : score >= 50 ? "#f59e0b" : "#ef4444";

  return (
    <div className="relative inline-flex items-center justify-center w-36 h-36">
      <svg className="w-36 h-36 -rotate-90" viewBox="0 0 128 128">
        <circle cx="64" cy="64" r={radius} stroke="#27272a" strokeWidth="10" fill="none" />
        <circle
          cx="64"
          cy="64"
          r={radius}
          stroke={strokeColor}
          strokeWidth="10"
          strokeDasharray={circ}
          strokeDashoffset={score === null ? circ : offset}
          strokeLinecap="round"
          fill="none"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-3xl font-bold text-white tabular-nums">
          {score !== null ? score : "—"}
        </span>
        <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mt-0.5">
          RES Score
        </span>
      </div>
    </div>
  );
}

export default function ProjectSpeedInsightsPage() {
  const params = useParams();
  const projectId = String(params.projectId || "");

  const [device, setDevice] = useState<DeviceFilter>("all");
  const [environment, setEnvironment] = useState<EnvFilter>("all");
  const [percentile, setPercentile] = useState<PercentileFilter>("p75");
  const [windowRange, setWindowRange] = useState<WindowFilter>("7d");
  const [selectedMetric, setSelectedMetric] = useState<VitalName>("LCP");
  const [routeSearch, setRouteSearch] = useState("");
  const [showOnboarding, setShowOnboarding] = useState(false);

  const [pkgManager, setPkgManager] = useState<"npm" | "yarn" | "pnpm">("npm");
  const [frameworkGuide, setFrameworkGuide] = useState<"nextjs-app" | "nextjs-pages" | "vite">("nextjs-app");
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [bundle, setBundle] = useState<{
    deviceCounts: { desktop: number; mobile: number; tablet: number; unknown?: number };
    source?: string;
    lastEventAt: string | null;
    byPercentile: Record<PercentileFilter, {
      overview: OverviewPayload;
      timeseries: any[];
      routes: RouteRow[];
      breakdowns: {
        countries: BreakdownRow[];
        browsers: BreakdownRow[];
        operatingSystems: BreakdownRow[];
        connections: BreakdownRow[];
      };
    }>;
  } | null>(null);

  const bundleCacheRef = useRef<Map<string, { data: any; expiresAt: number }>>(new Map());
  const inflightRef = useRef<Map<string, Promise<any>>>(new Map());
  const abortRef = useRef<AbortController | null>(null);
  const [breakdownTab, setBreakdownTab] = useState<"countries" | "browsers" | "operatingSystems" | "connections">(
    "countries"
  );

  const [config, setConfig] = useState<{
    projectId: string;
    endpoint: string;
    repoFullName?: string;
  } | null>(null);
  const [creatingPr, setCreatingPr] = useState(false);
  const [prResult, setPrResult] = useState<{ prUrl: string; prNumber: number; files: string[] } | null>(null);
  const [prError, setPrError] = useState<string | null>(null);

  const apiBase = process.env.NEXT_PUBLIC_API_URL || "";

  const loadConfig = useCallback(async () => {
    try {
      const res = await fetch(`${apiBase}/api/projects/${projectId}/speed-insights/config`, {
        credentials: "include",
      });
      if (res.ok) {
        setConfig(await res.json());
      }
    } catch {}
  }, [apiBase, projectId]);

  const fetchBundleSlice = useCallback(
    async (
      targetDevice: DeviceFilter,
      targetEnv: EnvFilter,
      targetWindow: WindowFilter,
      forceRefresh = false,
      signal?: AbortSignal
    ) => {
      const key = `${projectId}:${targetDevice}:${targetEnv}:${targetWindow}`;
      if (!forceRefresh) {
        const hit = bundleCacheRef.current.get(key);
        if (hit && Date.now() < hit.expiresAt) {
          return hit.data;
        }
      }

      const existing = inflightRef.current.get(key);
      if (existing && !forceRefresh) {
        return existing;
      }

      const qs = new URLSearchParams({
        projectId,
        device: targetDevice,
        environment: targetEnv,
        window: targetWindow,
        ...(forceRefresh ? { refresh: "1" } : {}),
      }).toString();

      const promise = fetch(`${apiBase}/api/observability/speed-insights/bundle?${qs}`, {
        credentials: "include",
        signal,
      })
        .then(async (res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const json = await res.json();
          if (bundleCacheRef.current.size >= 40) {
            const firstKey = bundleCacheRef.current.keys().next().value;
            if (firstKey !== undefined) bundleCacheRef.current.delete(firstKey);
          }
          bundleCacheRef.current.set(key, { data: json, expiresAt: Date.now() + 30_000 });
          return json;
        })
        .finally(() => {
          inflightRef.current.delete(key);
        });

      inflightRef.current.set(key, promise);
      return promise;
    },
    [apiBase, projectId]
  );

  const loadTelemetry = useCallback(
    async (forceRefresh = false) => {
      const key = `${projectId}:${device}:${environment}:${windowRange}`;
      if (!forceRefresh) {
        const hit = bundleCacheRef.current.get(key);
        if (hit && Date.now() < hit.expiresAt) {
          setBundle(hit.data);
          setLoading(false);
          return;
        }
      }

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      try {
        setLoading(true);
        const data = await fetchBundleSlice(device, environment, windowRange, forceRefresh, controller.signal);
        if (!controller.signal.aborted && data) {
          setBundle(data);

          // Silent background prefetch of sibling device slices for instant 0ms switching
          if (device === "all" && data.deviceCounts) {
            setTimeout(() => {
              if (data.deviceCounts.desktop > 0) {
                fetchBundleSlice("desktop", environment, windowRange, false).catch(() => {});
              }
              if (data.deviceCounts.mobile > 0) {
                fetchBundleSlice("mobile", environment, windowRange, false).catch(() => {});
              }
            }, 120);
          }
        }
      } catch (err: any) {
        if (err?.name !== "AbortError") {
          console.error("Failed loading Speed Insights:", err);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    },
    [projectId, device, environment, windowRange, fetchBundleSlice]
  );

  useEffect(() => {
    loadConfig();
  }, [loadConfig]);

  useEffect(() => {
    loadTelemetry(false);
    return () => {
      abortRef.current?.abort();
    };
  }, [loadTelemetry]);

  const handleSetupPr = async () => {
    try {
      setCreatingPr(true);
      setPrError(null);
      const res = await fetch(`${apiBase}/api/projects/${projectId}/speed-insights/setup-pr`, {
        method: "POST",
        credentials: "include",
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Failed to generate Setup PR");
      }
      setPrResult(json);
    } catch (err: any) {
      setPrError(err.message || "Failed to create PR");
    } finally {
      setCreatingPr(false);
    }
  };

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedCmd(id);
    setTimeout(() => setCopiedCmd(null), 1600);
  };

  const installCommand =
    pkgManager === "yarn"
      ? "yarn add @swapnil454/tracepilot"
      : pkgManager === "pnpm"
        ? "pnpm add @swapnil454/tracepilot"
        : "npm i @swapnil454/tracepilot";

  const resolvedEndpoint = config?.endpoint || `${apiBase || "https://deployraai-56i8.onrender.com"}/api/observability/vitals`;

  const codeSnippet = useMemo(() => {
    if (frameworkGuide === "nextjs-pages") {
      return `import type { AppProps } from "next/app";
import { SpeedInsights } from "@swapnil454/tracepilot/speed-insights";

export default function App({ Component, pageProps }: AppProps) {
  return (
    <>
      <SpeedInsights
        projectId="${projectId}"
        endpoint="${resolvedEndpoint}"
      />
      <Component {...pageProps} />
    </>
  );
}`;
    }
    if (frameworkGuide === "vite") {
      return `import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { SpeedInsights } from "@swapnil454/tracepilot/speed-insights";
import App from "./App";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <SpeedInsights
      projectId="${projectId}"
      endpoint="${resolvedEndpoint}"
    />
    <App />
  </StrictMode>
);`;
    }
    return `import { SpeedInsights } from "@swapnil454/tracepilot/speed-insights";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
        <SpeedInsights
          projectId="${projectId}"
          endpoint="${resolvedEndpoint}"
        />
      </body>
    </html>
  );
}`;
  }, [frameworkGuide, projectId, resolvedEndpoint]);

  const activeSlice = bundle?.byPercentile?.[percentile];
  const overview = activeSlice?.overview || null;
  const timeseries = activeSlice?.timeseries || [];
  const routes = activeSlice?.routes || [];
  const breakdowns = activeSlice?.breakdowns || {
    countries: [],
    browsers: [],
    operatingSystems: [],
    connections: [],
  };

  const filteredRoutes = useMemo(() => {
    const q = routeSearch.trim().toLowerCase();
    if (!q) return routes;
    return routes.filter(
      (r) => r.route.toLowerCase().includes(q) || (r.topAttribution || "").toLowerCase().includes(q)
    );
  }, [routes, routeSearch]);

  const activeVitalsMap = useMemo(() => {
    const map: Partial<Record<VitalName, VitalSummary>> = {};
    for (const v of overview?.vitals || []) {
      map[v.metric] = v;
    }
    return map;
  }, [overview?.vitals]);

  const hasAnyProjectData =
    (overview?.totalSamples || 0) > 0 ||
    ((overview?.deviceCounts?.desktop || 0) +
      (overview?.deviceCounts?.mobile || 0) +
      (overview?.deviceCounts?.tablet || 0) +
      (overview?.deviceCounts?.unknown || 0)) > 0;
  const isFilteredSlice = device !== "all" || environment !== "all";
  const showingSetup = showOnboarding || (!loading && !hasAnyProjectData && !isFilteredSlice);

  const activeBreakdownList = breakdowns[breakdownTab] || [];

  return (
    <div className="flex-1 bg-black text-zinc-100 font-sans pb-20">
      <div className="max-w-[1560px] mx-auto px-6 py-7 space-y-6">
        {/* Top Control Bar */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 border border-zinc-800 rounded-2xl bg-[#141417] px-5 py-4">
          <div className="flex flex-wrap items-center gap-3">
            {/* Device Filter */}
            <div className="inline-flex p-1 rounded-xl bg-[#101013] border border-zinc-800">
              {(
                [
                  { id: "all", label: "All Devices", icon: Globe },
                  { id: "desktop", label: "Desktop", icon: Monitor },
                  { id: "mobile", label: "Mobile", icon: Smartphone },
                ] as const
              ).map((d) => {
                const Icon = d.icon;
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setDevice(d.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[13px] font-semibold transition-colors ${
                      device === d.id ? "bg-white text-black" : "text-zinc-300 hover:text-white"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{d.label}</span>
                    {overview?.deviceCounts && d.id !== "all" && (
                      <span
                        className={`px-1.5 py-0.2 rounded text-[11px] tabular-nums ${
                          device === d.id ? "bg-zinc-200 text-black" : "bg-[#232329] text-zinc-300"
                        }`}
                      >
                        {overview.deviceCounts[d.id]}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Environment Filter */}
            <select
              value={environment}
              onChange={(e) => setEnvironment(e.target.value as EnvFilter)}
              className="bg-[#232329] border border-zinc-700 rounded-xl px-3.5 py-2 text-[13px] font-semibold text-white outline-none cursor-pointer"
            >
              <option value="all">All Environments</option>
              <option value="production">Production</option>
              <option value="preview">Preview</option>
            </select>

            {/* Percentile Selector */}
            <div className="inline-flex p-1 rounded-xl bg-[#101013] border border-zinc-800">
              {(["p75", "p90", "p95"] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPercentile(p)}
                  className={`px-3 py-1.5 rounded-lg text-[12px] font-bold uppercase transition-colors ${
                    percentile === p ? "bg-white text-black" : "text-zinc-300 hover:text-white"
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2 flex-nowrap shrink-0">
            <select
              value={windowRange}
              onChange={(e) => setWindowRange(e.target.value as WindowFilter)}
              className="bg-[#232329] border border-zinc-700 rounded-xl pl-3 pr-7 h-9 xl:h-10 text-[12.5px] xl:text-[13px] font-semibold text-white outline-none cursor-pointer whitespace-nowrap"
            >
              <option value="1h">Last 1 Hour</option>
              <option value="24h">Last 24 Hours</option>
              <option value="7d">Last 7 Days</option>
              <option value="30d">Last 30 Days</option>
            </select>

            {hasAnyProjectData && (
              <button
                type="button"
                onClick={() => setShowOnboarding((p) => !p)}
                className={`inline-flex items-center gap-1.5 h-9 xl:h-10 px-3 rounded-xl border text-[12.5px] xl:text-[13px] font-semibold whitespace-nowrap transition-colors ${
                  showOnboarding
                    ? "bg-white text-black border-white"
                    : "bg-[#232329] hover:bg-[#2d2d35] border-zinc-700 text-white"
                }`}
              >
                <BookOpen className="h-4 w-4 shrink-0" />
                {showOnboarding ? "Back to Metrics" : "SDK Setup"}
              </button>
            )}

            <button
              type="button"
              onClick={() => loadTelemetry(true)}
              disabled={loading}
              title="Refresh"
              aria-label="Refresh"
              className="inline-flex items-center justify-center h-9 w-9 xl:h-10 xl:w-10 rounded-xl bg-white hover:bg-zinc-200 text-black shrink-0 transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>

        {/* Loading Skeleton */}
        {loading && !overview ? (
          <div className="space-y-5">
            <div className="h-44 rounded-2xl bg-[#141417] border border-zinc-800 animate-pulse" />
            <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
              {[1, 2, 3, 4, 5].map((n) => (
                <div key={n} className="h-32 rounded-2xl bg-[#141417] border border-zinc-800 animate-pulse" />
              ))}
            </div>
          </div>
        ) : showingSetup ? (
          /* Zero-Data Onboarding / Get Started Wizard matching Vercel layout cleanly */
          <div className="border border-zinc-800 rounded-2xl bg-[#141417] p-7 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-white">Get Started with Speed Insights</h2>
                <p className="text-[14px] text-zinc-400 mt-1">
                  Start collecting real-user Core Web Vitals, Real Experience Score, and slow-element attribution.
                </p>
              </div>
              <select
                value={frameworkGuide}
                onChange={(e) => setFrameworkGuide(e.target.value as any)}
                className="bg-[#232329] border border-zinc-700 rounded-xl px-4 py-2 text-[14px] font-semibold text-white outline-none cursor-pointer"
              >
                <option value="nextjs-app">Next.js (App Router)</option>
                <option value="nextjs-pages">Next.js (Pages Router)</option>
                <option value="vite">Vite / React SPA</option>
              </select>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              {/* Step 1 */}
              <div className="rounded-2xl border border-zinc-800 bg-[#101013] p-5 flex flex-col justify-between space-y-4">
                <div>
                  <div className="flex items-center gap-2.5 mb-2.5">
                    <span className="w-6 h-6 rounded-full bg-white text-black text-[12px] font-bold flex items-center justify-center">
                      1
                    </span>
                    <h3 className="text-[16px] font-semibold text-white">Install our SDK</h3>
                  </div>
                  <p className="text-[13px] text-zinc-400 leading-relaxed">
                    Install <strong className="text-zinc-200">@swapnil454/tracepilot</strong> in your frontend workspace (~4 KB Speed Insights client runtime).
                  </p>
                </div>

                <div className="rounded-xl border border-zinc-800 bg-[#18181d] overflow-hidden">
                  <div className="px-3 py-2 border-b border-zinc-800 flex items-center justify-between">
                    <div className="flex items-center gap-1">
                      {(["npm", "yarn", "pnpm"] as const).map((pm) => (
                        <button
                          key={pm}
                          type="button"
                          onClick={() => setPkgManager(pm)}
                          className={`px-2.5 py-1 rounded-md text-[12px] font-semibold transition-colors ${
                            pkgManager === pm ? "bg-white text-black" : "text-zinc-400 hover:text-white"
                          }`}
                        >
                          {pm}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy("install", installCommand)}
                      className="p-1.5 rounded-md bg-[#232329] hover:bg-[#2d2d35] text-zinc-200"
                    >
                      {copiedCmd === "install" ? (
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                  <div className="px-4 py-3 font-[ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace] text-[13px] text-zinc-100">
                    {installCommand}
                  </div>
                </div>
              </div>

              {/* Step 2 */}
              <div className="rounded-2xl border border-zinc-800 bg-[#101013] p-5 flex flex-col justify-between space-y-4">
                <div>
                  <div className="flex items-center gap-2.5 mb-2.5">
                    <span className="w-6 h-6 rounded-full bg-white text-black text-[12px] font-bold flex items-center justify-center">
                      2
                    </span>
                    <h3 className="text-[16px] font-semibold text-white">Add &lt;SpeedInsights /&gt;</h3>
                  </div>
                  <p className="text-[13px] text-zinc-400 leading-relaxed">
                    Render the lightweight component in your root layout so every visitor page load and SPA navigation emits metrics.
                  </p>
                </div>

                <div className="rounded-xl border border-zinc-800 bg-[#18181d] overflow-hidden">
                  <div className="px-3 py-2 border-b border-zinc-800 flex items-center justify-between">
                    <span className="text-[12px] font-semibold text-zinc-300">
                      {frameworkGuide === "nextjs-app"
                        ? "app/layout.tsx"
                        : frameworkGuide === "nextjs-pages"
                          ? "pages/_app.tsx"
                          : "src/main.tsx"}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy("snippet", codeSnippet)}
                      className="p-1.5 rounded-md bg-[#232329] hover:bg-[#2d2d35] text-zinc-200"
                    >
                      {copiedCmd === "snippet" ? (
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                  <pre className="p-3.5 font-[ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace] text-[12px] text-zinc-200 overflow-x-auto sidebar-scrollbar max-h-44">
                    <code>{codeSnippet}</code>
                  </pre>
                </div>
              </div>

              {/* Step 3 */}
              <div className="rounded-2xl border border-zinc-800 bg-[#101013] p-5 flex flex-col justify-between space-y-4">
                <div>
                  <div className="flex items-center gap-2.5 mb-2.5">
                    <span className="w-6 h-6 rounded-full bg-white text-black text-[12px] font-bold flex items-center justify-center">
                      3
                    </span>
                    <h3 className="text-[16px] font-semibold text-white">Deploy & Visit your Site</h3>
                  </div>
                  <p className="text-[13px] text-zinc-400 leading-relaxed">
                    Deploy your changes and browse a few routes. Vitals beacons flush non-blockingly via <strong className="text-zinc-200">sendBeacon</strong> and populate ClickHouse within seconds.
                  </p>
                </div>

                <div className="rounded-xl border border-zinc-800 bg-[#18181d] p-4 flex items-center justify-between">
                  <div>
                    <div className="text-[13px] font-semibold text-white">Waiting for first vitals</div>
                    <div className="text-[12px] text-zinc-400 mt-0.5 tabular-nums">
                      {overview?.totalSamples || 0} samples recorded
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => loadTelemetry(true)}
                    disabled={loading}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white hover:bg-zinc-200 text-black text-[13px] font-semibold transition-colors"
                  >
                    {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Activity className="h-3.5 w-3.5" />}
                    Verify
                  </button>
                </div>
              </div>
            </div>

            {/* Auto PR Setup Banner */}
            <div className="border border-zinc-800 rounded-2xl bg-[#101013] p-6 flex flex-col items-center text-center space-y-3">
              <button
                type="button"
                onClick={handleSetupPr}
                disabled={creatingPr}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white hover:bg-zinc-200 text-black text-[14px] font-semibold transition-colors disabled:opacity-50"
              >
                {creatingPr ? <Loader2 className="h-4 w-4 animate-spin" /> : <GitPullRequest className="h-4 w-4" />}
                {creatingPr ? "Creating Setup Pull Request..." : "Implement Automatically via GitHub PR"}
              </button>
              <p className="text-[13px] text-zinc-400">
                Automatically detects Next.js App Router, Pages Router, or Vite and opens a Pull Request with{" "}
                <span className="text-zinc-200 font-medium">&lt;SpeedInsights /&gt;</span> configured.
              </p>

              {prError && (
                <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-red-950/50 border border-red-700 text-red-200 text-[13px]">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{prError}</span>
                </div>
              )}

              {prResult && (
                <div className="inline-flex flex-wrap items-center gap-3 px-4 py-2.5 rounded-xl bg-emerald-950/40 border border-emerald-700 text-emerald-200 text-[13px]">
                  <span className="font-semibold">PR #{prResult.prNumber} Created</span>
                  <span className="text-emerald-300/80">Modified: {prResult.files.join(", ")}</span>
                  <a
                    href={prResult.prUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600 text-white font-semibold"
                  >
                    Open PR <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              )}
            </div>
          </div>
        ) : (
          /* Active Telemetry View */
          <>
            {overview?.source === "spans-fallback" && (overview?.deviceCounts?.unknown || 0) > 0 && (
              <div className="rounded-xl border border-amber-700/60 bg-amber-950/30 px-4 py-3 text-[13px] text-amber-200 flex flex-wrap items-center justify-between gap-3">
                <span>
                  Showing <strong className="font-semibold">{overview.deviceCounts.unknown}</strong> historical web-vital samples from legacy spans without device metadata. Publish/deploy <strong className="font-semibold">@swapnil454/tracepilot@^0.2.17</strong> + updated Ingestor to classify Desktop vs Mobile and Browser/OS/Country on live traffic.
                </span>
              </div>
            )}
            {/* RES Score & 5 CWV Summary Cards */}
            <div className="grid grid-cols-1 xl:grid-cols-[290px_1fr] gap-5">
              <div className="border border-zinc-800 rounded-2xl bg-[#141417] p-6 flex flex-col items-center justify-between text-center">
                <ResGauge score={overview?.realExperienceScore ?? null} />
                <div className="w-full pt-4 mt-4 border-t border-zinc-800 grid grid-cols-2 gap-3 text-left">
                  <div>
                    <div className="text-[12px] text-zinc-400">Samples ({overview?.percentile?.toUpperCase()})</div>
                    <div className="text-[17px] font-bold text-white tabular-nums mt-0.5">
                      {(overview?.totalSamples || 0).toLocaleString()}
                    </div>
                  </div>
                  <div>
                    <div className="text-[12px] text-zinc-400">Routes Measured</div>
                    <div className="text-[17px] font-bold text-white tabular-nums mt-0.5">
                      {overview?.uniqueRoutes || routes.length}
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-5 gap-2.5 xl:gap-4">
                {(["LCP", "INP", "CLS", "FCP", "TTFB"] as VitalName[]).map((name) => {
                  const stat = activeVitalsMap[name];
                  const meta = METRIC_META[name];
                  const isSelected = selectedMetric === name;
                  const goodPct = stat?.goodPct ?? 0;
                  const warnPct = stat?.needsWorkPct ?? 0;
                  const poorPct = stat?.poorPct ?? 0;

                  return (
                    <button
                      key={name}
                      type="button"
                      onClick={() => setSelectedMetric(name)}
                      className={`text-left rounded-2xl border p-3.5 xl:p-5 flex flex-col justify-between min-w-0 transition-colors ${
                        isSelected
                          ? "bg-[#1a1a20] border-zinc-500"
                          : "bg-[#141417] border-zinc-800 hover:border-zinc-700"
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-1.5 mb-2 xl:mb-3">
                          <span className="text-[13px] xl:text-[14px] font-bold text-white">{name}</span>
                          {stat && (
                            <span
                              className={`px-2 py-0.5 rounded-md text-[10px] xl:text-[11px] font-semibold whitespace-nowrap ${getSolidRatingBadge(
                                stat.rating
                              )}`}
                            >
                              {getRatingLabel(stat.rating)}
                            </span>
                          )}
                        </div>
                        <div className="text-xl xl:text-2xl font-bold text-white tabular-nums">
                          {formatMetricValue(name, stat?.value)}
                        </div>
                        <div className="text-[12px] text-zinc-400 mt-1">{meta.title}</div>
                      </div>

                      <div className="mt-5 space-y-1.5">
                        <div className="w-full h-2 rounded-full bg-zinc-800 overflow-hidden flex">
                          {stat ? (
                            <>
                              <div className="bg-emerald-500 h-full" style={{ width: `${goodPct}%` }} />
                              <div className="bg-amber-400 h-full" style={{ width: `${warnPct}%` }} />
                              <div className="bg-red-500 h-full" style={{ width: `${poorPct}%` }} />
                            </>
                          ) : (
                            <div className="bg-zinc-700 w-full h-full" />
                          )}
                        </div>
                        <div className="flex justify-between text-[11px] font-medium text-zinc-400 tabular-nums">
                          <span>{stat ? `${goodPct}% good` : "No samples"}</span>
                          <span>{stat ? `${stat.sampleCount}` : "0"}</span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Timeseries Chart Card */}
            <div className="border border-zinc-800 rounded-2xl bg-[#141417] overflow-hidden">
              <div className="px-6 py-4 bg-[#1a1a20] border-b border-zinc-800 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <Gauge className="h-4 w-4 text-zinc-300" />
                  <h3 className="text-[16px] font-semibold text-white">
                    {METRIC_META[selectedMetric].title} ({selectedMetric} · {percentile.toUpperCase()})
                  </h3>
                </div>
                <span className="px-3 py-1 rounded-lg bg-[#232329] text-[12px] font-semibold text-zinc-200 tabular-nums">
                  Good threshold: ≤ {formatMetricValue(selectedMetric, METRIC_META[selectedMetric].goodLimit)}
                </span>
              </div>
              <div className="p-6 bg-[#101013] h-[300px]">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={timeseries} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                    <CartesianGrid stroke="#27272a" strokeDasharray="3 3" vertical={false} />
                    <XAxis
                      dataKey="timestampISO"
                      tickFormatter={(v) => {
                        const d = new Date(v);
                        return windowRange === "7d" || windowRange === "30d"
                          ? d.toLocaleDateString("en-US", { month: "short", day: "numeric" })
                          : d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });
                      }}
                      stroke="#71717a"
                      fontSize={12}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis
                      stroke="#71717a"
                      fontSize={12}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(v) => (selectedMetric === "CLS" ? Number(v).toFixed(2) : `${Math.round(v)}ms`)}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#18181d",
                        borderColor: "#3f3f46",
                        borderRadius: "10px",
                        fontSize: "13px",
                        color: "#fff",
                      }}
                      formatter={(val: any) => [formatMetricValue(selectedMetric, Number(val)), selectedMetric]}
                      labelFormatter={(label) => new Date(label).toLocaleString()}
                    />
                    <ReferenceLine
                      y={METRIC_META[selectedMetric].goodLimit}
                      stroke="#10b981"
                      strokeDasharray="4 4"
                    />
                    <Area
                      type="monotone"
                      dataKey={selectedMetric}
                      stroke="#ffffff"
                      strokeWidth={2}
                      fill="#27272a"
                      fillOpacity={0.55}
                      dot={{ r: 3, fill: "#ffffff", strokeWidth: 0 }}
                      activeDot={{ r: 5, fill: "#ffffff" }}
                      connectNulls
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Routes Matrix Table */}
            <div className="border border-zinc-800 rounded-2xl bg-[#141417] overflow-hidden">
              <div className="px-6 py-4 bg-[#1a1a20] border-b border-zinc-800 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <h3 className="text-[16px] font-semibold text-white">Routes Breakdown</h3>
                  <span className="px-2.5 py-0.5 rounded-md bg-zinc-800 text-[12px] font-semibold text-white tabular-nums">
                    {filteredRoutes.length}
                  </span>
                </div>
                <div className="relative w-full sm:w-72">
                  <Search className="h-4 w-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={routeSearch}
                    onChange={(e) => setRouteSearch(e.target.value)}
                    placeholder="Filter routes..."
                    className="w-full bg-[#101013] border border-zinc-800 focus:border-zinc-600 rounded-xl pl-9 pr-3 py-1.5 text-[13px] text-white placeholder:text-zinc-500 outline-none"
                  />
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-zinc-800 text-[13px] font-semibold text-zinc-300 bg-[#18181d]">
                      <th className="py-3.5 pl-6 pr-3">Route</th>
                      <th className="py-3.5 px-3">RES</th>
                      <th className="py-3.5 px-3">LCP</th>
                      <th className="py-3.5 px-3">INP</th>
                      <th className="py-3.5 px-3">CLS</th>
                      <th className="py-3.5 px-3">FCP</th>
                      <th className="py-3.5 px-3">TTFB</th>
                      <th className="py-3.5 px-3">Slowest Attribution</th>
                      <th className="py-3.5 pr-6 pl-3 text-right">Samples</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/70 text-[14px]">
                    {filteredRoutes.map((rt) => (
                      <tr key={rt.route} className="hover:bg-[#1a1a20] transition-colors">
                        <td className="py-3.5 pl-6 pr-3 font-semibold text-white">{rt.route}</td>
                        <td className="py-3.5 px-3">
                          <span
                            className={`px-2.5 py-0.5 rounded-md text-[12px] font-bold tabular-nums ${getSolidScoreBadge(
                              rt.score
                            )}`}
                          >
                            {rt.score !== null ? rt.score : "—"}
                          </span>
                        </td>
                        <td className="py-3.5 px-3 font-medium text-zinc-200 tabular-nums">
                          {formatMetricValue("LCP", rt.metrics.LCP?.value)}
                        </td>
                        <td className="py-3.5 px-3 font-medium text-zinc-200 tabular-nums">
                          {formatMetricValue("INP", rt.metrics.INP?.value)}
                        </td>
                        <td className="py-3.5 px-3 font-medium text-zinc-200 tabular-nums">
                          {formatMetricValue("CLS", rt.metrics.CLS?.value)}
                        </td>
                        <td className="py-3.5 px-3 font-medium text-zinc-200 tabular-nums">
                          {formatMetricValue("FCP", rt.metrics.FCP?.value)}
                        </td>
                        <td className="py-3.5 px-3 font-medium text-zinc-200 tabular-nums">
                          {formatMetricValue("TTFB", rt.metrics.TTFB?.value)}
                        </td>
                        <td className="py-3.5 px-3 text-[13px] text-zinc-300 max-w-[260px] truncate">
                          {rt.topAttribution || "—"}
                        </td>
                        <td className="py-3.5 pr-6 pl-3 text-right font-semibold text-zinc-200 tabular-nums">
                          {rt.samples.toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Audience Breakdowns */}
            <div className="border border-zinc-800 rounded-2xl bg-[#141417] overflow-hidden">
              <div className="px-6 py-4 bg-[#1a1a20] border-b border-zinc-800 flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-[16px] font-semibold text-white">Audience & Client Breakdown</h3>
                <div className="flex flex-wrap items-center gap-2">
                  {(
                    [
                      { id: "countries", label: "Countries" },
                      { id: "browsers", label: "Browsers" },
                      { id: "operatingSystems", label: "Operating Systems" },
                      { id: "connections", label: "Connection Speeds" },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setBreakdownTab(tab.id)}
                      className={`px-3 py-1.5 rounded-lg text-[13px] font-semibold transition-colors ${
                        breakdownTab === tab.id
                          ? "bg-white text-black"
                          : "bg-[#232329] text-zinc-200 hover:bg-[#2d2d35]"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="divide-y divide-zinc-800/70 text-[14px]">
                {activeBreakdownList.length === 0 ? (
                  <div className="px-6 py-10 text-center text-zinc-400">
                    No breakdown samples recorded in this window.
                  </div>
                ) : (
                  activeBreakdownList.map((row) => (
                    <div key={row.name} className="px-6 py-3.5 flex flex-wrap items-center justify-between gap-4">
                      <div className="flex items-center gap-3 min-w-[200px]">
                        <span className="font-semibold text-white">{row.name}</span>
                        <span className="px-2 py-0.5 rounded bg-[#232329] text-[12px] font-semibold text-zinc-200 tabular-nums">
                          {row.sharePct}%
                        </span>
                      </div>
                      <div className="flex items-center gap-6 text-[13px] text-zinc-300 tabular-nums">
                        <span>LCP: {formatMetricValue("LCP", row.lcp)}</span>
                        <span>INP: {formatMetricValue("INP", row.inp)}</span>
                        <span>CLS: {formatMetricValue("CLS", row.cls)}</span>
                        <span
                          className={`px-2.5 py-0.5 rounded-md text-[12px] font-bold ${getSolidScoreBadge(row.score)}`}
                        >
                          RES {row.score ?? "—"}
                        </span>
                        <span className="font-semibold text-white w-16 text-right">
                          {row.samples.toLocaleString()}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
