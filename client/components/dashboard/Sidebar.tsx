"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bell,
  BookOpen,
  Bot,
  Box,
  Bug,
  Camera,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  Clock,
  Cpu,
  CreditCard,
  Eye,
  FileCheck2,
  FileCode2,
  FolderKanban,
  Gauge,
  GitBranch,
  GitPullRequest,
  Globe,
  Home,
  Layers,
  Layout,
  LayoutGrid,
  LifeBuoy,
  LineChart,
  ListFilter,
  LogOut,
  Menu,
  MessageSquare,
  MoreHorizontal,
  Network,
  Plug,
  Plus,
  Radar,
  Rocket,
  ScrollText,
  Search,
  Server,
  Settings,
  Shield,
  Sparkles,
  Trash2,
  Users,
  Variable,
  Workflow,
  Wrench,
  X,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { ProjectAvatar } from "@/components/dashboard/ProjectAvatar";

const SIDEBAR_ITEMS: { name: string; path: string; icon: LucideIcon }[] = [
  { name: "Projects", path: "/dashboard/projects", icon: FolderKanban },
  { name: "Deployments", path: "", icon: Rocket },
  { name: "Logs", path: "/dashboard/logs", icon: ScrollText },
  { name: "Monitoring", path: "/dashboard/monitoring", icon: Activity },
  { name: "Log Rules", path: "/dashboard/log-rules", icon: FileCode2 },
  { name: "Infrastructure", path: "/dashboard/infrastructure", icon: Server },
  { name: "Observability", path: "", icon: Eye },
  { name: "Analytics", path: "/dashboard/analytics", icon: BarChart3 },
  { name: "Speed Insights", path: "/dashboard/speed-insights", icon: Zap },
  { name: "Firewall", path: "/dashboard/firewall", icon: Shield },
  { name: "Agent", path: "/dashboard/agent", icon: Sparkles },
  { name: "Scans", path: "/dashboard/security/scans", icon: Radar },
  { name: "Vulnerabilities", path: "/dashboard/security/vulnerabilities", icon: Bug },
  { name: "Sandboxes", path: "/dashboard/sandboxes", icon: Box },
  { name: "Environment Variables", path: "/dashboard/environments", icon: Variable },
  { name: "Domains", path: "/dashboard/domains", icon: Globe },
  { name: "Usages", path: "/dashboard/usages", icon: Gauge },
  { name: "Backend Usage", path: "/dashboard/backend-usage", icon: Cpu },
  { name: "Frontend Usage", path: "/dashboard/frontend-usage", icon: Layout },
  { name: "Workflows", path: "/dashboard/workflows", icon: Workflow },
  { name: "Uptime Cron Job", path: "/dashboard/uptime-cron", icon: Clock },
  { name: "Support", path: "/dashboard/support", icon: LifeBuoy },
  { name: "Notifications", path: "/dashboard/notifications", icon: Bell },
  { name: "Documentation", path: "/docs", icon: BookOpen },
  { name: "Settings", path: "/dashboard/settings", icon: Settings },
];

const DEPLOYMENT_SUBPAGES: { name: string; path: string; icon: LucideIcon }[] = [
  { name: "Frontend", path: "/dashboard/deployments/frontend", icon: Layout },
  { name: "Backend", path: "/dashboard/deployments/backend", icon: Server },
  { name: "Fullstack", path: "/dashboard/deployments/fullstack", icon: Layers },
];

const OBSERVABILITY_SUBPAGES: { name: string; path: string; icon: LucideIcon; group: "telemetry" | "reliability" }[] = [
  { name: "Topology", path: "/dashboard/observability/topology", icon: Network, group: "telemetry" },
  { name: "Dashboards", path: "/dashboard/observability/dashboards", icon: LayoutGrid, group: "telemetry" },
  { name: "Analysis", path: "/dashboard/observability/analysis", icon: LineChart, group: "telemetry" },
  { name: "Profiling", path: "/dashboard/observability/profiling", icon: Cpu, group: "telemetry" },
  { name: "RUM & Vitals", path: "/dashboard/observability/rum", icon: Zap, group: "telemetry" },
  { name: "Sessions", path: "/dashboard/observability/sessions", icon: Eye, group: "telemetry" },
  { name: "Logs", path: "/dashboard/observability/logs", icon: ScrollText, group: "telemetry" },
  { name: "Issues", path: "/dashboard/issues", icon: Bug, group: "reliability" },
  { name: "Alerts", path: "/dashboard/alerts", icon: Bell, group: "reliability" },
  { name: "Incidents", path: "/dashboard/incidents", icon: AlertTriangle, group: "reliability" },
  { name: "Status Pages", path: "/dashboard/status-pages", icon: Globe, group: "reliability" },
  { name: "SLOs", path: "/dashboard/slos", icon: Gauge, group: "reliability" },
];

const UPTIME_CRON_SUBPAGES: { name: string; path: string; icon: LucideIcon }[] = [
  { name: "Monitoring", path: "/dashboard/uptime-cron", icon: Activity },
  { name: "Groups", path: "/dashboard/uptime-cron/groups", icon: FolderKanban },
  { name: "Incidents", path: "/dashboard/uptime-cron/incidents", icon: AlertTriangle },
  { name: "Status pages", path: "/dashboard/uptime-cron/status-pages", icon: Globe },
  { name: "Maintenance", path: "/dashboard/uptime-cron/maintenance", icon: Wrench },
  { name: "Team members", path: "/dashboard/uptime-cron/team-members", icon: Users },
  { name: "Integrations & API", path: "/dashboard/uptime-cron/integrations", icon: Plug },
];

type SidebarUser = {
  avatar?: string;
  name?: string;
  email?: string;
  githubUsername?: string;
  plan?: string;
};

interface JoinedWorkspace {
  id: string;
  owner_user_id: string;
  team_name: string;
  role: string;
}

const API_BASE = `${process.env.NEXT_PUBLIC_API_URL || ""}/api`;

const SIDEBAR_STORAGE_KEY = "deployra_sidebar_width_v2";
const DEFAULT_SIDEBAR_WIDTH = 300;
const LAPTOP_DEFAULT_SIDEBAR_WIDTH = 244;
const MIN_SIDEBAR_WIDTH = 210;
const MAX_SIDEBAR_WIDTH = 460;
const COLLAPSE_DRAG_THRESHOLD = 140;

const getResponsiveDefaultSidebarWidth = () => {
  if (typeof window !== "undefined" && window.innerWidth < 1380) {
    return LAPTOP_DEFAULT_SIDEBAR_WIDTH;
  }
  return DEFAULT_SIDEBAR_WIDTH;
};

const clampSidebarWidth = (width: number) => {
  const viewportCap =
    typeof window !== "undefined"
      ? Math.max(MIN_SIDEBAR_WIDTH, Math.min(MAX_SIDEBAR_WIDTH, Math.floor(window.innerWidth * 0.42)))
      : MAX_SIDEBAR_WIDTH;
  return Math.min(viewportCap, Math.max(MIN_SIDEBAR_WIDTH, Math.round(width)));
};

