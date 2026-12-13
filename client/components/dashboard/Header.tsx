"use client";

import React, { useState, useEffect, useRef, useMemo } from "react";
import { usePathname, useRouter, useParams, useSearchParams } from "next/navigation";
import { Search, Plus, ChevronsUpDown, X, Check, FolderKanban, PanelLeft, Sparkles } from "lucide-react";
import { ProjectAvatar } from "./ProjectAvatar";

interface HeaderMeta {
  section?: string;
  title: string;
}

const STATIC_TITLE_MAP: Record<string, HeaderMeta> = {
  "/dashboard": { title: "Projects Overview" },
  "/dashboard/projects": { title: "Projects Overview" },
  "/dashboard/new-deployment": { section: "Deployments", title: "New Deployment" },
  "/dashboard/deployments": { title: "Deployments" },
  "/dashboard/deployments/frontend": { section: "Deployments", title: "Frontend Deployments" },
  "/dashboard/deployments/backend": { section: "Deployments", title: "Backend Deployments" },
  "/dashboard/deployments/fullstack": { section: "Deployments", title: "Full-Stack Deployments" },
  "/dashboard/logs": { title: "Deployment Logs" },
  "/dashboard/log-rules": { title: "Log Rules" },
  "/dashboard/monitoring": { title: "Service Monitoring" },
  "/dashboard/infrastructure": { title: "Infrastructure Metrics" },
  "/dashboard/analytics": { title: "Web Analytics" },
  "/dashboard/speed-insights": { title: "Speed Insights" },
  "/dashboard/firewall": { title: "Firewall" },
  "/dashboard/agent": { title: "Code Reviews" },
  "/dashboard/agent/usage": { section: "Agent", title: "Usage" },
  "/dashboard/agent/chat": { section: "Agent", title: "Chat" },
  "/dashboard/security/scans": { title: "Scans" },
  "/dashboard/security/vulnerabilities": { title: "Vulnerabilities" },
  "/dashboard/sandboxes": { title: "Sandboxes" },
  "/dashboard/sandboxes/snapshots": { section: "Sandboxes", title: "Snapshots" },
  "/dashboard/environments": { title: "Environment Variables" },
  "/dashboard/domains": { title: "Domains" },
  "/dashboard/usages": { title: "Resource Usage" },
  "/dashboard/backend-usage": { title: "Backend Usage" },
  "/dashboard/frontend-usage": { title: "Frontend Usage" },
  "/dashboard/workflows": { title: "Workflows" },
  "/dashboard/support": { title: "Support" },
  "/dashboard/notifications": { title: "Notifications" },
  "/dashboard/settings": { title: "Workspace Settings" },
  "/dashboard/billing": { title: "Billing & Plans" },
  "/dashboard/observability": { title: "Observability" },
  "/dashboard/observability/topology": { section: "Observability", title: "Service Topology" },
  "/dashboard/observability/dashboards": { section: "Observability", title: "Custom Dashboards" },
  "/dashboard/observability/analysis": { section: "Observability", title: "Trace Analysis" },
  "/dashboard/observability/profiling": { section: "Observability", title: "Continuous Profiling" },
  "/dashboard/observability/rum": { section: "Observability", title: "RUM & Web Vitals" },
  "/dashboard/observability/sessions": { section: "Observability", title: "Session Replays" },
  "/dashboard/observability/logs": { section: "Observability", title: "Live Traces & Logs" },
  "/dashboard/issues": { section: "Observability", title: "Issue Inbox" },
  "/dashboard/alerts": { section: "Observability", title: "Alert Rules" },
  "/dashboard/incidents": { section: "Observability", title: "Incidents" },
  "/dashboard/status-pages": { section: "Observability", title: "Status Pages" },
  "/dashboard/slos": { section: "Observability", title: "Service Level Objectives" },
};

const UPTIME_CRON_SECTION_TITLES: Record<string, string> = {
  "/dashboard/uptime-cron": "Monitors",
  "/dashboard/uptime-cron/monitoring/new": "New Monitor",
  "/dashboard/uptime-cron/groups": "Monitor Groups",
  "/dashboard/uptime-cron/incidents": "Incidents",
  "/dashboard/uptime-cron/maintenance": "Maintenance Windows",
  "/dashboard/uptime-cron/integrations": "Integrations",
  "/dashboard/uptime-cron/team-members": "Team Members",
  "/dashboard/uptime-cron/status-pages": "Status Pages",
  "/dashboard/uptime-cron/status-pages/new": "New Status Page",
};

