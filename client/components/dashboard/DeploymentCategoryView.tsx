"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import {
  Loader2,
  RefreshCw,
  GitBranch,
  Activity,
  ExternalLink,
  GitCommit,
  ArrowUp,
  ArrowUpCircle,
  MoreHorizontal,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  Plus,
  Layers,
  Globe,
  Server,
} from "lucide-react";
import { ProjectAvatar } from "@/components/dashboard/ProjectAvatar";
import { DeploymentFilterBar } from "@/components/dashboard/DeploymentFilters";

export type DeploymentCategoryType = "frontend" | "backend" | "fullstack";

interface DeploymentCategoryViewProps {
  deploymentType: DeploymentCategoryType;
  title: string;
  subtitle: string;
}

function EnvTagWithTooltip({
  isProd,
  isLatestProd,
  createdAt,
  supersededAt,
  url,
}: {
  isProd: boolean;
  isLatestProd: boolean;
  createdAt?: string;
  supersededAt?: string;
  url?: string;
}) {
  const [hovered, setHovered] = useState(false);

  const fmt = (d?: string) => {
    if (!d) return "—";
    return new Date(d).toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });
  };

  return (
    <div
      className={`relative shrink-0 ${url && url !== "#" ? "cursor-pointer" : "cursor-default"}`}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onClick={(e) => {
        if (url && url !== "#") {
          e.stopPropagation();
          window.open(url.startsWith("http") ? url : `https://${url}`, "_blank");
        }
      }}
    >
      {isProd ? (
        isLatestProd ? (
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-blue-600 hover:bg-blue-500 transition-colors text-white rounded-md font-semibold text-xs select-none border border-blue-500">
            <ArrowUp className="h-3.5 w-3.5 text-white" strokeWidth={2.5} />
            Production
          </div>
        ) : (
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 border border-zinc-700 hover:border-zinc-500 transition-colors bg-[#232329] text-zinc-100 rounded-md font-semibold text-xs select-none">
            <ArrowUpCircle className="h-3.5 w-3.5 text-zinc-400" strokeWidth={2} />
            Production
          </div>
        )
      ) : (
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 border border-zinc-700 hover:border-zinc-500 transition-colors bg-[#232329] text-zinc-100 rounded-md font-semibold text-xs select-none">
          <ArrowUpCircle className="h-3.5 w-3.5 text-zinc-400" strokeWidth={2} />
          Preview
        </div>
      )}

      {hovered && createdAt && (
        <div className="absolute z-50 bottom-[calc(100%+10px)] left-1/2 -translate-x-1/2 pointer-events-none">
          <div className="bg-[#1a1a20] border border-zinc-700 text-zinc-100 rounded-xl shadow-2xl px-4 py-2.5 text-xs font-medium whitespace-nowrap text-center">
            {isLatestProd || !supersededAt ? (
              `Since ${fmt(createdAt)}`
            ) : (
              <>
                <div>{fmt(createdAt)} to</div>
                <div>{fmt(supersededAt)}</div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function TimeAgoWithTooltip({ dateString }: { dateString: string }) {
  const [hovered, setHovered] = useState(false);

  const d = new Date(dateString);
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();

  const diffSecs = Math.floor(diffMs / 1000);
  const diffMins = Math.floor(diffSecs / 60);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);

  let displayTime = "just now";
  if (diffDays > 0) displayTime = `${diffDays}d ago`;
  else if (diffHours > 0) displayTime = `${diffHours}h ago`;
  else if (diffMins > 0) displayTime = `${diffMins}m ago`;
  else if (diffSecs > 0) displayTime = `${diffSecs}s ago`;

  const parts = [];
  if (diffDays > 0) parts.push(`${diffDays} day${diffDays > 1 ? "s" : ""}`);
  if (diffHours % 24 > 0) parts.push(`${diffHours % 24} hour${diffHours % 24 > 1 ? "s" : ""}`);
  if (diffMins % 60 > 0) parts.push(`${diffMins % 60} minute${diffMins % 60 > 1 ? "s" : ""}`);

  const fullRelative = parts.length > 0 ? `${parts.join(", ")} ago` : "just now";

  const utcDate = d.toLocaleDateString("en-US", {
    timeZone: "UTC",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
  const utcTime = d.toLocaleTimeString("en-US", {
    timeZone: "UTC",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });

  const localDate = d.toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
  const localTime = d.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });

  const offset = -d.getTimezoneOffset();
  const offsetSign = offset >= 0 ? "+" : "-";
  const offsetHours = Math.floor(Math.abs(offset) / 60);
  const offsetMins = Math.abs(offset) % 60;
  const tzString = `GMT${offsetSign}${offsetHours}:${offsetMins.toString().padStart(2, "0")}`;

  return (
    <div
      className="relative flex items-center cursor-default"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <span>{displayTime}</span>

      {hovered && (
        <div className="absolute z-50 right-[calc(100%+12px)] top-1/2 -translate-y-1/2 pointer-events-none">
          <div className="bg-[#1a1a20] border border-zinc-700 text-zinc-200 rounded-xl shadow-2xl p-3.5 text-xs whitespace-nowrap min-w-[300px]">
            <div className="text-zinc-400 mb-3 font-medium">{fullRelative}</div>

            <div className="flex items-center justify-between mb-2.5 gap-4">
              <div className="flex items-center gap-3">
                <span className="bg-[#232329] border border-zinc-700 text-zinc-300 px-2 py-0.5 rounded text-[11px] font-semibold tracking-wide w-[72px] text-center">
                  UTC
                </span>
                <span className="text-zinc-100 font-medium">{utcDate}</span>
              </div>
              <span className="text-zinc-400 text-xs">{utcTime}</span>
            </div>

            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="bg-[#232329] border border-zinc-700 text-zinc-300 px-2 py-0.5 rounded text-[11px] font-semibold tracking-wide w-[72px] text-center">
                  {tzString}
                </span>
                <span className="text-zinc-100 font-medium">{localDate}</span>
              </div>
              <span className="text-zinc-400 text-xs">{localTime}</span>
            </div>
          </div>
          <div className="absolute right-[-6px] top-1/2 -translate-y-1/2 w-0 h-0 border-y-[6px] border-y-transparent border-l-[6px] border-l-zinc-700">
            <div className="absolute right-[1px] top-1/2 -translate-y-1/2 w-0 h-0 border-y-[5px] border-y-transparent border-l-[5px] border-l-[#1a1a20]" />
          </div>
        </div>
      )}
    </div>
  );
}

export function DeploymentCategoryView({
  deploymentType,
  title,
  subtitle,
}: DeploymentCategoryViewProps) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const projectId = searchParams?.get("projectId") || "all";
  const initialBranch = searchParams?.get("branch") || "all";
  const repoFullName = searchParams?.get("repoFullName") || "";
  const projectName = searchParams?.get("projectName") || "";

  const [deployments, setDeployments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [dateRange, setDateRange] = useState("all");
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");

  const [environment, setEnvironment] = useState("all");
  const [branch, setBranch] = useState(initialBranch);
  const [author, setAuthor] = useState("all");
  const [status, setStatus] = useState<string[]>(["all"]);

  const [authorsList, setAuthorsList] = useState<{ value: string; label: string }[]>([]);
  const [branchesList, setBranchesList] = useState<{ value: string; label: string }[]>([]);

  const [openActionId, setOpenActionId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const prevFiltersRef = useRef("");

  const showNotice = (type: "success" | "error", text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 3500);
  };

  useEffect(() => {
    if (deployments.length > 0) {
      setAuthorsList((prev) => {
        const newAuthors = new Set(prev.map((p) => p.value));
        deployments.forEach((d) => {
          const owner = d.source?.repoOwner || d.projectId?.repoFullName?.split("/")[0];
          if (owner) newAuthors.add(owner);
        });
        return Array.from(newAuthors).map((a) => ({ value: a, label: a }));
      });
      setBranchesList((prev) => {
        const newBranches = new Set(prev.map((p) => p.value));
        deployments.forEach((d) => d.source?.branch && newBranches.add(d.source.branch));
        return Array.from(newBranches).map((b) => ({ value: b, label: b }));
      });
    }
  }, [deployments]);

  useEffect(() => {
    if (!openActionId) return;
    const handleGlobalClick = () => setOpenActionId(null);
    const timer = setTimeout(() => {
      document.addEventListener("click", handleGlobalClick);
    }, 10);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("click", handleGlobalClick);
    };
  }, [openActionId]);

  const handleRedeploy = async (deploymentId: string) => {
    try {
      const res = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL || ""}/api/deployments/${deploymentId}/retry`,
        {
          method: "POST",
          credentials: "include",
        }
      );
      const data = await res.json();
      if (res.ok && data.deploymentId) {
        router.push(`/dashboard/deployments/${data.deploymentId}`);
      } else {
        showNotice("error", data.error || "Failed to redeploy.");
      }
    } catch (err) {
      console.error(err);
      showNotice("error", "Error triggering redeploy.");
    }
  };

  const handleInstantRollback = async (deploymentId: string) => {
    try {
      const res = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL || ""}/api/deployments/${deploymentId}/rollback`,
        {
          method: "POST",
          credentials: "include",
        }
      );
      const data = await res.json();
      if (res.ok && data.deploymentId) {
        router.push(`/dashboard/deployments/${data.deploymentId}`);
      } else {
        showNotice("error", data.error || "Failed to trigger instant rollback.");
      }
    } catch (err) {
      console.error(err);
      showNotice("error", "Error triggering rollback.");
    }
  };

  const clearFilters = () => {
    setDateRange("all");
    setCustomStart("");
    setCustomEnd("");
    setEnvironment("all");
    setBranch("all");
    setAuthor("all");
    setStatus(["all"]);
  };

  const fetchDeployments = useCallback(
    async (currentPage: number, isLoadMore: boolean = false) => {
      if (isLoadMore) setLoadingMore(true);
      else setLoading(true);

      try {
        const params = new URLSearchParams();
        params.append("type", deploymentType);
        params.append("page", currentPage.toString());
        params.append("limit", "20");
        if (projectId && projectId !== "all") params.append("projectId", projectId);

        if (dateRange === "custom" && customStart && customEnd) {
          params.append("startDate", customStart);
          params.append("endDate", customEnd);
        } else if (dateRange && dateRange !== "all") {
          params.append("days", dateRange);
        }

        if (environment && environment !== "all") params.append("environment", environment);
        if (branch && branch !== "all") params.append("branch", branch);
        if (author && author !== "all") params.append("author", author);

        if (!status.includes("all") && status.length > 0) {
          params.append("status", status.join(","));
        }

        const res = await fetch(
          `${process.env.NEXT_PUBLIC_API_URL || ""}/api/deployments?${params.toString()}`,
          { credentials: "include" }
        );
        if (res.ok) {
          const hasMoreHeader = res.headers.get("X-Has-More");
          setHasMore(hasMoreHeader === "true");
          const data = await res.json();

          if (isLoadMore) {
            setDeployments((prev) => {
              const existingIds = new Set(prev.map((d) => d._id));
              const newItems = data.filter((d: any) => !existingIds.has(d._id));
              return [...prev, ...newItems];
            });
          } else {
            setDeployments(data);
          }
        }
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [deploymentType, projectId, dateRange, customStart, customEnd, environment, branch, author, status]
  );

  useEffect(() => {
    const currentFilters = JSON.stringify({
      projectId,
      dateRange,
      customStart,
      customEnd,
      environment,
      branch,
      author,
      status,
    });
    let targetPage = page;
    let isLoadMore = false;

    if (prevFiltersRef.current !== currentFilters) {
      setPage(1);
      targetPage = 1;
      isLoadMore = false;
      prevFiltersRef.current = currentFilters;
    } else {
      isLoadMore = page > 1;
    }

    fetchDeployments(targetPage, isLoadMore);
  }, [fetchDeployments, page]);

  const HeaderIcon =
    deploymentType === "frontend" ? Globe : deploymentType === "backend" ? Server : Layers;

  const getTargetUrl = (dep: any) => {
    if (deploymentType === "frontend") {
      return dep.finalSummary?.frontendUrl || dep.deploymentUrl || dep.providerUrl || "#";
    }
    if (deploymentType === "backend") {
      return dep.finalSummary?.backendUrl || dep.deploymentUrl || dep.providerUrl || "#";
    }
    return (
      dep.finalSummary?.frontendUrl ||
      dep.finalSummary?.backendUrl ||
      dep.deploymentUrl ||
      dep.providerUrl ||
      "#"
    );
  };

  const getIsLatestProd = (dep: any) => {
    if (deploymentType === "frontend") return Boolean(dep.isLatestFrontend);
    if (deploymentType === "backend") return Boolean(dep.isLatestBackend);
    return Boolean(dep.isLatestProd || dep.isLatestFrontend || dep.isLatestBackend);
  };

  return (
    <div className="w-full flex-1 bg-black text-white px-5 sm:px-8 py-8">
      <div className="max-w-7xl w-full mx-auto space-y-6">
        {/* Header */}
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-zinc-800 pb-6">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-zinc-800 bg-[#141417]">
              <HeaderIcon className="h-5 w-5 text-white" />
            </div>
            <div className="min-w-0">
              <h1 className="text-2xl font-bold text-white tracking-tight">{title}</h1>
              <p className="text-sm text-zinc-400 mt-0.5">{subtitle}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-nowrap shrink-0">
            <span className="inline-flex items-center h-9 xl:h-10 px-3 rounded-lg border border-zinc-800 bg-[#141417] text-xs font-semibold text-zinc-200 whitespace-nowrap">
              {deployments.length} {deployments.length === 1 ? "deployment" : "deployments"}
            </span>
            <button
              type="button"
              onClick={() => fetchDeployments(1, false)}
              disabled={loading}
              title="Refresh"
              aria-label="Refresh"
              className="inline-flex items-center justify-center h-9 w-9 xl:h-10 xl:w-10 rounded-lg border border-zinc-700 bg-[#232329] hover:bg-[#2d2d35] text-white shrink-0 transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            </button>
            <button
              type="button"
              onClick={() => router.push("/dashboard/new-deployment")}
              className="inline-flex items-center gap-1.5 xl:gap-2 h-9 xl:h-10 px-3.5 xl:px-4 rounded-lg bg-white hover:bg-zinc-200 text-black text-[13px] xl:text-sm font-semibold whitespace-nowrap transition-colors"
            >
              <Plus className="h-4 w-4 shrink-0" />
              New Deployment
            </button>
          </div>
        </header>

        {/* Filter Toolbar */}
        <div className="w-full">
          <DeploymentFilterBar
            dateRange={dateRange}
            setDateRange={setDateRange}
            customStart={customStart}
            setCustomStart={setCustomStart}
            customEnd={customEnd}
            setCustomEnd={setCustomEnd}
            environment={environment}
            setEnvironment={setEnvironment}
            branch={branch}
            setBranch={setBranch}
            author={author}
            setAuthor={setAuthor}
            status={status}
            setStatus={setStatus}
            authorsList={authorsList}
            branchesList={branchesList}
            onClear={clearFilters}
            onRefresh={() => fetchDeployments(1, false)}
          />
        </div>

        {/* Branch Banner if filtered */}
        {branch !== "all" && repoFullName && (
          <div className="bg-[#141417] border border-zinc-800 rounded-2xl p-5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              <div className="h-10 w-10 flex items-center justify-center bg-[#1d1d24] border border-zinc-700 rounded-xl shrink-0">
                <GitBranch className="h-5 w-5 text-zinc-300" />
              </div>
              <div className="min-w-0">
                <h2 className="text-white font-semibold text-base truncate">{projectName}</h2>
                <p className="text-zinc-400 text-xs mt-0.5 truncate">
                  Showing deployments on branch <span className="text-white font-semibold">{branch}</span>
                </p>
              </div>
            </div>
            <a
              href={`https://github.com/${repoFullName}/tree/${branch}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-3.5 py-2 bg-[#232329] hover:bg-[#2d2d35] border border-zinc-700 text-white transition-colors rounded-lg text-xs font-semibold shrink-0"
            >
              <GitBranch className="h-4 w-4" /> View Branch
            </a>
          </div>
        )}

        {/* Main Content */}
        <div className="w-full">
          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className="h-20 rounded-2xl border border-zinc-800 bg-[#141417] animate-pulse"
                />
              ))}
            </div>
          ) : deployments.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-center border border-zinc-800 rounded-2xl bg-[#141417]">
              <div className="h-12 w-12 rounded-xl border border-zinc-700 bg-[#1d1d24] flex items-center justify-center mb-4">
                <Activity className="h-6 w-6 text-zinc-400" />
              </div>
              <h3 className="text-lg font-semibold text-white mb-1.5">No deployments found</h3>
              <p className="text-sm text-zinc-400 max-w-sm">
                Try adjusting your filters or triggering a new {deploymentType} deployment.
              </p>
            </div>
          ) : (
            <div className="flex flex-col border border-zinc-800 rounded-2xl overflow-visible bg-[#141417]">
              {/* Column Header Bar */}
              <div className="hidden lg:flex items-center gap-4 px-5 py-3 bg-[#1a1a20] border-b border-zinc-800 rounded-t-2xl text-xs font-semibold uppercase tracking-wider text-zinc-400">
                <div className="flex-1 min-w-0">Commit / Summary</div>
                <div className="w-[140px] shrink-0">Status</div>
                <div className="w-[125px] shrink-0">Environment</div>
                <div className="w-[100px] shrink-0">Platform</div>
                <div className="w-[170px] shrink-0">Project</div>
                <div className="w-[180px] shrink-0">Commit &amp; Branch</div>
                <div className="w-[125px] shrink-0 text-right">Deployed</div>
              </div>

              {deployments.map((dep: any) => {
                const isProd = dep.source?.branch === "main" || dep.source?.branch === "master";
                const isSuccess = dep.status === "success" || dep.status === "completed";
                const isRunning = dep.status === "running";
                const owner =
                  dep.source?.repoOwner || dep.projectId?.repoFullName?.split("/")[0] || "github";
                const isLatestProd = getIsLatestProd(dep);
                const targetUrl = getTargetUrl(dep);

                const durationSec = dep.durationMs
                  ? Math.round(dep.durationMs / 1000)
                  : dep.startedAt && dep.completedAt
                    ? Math.round(
                        (new Date(dep.completedAt).getTime() - new Date(dep.startedAt).getTime()) /
                          1000
                      )
                    : null;

                return (
                  <div
                    key={dep._id}
                    onClick={() => router.push(`/dashboard/deployments/${dep._id}`)}
                    className="flex flex-wrap lg:flex-nowrap items-center gap-4 px-5 py-4 hover:bg-[#1a1a20] transition-colors min-w-0 border-b border-zinc-800 last:border-b-0 last:rounded-b-2xl cursor-pointer"
                  >
                    {/* 1. Commit Message */}
                    <div className="min-w-0 flex-1 pr-2">
                      <p className="font-semibold text-white text-[15px] truncate">
                        {dep.source?.commitMessage
                          ? dep.source.commitMessage
                          : dep.source?.commitSha
                            ? `Deploy ${dep.source.commitSha.substring(0, 7)}`
                            : `Manual deploy via ${dep.platform}`}
                      </p>
                    </div>

                    {/* 2. Status + duration */}
                    <div className="flex items-center gap-2 shrink-0 w-[140px]">
                      {isSuccess ? (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-emerald-600 text-white text-xs font-semibold">
                          Ready
                        </span>
                      ) : isRunning ? (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-indigo-600 text-white text-xs font-semibold">
                          Building
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-rose-600 text-white text-xs font-semibold">
                          Failed
                        </span>
                      )}
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-md border border-zinc-700 bg-[#232329] text-zinc-200">
                        {durationSec !== null ? `${durationSec}s` : "—"}
                      </span>
                    </div>

                    {/* 3. Environment tag */}
                    <div className="w-[125px] shrink-0 flex items-center">
                      <EnvTagWithTooltip
                        isProd={isProd}
                        isLatestProd={isLatestProd}
                        createdAt={dep.createdAt}
                        supersededAt={dep.supersededAt}
                        url={targetUrl}
                      />
                    </div>

                    {/* 4. Platform */}
                    <div className="w-[100px] shrink-0 flex items-center">
                      <span className="text-xs font-semibold px-2.5 py-0.5 rounded-md border border-zinc-700 bg-[#232329] text-zinc-200 capitalize">
                        {dep.platform || (deploymentType === "backend" ? "Render" : "Vercel")}
                      </span>
                    </div>

                    {/* 5. Project */}
                    <div className="flex items-center gap-2.5 shrink-0 w-[170px] min-w-0">
                      <div className="h-6 w-6 shrink-0 flex items-center justify-center overflow-hidden rounded-full border border-zinc-700 bg-black">
                        <ProjectAvatar project={dep.projectId || { repoName: "unknown" }} />
                      </div>
                      <span className="text-zinc-100 font-semibold truncate text-sm">
                        {dep.projectId?.repoName || "unknown"}
                      </span>
                    </div>

                    {/* 6. Commit SHA + Branch */}
                    <div className="flex items-center gap-3 shrink-0 w-[180px] text-sm font-medium text-zinc-300">
                      <a
                        href={
                          dep.projectId?.repoFullName && dep.source?.commitSha
                            ? `https://github.com/${dep.projectId.repoFullName}/commit/${dep.source.commitSha}`
                            : "#"
                        }
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1 hover:text-white transition-colors"
                      >
                        <GitCommit className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                        <span>{dep.source?.commitSha ? dep.source.commitSha.substring(0, 7) : "-------"}</span>
                      </a>
                      <a
                        href={
                          dep.projectId?.repoFullName && (dep.source?.branch || "main")
                            ? `https://github.com/${dep.projectId.repoFullName}/tree/${dep.source?.branch || "main"}`
                            : "#"
                        }
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1 truncate hover:text-white transition-colors"
                      >
                        <GitBranch className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                        <span className="truncate">{dep.source?.branch || "main"}</span>
                      </a>
                    </div>

                    {/* 7. Time ago + Avatar + Action Dots */}
                    <div className="flex items-center gap-3 shrink-0 ml-auto text-zinc-300 text-sm font-medium whitespace-nowrap w-[125px] justify-end">
                      <TimeAgoWithTooltip dateString={dep.createdAt} />
                      <img
                        src={`https://github.com/${owner}.png`}
                        alt={owner}
                        className="h-6 w-6 rounded-full border border-zinc-700 shrink-0 object-cover"
                        onError={(e: any) => {
                          e.currentTarget.style.display = "none";
                        }}
                      />
                      <div className="relative">
                        <button
                          className="flex items-center justify-center h-8 w-8 rounded-lg border border-zinc-700 bg-[#232329] hover:bg-[#2d2d35] transition-colors text-zinc-200 hover:text-white"
                          onClick={(e) => {
                            e.stopPropagation();
                            e.nativeEvent.stopPropagation();
                            setOpenActionId(openActionId === dep._id ? null : dep._id);
                          }}
                        >
                          <MoreHorizontal className="h-4 w-4" />
                        </button>

                        {openActionId === dep._id && (
                          <div
                            className="absolute right-0 top-full mt-1.5 w-[220px] bg-[#1a1a20] border border-zinc-700 rounded-xl shadow-2xl p-1.5 z-50 text-xs font-semibold"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              onClick={() => {
                                setOpenActionId(null);
                                handleInstantRollback(dep._id);
                              }}
                              disabled={!(isSuccess && isProd && !isLatestProd)}
                              className={`w-full flex items-center justify-between px-3 py-2 rounded-lg transition-colors ${
                                !(isSuccess && isProd && !isLatestProd)
                                  ? "text-zinc-600 cursor-not-allowed"
                                  : "text-zinc-200 hover:bg-[#27272e] hover:text-white"
                              }`}
                            >
                              Instant Rollback <RotateCcw className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={() => {
                                setOpenActionId(null);
                                showNotice("error", "Promote functionality coming soon.");
                              }}
                              disabled={!(isSuccess && !isProd)}
                              className={`w-full flex items-center justify-between px-3 py-2 rounded-lg transition-colors ${
                                !(isSuccess && !isProd)
                                  ? "text-zinc-600 cursor-not-allowed"
                                  : "text-zinc-200 hover:bg-[#27272e] hover:text-white"
                              }`}
                            >
                              Promote <ArrowUpCircle className="h-3.5 w-3.5" />
                            </button>
                            <div className="h-px bg-zinc-700/70 my-1 w-full" />
                            <button
                              onClick={() => {
                                setOpenActionId(null);
                                handleRedeploy(dep._id);
                              }}
                              className="w-full flex items-center px-3 py-2 rounded-lg text-zinc-200 hover:bg-[#27272e] hover:text-white transition-colors"
                            >
                              Redeploy
                            </button>
                            <button
                              onClick={() => {
                                setOpenActionId(null);
                                router.push(`/dashboard/deployments/${dep._id}`);
                              }}
                              className="w-full flex items-center px-3 py-2 rounded-lg text-zinc-200 hover:bg-[#27272e] hover:text-white transition-colors"
                            >
                              Inspect Deployment
                            </button>
                            <a
                              href={
                                dep.projectId?.repoFullName && (dep.source?.branch || "main")
                                  ? `https://github.com/${dep.projectId.repoFullName}/tree/${dep.source?.branch || "main"}`
                                  : "#"
                              }
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() => setOpenActionId(null)}
                              className="w-full flex items-center px-3 py-2 rounded-lg text-zinc-200 hover:bg-[#27272e] hover:text-white transition-colors"
                            >
                              View Source
                            </a>
                            <button
                              onClick={() => {
                                setOpenActionId(null);
                                if (targetUrl && targetUrl !== "#") {
                                  navigator.clipboard.writeText(
                                    targetUrl.startsWith("http") ? targetUrl : `https://${targetUrl}`
                                  );
                                  showNotice("success", "Link copied to clipboard");
                                } else {
                                  showNotice("error", "No live deployment URL available yet.");
                                }
                              }}
                              className="w-full flex items-center px-3 py-2 rounded-lg text-zinc-200 hover:bg-[#27272e] hover:text-white transition-colors"
                            >
                              Copy URL
                            </button>
                            <button
                              onClick={() => {
                                setOpenActionId(null);
                                router.push("/dashboard/domains");
                              }}
                              className="w-full flex items-center px-3 py-2 rounded-lg text-zinc-200 hover:bg-[#27272e] hover:text-white transition-colors"
                            >
                              Assign Domain
                            </button>
                            <button
                              onClick={() => {
                                setOpenActionId(null);
                                if (targetUrl && targetUrl !== "#") {
                                  window.open(
                                    targetUrl.startsWith("http") ? targetUrl : `https://${targetUrl}`,
                                    "_blank"
                                  );
                                }
                              }}
                              disabled={!targetUrl || targetUrl === "#"}
                              className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-zinc-200 hover:bg-[#27272e] hover:text-white disabled:text-zinc-600 transition-colors"
                            >
                              Visit <ExternalLink className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {hasMore && (
            <div className="mt-4">
              <button
                onClick={() => setPage((p) => p + 1)}
                disabled={loadingMore}
                className="w-full py-3 bg-[#1a1a20] hover:bg-[#232329] border border-zinc-700 text-white rounded-xl transition-colors text-sm font-semibold flex justify-center items-center gap-2"
              >
                {loadingMore && <Loader2 className="h-4 w-4 animate-spin text-zinc-400" />}
                Load More Deployments
              </button>
            </div>
          )}
        </div>
      </div>

      {toast && (
        <div
          className={`fixed bottom-6 right-6 border px-4 py-3 rounded-xl shadow-2xl flex items-center gap-3 z-50 text-sm font-semibold ${
            toast.type === "success"
              ? "bg-[#1a1a20] border-zinc-700 text-white"
              : "bg-rose-950 border-rose-600 text-rose-100"
          }`}
        >
          {toast.type === "success" ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          ) : (
            <AlertCircle className="h-4 w-4 text-rose-400" />
          )}
          <span>{toast.text}</span>
        </div>
      )}
    </div>
  );
}
