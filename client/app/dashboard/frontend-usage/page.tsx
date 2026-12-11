"use client";

import React, { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Loader2,
  MonitorSmartphone,
  Activity,
  ExternalLink,
  AlertCircle,
  ChevronDown,
  MousePointerClick,
  CheckCircle2,
  Clock,
  Sparkles,
} from "lucide-react";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";

interface TimeseriesPoint {
  date: string;
  visitors: number;
  pageViews: number;
  bounceRate?: number;
}

interface TopListItem {
  _id: string;
  count: number;
}

interface AnalyticsSummaryData {
  visitors?: number;
  pageViews?: number;
  bounceRate?: number;
  analyticsEnabled?: boolean;
  analyticsVerified?: boolean;
  hasTrackingId?: boolean;
  liveUrl?: string | null;
  timeseries?: TimeseriesPoint[];
  topPages?: TopListItem[];
  topReferrers?: TopListItem[];
}

interface AnalyticsSummaryResponse {
  success?: boolean;
  data?: AnalyticsSummaryData;
}

interface ProjectDomainEntry {
  domain?: string;
}

interface FrontendProject {
  _id: string;
  repoName: string;
  repoFullName: string;
  analytics?: {
    enabled?: boolean;
    verified?: boolean;
    trackingId?: string;
  };
  domains?: Array<ProjectDomainEntry | string>;
  configuration?: {
    frontendPlatform?: string;
  };
  latestDeployment?: {
    finalSummary?: {
      frontendUrl?: string;
    };
  };
}

interface TooltipPayloadItem {
  name?: string;
  value?: number;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: TooltipPayloadItem[];
  label?: string;
  timeRange: string;
}

const formatXAxis = (dateStr: string, timeRange: string) => {
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return "";
  if (timeRange === "24h") {
    return d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false });
  }
  if (timeRange === "3d" || timeRange === "7d") {
    return d.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric" });
  }
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
};

const CustomTooltip = ({ active, payload, label, timeRange }: CustomTooltipProps) => {
  if (active && payload && payload.length && label) {
    const d = new Date(label);
    const displayTime =
      timeRange === "24h" || timeRange === "3d" || timeRange === "7d"
        ? d.toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" })
        : d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
    const valueDisplay = Number(payload[0].value || 0).toLocaleString();
    const nameDisplay = payload[0].name === 'visitors' ? 'Unique Visitors' : 'Page Views';

    return (
      <div className="bg-[#0a0a0a] border border-zinc-800 p-3 rounded-lg shadow-xl min-w-[160px]">
        <p className="text-zinc-400 text-xs mb-2 font-medium">{displayTime}</p>
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 rounded-full shadow-[0_0_8px_rgba(255,255,255,0.5)]" style={{ backgroundColor: '#ffffff', boxShadow: `0 0 8px #ffffff` }} />
            <span className="text-sm text-zinc-300 font-medium capitalize">{nameDisplay}</span>
          </div>
          <span className="text-sm font-semibold text-white">{valueDisplay}</span>
        </div>
      </div>
    );
  }
  return null;
};

const CUSTOM_RANGES = [
  { label: "Last 24 Hours", value: "24h" },
  { label: "Last 3 Days", value: "3d" },
  { label: "Last 7 Days", value: "7d" },
  { label: "Last 30 Days", value: "30d" }
];