function resolveHeaderMeta(
  pathname: string,
  params: Record<string, any>,
  deploymentType?: string | null,
  activeTab?: string | null
): HeaderMeta {
  if (STATIC_TITLE_MAP[pathname]) return STATIC_TITLE_MAP[pathname];

  if (pathname.startsWith("/dashboard/uptime-cron")) {
    if (UPTIME_CRON_SECTION_TITLES[pathname]) {
      return { section: "Uptime Cron", title: UPTIME_CRON_SECTION_TITLES[pathname] };
    }
    if (pathname.startsWith("/dashboard/uptime-cron/monitoring/")) {
      return { section: "Uptime Cron", title: "Monitor Details" };
    }
    if (pathname.startsWith("/dashboard/uptime-cron/incidents/")) {
      return { section: "Uptime Cron", title: "Incident Details" };
    }
    if (pathname.startsWith("/dashboard/uptime-cron/status-pages/")) {
      return { section: "Uptime Cron", title: "Status Page Details" };
    }
    return { title: "Uptime Cron Job" };
  }

  if (pathname.startsWith("/dashboard/deployments/") && params?.id) {
    const typeLabel =
      deploymentType === "frontend"
        ? "Frontend"
        : deploymentType === "backend"
          ? "Backend"
          : deploymentType === "fullstack"
            ? "Full-Stack"
            : null;
    return {
      section: "Deployments",
      title: typeLabel ? `${typeLabel} Deployment Details` : "Deployment Details",
    };
  }

  if (pathname.startsWith("/dashboard/projects/")) {
    if (pathname.endsWith("/infrastructure")) return { section: "Infrastructure", title: "Infrastructure Metrics" };
    if (pathname.endsWith("/monitoring")) return { section: "Monitoring", title: "Service Monitoring" };
    if (pathname.endsWith("/logs/settings")) return { section: "Logs", title: "Log Parsing Pipelines" };
    if (pathname.endsWith("/configure")) return { section: "Projects", title: "Configure Project" };
    if (pathname.endsWith("/deploy")) return { section: "Projects", title: "Deploy Project" };
    if (pathname.endsWith("/deployments")) return { section: "Projects", title: "Project Deployments" };
    return { section: "Projects", title: "Project Overview" };
  }

  if (pathname.startsWith("/dashboard/logs/")) {
    if (pathname.endsWith("/settings/alerts")) return { section: "Logs", title: "Log Alert Rules" };
    if (params?.deploymentId) return { section: "Deployment Logs", title: "Log Stream" };
    return { title: "Deployment Logs" };
  }

  if (pathname.startsWith("/dashboard/observability/topology/")) return { section: "Observability", title: "Service Topology" };
  if (pathname.startsWith("/dashboard/observability/dashboards/")) return { section: "Observability", title: "Custom Dashboards" };
  if (pathname.startsWith("/dashboard/observability/analysis/")) return { section: "Observability", title: "Trace Analysis" };
  if (pathname.startsWith("/dashboard/observability/profiling/")) return { section: "Observability", title: "Continuous Profiling" };
  if (pathname.startsWith("/dashboard/observability/rum/")) return { section: "Observability", title: "RUM & Web Vitals" };
  if (pathname.startsWith("/dashboard/observability/sessions/")) {
    return { section: "Observability", title: params?.sessionId ? "Session Replay" : "Session Replays" };
  }
  if (pathname.startsWith("/dashboard/observability/logs/")) return { section: "Observability", title: "Live Traces & Logs" };

  if (pathname.startsWith("/dashboard/issues/")) {
    if (pathname.endsWith("/alerts")) return { section: "Observability", title: "Issue Alert Rules" };
    if (params?.issueId) return { section: "Observability", title: "Issue Details" };
    return { section: "Observability", title: "Issue Inbox" };
  }
  if (pathname.startsWith("/dashboard/alerts/")) return { section: "Observability", title: "Alert Rules" };
  if (pathname.startsWith("/dashboard/incidents/")) {
    return { section: "Observability", title: params?.incidentId ? "Incident Timeline" : "Incidents" };
  }
  if (pathname.startsWith("/dashboard/status-pages/")) {
    if (pathname.endsWith("/settings")) return { section: "Observability", title: "Status Page Setup" };
    if (pathname.endsWith("/components")) return { section: "Observability", title: "Status Components" };
    return { section: "Observability", title: "Status Pages" };
  }
  if (pathname.startsWith("/dashboard/slos/")) return { section: "Observability", title: "Service Level Objectives" };
  if (pathname.startsWith("/dashboard/analytics/")) return { title: "Web Analytics" };
  if (pathname.startsWith("/dashboard/speed-insights/")) return { title: "Speed Insights" };
  if (pathname.startsWith("/dashboard/environments/")) return { title: "Environment Variables" };
  if (pathname.startsWith("/dashboard/security/scans/")) return { title: "Scans" };
  if (pathname.startsWith("/dashboard/security/vulnerabilities/")) return { title: "Vulnerabilities" };
  if (pathname.startsWith("/dashboard/sandboxes/snapshots")) return { section: "Sandboxes", title: "Snapshots" };
  if (pathname.startsWith("/dashboard/sandboxes/")) return { title: "Sandboxes" };
  if (pathname.startsWith("/dashboard/agent/chat")) return { section: "Agent", title: "Chat" };
  if (pathname.startsWith("/dashboard/agent/usage")) return { section: "Agent", title: "Usage" };
  if (pathname.startsWith("/dashboard/agent/")) return { title: "Code Reviews" };
  if (pathname.startsWith("/dashboard/firewall/")) {
    const fwTabNames: Record<string, string> = {
      rules: "Rules",
      audit: "Audit Log",
      bots: "Bot Management",
      integrity: "Page Integrity",
      traffic: "Traffic",
      persistent: "Persistent Actions",
    };
    if (activeTab && fwTabNames[activeTab]) {
      return { section: "Firewall", title: fwTabNames[activeTab] };
    }
    return { title: "Firewall" };
  }
  if (pathname.startsWith("/dashboard/domains/") && pathname.endsWith("/analytics")) {
    return { section: "Domains", title: "Domain Analytics" };
  }

  // Fallback [projectId] sub-pages
  if (params?.projectId) {
    if (pathname.endsWith("/overview")) return { title: "Project Overview" };
    if (pathname.endsWith("/logs")) return { title: "Live Logs" };
    if (pathname.endsWith("/errors")) return { title: "Error Tracking" };
    if (pathname.includes("/traces/")) return { section: "Traces", title: "Trace Details" };
    if (pathname.endsWith("/traces")) return { title: "Traces" };
    if (pathname.endsWith("/routes")) return { title: "API Routes" };
    if (pathname.endsWith("/settings")) return { title: "Project Settings" };
  }

  return { title: "Overview" };
}