const SidebarInner = ({
  user,
  projects = [],
  collapsed,
  onCollapsedChange,
}: {
  user: SidebarUser | null | undefined;
  projects?: any[];
  collapsed?: boolean;
  onCollapsedChange?: (nextCollapsed: boolean) => void;
}) => {
  const pathname = usePathname() || "";
  const router = useRouter();
  const searchParams = useSearchParams();
  const activeWorkspace = searchParams?.get("workspace") || "";
  const activeFwTab = searchParams?.get("tab") || "overview";
  const detectedProjectId =
    pathname.match(/\/([0-9a-fA-F]{24})(?:\/|$)/)?.[1] ||
    searchParams?.get("projectId") ||
    "";
  const isDeploymentsActive = pathname.startsWith("/dashboard/deployments");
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
  const isUptimeCronActive = pathname.startsWith("/dashboard/uptime-cron") && !activeWorkspace;

  type SubmenuKey =
    | null
    | "agent"
    | "sandbox"
    | "firewall"
    | "deployments"
    | "observability"
    | "uptime-personal"
    | `uptime-team:${string}`;

  const resolveSubmenuFromRoute = (): SubmenuKey => {
    if (pathname.startsWith("/dashboard/firewall/")) return "firewall";
    if (pathname.startsWith("/dashboard/agent")) return "agent";
    if (pathname.startsWith("/dashboard/sandboxes")) return "sandbox";
    if (pathname.startsWith("/dashboard/deployments")) return "deployments";
    if (isObservabilityActive) return "observability";
    if (pathname.startsWith("/dashboard/uptime-cron")) {
      return activeWorkspace ? `uptime-team:${activeWorkspace}` : "uptime-personal";
    }
    return null;
  };

  const [activeSubmenu, setActiveSubmenu] = useState<SubmenuKey>(resolveSubmenuFromRoute);
  const [agentThreads, setAgentThreads] = useState<any[]>([]);

  useEffect(() => {
    const next = resolveSubmenuFromRoute();
    if (next) {
      setActiveSubmenu(next);
    } else if (!pathname.startsWith("/dashboard/firewall/")) {
      setActiveSubmenu((prev) => (prev === "firewall" ? null : prev));
    }
  }, [pathname, activeWorkspace]);

  useEffect(() => {
    if (activeSubmenu !== "agent") return;
    let active = true;
    const loadThreads = () => {
      fetch(`${API_BASE}/agent/chat/threads`, { credentials: "include" })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (active && Array.isArray(data?.threads)) {
            setAgentThreads(data.threads);
          }
        })
        .catch(() => {});
    };
    loadThreads();
    window.addEventListener("agent-threads-updated", loadThreads);
    return () => {
      active = false;
      window.removeEventListener("agent-threads-updated", loadThreads);
    };
  }, [activeSubmenu]);

  const [joinedWorkspaces, setJoinedWorkspaces] = useState<JoinedWorkspace[]>([]);
  const [pendingInvitesCount, setPendingInvitesCount] = useState(0);
  const [workspaceRefreshTick, setWorkspaceRefreshTick] = useState(0);
  const [sidebarSearch, setSidebarSearch] = useState("");
  const [isFindOpen, setIsFindOpen] = useState(false);
  const [selectedFindIndex, setSelectedFindIndex] = useState(0);
  const [internalCollapsed, setInternalCollapsed] = useState(false);
  const isCollapsed = collapsed !== undefined ? collapsed : internalCollapsed;
  const setIsCollapsed = (next: boolean | ((prev: boolean) => boolean)) => {
    const resolved = typeof next === "function" ? next(isCollapsed) : next;
    if (collapsed === undefined) {
      setInternalCollapsed(resolved);
    }
    onCollapsedChange?.(resolved);
  };
  const [sidebarWidth, setSidebarWidth] = useState<number>(DEFAULT_SIDEBAR_WIDTH);
  const [isResizing, setIsResizing] = useState(false);
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [isAccountMenuOpen, setIsAccountMenuOpen] = useState(false);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const findBoxRef = useRef<HTMLDivElement>(null);
  const findItemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const accountMenuRef = useRef<HTMLDivElement>(null);
  const widthRef = useRef<number>(DEFAULT_SIDEBAR_WIDTH);
  const collapsedRef = useRef<boolean>(isCollapsed);
  collapsedRef.current = isCollapsed;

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

  useEffect(() => {
    const openFind = () => {
      setIsCollapsed(false);
      setIsAccountMenuOpen(false);
      setIsFindOpen(true);
      setSelectedFindIndex(0);
      setTimeout(() => searchInputRef.current?.focus(), 0);
    };

    const closeFind = () => {
      setIsFindOpen(false);
      setSidebarSearch("");
      setSelectedFindIndex(0);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsAccountMenuOpen(false);
        closeFind();
        searchInputRef.current?.blur();
        return;
      }

      if ((e.key === "f" || e.key === "F") && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const target = e.target as HTMLElement | null;
        const tag = target?.tagName?.toLowerCase();
        const isTyping = tag === "input" || tag === "textarea" || tag === "select" || target?.isContentEditable;
        if (!isTyping) {
          e.preventDefault();
          openFind();
        }
      }
    };

    const handleClickOutside = (e: MouseEvent) => {
      const targetNode = e.target as Node;
      if (accountMenuRef.current && !accountMenuRef.current.contains(targetNode)) {
        setIsAccountMenuOpen(false);
      }
      if (findBoxRef.current && !findBoxRef.current.contains(targetNode)) {
        closeFind();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(SIDEBAR_STORAGE_KEY);
      if (saved) {
        const parsed = Number(saved);
        if (!Number.isNaN(parsed) && parsed >= MIN_SIDEBAR_WIDTH) {
          const next = clampSidebarWidth(parsed);
          widthRef.current = next;
          setSidebarWidth(next);
          return;
        }
      }
      const initialDefault = clampSidebarWidth(getResponsiveDefaultSidebarWidth());
      widthRef.current = initialDefault;
      setSidebarWidth(initialDefault);
    } catch {
      // Ignore storage access errors
    }

    const handleResize = () => {
      setSidebarWidth((prev) => {
        const clamped = clampSidebarWidth(prev);
        widthRef.current = clamped;
        return clamped;
      });
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => {
    setIsMobileOpen(false);
  }, [pathname]);

  const startResizing = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    setIsResizing(true);
    document.body.style.userSelect = "none";
    document.body.style.cursor = "col-resize";

    const handlePointerMove = (moveEvent: PointerEvent) => {
      if (moveEvent.clientX < COLLAPSE_DRAG_THRESHOLD) {
        if (!collapsedRef.current) {
          collapsedRef.current = true;
          if (collapsed === undefined) setInternalCollapsed(true);
          onCollapsedChange?.(true);
        }
        return;
      }

      if (collapsedRef.current) {
        collapsedRef.current = false;
        if (collapsed === undefined) setInternalCollapsed(false);
        onCollapsedChange?.(false);
      }

      const nextWidth = clampSidebarWidth(moveEvent.clientX);
      widthRef.current = nextWidth;
      setSidebarWidth(nextWidth);
    };

    const stopResizing = () => {
      setIsResizing(false);
      document.body.style.userSelect = "";
      document.body.style.cursor = "";
      if (!collapsedRef.current) {
        try {
          localStorage.setItem(SIDEBAR_STORAGE_KEY, String(widthRef.current));
        } catch {
          // Ignore storage write errors
        }
      }
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", stopResizing);
      window.removeEventListener("pointercancel", stopResizing);
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", stopResizing);
    window.addEventListener("pointercancel", stopResizing);
  };

  const resetSidebarWidth = () => {
    const clamped = clampSidebarWidth(DEFAULT_SIDEBAR_WIDTH);
    setIsCollapsed(false);
    widthRef.current = clamped;
    setSidebarWidth(clamped);
    try {
      localStorage.setItem(SIDEBAR_STORAGE_KEY, String(clamped));
    } catch {
      // Ignore storage write errors
    }
  };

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

  const navItemClass = (active: boolean) =>
    `w-full flex items-center gap-3 px-3 py-[8.5px] text-[15.5px] leading-snug rounded-lg transition-colors font-sans ${
      active
        ? "bg-[#1c1c22] text-white font-semibold"
        : "text-zinc-300 font-medium hover:text-white hover:bg-[#141418]"
    }`;

  const displayName = user?.githubUsername || user?.name || "Workspace";
  const planLabel = user?.plan ? `${user.plan.charAt(0).toUpperCase()}${user.plan.slice(1)}` : "Hobby";

  type FindEntry = {
    id: string;
    title: string;
    subtitle: string;
    href: string;
    keywords?: string;
    renderIcon: () => React.ReactNode;
  };

  const findEntries: FindEntry[] = [
    ...SIDEBAR_ITEMS.filter((item) => item.path).map((item) => {
      const ItemIcon = item.icon;
      return {
        id: `nav-${item.name}`,
        title: item.name,
        subtitle: "Workspace",
        href: (item.name === "Environment Variables" || item.name === "Scans" || item.name === "Vulnerabilities") && detectedProjectId
          ? `${item.path}/${detectedProjectId}`
          : item.path,
        renderIcon: () => <ItemIcon className="h-4 w-4 text-zinc-300 shrink-0" />,
      };
    }),
    ...DEPLOYMENT_SUBPAGES.map((sub) => ({
      id: `dep-${sub.name}`,
      title: `${sub.name} Deployments`,
      subtitle: "Deployments",
      href: sub.path,
      keywords: `deployments ${sub.name}`,
      renderIcon: () => <Rocket className="h-4 w-4 text-zinc-300 shrink-0" />,
    })),
    ...(Array.isArray(projects)
      ? projects.map((proj: any) => ({
          id: `proj-${proj._id}`,
          title: proj.repoName || proj.name || "Project",
          subtitle: "Project",
          href: `/dashboard/projects/${proj._id}/${["created", "analyzed"].includes(proj.status) ? "configure" : "deploy"}`,
          keywords: `${proj.repoFullName || ""} ${proj.selectedBranch || ""}`,
          renderIcon: () => (
            <div className="h-5 w-5 rounded-full overflow-hidden border border-zinc-700 bg-[#1a1a20] flex items-center justify-center shrink-0">
              <ProjectAvatar project={proj} />
            </div>
          ),
        }))
      : []),
    {
      id: "workspace-team",
      title: `${displayName}'s projects`,
      subtitle: "Team",
      href: "/dashboard/projects",
      keywords: `team ${planLabel} workspace overview`,
      renderIcon: () =>
        user?.avatar ? (
          <Image src={user.avatar} alt="Team avatar" width={20} height={20} className="rounded-full shrink-0" />
        ) : (
          <div className="h-5 w-5 rounded-full bg-indigo-600 flex items-center justify-center text-[10px] font-bold text-white shrink-0">
            {displayName.charAt(0).toUpperCase()}
          </div>
        ),
    },
    ...OBSERVABILITY_SUBPAGES.map((sub) => ({
      id: `obs-${sub.name}`,
      title: sub.name,
      subtitle: "Observability",
      href: sub.path,
      keywords: `observability ${sub.name}`,
      renderIcon: () => <Eye className="h-4 w-4 text-zinc-300 shrink-0" />,
    })),
    ...UPTIME_CRON_SUBPAGES.map((sub) => ({
      id: `uptime-${sub.name}`,
      title: sub.name,
      subtitle: "Uptime Cron Job",
      href: sub.path,
      keywords: `uptime cron ${sub.name}`,
      renderIcon: () => <Clock className="h-4 w-4 text-zinc-300 shrink-0" />,
    })),
    ...joinedWorkspaces.map((ws) => ({
      id: `ws-${ws.id}`,
      title: `Uptime Cron Job (${ws.team_name})`,
      subtitle: `Shared Team · ${ws.role}`,
      href: `/dashboard/uptime-cron?workspace=${encodeURIComponent(ws.owner_user_id)}`,
      renderIcon: () => <Clock className="h-4 w-4 text-zinc-300 shrink-0" />,
    })),
    {
      id: "action-new-project",
      title: "Add New Project",
      subtitle: "Quick Action",
      href: "/dashboard/new-deployment",
      keywords: "create deploy import github",
      renderIcon: () => <Plus className="h-4 w-4 text-zinc-300 shrink-0" />,
    },
    {
      id: "action-billing",
      title: "Billing & Plan",
      subtitle: "Workspace",
      href: "/dashboard/billing",
      keywords: "upgrade pro invoice stripe",
      renderIcon: () => <CreditCard className="h-4 w-4 text-zinc-300 shrink-0" />,
    },
    {
      id: "sandbox-overview",
      title: "Sandboxes Overview",
      subtitle: "Sandboxes",
      href: "/dashboard/sandboxes",
      keywords: "sandbox isolated container modal coding agent gvisor",
      renderIcon: () => <Box className="h-4 w-4 text-zinc-300 shrink-0" />,
    },
    {
      id: "sandbox-snapshots",
      title: "Sandbox Snapshots",
      subtitle: "Sandboxes",
      href: "/dashboard/sandboxes/snapshots",
      keywords: "sandbox snapshot filesystem image modal",
      renderIcon: () => <Camera className="h-4 w-4 text-zinc-300 shrink-0" />,
    },
    {
      id: "nav-documentation",
      title: "Documentation",
      subtitle: "Guides & Platform Docs",
      href: "/docs",
      keywords: "docs guide quick start tutorial api reference sdk waf firewall sandbox",
      renderIcon: () => <BookOpen className="h-4 w-4 text-zinc-300 shrink-0" />,
    },
  ];

  const normalizedQuery = sidebarSearch.trim().toLowerCase();
  const filteredFindResults = normalizedQuery
    ? findEntries.filter(
        (entry) =>
          entry.title.toLowerCase().includes(normalizedQuery) ||
          entry.subtitle.toLowerCase().includes(normalizedQuery) ||
          (entry.keywords && entry.keywords.toLowerCase().includes(normalizedQuery))
      )
    : [
        ...findEntries.filter((e) => e.id.startsWith("dep-") && e.id === "dep-Frontend").slice(0, 1),
        ...findEntries.filter((e) => e.id === "nav-Logs" || e.id === "nav-Monitoring" || e.id === "nav-Analytics" || e.id === "nav-Infrastructure" || e.id === "nav-Domains"),
        ...findEntries.filter((e) => e.id.startsWith("proj-")).slice(0, 4),
        ...findEntries.filter((e) => e.id === "workspace-team"),
        ...findEntries.filter((e) => e.id === "action-new-project"),
      ].filter((item, idx, arr) => arr.findIndex((x) => x.id === item.id) === idx);

  useEffect(() => {
    setSelectedFindIndex(0);
  }, [normalizedQuery, isFindOpen]);

  useEffect(() => {
    if (isFindOpen && findItemRefs.current[selectedFindIndex]) {
      findItemRefs.current[selectedFindIndex]?.scrollIntoView({ block: "nearest" });
    }
  }, [selectedFindIndex, isFindOpen]);

  const selectFindResult = (entry: FindEntry) => {
    setIsFindOpen(false);
    setSidebarSearch("");
    router.push(entry.href);
  };

  const activeAsideWidth = isCollapsed ? 0 : sidebarWidth;

  return (
    <>
      {/* Mobile Sidebar Drawer Trigger (< md) */}
      <button
        type="button"
        onClick={() => setIsMobileOpen(true)}
        aria-label="Open navigation sidebar"
        className="md:hidden fixed bottom-4 left-4 z-50 h-10 w-10 rounded-full border border-zinc-700 bg-[#141417] hover:bg-[#1f1f26] text-white flex items-center justify-center shadow-xl"
      >
        <Menu className="h-5 w-5" />
      </button>

      {/* Mobile Backdrop */}
      {isMobileOpen && (
        <div
          className="md:hidden fixed inset-0 z-40 bg-black/75"
          onClick={() => setIsMobileOpen(false)}
        />
      )}

      <aside
        style={{ width: isMobileOpen ? 300 : activeAsideWidth }}
        className={`${
          isMobileOpen
            ? "fixed inset-y-0 left-0 z-50 flex shadow-2xl border-r border-zinc-800"
            : isCollapsed
            ? "hidden md:flex sticky top-0 z-50 border-r-0 overflow-hidden pointer-events-none opacity-0"
            : "hidden md:flex sticky top-0 z-50 border-r border-zinc-800"
        } group/sidebar font-sans antialiased bg-black flex-col pt-3 pb-0 shrink-0 h-screen relative ${
          isResizing ? "transition-none" : "transition-[width,opacity] duration-150"
        }`}
      >
        {/* Right Border Vertical Resize Line + Hover-Only Collapse Circle */}
        <div className="hidden md:block absolute -right-[14px] inset-y-0 w-[28px] z-40 group/rail pointer-events-none select-none">
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize sidebar"
            aria-valuenow={activeAsideWidth}
            aria-valuemin={MIN_SIDEBAR_WIDTH}
            aria-valuemax={MAX_SIDEBAR_WIDTH}
            tabIndex={0}
            onPointerDown={startResizing}
            onDoubleClick={resetSidebarWidth}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight") {
                e.preventDefault();
                setIsCollapsed(false);
                const next = clampSidebarWidth(sidebarWidth + 16);
                widthRef.current = next;
                setSidebarWidth(next);
                localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
              } else if (e.key === "ArrowLeft") {
                e.preventDefault();
                const next = clampSidebarWidth(sidebarWidth - 16);
                widthRef.current = next;
                setSidebarWidth(next);
                localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
              } else if (e.key === "Home") {
                e.preventDefault();
                resetSidebarWidth();
              }
            }}
            title="Drag to resize sidebar (double-click to reset)"
            className="pointer-events-auto absolute inset-y-0 left-1/2 -translate-x-1/2 w-[12px] cursor-col-resize touch-none flex justify-center"
          >
            <span
              className={`h-full w-[2px] transition-colors ${
                isResizing
                  ? "bg-zinc-600"
                  : "bg-transparent group-hover/rail:bg-zinc-700"
              }`}
            />
          </div>

          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => setIsCollapsed((prev) => !prev)}
            title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            className={`pointer-events-auto absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-50 h-7 w-7 rounded-full border border-zinc-700 bg-[#141417] hover:bg-[#232329] hover:border-zinc-500 text-zinc-300 hover:text-white flex items-center justify-center transition-all duration-150 shadow-lg ${
              isResizing
                ? "opacity-0 scale-95"
                : "opacity-0 scale-95 group-hover/rail:opacity-100 group-hover/rail:scale-100 focus-visible:opacity-100 focus-visible:scale-100"
            }`}
          >
            {isCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>

        {/* Mobile Close Button when Drawer Open */}
        {isMobileOpen && (
          <button
            type="button"
            onClick={() => setIsMobileOpen(false)}
            title="Close menu"
            className="md:hidden absolute -right-3.5 top-1/2 -translate-y-1/2 z-40 h-7 w-7 rounded-full border border-zinc-700 bg-[#141417] text-white flex items-center justify-center shadow-lg"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
        )}

        {/* Top Section: Workspace Switcher + Find Bar */}
        <div className={`${isCollapsed && !isMobileOpen ? "px-2" : "px-3"} pb-2.5 space-y-2 shrink-0`}>
          <Link
            href="/dashboard/projects"
            title={`${displayName}'s projects`}
            className={`flex items-center ${isCollapsed && !isMobileOpen ? "justify-center px-1.5" : "justify-between px-2.5"} py-2 rounded-lg hover:bg-[#141418] transition-colors`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {user?.avatar ? (
                <Image src={user.avatar} alt="Workspace avatar" width={24} height={24} className="rounded-full shrink-0" />
              ) : (
                <div className="h-6 w-6 rounded-full bg-indigo-600 flex items-center justify-center text-[11px] font-semibold text-white shrink-0">
                  {displayName.charAt(0).toUpperCase()}
                </div>
              )}
              {(!isCollapsed || isMobileOpen) && (
                <span className="text-[15.5px] font-semibold text-zinc-100 truncate">
                  {displayName}&apos;s projects
                </span>
              )}
            </div>
            {(!isCollapsed || isMobileOpen) && (
              <ChevronsUpDown className="h-4 w-4 text-zinc-400 shrink-0 ml-1.5" />
            )}
          </Link>

          {(!isCollapsed || isMobileOpen) ? (
            <div ref={findBoxRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setIsFindOpen(true);
                  setTimeout(() => searchInputRef.current?.focus(), 0);
                }}
                className="w-full flex items-center justify-between gap-2 rounded-lg border border-zinc-800 bg-[#0d0d10] hover:border-zinc-700 px-3 h-10 transition-colors text-left font-sans"
              >
                <span className="flex items-center gap-2 text-[15px] font-normal text-zinc-400">
                  <Search className="h-4 w-4 text-zinc-400 shrink-0" />
                  <span>Find</span>
                </span>
                <span className="font-sans rounded border border-zinc-700/90 bg-[#17171c] px-1.5 py-[2px] text-[11.5px] font-medium text-zinc-300 leading-none shrink-0">
                  F
                </span>
              </button>

              {isFindOpen && (
                <div className="absolute left-0 top-0 w-[356px] max-w-[calc(100vw-2rem)] rounded-xl border border-zinc-800 bg-[#0d0d10] shadow-[0_18px_50px_rgba(0,0,0,0.85)] z-[60] overflow-hidden font-sans">
                  <div className="flex items-center gap-2.5 px-3 h-10 border-b border-zinc-800">
                    <Search className="h-4 w-4 text-zinc-400 shrink-0" />
                    <input
                      ref={searchInputRef}
                      type="text"
                      value={sidebarSearch}
                      onChange={(e) => setSidebarSearch(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "ArrowDown") {
                          e.preventDefault();
                          setSelectedFindIndex((prev) =>
                            filteredFindResults.length > 0 ? (prev + 1) % filteredFindResults.length : 0
                          );
                        } else if (e.key === "ArrowUp") {
                          e.preventDefault();
                          setSelectedFindIndex((prev) =>
                            filteredFindResults.length > 0
                              ? (prev - 1 + filteredFindResults.length) % filteredFindResults.length
                              : 0
                          );
                        } else if (e.key === "Enter" && filteredFindResults[selectedFindIndex]) {
                          e.preventDefault();
                          selectFindResult(filteredFindResults[selectedFindIndex]);
                        }
                      }}
                      placeholder="Find"
                      aria-label="Find workspace items, projects, or pages"
                      className="w-full bg-transparent font-sans text-[14.5px] font-normal text-white placeholder-zinc-500 focus:outline-none"
                    />
                    {sidebarSearch && (
                      <button
                        type="button"
                        onClick={() => {
                          setSidebarSearch("");
                          searchInputRef.current?.focus();
                        }}
                        className="text-zinc-400 hover:text-white p-0.5 rounded shrink-0"
                        title="Clear search"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setIsFindOpen(false);
                        setSidebarSearch("");
                      }}
                      className="font-sans rounded border border-zinc-700/90 bg-[#17171c] hover:bg-[#222229] px-1.5 py-[2px] text-[11.5px] font-medium text-zinc-300 leading-none shrink-0"
                    >
                      Esc
                    </button>
                  </div>

                  <div className="max-h-[380px] overflow-y-auto p-1.5 space-y-[2px]">
                    {filteredFindResults.length === 0 ? (
                      <div className="px-3 py-6 text-center text-sm text-zinc-500">
                        No results for &ldquo;{sidebarSearch}&rdquo;
                      </div>
                    ) : (
                      filteredFindResults.map((entry, idx) => {
                        const isHighlighted = idx === selectedFindIndex;
                        return (
                          <button
                            key={entry.id}
                            ref={(el) => {
                              findItemRefs.current[idx] = el;
                            }}
                            type="button"
                            onMouseEnter={() => setSelectedFindIndex(idx)}
                            onClick={() => selectFindResult(entry)}
                            className={`w-full flex items-center gap-3 px-2.5 py-2 rounded-lg text-left transition-colors ${
                              isHighlighted ? "bg-[#1b1b21] text-white" : "text-zinc-200 hover:bg-[#141418]"
                            }`}
                          >
                            <div className="flex h-6 w-6 items-center justify-center shrink-0">
                              {entry.renderIcon()}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-[14px] font-medium text-white truncate leading-tight">
                                {entry.title}
                              </p>
                              <p className="text-[12.5px] text-zinc-400 truncate mt-0.5 leading-tight">
                                {entry.subtitle}
                              </p>
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setIsCollapsed(false);
                setIsFindOpen(true);
                setTimeout(() => searchInputRef.current?.focus(), 0);
              }}
              title="Find (F)"
              className="w-full flex items-center justify-center h-9 rounded-lg border border-zinc-800 bg-[#0d0d10] hover:border-zinc-700 text-zinc-400 hover:text-white transition-colors"
            >
              <Search className="h-4 w-4" />
            </button>
          )}
        </div>

        <nav className={`flex-1 ${isCollapsed && !isMobileOpen ? "px-2" : "pl-3 pr-2"} space-y-[2px] overflow-y-auto sidebar-scrollbar pb-4`}>
          {activeSubmenu === "agent" && (!isCollapsed || isMobileOpen) ? (
            <div className="space-y-1.5">
              <button
                type="button"
                onClick={() => setActiveSubmenu(null)}
                className="mb-2 flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[14.5px] font-medium text-zinc-200 hover:bg-[#141418] hover:text-white border-b border-zinc-800/80 pb-2.5 transition-colors"
              >
                <ChevronLeft className="h-4 w-4 text-zinc-400" />
                <span>Agent</span>
              </button>

              {(() => {
                const usageHref = detectedProjectId
                  ? `/dashboard/agent/usage?projectId=${encodeURIComponent(detectedProjectId)}`
                  : "/dashboard/agent/usage";
                const reviewsHref = detectedProjectId
                  ? `/dashboard/agent/${detectedProjectId}`
                  : "/dashboard/agent";
                const isUsageActive = pathname.startsWith("/dashboard/agent/usage");
                const isReviewsActive =
                  pathname === "/dashboard/agent" ||
                  (pathname.startsWith("/dashboard/agent/") &&
                    !pathname.startsWith("/dashboard/agent/usage") &&
                    !pathname.startsWith("/dashboard/agent/chat"));
                return (
                  <div className="space-y-0.5">
                    <Link href={usageHref} className={navItemClass(isUsageActive)}>
                      <BarChart3 className={`h-[17px] w-[17px] shrink-0 ${isUsageActive ? "text-white" : "text-zinc-400"}`} />
                      <span className="truncate">Usage</span>
                    </Link>
                    <Link href={reviewsHref} className={navItemClass(isReviewsActive)}>
                      <GitPullRequest className={`h-[17px] w-[17px] shrink-0 ${isReviewsActive ? "text-white" : "text-zinc-400"}`} />
                      <span className="truncate">Code Reviews</span>
                    </Link>
                  </div>
                );
              })()}

              <div className="pt-3 border-t border-zinc-800/80 mt-2 space-y-2">
                <Link
                  href={
                    detectedProjectId
                      ? `/dashboard/agent/chat?projectId=${encodeURIComponent(detectedProjectId)}`
                      : "/dashboard/agent/chat"
                  }
                  className={`flex items-center gap-2.5 w-full rounded-lg border px-3 py-2 text-[14px] font-medium transition-colors ${
                    pathname === "/dashboard/agent/chat"
                      ? "border-zinc-600 bg-[#1a1a22] text-white"
                      : "border-zinc-800 bg-[#121216] hover:bg-[#191920] hover:border-zinc-700 text-zinc-100"
                  }`}
                >
                  <Plus className="h-4 w-4 shrink-0 text-zinc-300" />
                  <span className="truncate">New Chat</span>
                </Link>

                <div className="px-2 pt-1 text-[11.5px] font-semibold uppercase tracking-wider text-zinc-400">
                  Chat History
                </div>

                {agentThreads.length === 0 ? (
                  <div className="px-2.5 py-2 text-[12.5px] text-zinc-500">
                    No chats yet. Start one above.
                  </div>
                ) : (
                  (() => {
                    const now = Date.now();
                    const dayMs = 24 * 60 * 60 * 1000;
                    const groups: Record<string, any[]> = {
                      Today: [],
                      Yesterday: [],
                      "Previous 7 Days": [],
                      Older: [],
                    };
                    for (const t of agentThreads) {
                      const ts = new Date(t.lastMessageAt || t.createdAt || now).getTime();
                      const age = now - ts;
                      if (age < dayMs) groups.Today.push(t);
                      else if (age < 2 * dayMs) groups.Yesterday.push(t);
                      else if (age < 7 * dayMs) groups["Previous 7 Days"].push(t);
                      else groups.Older.push(t);
                    }

                    return Object.entries(groups)
                      .filter(([, arr]) => arr.length > 0)
                      .map(([label, arr]) => (
                        <div key={label} className="space-y-0.5 pt-1">
                          <div className="px-2.5 py-1 text-[11px] font-medium text-zinc-500">
                            {label}
                          </div>
                          {arr.map((t: any) => {
                            const chatHref = `/dashboard/agent/chat/${t._id}`;
                            const isChatActive = pathname === chatHref;
                            return (
                              <div
                                key={t._id}
                                className={`group flex items-center gap-1 rounded-lg pr-1 transition-colors ${
                                  isChatActive ? "bg-[#1a1a22]" : "hover:bg-[#141419]"
                                }`}
                              >
                                <Link
                                  href={chatHref}
                                  title={t.title || "Agent Chat"}
                                  className={`flex-1 min-w-0 flex items-center gap-2.5 px-2.5 py-2 text-[13.5px] rounded-lg ${
                                    isChatActive ? "text-white font-medium" : "text-zinc-300 group-hover:text-white"
                                  }`}
                                >
                                  <MessageSquare
                                    className={`h-3.5 w-3.5 shrink-0 ${
                                      isChatActive ? "text-white" : "text-zinc-500"
                                    }`}
                                  />
                                  <span className="truncate">{t.title || "Agent Chat"}</span>
                                </Link>
                                <button
                                  type="button"
                                  title="Delete chat"
                                  onClick={async (e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    setAgentThreads((prev) => prev.filter((item) => item._id !== t._id));
                                    await fetch(`${API_BASE}/agent/chat/threads/${t._id}`, {
                                      method: "DELETE",
                                      credentials: "include",
                                    }).catch(() => {});
                                    if (pathname === chatHref) {
                                      router.push("/dashboard/agent/chat");
                                    }
                                  }}
                                  className="opacity-0 group-hover:opacity-100 h-6 w-6 rounded flex items-center justify-center text-zinc-500 hover:text-red-400 hover:bg-red-950/40 shrink-0 transition-all"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      ));
                  })()
                )}
              </div>
            </div>
          ) : activeSubmenu === "sandbox" && (!isCollapsed || isMobileOpen) ? (
            <div className="space-y-1.5">
              <button
                type="button"
                onClick={() => setActiveSubmenu(null)}
                className="mb-2 flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[14.5px] font-medium text-zinc-200 hover:bg-[#141418] hover:text-white border-b border-zinc-800/80 pb-2.5 transition-colors"
              >
                <ChevronLeft className="h-4 w-4 text-zinc-400" />
                <span>Sandboxes</span>
              </button>

              {(() => {
                const overviewHref = detectedProjectId
                  ? `/dashboard/sandboxes/${detectedProjectId}`
                  : "/dashboard/sandboxes";
                const snapshotsHref = detectedProjectId
                  ? `/dashboard/sandboxes/snapshots?projectId=${encodeURIComponent(detectedProjectId)}`
                  : "/dashboard/sandboxes/snapshots";
                const isSnapshotsActive = pathname.startsWith("/dashboard/sandboxes/snapshots");
                const isOverviewActive =
                  pathname === "/dashboard/sandboxes" ||
                  (pathname.startsWith("/dashboard/sandboxes/") && !isSnapshotsActive);
                return (
                  <div className="space-y-0.5">
                    <Link href={overviewHref} className={navItemClass(isOverviewActive)}>
                      <Box className={`h-[17px] w-[17px] shrink-0 ${isOverviewActive ? "text-white" : "text-zinc-400"}`} />
                      <span className="truncate">Overview</span>
                    </Link>
                    <Link href={snapshotsHref} className={navItemClass(isSnapshotsActive)}>
                      <Camera className={`h-[17px] w-[17px] shrink-0 ${isSnapshotsActive ? "text-white" : "text-zinc-400"}`} />
                      <span className="truncate">Snapshots</span>
                    </Link>
                  </div>
                );
              })()}
            </div>
          ) : activeSubmenu === "firewall" && (!isCollapsed || isMobileOpen) ? (
            <div className="space-y-1">
              <button
                type="button"
                onClick={() => setActiveSubmenu(null)}
                className="mb-2 flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[14.5px] font-medium text-zinc-300 hover:bg-[#141418] hover:text-white border-b border-zinc-800/80 pb-2.5 transition-colors"
              >
                <ChevronLeft className="h-4 w-4 text-zinc-400" />
                <span>Firewall</span>
              </button>

              {[
                { id: "overview", label: "Overview", icon: LayoutGrid },
                { id: "rules", label: "Rules", icon: GitBranch },
                { id: "audit", label: "Audit Log", icon: BookOpen },
                { id: "bots", label: "Bot Management", icon: Bot },
                { id: "integrity", label: "Page Integrity", icon: FileCheck2 },
              ].map((sub) => {
                const SubIcon = sub.icon;
                const isSubActive = pathname.startsWith("/dashboard/firewall/") && activeFwTab === sub.id;
                const href = detectedProjectId
                  ? `/dashboard/firewall/${detectedProjectId}?tab=${sub.id}`
                  : "/dashboard/firewall";
                return (
                  <Link
                    key={sub.id}
                    href={href}
                    className={navItemClass(isSubActive)}
                  >
                    <SubIcon className={`h-[17px] w-[17px] shrink-0 ${isSubActive ? "text-white" : "text-zinc-400"}`} />
                    <span className="truncate">{sub.label}</span>
                  </Link>
                );
              })}

              <div className="px-3 pt-4 pb-1 text-[12px] font-medium text-zinc-500">
                Observability
              </div>

              {[
                { id: "traffic", label: "Traffic", icon: Activity },
                { id: "persistent", label: "Persistent Actions", icon: ListFilter },
              ].map((sub) => {
                const SubIcon = sub.icon;
                const isSubActive = pathname.startsWith("/dashboard/firewall/") && activeFwTab === sub.id;
                const href = detectedProjectId
                  ? `/dashboard/firewall/${detectedProjectId}?tab=${sub.id}`
                  : "/dashboard/firewall";
                return (
                  <Link
                    key={sub.id}
                    href={href}
                    className={navItemClass(isSubActive)}
                  >
                    <SubIcon className={`h-[17px] w-[17px] shrink-0 ${isSubActive ? "text-white" : "text-zinc-400"}`} />
                    <span className="truncate">{sub.label}</span>
                  </Link>
                );
              })}
            </div>
          ) : activeSubmenu === "deployments" && (!isCollapsed || isMobileOpen) ? (
            <div className="space-y-1">
              <button
                type="button"
                onClick={() => setActiveSubmenu(null)}
                className="mb-2 flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[14.5px] font-medium text-zinc-200 hover:bg-[#141418] hover:text-white border-b border-zinc-800/80 pb-2.5 transition-colors"
              >
                <ChevronLeft className="h-4 w-4 text-zinc-400" />
                <span>Deployments</span>
              </button>

              {DEPLOYMENT_SUBPAGES.map((sub) => {
                const SubIcon = sub.icon;
                const isSubActive = pathname === sub.path || pathname.startsWith(`${sub.path}/`);
                return (
                  <Link key={sub.name} href={sub.path} className={navItemClass(isSubActive)}>
                    <SubIcon className={`h-[17px] w-[17px] shrink-0 ${isSubActive ? "text-white" : "text-zinc-400"}`} />
                    <span className="truncate">{sub.name}</span>
                  </Link>
                );
              })}
            </div>
          ) : activeSubmenu === "observability" && (!isCollapsed || isMobileOpen) ? (
            <div className="space-y-1">
              <button
                type="button"
                onClick={() => setActiveSubmenu(null)}
                className="mb-2 flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[14.5px] font-medium text-zinc-200 hover:bg-[#141418] hover:text-white border-b border-zinc-800/80 pb-2.5 transition-colors"
              >
                <ChevronLeft className="h-4 w-4 text-zinc-400" />
                <span>Observability</span>
              </button>

              {OBSERVABILITY_SUBPAGES.filter((s) => s.group === "telemetry").map((sub) => {
                const SubIcon = sub.icon;
                const isSubActive = pathname.startsWith(sub.path);
                return (
                  <Link key={sub.name} href={sub.path} className={navItemClass(isSubActive)}>
                    <SubIcon className={`h-[17px] w-[17px] shrink-0 ${isSubActive ? "text-white" : "text-zinc-400"}`} />
                    <span className="truncate">{sub.name}</span>
                  </Link>
                );
              })}

              <div className="px-3 pt-4 pb-1 text-[12px] font-medium text-zinc-500">
                Incidents &amp; SLOs
              </div>

              {OBSERVABILITY_SUBPAGES.filter((s) => s.group === "reliability").map((sub) => {
                const SubIcon = sub.icon;
                const isSubActive = pathname.startsWith(sub.path);
                return (
                  <Link key={sub.name} href={sub.path} className={navItemClass(isSubActive)}>
                    <SubIcon className={`h-[17px] w-[17px] shrink-0 ${isSubActive ? "text-white" : "text-zinc-400"}`} />
                    <span className="truncate">{sub.name}</span>
                  </Link>
                );
              })}
            </div>
          ) : (activeSubmenu === "uptime-personal" || (typeof activeSubmenu === "string" && activeSubmenu.startsWith("uptime-team:"))) && (!isCollapsed || isMobileOpen) ? (
            (() => {
              const targetWorkspaceId =
                activeSubmenu && activeSubmenu.startsWith("uptime-team:")
                  ? activeSubmenu.slice("uptime-team:".length)
                  : "";
              const teamWs = targetWorkspaceId
                ? joinedWorkspaces.find((ws) => ws.owner_user_id === targetWorkspaceId)
                : null;
              const menuTitle = teamWs ? `Uptime Cron Job (${teamWs.team_name})` : "Uptime Cron Job";
              return (
                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={() => setActiveSubmenu(null)}
                    className="mb-2 flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[14.5px] font-medium text-zinc-200 hover:bg-[#141418] hover:text-white border-b border-zinc-800/80 pb-2.5 transition-colors"
                  >
                    <ChevronLeft className="h-4 w-4 text-zinc-400 shrink-0" />
                    <span className="truncate">{menuTitle}</span>
                  </button>

                  {UPTIME_CRON_SUBPAGES.map((sub) => {
                    const SubIcon = sub.icon;
                    const href = targetWorkspaceId
                      ? `${sub.path}?workspace=${encodeURIComponent(targetWorkspaceId)}`
                      : sub.path;
                    const isSubActive = targetWorkspaceId
                      ? pathname === sub.path && activeWorkspace === targetWorkspaceId
                      : pathname === sub.path && !activeWorkspace;
                    return (
                      <Link key={sub.name} href={href} className={navItemClass(isSubActive)}>
                        <SubIcon className={`h-[17px] w-[17px] shrink-0 ${isSubActive ? "text-white" : "text-zinc-400"}`} />
                        <span className="truncate">{sub.name}</span>
                      </Link>
                    );
                  })}
                </div>
              );
            })()
          ) : (
            SIDEBAR_ITEMS.map((item) => {
            const Icon = item.icon;
            if (item.name === "Agent") {
              const isActive = pathname.startsWith("/dashboard/agent");
              const agentHref = detectedProjectId ? `/dashboard/agent/${detectedProjectId}` : item.path;
              return (
                <button
                  key={item.name}
                  type="button"
                  title={item.name}
                  onClick={() => {
                    setActiveSubmenu("agent");
                    router.push(agentHref);
                  }}
                  className={`${navItemClass(isActive)} w-full ${isCollapsed && !isMobileOpen ? "justify-center px-0" : "justify-between"}`}
                >
                  <span className={`flex items-center ${isCollapsed && !isMobileOpen ? "justify-center" : "gap-3 min-w-0"}`}>
                    <Icon className={`h-[18px] w-[18px] shrink-0 ${isActive ? "text-white" : "text-zinc-400"}`} />
                    {(!isCollapsed || isMobileOpen) && <span className="truncate">{item.name}</span>}
                  </span>
                  {(!isCollapsed || isMobileOpen) && (
                    <ChevronRight className={`h-4 w-4 shrink-0 ${isActive ? "text-zinc-200" : "text-zinc-500"}`} />
                  )}
                </button>
              );
            }
            if (item.name === "Sandboxes") {
              const isActive = pathname.startsWith("/dashboard/sandboxes");
              const sandboxHref = detectedProjectId ? `/dashboard/sandboxes/${detectedProjectId}` : item.path;
              return (
                <button
                  key={item.name}
                  type="button"
                  title={item.name}
                  onClick={() => {
                    setActiveSubmenu("sandbox");
                    router.push(sandboxHref);
                  }}
                  className={`${navItemClass(isActive)} w-full ${isCollapsed && !isMobileOpen ? "justify-center px-0" : "justify-between"}`}
                >
                  <span className={`flex items-center ${isCollapsed && !isMobileOpen ? "justify-center" : "gap-3 min-w-0"}`}>
                    <Icon className={`h-[18px] w-[18px] shrink-0 ${isActive ? "text-white" : "text-zinc-400"}`} />
                    {(!isCollapsed || isMobileOpen) && <span className="truncate">{item.name}</span>}
                  </span>
                  {(!isCollapsed || isMobileOpen) && (
                    <ChevronRight className={`h-4 w-4 shrink-0 ${isActive ? "text-zinc-200" : "text-zinc-500"}`} />
                  )}
                </button>
              );
            }
            if (item.name === "Firewall") {
              const isActive = pathname.startsWith("/dashboard/firewall");
              const fwHref = detectedProjectId ? `/dashboard/firewall/${detectedProjectId}` : item.path;
              return (
                <button
                  key={item.name}
                  type="button"
                  title={item.name}
                  onClick={() => {
                    if (detectedProjectId) {
                      setActiveSubmenu("firewall");
                    }
                    router.push(fwHref);
                  }}
                  className={`${navItemClass(isActive)} w-full ${isCollapsed && !isMobileOpen ? "justify-center px-0" : "justify-between"}`}
                >
                  <span className={`flex items-center ${isCollapsed && !isMobileOpen ? "justify-center" : "gap-3 min-w-0"}`}>
                    <Icon className={`h-[18px] w-[18px] shrink-0 ${isActive ? "text-white" : "text-zinc-400"}`} />
                    {(!isCollapsed || isMobileOpen) && <span className="truncate">{item.name}</span>}
                  </span>
                  {(!isCollapsed || isMobileOpen) && (
                    <ChevronRight className={`h-4 w-4 shrink-0 ${isActive ? "text-zinc-200" : "text-zinc-500"}`} />
                  )}
                </button>
              );
            }
            if (item.name === "Deployments") {
              return (
                <button
                  key={item.name}
                  type="button"
                  title={item.name}
                  onClick={() => {
                    setActiveSubmenu("deployments");
                    if (!pathname.startsWith("/dashboard/deployments")) {
                      router.push("/dashboard/deployments/frontend");
                    }
                  }}
                  className={`${navItemClass(isDeploymentsActive)} w-full ${isCollapsed && !isMobileOpen ? "justify-center px-0" : "justify-between"}`}
                >
                  <span className={`flex items-center ${isCollapsed && !isMobileOpen ? "justify-center" : "gap-3 min-w-0"}`}>
                    <Icon className={`h-[18px] w-[18px] shrink-0 ${isDeploymentsActive ? "text-white" : "text-zinc-400"}`} />
                    {(!isCollapsed || isMobileOpen) && <span className="truncate">{item.name}</span>}
                  </span>
                  {(!isCollapsed || isMobileOpen) && (
                    <ChevronRight className={`h-4 w-4 shrink-0 ${isDeploymentsActive ? "text-zinc-200" : "text-zinc-500"}`} />
                  )}
                </button>
              );
            }

            if (item.name === "Observability") {
              return (
                <button
                  key={item.name}
                  type="button"
                  title={item.name}
                  onClick={() => {
                    setActiveSubmenu("observability");
                    if (!isObservabilityActive) {
                      router.push("/dashboard/observability/topology");
                    }
                  }}
                  className={`${navItemClass(isObservabilityActive)} w-full ${isCollapsed && !isMobileOpen ? "justify-center px-0" : "justify-between"}`}
                >
                  <span className={`flex items-center ${isCollapsed && !isMobileOpen ? "justify-center" : "gap-3 min-w-0"}`}>
                    <Icon className={`h-[18px] w-[18px] shrink-0 ${isObservabilityActive ? "text-white" : "text-zinc-400"}`} />
                    {(!isCollapsed || isMobileOpen) && <span className="truncate">{item.name}</span>}
                  </span>
                  {(!isCollapsed || isMobileOpen) && (
                    <ChevronRight className={`h-4 w-4 shrink-0 ${isObservabilityActive ? "text-zinc-200" : "text-zinc-500"}`} />
                  )}
                </button>
              );
            }

            if (item.name === "Uptime Cron Job") {
              return (
                <div key={item.name} className="space-y-[2px]">
                  <button
                    type="button"
                    title={item.name}
                    onClick={() => {
                      setActiveSubmenu("uptime-personal");
                      if (!isUptimeCronActive) {
                        router.push("/dashboard/uptime-cron");
                      }
                    }}
                    className={`${navItemClass(isUptimeCronActive)} w-full ${isCollapsed && !isMobileOpen ? "justify-center px-0" : "justify-between"}`}
                  >
                    <span className={`flex items-center ${isCollapsed && !isMobileOpen ? "justify-center" : "gap-3 min-w-0"}`}>
                      <Icon className={`h-[18px] w-[18px] shrink-0 ${isUptimeCronActive ? "text-white" : "text-zinc-400"}`} />
                      {(!isCollapsed || isMobileOpen) && <span className="truncate">{item.name}</span>}
                    </span>
                    {(!isCollapsed || isMobileOpen) && (
                      <ChevronRight className={`h-4 w-4 shrink-0 ${isUptimeCronActive ? "text-zinc-200" : "text-zinc-500"}`} />
                    )}
                  </button>

                  {joinedWorkspaces.map((ws) => {
                    const isTeamActive =
                      pathname.startsWith("/dashboard/uptime-cron") && activeWorkspace === ws.owner_user_id;
                    const label = `Uptime Cron Job (${ws.team_name})`;
                    return (
                      <button
                        key={ws.id}
                        type="button"
                        title={`${label} · Role: ${ws.role}`}
                        onClick={() => {
                          setActiveSubmenu(`uptime-team:${ws.owner_user_id}`);
                          router.push(`/dashboard/uptime-cron?workspace=${encodeURIComponent(ws.owner_user_id)}`);
                        }}
                        className={`${navItemClass(isTeamActive)} w-full ${isCollapsed && !isMobileOpen ? "justify-center px-0" : "justify-between"}`}
                      >
                        <span className={`flex items-center ${isCollapsed && !isMobileOpen ? "justify-center" : "gap-3 min-w-0"}`}>
                          <Clock className={`h-[18px] w-[18px] shrink-0 ${isTeamActive ? "text-white" : "text-zinc-400"}`} />
                          {(!isCollapsed || isMobileOpen) && <span className="truncate">{label}</span>}
                        </span>
                        {(!isCollapsed || isMobileOpen) && (
                          <ChevronRight className={`h-4 w-4 shrink-0 ${isTeamActive ? "text-zinc-200" : "text-zinc-500"}`} />
                        )}
                      </button>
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
                  title={item.name}
                  className={`${navItemClass(isActive)} ${isCollapsed && !isMobileOpen ? "justify-center px-0 relative" : "justify-between"}`}
                >
                  <span className={`flex items-center ${isCollapsed && !isMobileOpen ? "justify-center" : "gap-3 min-w-0"}`}>
                    <Icon className={`h-[18px] w-[18px] shrink-0 ${isActive ? "text-white" : "text-zinc-400"}`} />
                    {(!isCollapsed || isMobileOpen) && <span className="truncate">{item.name}</span>}
                  </span>
                  {pendingInvitesCount > 0 && (
                    <span
                      className={
                        isCollapsed && !isMobileOpen
                          ? "absolute top-1.5 right-2 h-2 w-2 rounded-full bg-emerald-500"
                          : "inline-flex min-w-[20px] items-center justify-center rounded-full bg-emerald-500 px-1.5 py-0.5 text-[11px] font-semibold leading-none text-black"
                      }
                    >
                      {(!isCollapsed || isMobileOpen) ? pendingInvitesCount : null}
                    </span>
                  )}
                </Link>
              );
            }

            const isActive = item.name === "Monitoring"
              ? pathname === item.path || pathname.endsWith("/monitoring")
              : pathname.startsWith(item.path);
            const itemHref =
              (item.name === "Environment Variables" || item.name === "Scans" || item.name === "Vulnerabilities") && detectedProjectId
                ? `${item.path}/${detectedProjectId}`
                : item.path;
            return (
              <Link
                key={item.name}
                href={itemHref}
                title={item.name}
                className={`${navItemClass(isActive)} ${isCollapsed && !isMobileOpen ? "justify-center px-0" : ""}`}
              >
                <Icon className={`h-[18px] w-[18px] shrink-0 ${isActive ? "text-white" : "text-zinc-400"}`} />
                {(!isCollapsed || isMobileOpen) && <span className="truncate">{item.name}</span>}
              </Link>
            );
          })
          )}
        </nav>

      {/* Bottom User Section + Popover */}
      <div ref={accountMenuRef} className="relative border-t border-zinc-800 px-3 py-2.5 bg-black shrink-0">
        {isAccountMenuOpen && (
          <div className="absolute bottom-[58px] left-3 w-[248px] rounded-2xl border border-zinc-800 bg-[#0f0f12] shadow-2xl p-2 z-50">
            <div className="flex items-center justify-between gap-2 px-2.5 py-2">
              <div className="min-w-0">
                <p className="text-[14.5px] font-semibold text-white truncate">{displayName}</p>
                <p className="text-xs text-zinc-400 truncate mt-0.5">{user?.email || "Signed in"}</p>
              </div>
              <Link
                href="/dashboard/settings"
                onClick={() => setIsAccountMenuOpen(false)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-[#1c1c22] transition-colors shrink-0"
                title="Account Settings"
              >
                <Settings className="h-4 w-4" />
              </Link>
            </div>

            <div className="my-1.5 border-t border-zinc-800" />

            <div className="space-y-0.5">
              <Link
                href="/docs"
                onClick={() => setIsAccountMenuOpen(false)}
                className="flex items-center justify-between px-2.5 py-2 rounded-lg text-[14px] font-medium text-zinc-300 hover:text-white hover:bg-[#1a1a20] transition-colors"
              >
                <span>Documentation</span>
                <BookOpen className="h-4 w-4 text-zinc-400" />
              </Link>
              <Link
                href="/dashboard/support"
                onClick={() => setIsAccountMenuOpen(false)}
                className="flex items-center justify-between px-2.5 py-2 rounded-lg text-[14px] font-medium text-zinc-300 hover:text-white hover:bg-[#1a1a20] transition-colors"
              >
                <span>Support</span>
                <LifeBuoy className="h-4 w-4 text-zinc-400" />
              </Link>
              <Link
                href="/dashboard/projects"
                onClick={() => setIsAccountMenuOpen(false)}
                className="flex items-center justify-between px-2.5 py-2 rounded-lg text-[14px] font-medium text-zinc-300 hover:text-white hover:bg-[#1a1a20] transition-colors"
              >
                <span>Home Page</span>
                <Home className="h-4 w-4 text-zinc-400" />
              </Link>
              <Link
                href="/dashboard/notifications"
                onClick={() => setIsAccountMenuOpen(false)}
                className="flex items-center justify-between px-2.5 py-2 rounded-lg text-[14px] font-medium text-zinc-300 hover:text-white hover:bg-[#1a1a20] transition-colors"
              >
                <span>Notifications</span>
                <span className="flex items-center gap-2">
                  {pendingInvitesCount > 0 && (
                    <span className="rounded-full bg-blue-500 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">
                      {pendingInvitesCount}
                    </span>
                  )}
                  <Bell className="h-4 w-4 text-zinc-400" />
                </span>
              </Link>
              <Link
                href="/dashboard/workflows"
                onClick={() => setIsAccountMenuOpen(false)}
                className="flex items-center justify-between px-2.5 py-2 rounded-lg text-[14px] font-medium text-zinc-300 hover:text-white hover:bg-[#1a1a20] transition-colors"
              >
                <span>Workflows</span>
                <Workflow className="h-4 w-4 text-zinc-400" />
              </Link>
              <Link
                href="/dashboard/status-pages"
                onClick={() => setIsAccountMenuOpen(false)}
                className="flex items-center justify-between px-2.5 py-2 rounded-lg text-[14px] font-medium text-zinc-300 hover:text-white hover:bg-[#1a1a20] transition-colors"
              >
                <span>Status Pages</span>
                <Globe className="h-4 w-4 text-zinc-400" />
              </Link>
              <button
                type="button"
                onClick={() => {
                  setIsAccountMenuOpen(false);
                  handleLogout();
                }}
                className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-[14px] font-medium text-zinc-300 hover:text-rose-400 hover:bg-[#1a1a20] transition-colors"
              >
                <span>Log Out</span>
                <LogOut className="h-4 w-4 text-zinc-400" />
              </button>
            </div>

            <div className="mt-2 border-t border-zinc-800 pt-2.5 pb-1 px-2.5 flex items-center justify-between">
              <a
                href="https://deployraai.vercel.app/status-page/deployra-ai"
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setIsAccountMenuOpen(false)}
                className="text-[13px] font-medium text-blue-400 hover:text-blue-300 transition-colors"
              >
                All systems normal.
              </a>
              <span className="h-2.5 w-2.5 rounded-full bg-blue-500"></span>
            </div>
          </div>
        )}

        <div className={`flex items-center ${isCollapsed && !isMobileOpen ? "justify-center" : "justify-between gap-2"}`}>
          <button
            type="button"
            onClick={() => setIsAccountMenuOpen((prev) => !prev)}
            title={displayName}
            className={`flex items-center gap-2.5 ${isCollapsed && !isMobileOpen ? "justify-center p-1" : "min-w-0 flex-1 px-1.5 py-1 text-left"} rounded-lg hover:bg-[#141418] transition-colors`}
          >
            {user?.avatar ? (
              <Image src={user.avatar} alt="Avatar" width={26} height={26} className="rounded-full shrink-0" />
            ) : (
              <div className="h-[26px] w-[26px] rounded-full bg-indigo-600 shrink-0 flex items-center justify-center text-xs font-semibold text-white">
                {displayName.charAt(0).toUpperCase()}
              </div>
            )}
            {(!isCollapsed || isMobileOpen) && (
              <span className="text-[14.5px] font-medium text-zinc-100 truncate">
                {displayName}
              </span>
            )}
          </button>

          {(!isCollapsed || isMobileOpen) && (
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setIsAccountMenuOpen((prev) => !prev)}
                title="Account menu"
                aria-expanded={isAccountMenuOpen}
                className={`h-8 w-8 rounded-full border flex items-center justify-center transition-colors ${
                  isAccountMenuOpen
                    ? "border-zinc-600 bg-[#1a1a20] text-white"
                    : "border-zinc-800 bg-[#0d0d10] hover:bg-[#1a1a20] hover:border-zinc-700 text-zinc-300 hover:text-white"
                }`}
              >
                <MoreHorizontal className="h-4 w-4" />
              </button>
              <Link
                href="/dashboard/notifications"
                title="Notifications"
                className="relative h-8 w-8 rounded-full border border-zinc-800 bg-[#0d0d10] hover:bg-[#1a1a20] hover:border-zinc-700 text-zinc-300 hover:text-white flex items-center justify-center transition-colors"
              >
                <Bell className="h-4 w-4" />
                {pendingInvitesCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-blue-500 border border-black" />
                )}
              </Link>
            </div>
          )}
        </div>
      </div>
    </aside>
    </>
  );
};

export const Sidebar = ({
  user,
  projects = [],
  collapsed,
  onCollapsedChange,
}: {
  user: SidebarUser | null | undefined;
  projects?: any[];
  collapsed?: boolean;
  onCollapsedChange?: (nextCollapsed: boolean) => void;
}) => (
  <Suspense
    fallback={
      <aside
        className={`${
          collapsed ? "w-0 border-r-0 overflow-hidden" : "w-[300px] border-r border-zinc-800"
        } bg-black hidden md:flex shrink-0 h-screen sticky top-0 z-50`}
      />
    }
  >
    <SidebarInner
      user={user}
      projects={projects}
      collapsed={collapsed}
      onCollapsedChange={onCollapsedChange}
    />
  </Suspense>
);
