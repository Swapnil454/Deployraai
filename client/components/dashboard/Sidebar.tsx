"use client";

import React, { Suspense, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronsUpDown, LogOut } from "lucide-react";

const SIDEBAR_ITEMS = [
  { name: "Projects", path: "/dashboard/projects" },
  { name: "Deployments", path: "" }, // Folder
  { name: "Logs", path: "/dashboard/logs" }, // Deployment Logs remain here
  { name: "Monitoring", path: "/dashboard/monitoring" },
  { name: "Log Rules", path: "/dashboard/log-rules" },
  { name: "Infrastructure", path: "/dashboard/infrastructure" },
  { name: "Observability", path: "" }, // Folder
  { name: "Analytics", path: "/dashboard/analytics" },
  { name: "Domains", path: "/dashboard/domains" },
  { name: "Usages", path: "/dashboard/usages" },
  { name: "Backend Usage", path: "/dashboard/backend-usage" },
  { name: "Frontend Usage", path: "/dashboard/frontend-usage" },
  { name: "Workflows", path: "/dashboard/workflows" },
  { name: "Uptime Cron Job", path: "/dashboard/uptime-cron" },
  { name: "Support", path: "/dashboard/support" },
  { name: "Notifications", path: "/dashboard/notifications" },
  { name: "Settings", path: "/dashboard/settings" }
];

const DEPLOYMENT_SUBPAGES = [
  { name: "Frontend", path: "/dashboard/deployments/frontend" },
  { name: "Backend", path: "/dashboard/deployments/backend" },
  { name: "Fullstack", path: "/dashboard/deployments/fullstack" }
];

const OBSERVABILITY_SUBPAGES = [
  { name: "Topology", path: "/dashboard/observability/topology" },
  { name: "Dashboards", path: "/dashboard/observability/dashboards" },
  { name: "Analysis", path: "/dashboard/observability/analysis" },
  { name: "Profiling", path: "/dashboard/observability/profiling" },
  { name: "RUM & Vitals", path: "/dashboard/observability/rum" },
  { name: "Sessions", path: "/dashboard/observability/sessions" },
  { name: "Logs", path: "/dashboard/observability/logs" },
  { name: "Issues", path: "/dashboard/issues" },
  { name: "Alerts", path: "/dashboard/alerts" },
  { name: "Incidents", path: "/dashboard/incidents" },
  { name: "Status Pages", path: "/dashboard/status-pages" },
  { name: "SLOs", path: "/dashboard/slos" }
];

const UPTIME_CRON_SUBPAGES = [
  { name: "Monitoring", path: "/dashboard/uptime-cron" },
  { name: "Groups", path: "/dashboard/uptime-cron/groups" },
  { name: "Incidents", path: "/dashboard/uptime-cron/incidents" },
  { name: "Status pages", path: "/dashboard/uptime-cron/status-pages" },
  { name: "Maintenance", path: "/dashboard/uptime-cron/maintenance" },
  { name: "Team members", path: "/dashboard/uptime-cron/team-members" },
  { name: "Integrations & API", path: "/dashboard/uptime-cron/integrations" }
];

type SidebarUser = {
  avatar?: string;
  name?: string;
  email?: string;
  githubUsername?: string;
};

interface JoinedWorkspace {
  id: string;
  owner_user_id: string;
  team_name: string;
  role: string;
}

const API_BASE = `${process.env.NEXT_PUBLIC_API_URL || ""}/api`;