function buildProjectSwitchPath(pathname: string, nextProjectId: string, projectStatus?: string, deploymentType?: string | null): string {
  if (pathname.startsWith("/dashboard/projects/")) {
    if (pathname.endsWith("/infrastructure")) return `/dashboard/projects/${nextProjectId}/infrastructure`;
    if (pathname.endsWith("/monitoring")) return `/dashboard/projects/${nextProjectId}/monitoring`;
    if (pathname.endsWith("/logs/settings")) return `/dashboard/projects/${nextProjectId}/logs/settings`;
    if (pathname.endsWith("/configure")) return `/dashboard/projects/${nextProjectId}/configure`;
    if (pathname.endsWith("/deploy")) return `/dashboard/projects/${nextProjectId}/deploy`;
    if (pathname.endsWith("/deployments")) return `/dashboard/projects/${nextProjectId}/deployments`;
  }

  if (pathname === "/dashboard/infrastructure") return `/dashboard/projects/${nextProjectId}/infrastructure`;
  if (pathname === "/dashboard/monitoring") return `/dashboard/projects/${nextProjectId}/monitoring`;
  if (pathname === "/dashboard/log-rules") return `/dashboard/projects/${nextProjectId}/logs/settings`;

  if (pathname.startsWith("/dashboard/observability/topology")) return `/dashboard/observability/topology/${nextProjectId}`;
  if (pathname.startsWith("/dashboard/observability/dashboards")) return `/dashboard/observability/dashboards/${nextProjectId}`;
  if (pathname.startsWith("/dashboard/observability/analysis")) return `/dashboard/observability/analysis/${nextProjectId}`;
  if (pathname.startsWith("/dashboard/observability/profiling")) return `/dashboard/observability/profiling/${nextProjectId}`;
  if (pathname.startsWith("/dashboard/observability/rum")) return `/dashboard/observability/rum/${nextProjectId}`;
  if (pathname.startsWith("/dashboard/observability/sessions")) return `/dashboard/observability/sessions/${nextProjectId}`;
  if (pathname.startsWith("/dashboard/observability/logs")) return `/dashboard/observability/logs/${nextProjectId}`;

  if (pathname.startsWith("/dashboard/issues")) return `/dashboard/issues/${nextProjectId}`;
  if (pathname.startsWith("/dashboard/alerts")) return `/dashboard/alerts/${nextProjectId}`;
  if (pathname.startsWith("/dashboard/incidents")) return `/dashboard/incidents/${nextProjectId}`;
  if (pathname.startsWith("/dashboard/status-pages")) return `/dashboard/status-pages/${nextProjectId}/settings`;
  if (pathname.startsWith("/dashboard/slos")) return `/dashboard/slos/${nextProjectId}`;
  if (pathname.startsWith("/dashboard/analytics")) return `/dashboard/analytics/${nextProjectId}`;
  if (pathname.startsWith("/dashboard/speed-insights")) return `/dashboard/speed-insights/${nextProjectId}`;
  if (pathname.startsWith("/dashboard/environments")) return `/dashboard/environments/${nextProjectId}`;
  if (pathname.startsWith("/dashboard/security/scans")) return `/dashboard/security/scans/${nextProjectId}`;
  if (pathname.startsWith("/dashboard/security/vulnerabilities")) return `/dashboard/security/vulnerabilities/${nextProjectId}`;
  if (pathname.startsWith("/dashboard/sandboxes/snapshots")) return `/dashboard/sandboxes/snapshots?projectId=${nextProjectId}`;
  if (pathname.startsWith("/dashboard/sandboxes")) return `/dashboard/sandboxes/${nextProjectId}`;
  if (pathname.startsWith("/dashboard/agent/usage")) return `/dashboard/agent/usage?projectId=${nextProjectId}`;
  if (pathname.startsWith("/dashboard/agent/chat")) return `/dashboard/agent/chat?projectId=${nextProjectId}`;
  if (pathname.startsWith("/dashboard/agent")) return `/dashboard/agent/${nextProjectId}`;
  if (pathname.startsWith("/dashboard/firewall")) return `/dashboard/firewall/${nextProjectId}`;
  if (pathname.startsWith("/dashboard/logs")) return `/dashboard/logs/${nextProjectId}`;

  if (pathname === "/dashboard/deployments" || pathname.startsWith("/dashboard/deployments/")) {
    const bucket =
      pathname === "/dashboard/deployments/frontend" ||
      pathname === "/dashboard/deployments/backend" ||
      pathname === "/dashboard/deployments/fullstack"
        ? pathname
        : deploymentType === "frontend"
          ? "/dashboard/deployments/frontend"
          : deploymentType === "backend"
            ? "/dashboard/deployments/backend"
            : "/dashboard/deployments/fullstack";
    return `${bucket}?projectId=${nextProjectId}`;
  }

  if (pathname.startsWith("/dashboard/usages")) return `/dashboard/usages?projectId=${nextProjectId}`;
  if (pathname.startsWith("/dashboard/backend-usage")) return `/dashboard/backend-usage?projectId=${nextProjectId}`;
  if (pathname.startsWith("/dashboard/frontend-usage")) return `/dashboard/frontend-usage?projectId=${nextProjectId}`;
  if (pathname.startsWith("/dashboard/workflows")) return `/dashboard/workflows?projectId=${nextProjectId}`;
  if (pathname.startsWith("/dashboard/domains")) return `/dashboard/domains?projectId=${nextProjectId}`;

  return `/dashboard/projects/${nextProjectId}/${projectStatus === "configured" ? "deploy" : "overview"}`;
}

