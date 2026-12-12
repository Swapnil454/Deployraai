"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  Search,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  MoreHorizontal,
  Server,
  Globe,
  FileCode2,
  FolderArchive,
  Route,
  AlertCircle,
  Copy,
  Check,
  ExternalLink,
  Cpu,
  Clock,
  HardDrive,
} from "lucide-react";

interface FunctionResource {
  id: string;
  type: "serverless" | "edge" | "static-isr" | "background" | "api-route";
  path: string;
  regions: string[];
  runtime: string;
  sizeBytes: number | null;
  maxDuration: number | null;
  memory: number | null;
  entrypoint: string | null;
}

interface StaticAssetResource {
  path: string;
  type: string;
  category: "script" | "style" | "media" | "document" | "font" | "other";
  sizeBytes: number | null;
  sha: string | null;
}

interface RouteRule {
  src: string;
  dest: string;
  status: number | null;
  type: string;
}

interface BackendServiceInfo {
  name: string;
  platform: string;
  status: string;
  runtime: string;
  region: string;
  plan: string;
  buildCommand: string;
  startCommand: string;
  url: string | null;
}

export interface ResourcesResponse {
  platform: string;
  dataSource: string;
  summary: {
    functionsCount: number;
    staticAssetsCount: number;
    routesCount: number;
    backendServicesCount: number;
    totalSizeBytes: number;
    regions: string[];
    runtime: string;
  };
  functions: FunctionResource[];
  staticAssets: StaticAssetResource[];
  routes: RouteRule[];
  backendServices: BackendServiceInfo[];
  notes: string[];
}