const SidebarInner = ({ user }: { user: SidebarUser | null | undefined }) => {
  const pathname = usePathname() || "";
  const router = useRouter();
  const searchParams = useSearchParams();
  const activeWorkspace = searchParams?.get("workspace") || "";

  const [joinedWorkspaces, setJoinedWorkspaces] = useState<JoinedWorkspace[]>([]);
  const [pendingInvitesCount, setPendingInvitesCount] = useState(0);
  const [expandedTeams, setExpandedTeams] = useState<Record<string, boolean>>({});
  const [workspaceRefreshTick, setWorkspaceRefreshTick] = useState(0);

  useEffect(() => {
    const handleRefresh = () => setWorkspaceRefreshTick((t) => t + 1);
    const handleVisibility = () => {
      if (document.visibilityState === "visible") setWorkspaceRefreshTick((t) => t + 1);
    };
    window.addEventListener("uptime-workspaces-updated", handleRefresh);
    document.addEventListener("visibilitychange", handleVisibility);
    const intervalId = setInterval(() => {
      if (document.visibilityState === "visible") setWorkspaceRefreshTick((t) => t + 1);
    }, 60_000);
    return () => {
      window.removeEventListener("uptime-workspaces-updated", handleRefresh);
      document.removeEventListener("visibilitychange", handleVisibility);
      clearInterval(intervalId);
    };
  }, []);

  useEffect(() => {
    let active = true;
    fetch(`${API_BASE}/uptime-cron/workspaces`, { credentials: "include" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setJoinedWorkspaces(Array.isArray(data.workspaces) ? data.workspaces : []);
        const inviteCount = Array.isArray(data.pending_invites) ? data.pending_invites.length : 0;
        const approvalCount = Array.isArray(data.pending_status_page_approvals)
          ? data.pending_status_page_approvals.length
          : 0;
        setPendingInvitesCount(inviteCount + approvalCount);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [workspaceRefreshTick]);

  // Keep accordion open if we are inside a deployment subpage
  const isDeploymentsActive = pathname.startsWith("/dashboard/deployments");
  const [isDeploymentsExpanded, setIsDeploymentsExpanded] = useState(isDeploymentsActive);

  // Keep accordion open if we are inside an observability subpage
  const isObservabilityActive =
    pathname.startsWith("/dashboard/observability/topology") ||
    pathname.startsWith("/dashboard/observability/dashboards") ||
    pathname.startsWith("/dashboard/observability/analysis") ||
    pathname.startsWith("/dashboard/observability/profiling") ||
    pathname.startsWith("/dashboard/observability/rum") ||
    pathname.startsWith("/dashboard/observability/sessions") ||
    pathname.startsWith("/dashboard/observability/logs") ||
    pathname.startsWith("/dashboard/issues") ||
    pathname.startsWith("/dashboard/alerts") ||
    pathname.startsWith("/dashboard/incidents") ||
    pathname.startsWith("/dashboard/status-pages") ||
    pathname.startsWith("/dashboard/slos");
  const [isObservabilityExpanded, setIsObservabilityExpanded] = useState(isObservabilityActive);
  const isUptimeCronActive = pathname.startsWith("/dashboard/uptime-cron") && !activeWorkspace;
  const [isUptimeCronExpanded, setIsUptimeCronExpanded] = useState(isUptimeCronActive);

  const handleLogout = async () => {
    try {
      await fetch(`${process.env.NEXT_PUBLIC_API_URL || ""}/api/auth/logout`, {
        method: "POST",
        credentials: "include"
      });
      router.push("/");
    } catch (error) {
      console.error("Logout failed", error);
    }
  };

  return (
    <aside className="w-64 border-r border-zinc-800 bg-black flex flex-col pt-6 pb-6 hidden md:flex shrink-0 h-screen sticky top-0 z-30">
      <div className="px-4 mb-8">
        <div className="flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-zinc-900 cursor-pointer transition-colors">
          {user?.avatar ? (
            <Image src={user.avatar} alt="Avatar" width={24} height={24} className="rounded-full" />
          ) : (
            <div className="h-6 w-6 rounded-full bg-indigo-500 flex items-center justify-center text-[10px] font-bold">
              {user?.name?.charAt(0).toUpperCase() || "U"}
            </div>
          )}
          <span className="text-sm font-medium">{user?.githubUsername || user?.name}&apos;s projects</span>
        </div>
      </div>

      <nav className="flex-1 px-4 space-y-0.5 overflow-y-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
        {SIDEBAR_ITEMS.map((item) => {
          if (item.name === "Deployments") {
            return (
              <div key={item.name}>
                <button
                  onClick={() => setIsDeploymentsExpanded(!isDeploymentsExpanded)}
                  className={`w-full flex items-center justify-between px-3 py-1.5 text-sm rounded-md transition-colors ${
                    isDeploymentsActive
                      ? "bg-zinc-800/50 text-white font-medium"
                      : "text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900/50"
                  }`}
                >
                  <span>{item.name}</span>
                  <ChevronsUpDown className={`h-3 w-3 text-zinc-500 transition-transform ${isDeploymentsExpanded ? "rotate-180" : ""}`} />
                </button>

                {isDeploymentsExpanded && (
                  <div className="flex flex-col ml-3 pl-3 border-l border-zinc-800/60 mt-1 mb-2 space-y-0.5">
                    {DEPLOYMENT_SUBPAGES.map(sub => {
                      const isActive = pathname === sub.path;
                      return (
                        <Link
                          key={sub.name}
                          href={sub.path}
                          className={`w-full flex items-center px-3 py-1.5 text-sm rounded-md transition-colors ${
                            isActive
                              ? "bg-zinc-800/80 text-white font-medium"
                              : "text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900/50"
                          }`}
                        >
                          {sub.name}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          }

          if (item.name === "Observability") {
            return (
              <div key={item.name}>
                <button
                  onClick={() => setIsObservabilityExpanded(!isObservabilityExpanded)}
                  className={`w-full flex items-center justify-between px-3 py-1.5 text-sm rounded-md transition-colors ${
                    isObservabilityActive
                      ? "bg-zinc-800/50 text-white font-medium"
                      : "text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900/50"
                  }`}
                >
                  <span>{item.name}</span>
                  <ChevronsUpDown className={`h-3 w-3 text-zinc-500 transition-transform ${isObservabilityExpanded ? "rotate-180" : ""}`} />
                </button>

                {isObservabilityExpanded && (
                  <div className="flex flex-col ml-3 pl-3 border-l border-zinc-800/60 mt-1 mb-2 space-y-0.5">
                    {OBSERVABILITY_SUBPAGES.map(sub => {
                      const isActive = pathname.startsWith(sub.path);
                      return (
                        <Link
                          key={sub.name}
                          href={sub.path}
                          className={`w-full flex items-center px-3 py-1.5 text-sm rounded-md transition-colors ${
                            isActive
                              ? "bg-zinc-800/80 text-white font-medium"
                              : "text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900/50"
                          }`}
                        >
                          {sub.name}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          }

          if (item.name === "Uptime Cron Job") {
            return (
              <div key={item.name} className="space-y-0.5">
                <div>
                  <button
                    onClick={() => setIsUptimeCronExpanded(!isUptimeCronExpanded)}
                    className={`w-full flex items-center justify-between px-3 py-1.5 text-sm rounded-md transition-colors ${isUptimeCronActive ? "bg-zinc-800/50 text-white font-medium" : "text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900/50"}`}
                  >
                    <span>{item.name}</span>
                    <ChevronsUpDown className={`h-3 w-3 text-zinc-500 transition-transform ${isUptimeCronExpanded ? "rotate-180" : ""}`} />
                  </button>
                  {isUptimeCronExpanded && <div className="flex flex-col ml-3 pl-3 border-l border-zinc-800/60 mt-1 mb-2 space-y-0.5">
                    {UPTIME_CRON_SUBPAGES.map((sub) => (
                      <Link
                        key={sub.name}
                        href={sub.path}
                        className={`w-full flex items-center px-3 py-1.5 text-sm rounded-md transition-colors ${pathname === sub.path && !activeWorkspace ? "bg-zinc-800/80 text-white font-medium" : "text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900/50"}`}
                      >
                        {sub.name}
                      </Link>
                    ))}
                  </div>}
                </div>

                {joinedWorkspaces.map((ws) => {
                  const isTeamActive = pathname.startsWith("/dashboard/uptime-cron") && activeWorkspace === ws.owner_user_id;
                  const isExpanded = expandedTeams[ws.owner_user_id] ?? isTeamActive;
                  const label = `Uptime Cron Job (${ws.team_name})`;
                  return (
                    <div key={ws.id}>
                      <button
                        type="button"
                        title={`${label} · Role: ${ws.role}`}
                        onClick={() =>
                          setExpandedTeams((prev) => ({ ...prev, [ws.owner_user_id]: !isExpanded }))
                        }
                        className={`w-full flex items-center justify-between gap-2 px-3 py-1.5 text-sm rounded-md transition-colors ${isTeamActive ? "bg-zinc-800/50 text-white font-medium" : "text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900/50"}`}
                      >
                        <span className="truncate text-left">{label}</span>
                        <ChevronsUpDown className={`h-3 w-3 shrink-0 text-zinc-500 transition-transform ${isExpanded ? "rotate-180" : ""}`} />
                      </button>
                      {isExpanded && (
                        <div className="flex flex-col ml-3 pl-3 border-l border-zinc-800/60 mt-1 mb-2 space-y-0.5">
                          {UPTIME_CRON_SUBPAGES.map((sub) => {
                            const subHref = `${sub.path}?workspace=${encodeURIComponent(ws.owner_user_id)}`;
                            const subActive = pathname === sub.path && activeWorkspace === ws.owner_user_id;
                            return (
                              <Link
                                key={sub.name}
                                href={subHref}
                                className={`w-full flex items-center px-3 py-1.5 text-sm rounded-md transition-colors ${
                                  subActive
                                    ? "bg-zinc-800/80 text-white font-medium"
                                    : "text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900/50"
                                }`}
                              >
                                {sub.name}
                              </Link>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          }

          if (item.name === "Notifications") {
            const isActive = pathname.startsWith(item.path);
            return (
              <Link
                key={item.name}
                href={item.path}
                className={`w-full flex items-center justify-between px-3 py-1.5 text-sm rounded-md transition-colors ${
                  isActive
                    ? "bg-zinc-800/50 text-white font-medium"
                    : "text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900/50"
                }`}
              >
                <span>{item.name}</span>
                {pendingInvitesCount > 0 && (
                  <span className="inline-flex min-w-[18px] items-center justify-center rounded-full bg-emerald-500 px-1.5 py-0.5 text-[10px] font-bold leading-none text-black">
                    {pendingInvitesCount}
                  </span>
                )}
              </Link>
            );
          }

          const isActive = item.name === "Monitoring"
            ? pathname === item.path || pathname.endsWith("/monitoring")
            : pathname.startsWith(item.path);
          return (
            <Link
              key={item.name}
              href={item.path}
              className={`w-full flex items-center px-3 py-1.5 text-sm rounded-md transition-colors ${
                isActive
                  ? "bg-zinc-800/50 text-white font-medium"
                  : "text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900/50"
              }`}
            >
              {item.name}
            </Link>
          );
        })}
      </nav>

      {/* User Profile at Bottom */}
      <div className="px-4 mt-auto border-t border-zinc-800 pt-4">
        <div className="flex items-center justify-between px-2 py-2 rounded-md hover:bg-zinc-900 cursor-pointer transition-colors">
          <div className="flex items-center gap-2 truncate">
            {user?.avatar ? (
              <Image src={user.avatar} alt="Avatar" width={32} height={32} className="rounded-full shrink-0" />
            ) : (
              <div className="h-8 w-8 rounded-full bg-indigo-500 shrink-0 flex items-center justify-center text-sm font-bold">
                {user?.name?.charAt(0).toUpperCase() || "U"}
              </div>
            )}
            <div className="flex flex-col min-w-0">
              <span className="text-sm font-medium text-white truncate">{user?.name}</span>
              <span className="text-xs text-zinc-500 truncate">{user?.email}</span>
            </div>
          </div>
          <button onClick={handleLogout} className="p-1.5 text-zinc-500 hover:text-white shrink-0">
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </aside>
  );
};

export const Sidebar = ({ user }: { user: SidebarUser | null | undefined }) => (
  <Suspense
    fallback={
      <aside className="w-64 border-r border-zinc-800 bg-black hidden md:flex shrink-0 h-screen sticky top-0 z-30" />
    }
  >
    <SidebarInner user={user} />
  </Suspense>
);