function buildClearProjectPath(pathname: string, deploymentType?: string | null): string {
  if (pathname.startsWith("/dashboard/deployments")) {
    if (deploymentType === "frontend") return "/dashboard/deployments/frontend";
    if (deploymentType === "backend") return "/dashboard/deployments/backend";
    return "/dashboard/deployments/fullstack";
  }
  if (pathname.startsWith("/dashboard/logs")) return "/dashboard/logs";
  if (pathname.endsWith("/monitoring")) return "/dashboard/monitoring";
  if (pathname.endsWith("/infrastructure")) return "/dashboard/infrastructure";
  if (pathname.endsWith("/logs/settings")) return "/dashboard/log-rules";
  if (pathname.startsWith("/dashboard/observability/topology")) return "/dashboard/observability/topology";
  if (pathname.startsWith("/dashboard/observability/dashboards")) return "/dashboard/observability/dashboards";
  if (pathname.startsWith("/dashboard/observability/analysis")) return "/dashboard/observability/analysis";
  if (pathname.startsWith("/dashboard/observability/profiling")) return "/dashboard/observability/profiling";
  if (pathname.startsWith("/dashboard/observability/rum")) return "/dashboard/observability/rum";
  if (pathname.startsWith("/dashboard/observability/sessions")) return "/dashboard/observability/sessions";
  if (pathname.startsWith("/dashboard/observability/logs")) return "/dashboard/observability/logs";
  if (pathname.startsWith("/dashboard/issues")) return "/dashboard/issues";
  if (pathname.startsWith("/dashboard/alerts")) return "/dashboard/alerts";
  if (pathname.startsWith("/dashboard/incidents")) return "/dashboard/incidents";
  if (pathname.startsWith("/dashboard/status-pages")) return "/dashboard/status-pages";
  if (pathname.startsWith("/dashboard/slos")) return "/dashboard/slos";
  if (pathname.startsWith("/dashboard/analytics")) return "/dashboard/analytics";
  if (pathname.startsWith("/dashboard/speed-insights")) return "/dashboard/speed-insights";
  if (pathname.startsWith("/dashboard/environments")) return "/dashboard/environments";
  if (pathname.startsWith("/dashboard/security/scans")) return "/dashboard/security/scans";
  if (pathname.startsWith("/dashboard/security/vulnerabilities")) return "/dashboard/security/vulnerabilities";
  if (pathname.startsWith("/dashboard/sandboxes/snapshots")) return "/dashboard/sandboxes/snapshots";
  if (pathname.startsWith("/dashboard/sandboxes")) return "/dashboard/sandboxes";
  if (pathname.startsWith("/dashboard/agent/usage")) return "/dashboard/agent/usage";
  if (pathname.startsWith("/dashboard/agent/chat")) return "/dashboard/agent/chat";
  if (pathname.startsWith("/dashboard/agent")) return "/dashboard/agent";
  if (pathname.startsWith("/dashboard/firewall")) return "/dashboard/firewall";
  if (pathname.startsWith("/dashboard/domains")) return "/dashboard/domains";
  if (pathname.startsWith("/dashboard/usages")) return "/dashboard/usages";
  if (pathname.startsWith("/dashboard/backend-usage")) return "/dashboard/backend-usage";
  if (pathname.startsWith("/dashboard/frontend-usage")) return "/dashboard/frontend-usage";
  if (pathname.startsWith("/dashboard/workflows")) return "/dashboard/workflows";
  return "/dashboard/projects";
}