function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || Number.isNaN(bytes)) return "—";
  if (bytes === 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function getSolidCategoryBadge(category: StaticAssetResource["category"]) {
  switch (category) {
    case "script":
      return "bg-[#2b2a42] text-[#d5d4ff]";
    case "style":
      return "bg-[#233246] text-[#cbe4ff]";
    case "media":
      return "bg-[#1f3a2e] text-[#c7f5df]";
    case "document":
      return "bg-[#3b301c] text-[#fce3b4]";
    case "font":
      return "bg-[#35263d] text-[#edd5ff]";
    default:
      return "bg-[#27272e] text-zinc-200";
  }
}

function getSolidDataSourceLabel(source: string) {
  if (source === "vercel-api") return "Vercel API";
  if (source === "netlify-api") return "Netlify API";
  if (source === "git-repository") return "Git Repository";
  return source || "Deployment Snapshot";
}

function FunctionTypeIcon({ type }: { type: FunctionResource["type"] }) {
  const dotColor =
    type === "edge"
      ? "bg-sky-500"
      : "bg-emerald-500";
  return (
    <div className="relative inline-flex items-center justify-center w-7 h-7 rounded-md bg-[#232329] border border-zinc-700 text-[13px] font-semibold text-white">
      <span>ƒ</span>
      <span className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-[#141417] ${dotColor}`} />
    </div>
  );
}

export function DeploymentResourcesTab({ deploymentId }: { deploymentId: string }) {
  const [data, setData] = useState<ResourcesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [assetCategory, setAssetCategory] = useState<string>("all");
  const [showAllFunctions, setShowAllFunctions] = useState(false);
  const [showAllAssets, setShowAllAssets] = useState(false);
  const [expandedFuncId, setExpandedFuncId] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<"path" | "size" | "runtime">("path");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [copiedPath, setCopiedPath] = useState<string | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);

  const loadResources = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/api/deployments/${deploymentId}/resources`,
        { credentials: "include" }
      );
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Failed to fetch resources");
      }
      setData(json);
    } catch (err: any) {
      setError(err.message || "Failed to load resources");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadResources();
  }, [deploymentId]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.isContentEditable;
      if (e.key === "/" && !isInput) {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === "Escape" && document.activeElement === searchInputRef.current) {
        setQuery("");
        searchInputRef.current?.blur();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const filteredFunctions = useMemo(() => {
    const list = data?.functions || [];
    const q = query.trim().toLowerCase();
    const matched = q
      ? list.filter(
          (fn) =>
            fn.path.toLowerCase().includes(q) ||
            fn.runtime.toLowerCase().includes(q) ||
            fn.regions.some((r) => r.toLowerCase().includes(q)) ||
            (fn.entrypoint || "").toLowerCase().includes(q)
        )
      : list;

    return [...matched].sort((a, b) => {
      let cmp = 0;
      if (sortBy === "size") {
        cmp = (a.sizeBytes || 0) - (b.sizeBytes || 0);
      } else if (sortBy === "runtime") {
        cmp = a.runtime.localeCompare(b.runtime);
      } else {
        cmp = a.path.localeCompare(b.path);
      }
      return sortDir === "asc" ? cmp : -cmp;
    });
  }, [data?.functions, query, sortBy, sortDir]);

  const filteredAssets = useMemo(() => {
    const list = data?.staticAssets || [];
    const q = query.trim().toLowerCase();
    return list.filter((asset) => {
      const catMatch = assetCategory === "all" || asset.category === assetCategory;
      const qMatch =
        !q ||
        asset.path.toLowerCase().includes(q) ||
        asset.type.toLowerCase().includes(q);
      return catMatch && qMatch;
    });
  }, [data?.staticAssets, query, assetCategory]);

  const toggleSort = (col: "path" | "size" | "runtime") => {
    if (sortBy === col) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(col);
      setSortDir("asc");
    }
  };

  const handleCopy = (val: string) => {
    navigator.clipboard.writeText(val);
    setCopiedPath(val);
    setTimeout(() => setCopiedPath(null), 1500);
  };

  if (loading) {
    return (
      <div className="space-y-5 font-sans">
        <div className="h-12 rounded-xl bg-[#141417] border border-zinc-800 animate-pulse" />
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 rounded-2xl bg-[#141417] border border-zinc-800 animate-pulse" />
          ))}
        </div>
        <div className="h-80 rounded-2xl bg-[#141417] border border-zinc-800 animate-pulse" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-2xl border border-zinc-800 bg-[#141417] p-8 text-center font-sans">
        <AlertCircle className="h-8 w-8 text-red-400 mx-auto mb-3" />
        <div className="text-[17px] font-semibold text-white mb-1">Could not inspect deployment resources</div>
        <div className="text-[14px] text-zinc-400 mb-5">{error}</div>
        <button
          onClick={loadResources}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white hover:bg-zinc-200 text-black text-[14px] font-semibold transition-colors"
        >
          <RefreshCw className="h-4 w-4" /> Retry Inspection
        </button>
      </div>
    );
  }

  const visibleFunctions = showAllFunctions ? filteredFunctions : filteredFunctions.slice(0, 9);
  const visibleAssets = showAllAssets ? filteredAssets : filteredAssets.slice(0, 9);

  return (
    <div className="space-y-6 font-sans">
      {/* Top Filter Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-zinc-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            ref={searchInputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by path, runtime, region, or asset..."
            className="w-full bg-[#141417] border border-zinc-800 focus:border-zinc-600 rounded-xl pl-11 pr-12 py-3 text-[14px] text-white placeholder:text-zinc-500 outline-none transition-colors"
          />
          <kbd className="absolute right-3.5 top-1/2 -translate-y-1/2 px-2 py-0.5 text-[12px] font-semibold text-zinc-200 bg-[#232329] border border-zinc-700 rounded-md">
            /
          </kbd>
        </div>

        <button
          onClick={loadResources}
          className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#232329] hover:bg-[#2d2d35] border border-zinc-700 text-[14px] font-medium text-white transition-colors shrink-0"
        >
          <RefreshCw className="h-4 w-4" /> Refresh
        </button>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-zinc-800 bg-[#141417] px-5 py-4">
          <div className="flex items-center justify-between text-[13px] font-medium text-zinc-400 mb-1.5">
            <span>Functions & Routes</span>
            <Cpu className="h-4 w-4 text-zinc-500" />
          </div>
          <div className="text-2xl font-bold text-white tabular-nums">{data.summary.functionsCount}</div>
        </div>
        <div className="rounded-2xl border border-zinc-800 bg-[#141417] px-5 py-4">
          <div className="flex items-center justify-between text-[13px] font-medium text-zinc-400 mb-1.5">
            <span>Static Assets</span>
            <FolderArchive className="h-4 w-4 text-zinc-500" />
          </div>
          <div className="text-2xl font-bold text-white tabular-nums">{data.summary.staticAssetsCount}</div>
        </div>
        <div className="rounded-2xl border border-zinc-800 bg-[#141417] px-5 py-4">
          <div className="flex items-center justify-between text-[13px] font-medium text-zinc-400 mb-1.5">
            <span>Target Regions</span>
            <Globe className="h-4 w-4 text-zinc-500" />
          </div>
          <div className="text-2xl font-bold text-white truncate">
            {data.summary.regions.join(", ") || "IAD1"}
          </div>
        </div>
        <div className="rounded-2xl border border-zinc-800 bg-[#141417] px-5 py-4">
          <div className="flex items-center justify-between text-[13px] font-medium text-zinc-400 mb-1.5">
            <span>Default Runtime</span>
            <HardDrive className="h-4 w-4 text-zinc-500" />
          </div>
          <div className="text-[19px] font-bold text-white mt-0.5 truncate">
            {data.summary.runtime}
          </div>
        </div>
      </div>

      {/* Backend Runtime Services (Render / Railway / Fullstack) */}
      {data.backendServices.length > 0 && (
        <div className="border border-zinc-800 rounded-2xl bg-[#141417] overflow-hidden">
          <div className="px-6 py-4 bg-[#1a1a20] border-b border-zinc-800 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Server className="h-4 w-4 text-zinc-300" />
              <h3 className="text-[16px] font-semibold text-white">Backend Runtime Services</h3>
              <span className="px-2.5 py-0.5 rounded-md bg-zinc-800 text-[12px] font-semibold text-white tabular-nums">
                {data.backendServices.length}
              </span>
            </div>
          </div>
          <div className="divide-y divide-zinc-800/80">
            {data.backendServices.map((svc, idx) => (
              <div key={idx} className="p-6 grid grid-cols-1 md:grid-cols-3 gap-6 text-[14px]">
                <div className="space-y-2">
                  <div className="text-zinc-400 text-[12px] font-medium uppercase tracking-wide">Service & Platform</div>
                  <div className="flex items-center gap-2.5">
                    <span className="font-semibold text-white text-[15px]">{svc.name}</span>
                    <span className="px-2.5 py-0.5 rounded-md bg-[#27272e] text-[12px] font-semibold uppercase text-white">
                      {svc.platform}
                    </span>
                  </div>
                  {svc.url && (
                    <a
                      href={svc.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-zinc-300 hover:text-white text-[13px] font-medium"
                    >
                      <span className="truncate max-w-[280px]">{svc.url.replace(/^https?:\/\//, "")}</span>
                      <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                    </a>
                  )}
                </div>
                <div className="space-y-2">
                  <div className="text-zinc-400 text-[12px] font-medium uppercase tracking-wide">Compute Environment</div>
                  <div className="text-white font-medium">{svc.runtime}</div>
                  <div className="flex items-center gap-2.5 text-[13px]">
                    <span className="px-2.5 py-0.5 rounded-md bg-[#27272e] font-semibold text-zinc-100">
                      {svc.region}
                    </span>
                    <span className="text-zinc-300">Plan: {svc.plan}</span>
                  </div>
                </div>
                <div className="space-y-2">
                  <div className="text-zinc-400 text-[12px] font-medium uppercase tracking-wide">Commands</div>
                  <div className="text-[13px] font-medium text-zinc-100 bg-[#101013] border border-zinc-800 rounded-xl px-3 py-2 truncate">
                    Build: {svc.buildCommand}
                  </div>
                  <div className="text-[13px] font-medium text-zinc-100 bg-[#101013] border border-zinc-800 rounded-xl px-3 py-2 truncate">
                    Start: {svc.startCommand}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Functions Table */}
      <div className="border border-zinc-800 rounded-2xl bg-[#141417] overflow-hidden">
        <div className="px-6 py-4 bg-[#1a1a20] border-b border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <h3 className="text-[16px] font-semibold text-white">Functions</h3>
            <span className="px-2.5 py-0.5 rounded-md bg-zinc-800 text-[12px] font-semibold text-white tabular-nums">
              {filteredFunctions.length}
            </span>
          </div>
          <span className="text-[12px] font-semibold text-white bg-[#27272e] px-3 py-1 rounded-lg">
            Source: {getSolidDataSourceLabel(data.dataSource)}
          </span>
        </div>

        {filteredFunctions.length === 0 ? (
          <div className="px-6 py-9 text-center text-[14px] text-zinc-400">
            {query ? `No functions matching "${query}"` : "No serverless functions or page routes detected for this deployment."}
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-zinc-800 text-[13px] font-semibold text-zinc-300 bg-[#18181d]">
                    <th className="py-3.5 pl-6 pr-3 w-20">Type</th>
                    <th className="py-3.5 px-3">
                      <button
                        onClick={() => toggleSort("path")}
                        className="inline-flex items-center gap-1 hover:text-white transition-colors"
                      >
                        Path
                      </button>
                    </th>
                    <th className="py-3.5 px-3">Regions</th>
                    <th className="py-3.5 px-3">
                      <button
                        onClick={() => toggleSort("runtime")}
                        className="inline-flex items-center gap-1 hover:text-white transition-colors"
                      >
                        Runtime
                      </button>
                    </th>
                    <th className="py-3.5 px-3">
                      <button
                        onClick={() => toggleSort("size")}
                        className="inline-flex items-center gap-1 hover:text-white transition-colors"
                      >
                        Size
                      </button>
                    </th>
                    <th className="py-3.5 px-3">Max Duration</th>
                    <th className="py-3.5 pr-6 pl-3 w-12 text-right" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/70 text-[14px]">
                  {visibleFunctions.map((fn) => {
                    const isExpanded = expandedFuncId === fn.id;
                    return (
                      <React.Fragment key={fn.id}>
                        <tr
                          onClick={() => setExpandedFuncId(isExpanded ? null : fn.id)}
                          className="hover:bg-[#1a1a20] transition-colors cursor-pointer"
                        >
                          <td className="py-3.5 pl-6 pr-3">
                            <FunctionTypeIcon type={fn.type} />
                          </td>
                          <td className="py-3.5 px-3 font-medium text-white">{fn.path}</td>
                          <td className="py-3.5 px-3">
                            <div className="flex flex-wrap gap-1.5">
                              {fn.regions.map((region) => (
                                <span
                                  key={region}
                                  className="px-2.5 py-0.5 rounded-md bg-[#27272e] text-[12px] font-semibold text-white"
                                >
                                  {region}
                                </span>
                              ))}
                            </div>
                          </td>
                          <td className="py-3.5 px-3 text-zinc-200 font-medium whitespace-nowrap">{fn.runtime}</td>
                          <td className="py-3.5 px-3 font-medium text-zinc-200 tabular-nums whitespace-nowrap">
                            {formatBytes(fn.sizeBytes)}
                          </td>
                          <td className="py-3.5 px-3 font-medium text-zinc-200 tabular-nums whitespace-nowrap">
                            {fn.maxDuration ? `≤${fn.maxDuration}s` : "—"}
                          </td>
                          <td className="py-3.5 pr-6 pl-3 text-right">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setExpandedFuncId(isExpanded ? null : fn.id);
                              }}
                              className="p-1.5 rounded-lg bg-[#232329] hover:bg-[#2d2d35] text-zinc-200 transition-colors"
                              aria-label="Inspect function details"
                            >
                              <MoreHorizontal className="h-4 w-4" />
                            </button>
                          </td>
                        </tr>
                        {isExpanded && (
                          <tr className="bg-[#101013]">
                            <td colSpan={7} className="px-6 py-4 border-t border-zinc-800">
                              <div className="flex flex-wrap items-center justify-between gap-4 text-[13px]">
                                <div className="flex flex-wrap items-center gap-6 text-zinc-300">
                                  <div className="flex items-center gap-2">
                                    <span className="text-zinc-400">Type:</span>
                                    <span className="px-2 py-0.5 rounded bg-zinc-800 text-white font-semibold uppercase text-[12px]">
                                      {fn.type}
                                    </span>
                                  </div>
                                  {fn.entrypoint && (
                                    <div>
                                      <span className="text-zinc-400 mr-2">Entrypoint:</span>
                                      <span className="font-medium text-white">{fn.entrypoint}</span>
                                    </div>
                                  )}
                                  {fn.memory && (
                                    <div>
                                      <span className="text-zinc-400 mr-2">Memory:</span>
                                      <span className="font-semibold text-white tabular-nums">{fn.memory} MB</span>
                                    </div>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleCopy(fn.path)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#232329] hover:bg-[#2d2d35] border border-zinc-700 text-white font-medium"
                                >
                                  {copiedPath === fn.path ? (
                                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                                  ) : (
                                    <Copy className="h-3.5 w-3.5" />
                                  )}
                                  Copy Route
                                </button>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {filteredFunctions.length > 9 && (
              <div className="py-4 px-6 border-t border-zinc-800 flex justify-center bg-[#141417]">
                <button
                  onClick={() => setShowAllFunctions((prev) => !prev)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-zinc-700 bg-[#232329] hover:bg-[#2d2d35] text-[13px] font-semibold text-white transition-colors"
                >
                  {showAllFunctions ? (
                    <>
                      Show Less <ChevronUp className="h-4 w-4" />
                    </>
                  ) : (
                    <>
                      Show More ({filteredFunctions.length - 9}) <ChevronDown className="h-4 w-4" />
                    </>
                  )}
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* Static Assets Card */}
      <div className="border border-zinc-800 rounded-2xl bg-[#141417] overflow-hidden">
        <div className="px-6 py-4 bg-[#1a1a20] border-b border-zinc-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h3 className="text-[16px] font-semibold text-white">Static Assets</h3>
            <span className="px-2.5 py-0.5 rounded-md bg-zinc-800 text-[12px] font-semibold text-white tabular-nums">
              {filteredAssets.length}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {["all", "script", "style", "media", "document", "font"].map((cat) => (
              <button
                key={cat}
                onClick={() => {
                  setAssetCategory(cat);
                  setShowAllAssets(false);
                }}
                className={`px-3 py-1.5 rounded-lg text-[13px] font-semibold capitalize transition-colors ${
                  assetCategory === cat
                    ? "bg-white text-black"
                    : "bg-[#232329] text-zinc-200 hover:bg-[#2d2d35]"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {filteredAssets.length === 0 ? (
          <div className="px-6 py-9 text-center text-[14px] text-zinc-400">
            No static assets match the active filter.
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-zinc-800 text-[13px] font-semibold text-zinc-300 bg-[#18181d]">
                    <th className="py-3.5 pl-6 pr-3">Asset Path</th>
                    <th className="py-3.5 px-3">Category</th>
                    <th className="py-3.5 px-3">Type</th>
                    <th className="py-3.5 pr-6 pl-3 text-right">Size</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/70 text-[14px]">
                  {visibleAssets.map((asset, idx) => (
                    <tr key={`${asset.path}-${idx}`} className="hover:bg-[#1a1a20] transition-colors">
                      <td className="py-3.5 pl-6 pr-3 font-medium text-white flex items-center gap-3">
                        <FileCode2 className="h-4 w-4 text-zinc-400 shrink-0" />
                        <span className="truncate max-w-[560px]">{asset.path}</span>
                      </td>
                      <td className="py-3.5 px-3 capitalize text-zinc-200 font-medium">{asset.category}</td>
                      <td className="py-3.5 px-3">
                        <span className={`inline-block px-2.5 py-0.5 rounded-md text-[12px] font-semibold uppercase ${getSolidCategoryBadge(asset.category)}`}>
                          {asset.type}
                        </span>
                      </td>
                      <td className="py-3.5 pr-6 pl-3 text-right font-medium text-zinc-200 tabular-nums">
                        {formatBytes(asset.sizeBytes)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {filteredAssets.length > 9 && (
              <div className="py-4 px-6 border-t border-zinc-800 flex justify-center">
                <button
                  onClick={() => setShowAllAssets((prev) => !prev)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-zinc-700 bg-[#232329] hover:bg-[#2d2d35] text-[13px] font-semibold text-white transition-colors"
                >
                  {showAllAssets ? (
                    <>
                      Show Less <ChevronUp className="h-4 w-4" />
                    </>
                  ) : (
                    <>
                      Show More ({filteredAssets.length - 9}) <ChevronDown className="h-4 w-4" />
                    </>
                  )}
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* Routes / Rewrites / Headers Card */}
      {data.routes.length > 0 && (
        <div className="border border-zinc-800 rounded-2xl bg-[#141417] overflow-hidden">
          <div className="px-6 py-4 bg-[#1a1a20] border-b border-zinc-800 flex items-center gap-3">
            <Route className="h-4 w-4 text-zinc-300" />
            <h3 className="text-[16px] font-semibold text-white">Routes, Rewrites & Headers</h3>
            <span className="px-2.5 py-0.5 rounded-md bg-zinc-800 text-[12px] font-semibold text-white tabular-nums">
              {data.routes.length}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-zinc-800 text-[13px] font-semibold text-zinc-300 bg-[#18181d]">
                  <th className="py-3.5 pl-6 pr-3">Rule</th>
                  <th className="py-3.5 px-3">Source Pattern</th>
                  <th className="py-3.5 px-3">Destination / Action</th>
                  <th className="py-3.5 pr-6 pl-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/70 text-[14px]">
                {data.routes.map((rt, i) => (
                  <tr key={i} className="hover:bg-[#1a1a20]">
                    <td className="py-3 pl-6 pr-3">
                      <span className="px-2.5 py-0.5 rounded-md bg-zinc-800 text-[12px] uppercase font-semibold text-white">
                        {rt.type}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-medium text-white">{rt.src}</td>
                    <td className="py-3 px-3 font-medium text-zinc-200">{rt.dest}</td>
                    <td className="py-3 pr-6 pl-3 text-right font-medium text-zinc-300 tabular-nums">
                      {rt.status || "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Diagnostics Notes */}
      {data.notes.length > 0 && (
        <div className="rounded-2xl border border-zinc-800 bg-[#141417] px-5 py-3.5 text-[13px] text-zinc-300 space-y-1.5">
          {data.notes.map((note, idx) => (
            <div key={idx} className="flex items-start gap-2.5">
              <Clock className="h-4 w-4 text-zinc-400 mt-0.5 shrink-0" />
              <span>{note}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