const FrontendUsageDashboard = ({ project }: { project: FrontendProject }) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [usageData, setUsageData] = useState<AnalyticsSummaryResponse | null>(null);
  const [activeTab, setActiveTab] = useState<'visitors' | 'pageViews'>('visitors');
  const [timeRange, setTimeRange] = useState("7d");
  const [dropdownOpen, setDropdownOpen] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const run = async () => {
      try {
        const res = await fetch(
          `${process.env.NEXT_PUBLIC_API_URL || ''}/api/projects/${project._id}/analytics/summary?range=${timeRange}`,
          { credentials: "include", signal: controller.signal }
        );
        if (controller.signal.aborted) return;
        if (res.ok) {
          const json: AnalyticsSummaryResponse = await res.json();
          setUsageData(json);
          setError("");
        } else {
          setError("Failed to fetch usage data.");
        }
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError(err instanceof Error ? err.message : "Failed to fetch usage data.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    void run();
    return () => controller.abort();
  }, [project._id, timeRange]);

  if (loading) {
    return (
      <div className="w-full h-[400px] border border-zinc-800 bg-[#0a0a0a] rounded-xl flex items-center justify-center mb-8">
        <Loader2 className="h-8 w-8 animate-spin text-zinc-500" />
      </div>
    );
  }

  const hasError = error || (usageData && !usageData.success);

  if (hasError) {
    return (
      <div className="w-full h-[200px] border border-zinc-800 bg-[#0a0a0a] rounded-xl flex flex-col items-center justify-center mb-8">
         <AlertCircle className="h-8 w-8 text-red-500/50 mb-3" />
         <span className="text-red-400/80 text-sm">{error || 'Error fetching analytics metrics.'}</span>
      </div>
    );
  }

  const summary: AnalyticsSummaryData = usageData?.data || {};
  const totalVisitors = Number(summary.visitors || 0);
  const totalPageViews = Number(summary.pageViews || 0);
  const hasTraffic = totalVisitors > 0 || totalPageViews > 0;
  const analyticsVerified = Boolean(summary.analyticsVerified ?? project.analytics?.verified) || hasTraffic;
  const analyticsEnabled = Boolean(summary.analyticsEnabled ?? project.analytics?.enabled);
  const firstDomain = project.domains?.[0];
  const rawLiveUrl =
    summary.liveUrl ||
    (typeof firstDomain === "string" ? firstDomain : firstDomain?.domain) ||
    project.latestDeployment?.finalSummary?.frontendUrl ||
    null;
  const liveHref = rawLiveUrl ? (String(rawLiveUrl).startsWith("http") ? rawLiveUrl : `https://${rawLiveUrl}`) : null;

  const activeData = [...(summary.timeseries || [])];

  // Fix for Recharts: AreaChart requires at least 2 points to draw a line/area.
  if (activeData.length === 1 && activeData[0].date) {
    const prevDate = new Date(activeData[0].date);
    if (!isNaN(prevDate.getTime())) {
      prevDate.setDate(prevDate.getDate() - 1);
      activeData.unshift({
        date: prevDate.toISOString(),
        visitors: 0,
        pageViews: 0
      });
    }
  }

  const topPages: Array<{ _id: string; count: number }> = Array.isArray(summary.topPages) ? summary.topPages : [];
  const topReferrers: Array<{ _id: string; count: number }> = Array.isArray(summary.topReferrers) ? summary.topReferrers : [];

  return (
    <div className="w-full mb-10 border border-zinc-800/80 bg-[#0a0a0a] rounded-xl overflow-hidden flex flex-col shadow-2xl relative">
      <div className="p-5 border-b border-zinc-800/50 flex flex-col md:flex-row md:items-center justify-between bg-zinc-900/10 gap-4">
        <div className="flex items-center gap-4">
          <div className="h-10 w-10 flex items-center justify-center rounded-full bg-[#111] border border-zinc-800 shadow-inner">
            <MonitorSmartphone className="h-5 w-5 text-zinc-400" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-lg font-bold text-white tracking-tight">{project.repoName}</h2>
              {analyticsVerified ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                  <CheckCircle2 className="h-3 w-3" /> Tracking Active
                </span>
              ) : analyticsEnabled ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20">
                  <Clock className="h-3 w-3" /> Awaiting First Visit
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-400 border border-zinc-700">
                  Analytics Not Installed
                </span>
              )}
            </div>
            <p className="text-sm text-zinc-500 flex flex-wrap items-center gap-2 mt-0.5">
              Frontend Analytics <span className="text-zinc-700">•</span> {project.repoFullName}
              {liveHref && (
                <>
                  <span className="text-zinc-700">•</span>
                  <a href={liveHref} target="_blank" rel="noopener noreferrer" className="text-zinc-400 hover:text-white inline-flex items-center gap-1 transition-colors">
                    {String(liveHref).replace(/^https?:\/\//, "")}
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </>
              )}
            </p>
          </div>
        </div>
        
        <div className="flex flex-wrap items-center gap-3 self-end md:self-auto">
          <div className="px-4 py-2 bg-zinc-900/50 border border-zinc-800 rounded-md flex items-center gap-2">
            <span className="text-zinc-400 text-sm font-medium">Bounce Rate:</span>
            <span className="text-white text-sm font-bold">{summary.bounceRate || 0}%</span>
          </div>

          <div className="relative z-20">
            <button 
              onClick={() => setDropdownOpen(!dropdownOpen)}
              className="flex items-center justify-between w-40 bg-[#0a0a0a] border border-zinc-800 text-zinc-300 text-sm rounded-md px-4 py-2 hover:border-zinc-700 hover:bg-[#111] transition-colors"
            >
              {CUSTOM_RANGES.find(r => r.value === timeRange)?.label}
              <ChevronDown className={`w-4 h-4 text-zinc-500 transition-transform ${dropdownOpen ? 'rotate-180' : ''}`} />
            </button>
            
            {dropdownOpen && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setDropdownOpen(false)} />
                <div className="absolute right-0 mt-2 w-40 bg-[#0a0a0a] border border-zinc-800 rounded-md shadow-2xl z-50 py-1 flex flex-col overflow-hidden">
                  {CUSTOM_RANGES.map(r => (
                    <button
                      key={r.value}
                      onClick={() => {
                        setLoading(true);
                        setTimeRange(r.value);
                        setDropdownOpen(false);
                      }}
                      className={`text-left px-4 py-2.5 text-sm transition-colors hover:bg-zinc-800/50 ${timeRange === r.value ? 'text-white bg-zinc-800/30 font-medium' : 'text-zinc-400'}`}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>

          <Link
            href={`/dashboard/analytics/${project._id}`}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-[#111] hover:bg-zinc-800 text-zinc-200 rounded-md text-sm transition-colors border border-zinc-800"
          >
            {analyticsVerified ? (
              <>Full Analytics <ExternalLink className="h-3.5 w-3.5" /></>
            ) : (
              <><Sparkles className="h-3.5 w-3.5 text-blue-400" /> Setup Web Analytics</>
            )}
          </Link>
        </div>
      </div>

      <div className="flex border-b border-zinc-800/50 bg-[#050505]">
        <button 
          onClick={() => setActiveTab('visitors')} 
          className={`flex-1 p-4 text-left border-t-2 transition-all duration-300 ${activeTab === 'visitors' ? 'border-white bg-zinc-900/20' : 'border-transparent hover:bg-zinc-900/10'}`}
        >
          <div className="text-xs text-zinc-400 font-medium mb-1 uppercase tracking-wider">Unique Visitors</div>
          <div className={`text-2xl font-bold transition-colors ${activeTab === 'visitors' ? 'text-white' : 'text-zinc-300'}`}>{(summary.visitors || 0).toLocaleString()}</div>
        </button>
        <div className="w-px bg-zinc-800/50" />
        <button 
          onClick={() => setActiveTab('pageViews')} 
          className={`flex-1 p-4 text-left border-t-2 transition-all duration-300 ${activeTab === 'pageViews' ? 'border-white bg-zinc-900/20' : 'border-transparent hover:bg-zinc-900/10'}`}
        >
          <div className="text-xs text-zinc-400 font-medium mb-1 uppercase tracking-wider">Page Views</div>
          <div className={`text-2xl font-bold transition-colors ${activeTab === 'pageViews' ? 'text-white' : 'text-zinc-300'}`}>{(summary.pageViews || 0).toLocaleString()}</div>
        </button>
      </div>

      <div className="h-[350px] w-full pt-8 pb-4 pr-4 bg-[#000] relative">
        {!hasTraffic && !analyticsVerified ? (
          <div className="w-full h-full flex flex-col items-center justify-center px-6 text-center">
            <MousePointerClick className="h-9 w-9 text-zinc-600 mb-3" />
            <p className="text-zinc-200 text-sm font-medium mb-1">
              {analyticsEnabled
                ? "Web Analytics script enabled, awaiting first page view"
                : "Web Analytics is not installed on this project yet"}
            </p>
            <p className="text-zinc-500 text-xs max-w-lg mb-4 leading-relaxed">
              Frontend Observability tracks visitors & page views via <code className="text-zinc-300">analytics.js</code>. Install the script manually or auto-inject it with AI, deploy, and visit your live frontend once.
            </p>
            <Link
              href={`/dashboard/analytics/${project._id}`}
              className="inline-flex items-center gap-2 px-4 py-2 bg-white text-black hover:bg-zinc-200 rounded-md text-xs font-semibold transition-colors"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {analyticsEnabled ? "Verify / Troubleshoot Script" : "Install Web Analytics"}
            </Link>
          </div>
        ) : activeData.length === 0 ? (
          <div className="w-full h-full flex flex-col items-center justify-center">
            <Activity className="h-8 w-8 text-zinc-700 mb-2" />
            <span className="text-zinc-500 text-sm">No analytics data available for this timeframe</span>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={activeData} margin={{ top: 0, right: 0, left: -10, bottom: 0 }}>
              <defs>
                <linearGradient id={`grad-${project._id}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#ffffff" stopOpacity={0.15}/>
                  <stop offset="95%" stopColor="#ffffff" stopOpacity={0}/>
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#111" />
              <XAxis 
                dataKey="date" 
                tickFormatter={(val) => formatXAxis(val, timeRange)}
                stroke="#444"
                fontSize={11}
                tickLine={false}
                axisLine={false}
                dy={10}
                minTickGap={48}
              />
              <YAxis 
                stroke="#444" 
                fontSize={11}
                tickLine={false}
                axisLine={false}
                allowDecimals={false}
              />
              <Tooltip content={<CustomTooltip timeRange={timeRange} />} cursor={{ stroke: '#333', strokeWidth: 1, strokeDasharray: '4 4' }} />
              <Area 
                type="monotone" 
                dataKey={activeTab} 
                name={activeTab}
                stroke="#ffffff" 
                strokeWidth={2}
                fillOpacity={1} 
                fill={`url(#grad-${project._id})`} 
                animationDuration={1000}
                activeDot={{ r: 4, strokeWidth: 0, fill: '#ffffff', style: { filter: `drop-shadow(0px 0px 6px #ffffff)` } }}
              />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>

      {(topPages.length > 0 || topReferrers.length > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-zinc-800/50 border-t border-zinc-800/50 bg-[#050505]">
          <div className="p-4">
            <div className="text-[11px] font-semibold text-zinc-500 uppercase tracking-wider mb-2.5">Top Pages</div>
            {topPages.length === 0 ? (
              <p className="text-xs text-zinc-600">No page breakdown yet</p>
            ) : (
              <div className="space-y-1.5">
                {topPages.slice(0, 5).map((item, idx) => (
                  <div key={idx} className="flex items-center justify-between text-xs py-1 px-2 rounded bg-zinc-900/40">
                    <span className="text-zinc-300 truncate max-w-[80%]">{item._id || "/"}</span>
                    <span className="text-white font-semibold tabular-nums">{item.count.toLocaleString()}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="p-4">
            <div className="text-[11px] font-semibold text-zinc-500 uppercase tracking-wider mb-2.5">Top Traffic Sources</div>
            {topReferrers.length === 0 ? (
              <p className="text-xs text-zinc-600">Direct traffic only (no external referrers recorded)</p>
            ) : (
              <div className="space-y-1.5">
                {topReferrers.slice(0, 5).map((item, idx) => (
                  <div key={idx} className="flex items-center justify-between text-xs py-1 px-2 rounded bg-zinc-900/40">
                    <span className="text-zinc-300 truncate max-w-[80%]">{item._id}</span>
                    <span className="text-white font-semibold tabular-nums">{item.count.toLocaleString()}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default function FrontendUsagePage() {
  return (
    <Suspense fallback={<div className="flex justify-center items-center py-20"><Loader2 className="h-8 w-8 animate-spin text-zinc-500" /></div>}>
      <FrontendUsageContent />
    </Suspense>
  );
}

function FrontendUsageContent() {
  const searchParams = useSearchParams();
  const projectId = searchParams?.get('projectId');
  
  const [projects, setProjects] = useState<FrontendProject[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    const run = async () => {
      try {
        const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || ''}/api/projects`, { credentials: "include", signal: controller.signal });
        if (controller.signal.aborted) return;
        if (res.ok) {
          const data: unknown = await res.json();
          let analyticsProjects: FrontendProject[] = Array.isArray(data) ? [...(data as FrontendProject[])] : [];
          if (projectId && projectId !== 'all') {
            analyticsProjects = analyticsProjects.filter((p) => p._id === projectId);
          } else {
            // Put projects with verified or enabled analytics / frontend platform first
            analyticsProjects.sort((a, b) => {
              const score = (p: FrontendProject) =>
                (p.analytics?.verified ? 4 : 0) +
                (p.analytics?.enabled ? 2 : 0) +
                (p.configuration?.frontendPlatform && p.configuration.frontendPlatform !== 'none' ? 1 : 0);
              return score(b) - score(a);
            });
          }
          setProjects(analyticsProjects);
        }
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        console.error(err);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    void run();
    return () => controller.abort();
  }, [projectId]);

  return (
    <div className="w-full flex flex-col min-h-full">
      <div className="p-8 w-full flex-1">
        <div className="max-w-[1440px] w-full mx-auto">
          
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mb-8 border-b border-zinc-800 pb-6">
            <div>
              <h1 className="text-2xl font-bold text-white mb-1 tracking-tight">Frontend Observability</h1>
              <p className="text-zinc-400 text-sm">Monitor visitors, page views, and traffic sources for your deployed frontend web apps.</p>
            </div>
          </div>

          <div className="w-full space-y-10">
            {loading ? (
              <div className="flex justify-center items-center py-20">
                <Loader2 className="h-8 w-8 animate-spin text-zinc-600" />
              </div>
            ) : projects.length === 0 ? (
              <div className="text-center py-20 border border-zinc-800/50 bg-[#0a0a0a] rounded-xl">
                <MousePointerClick className="h-10 w-10 text-zinc-700 mx-auto mb-3" />
                <h3 className="text-lg font-medium text-white mb-1">No Projects Found</h3>
                <p className="text-zinc-500 text-sm max-w-md mx-auto">
                  You don&apos;t have any projects connected yet.
                </p>
              </div>
            ) : (
              projects.map((project) => (
                <FrontendUsageDashboard 
                  key={project._id} 
                  project={project} 
                />
              ))
            )}
          </div>

        </div>
      </div>
    </div>
  );
}