export const Header = ({
  projects,
  isSidebarCollapsed = false,
  onExpandSidebar,
}: {
  projects: any[];
  isSidebarCollapsed?: boolean;
  onExpandSidebar?: () => void;
}) => {
  const pathname = usePathname() || "";
  const router = useRouter();
  const params = useParams() as any;
  const searchParams = useSearchParams();

  const [deploymentMeta, setDeploymentMeta] = useState<{
    deploymentId: string;
    projectId: string | null;
    type: string | null;
  } | null>(null);
  const deploymentCacheRef = useRef<Map<string, { projectId: string | null; type: string | null }>>(
    new Map()
  );

  const isSingleDeploymentRoute =
    pathname.startsWith("/dashboard/deployments/") &&
    Boolean(params?.id) &&
    !["frontend", "backend", "fullstack"].includes(String(params?.id));

  // Resolve project context when viewing a deployment detail page (/dashboard/deployments/[id])
  useEffect(() => {
    if (!isSingleDeploymentRoute || !params?.id) {
      setDeploymentMeta(null);
      return;
    }
    const depId = String(params.id);
    const cached = deploymentCacheRef.current.get(depId);
    if (cached) {
      setDeploymentMeta({ deploymentId: depId, ...cached });
      return;
    }

    let cancelled = false;
    const apiBase = process.env.NEXT_PUBLIC_API_URL || "";
    fetch(`${apiBase}/api/deployments/${depId}`, { credentials: "include" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        const resolvedProjectId =
          typeof data.projectId === "string" ? data.projectId : data.projectId?._id || null;
        const resolvedType = data.type || null;
        deploymentCacheRef.current.set(depId, { projectId: resolvedProjectId, type: resolvedType });
        setDeploymentMeta({ deploymentId: depId, projectId: resolvedProjectId, type: resolvedType });
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [isSingleDeploymentRoute, params?.id]);

  const directParamId = params?.projectId || params?.id || searchParams?.get("projectId");
  const effectiveProjectId =
    isSingleDeploymentRoute && deploymentMeta?.deploymentId === String(params?.id)
      ? deploymentMeta?.projectId
      : directParamId;

  const currentProject = useMemo(
    () => (effectiveProjectId ? projects.find((p: any) => p._id === effectiveProjectId) || null : null),
    [effectiveProjectId, projects]
  );

  const [isProjectDropdownOpen, setIsProjectDropdownOpen] = useState(false);
  const [projectSearchQuery, setProjectSearchQuery] = useState("");
  const dropdownWrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isProjectDropdownOpen) {
        setIsProjectDropdownOpen(false);
      }
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownWrapperRef.current && !dropdownWrapperRef.current.contains(e.target as Node)) {
        setIsProjectDropdownOpen(false);
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    if (isProjectDropdownOpen) document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isProjectDropdownOpen]);

  const activeDeploymentType =
    isSingleDeploymentRoute && deploymentMeta?.deploymentId === String(params?.id)
      ? deploymentMeta?.type
      : null;

  const activeTabParam = searchParams?.get("tab");
  const headerMeta = useMemo(
    () => resolveHeaderMeta(pathname, params || {}, activeDeploymentType, activeTabParam),
    [pathname, params, activeDeploymentType, activeTabParam]
  );

  const filteredProjects = useMemo(() => {
    const q = projectSearchQuery.trim().toLowerCase();
    return q
      ? projects.filter((p: any) => (p.repoName || "").toLowerCase().includes(q))
      : projects;
  }, [projects, projectSearchQuery]);

  return (
    <div
      className={`w-full border-b border-zinc-800 bg-black shrink-0 sticky top-0 z-40 h-14 ${
        isSidebarCollapsed ? "px-3 sm:px-5" : "px-4 sm:px-7"
      }`}
    >
      <div className="w-full flex items-center justify-between gap-4 relative h-full">
        {/* Left: Collapsed Sidebar Expand Trigger + Project Selector */}
        <div className="shrink-0 min-w-0 flex items-center h-full gap-2.5">
          {isSidebarCollapsed && onExpandSidebar && (
            <button
              type="button"
              onClick={onExpandSidebar}
              title="Open sidebar"
              aria-label="Open sidebar"
              className="hidden md:flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-800 bg-[#0d0d10] hover:bg-[#1a1a20] hover:border-zinc-700 text-zinc-300 hover:text-white transition-colors"
            >
              <PanelLeft className="h-4 w-4" />
            </button>
          )}
          <div className="relative h-full flex items-center min-w-0" ref={dropdownWrapperRef}>
            <div className="flex items-center gap-1 group min-w-0">
              <button
                onClick={() => setIsProjectDropdownOpen(!isProjectDropdownOpen)}
                className={`flex items-center gap-2 h-9 px-2 ${isSidebarCollapsed ? "ml-0" : "-ml-2"} rounded-lg text-[15px] font-semibold transition-colors min-w-0 ${
                  isProjectDropdownOpen
                    ? "bg-zinc-900/70 text-white"
                    : "text-zinc-100 hover:bg-zinc-900/50 hover:text-white"
                }`}
              >
                {currentProject ? (
                  <>
                    <div className="h-5 w-5 shrink-0 flex items-center justify-center overflow-hidden rounded-full">
                      <ProjectAvatar project={currentProject} />
                    </div>
                    <span className="truncate max-w-[120px] sm:max-w-[190px] lg:max-w-[260px]">
                      {currentProject.repoName}
                    </span>
                  </>
                ) : (
                  <span className="truncate">All Projects</span>
                )}
                <ChevronsUpDown className="h-4 w-4 text-zinc-400 shrink-0" />
              </button>

              {currentProject && (
                <button
                  onClick={() => router.push(buildClearProjectPath(pathname, activeDeploymentType))}
                  className="opacity-0 group-hover:opacity-100 h-7 w-7 shrink-0 flex items-center justify-center text-zinc-500 hover:text-white rounded-md transition-all cursor-pointer"
                  title="Switch to All Projects"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {isProjectDropdownOpen && (
              <div className="absolute top-[calc(100%+6px)] left-0 w-[320px] bg-[#141417] border border-zinc-700 rounded-xl shadow-2xl z-50 overflow-hidden">
                <div className="p-2.5 border-b border-zinc-800 bg-[#1a1a20] relative flex items-center">
                  <Search className="h-4 w-4 text-zinc-400 absolute left-5" />
                  <input
                    type="text"
                    placeholder="Find Project..."
                    value={projectSearchQuery}
                    onChange={(e) => setProjectSearchQuery(e.target.value)}
                    className="w-full bg-[#121216] border border-zinc-700/80 rounded-lg text-sm text-white focus:outline-none focus:border-zinc-500 pl-9 pr-12 py-1.5 placeholder-zinc-500"
                  />
                  <button
                    onClick={() => setIsProjectDropdownOpen(false)}
                    className="absolute right-4 px-1.5 py-0.5 rounded bg-[#232329] hover:bg-[#2d2d35] border border-zinc-700 text-[11px] font-medium text-zinc-300 cursor-pointer"
                  >
                    Esc
                  </button>
                </div>

                <div className="max-h-[300px] overflow-y-auto p-1.5 space-y-0.5">
                  {currentProject && (
                    <button
                      onClick={() => {
                        router.push(buildClearProjectPath(pathname, activeDeploymentType));
                        setIsProjectDropdownOpen(false);
                      }}
                      className="w-full text-left px-3 py-2 flex items-center justify-between rounded-lg text-zinc-300 hover:bg-[#232329] hover:text-white transition-colors mb-1 border-b border-zinc-800/80 pb-2.5"
                    >
                      <div className="flex items-center gap-2.5">
                        <FolderKanban className="h-4 w-4 text-zinc-400" />
                        <span className="text-sm font-semibold">All Projects</span>
                      </div>
                    </button>
                  )}

                  {filteredProjects.map((p: any) => {
                    const isSelected = currentProject?._id === p._id;
                    return (
                      <button
                        key={p._id}
                        onClick={() => {
                          router.push(
                            buildProjectSwitchPath(pathname, p._id, p.status, activeDeploymentType)
                          );
                          setIsProjectDropdownOpen(false);
                        }}
                        className={`w-full text-left px-3 py-2 flex items-center justify-between gap-3 rounded-lg transition-colors ${
                          isSelected
                            ? "bg-[#232329] text-white"
                            : "text-zinc-200 hover:bg-[#1d1d24] hover:text-white"
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="h-5 w-5 shrink-0 flex items-center justify-center overflow-hidden rounded-full border border-zinc-700 bg-black">
                            <ProjectAvatar project={p} />
                          </div>
                          <span className="text-sm font-medium truncate">{p.repoName}</span>
                        </div>
                        {isSelected && <Check className="h-4 w-4 text-emerald-400 shrink-0" />}
                      </button>
                    );
                  })}

                  {filteredProjects.length === 0 && (
                    <div className="px-3 py-5 text-center text-sm text-zinc-500">
                      No projects found
                    </div>
                  )}
                </div>

                <div className="p-2 border-t border-zinc-800 bg-[#1a1a20]">
                  <button
                    onClick={() => {
                      router.push("/dashboard/new-deployment");
                      setIsProjectDropdownOpen(false);
                    }}
                    className="w-full text-left px-3 py-2 text-sm font-semibold text-zinc-200 hover:bg-[#232329] hover:text-white rounded-lg flex items-center gap-2 transition-colors"
                  >
                    <Plus className="h-4 w-4" /> Create Project
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Dynamic Breadcrumb Chain (including inline Project ID) */}
        <div className="flex-1 min-w-0 flex items-center justify-end sm:justify-center">
          {pathname === "/dashboard/support" || pathname.startsWith("/dashboard/support/") ? (
            <div className="flex items-center gap-2 text-[15px] sm:text-base font-semibold text-white min-w-0">
              <span className="text-zinc-400 font-medium hidden sm:inline">Support</span>
              <span className="text-zinc-600 hidden sm:inline">/</span>
              <span className="text-white truncate">Cases</span>
              {params?.caseId && (
                <>
                  <span className="text-zinc-600">/</span>
                  <span className="text-zinc-200 font-mono text-sm truncate">#{params.caseId}</span>
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(params.caseId as string);
                      const el = document.getElementById("header-copy-icon");
                      if (el) {
                        el.innerHTML =
                          '<span class="text-[11px] uppercase text-emerald-400 font-sans font-semibold px-1">Copied</span>';
                        setTimeout(() => {
                          el.innerHTML =
                            '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-copy"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>';
                        }, 2000);
                      }
                    }}
                    className="hover:text-white transition-colors ml-1 p-1 rounded-md shrink-0"
                    title="Copy Case ID"
                    id="header-copy-icon"
                  >
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="lucide lucide-copy"
                    >
                      <rect width="14" height="14" x="8" y="8" rx="2" ry="2" />
                      <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
                    </svg>
                  </button>
                </>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2 text-[14px] sm:text-[15px] font-semibold text-white min-w-0 max-w-full">
              {headerMeta.section && (
                <>
                  <span className="text-zinc-400 font-medium hidden md:inline truncate max-w-[160px] shrink-0">
                    {headerMeta.section}
                  </span>
                  <span className="text-zinc-600 font-normal hidden md:inline shrink-0">/</span>
                </>
              )}
              <span
                className="text-white tracking-tight truncate min-w-0 max-w-[180px] sm:max-w-[280px] lg:max-w-none"
                title={headerMeta.title}
              >
                {headerMeta.title}
              </span>
              {currentProject && (
                <>
                  <span className="text-zinc-600 font-normal hidden sm:inline shrink-0">/</span>
                  <span
                    className="hidden sm:inline text-zinc-400 font-medium select-all truncate max-w-[100px] md:max-w-[160px] lg:max-w-none"
                    title={currentProject._id}
                  >
                    {currentProject._id}
                  </span>
                </>
              )}
            </div>
          )}
        </div>

        {/* Right: Quick Create + Agent Entry */}
        <div className="shrink-0 flex items-center gap-2">
          <button
            type="button"
            onClick={() => router.push("/dashboard/new-deployment")}
            className="hidden md:flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-zinc-800 bg-[#0d0d10] hover:bg-[#18181f] hover:border-zinc-700 text-[13px] font-medium text-zinc-200 hover:text-white transition-colors"
          >
            <Plus className="h-3.5 w-3.5 text-zinc-400" />
            <span>Create New</span>
          </button>
          <button
            type="button"
            onClick={() =>
              router.push(
                currentProject ? `/dashboard/agent/${currentProject._id}` : "/dashboard/agent"
              )
            }
            className={`flex items-center gap-1.5 h-8 px-2.5 rounded-lg border text-[13px] font-medium transition-colors ${
              pathname.startsWith("/dashboard/agent")
                ? "border-zinc-600 bg-[#1a1a22] text-white"
                : "border-zinc-800 bg-[#0d0d10] hover:bg-[#18181f] hover:border-zinc-700 text-zinc-200 hover:text-white"
            }`}
          >
            <Sparkles className="h-3.5 w-3.5 text-zinc-300" />
            <span>Agent</span>
          </button>
        </div>
      </div>
    </div>
  );
};
