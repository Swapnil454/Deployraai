"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  ClipboardList,
  Code2,
  Copy,
  ExternalLink,
  Info,
  LayoutDashboard,
  Lightbulb,
  Menu,
  Moon,
  PanelLeftOpen,
  Search,
  Sun,
  Terminal,
  TriangleAlert,
  X,
} from "lucide-react";
import DeployraLogo from "@/app/components/DeployraLogo";
import Footer from "@/app/components/Footer";
import { useTheme } from "@/app/components/ThemeContext";
import {
  DOC_NAV_GROUPS,
  DOC_PAGES,
  DOC_PAGE_MAP,
  DocCallout,
  DocCodeBlock,
  DocFormExample,
  DocPage,
  DocTable,
  docPageToMarkdown,
} from "@/lib/docsData";

const DOCS_SIDEBAR_STORAGE_KEY = "deployra_docs_sidebar_width_v1";
const DOCS_SIDEBAR_COLLAPSED_KEY = "deployra_docs_sidebar_collapsed_v1";
const DEFAULT_DOCS_SIDEBAR_WIDTH = 330;
const MIN_DOCS_SIDEBAR_WIDTH = 240;
const MAX_DOCS_SIDEBAR_WIDTH = 540;
const COLLAPSE_DRAG_THRESHOLD = 140;

const clampDocsSidebarWidth = (width: number) => {
  const viewportCap =
    typeof window !== "undefined"
      ? Math.max(
          MIN_DOCS_SIDEBAR_WIDTH,
          Math.min(MAX_DOCS_SIDEBAR_WIDTH, Math.floor(window.innerWidth * 0.42))
        )
      : MAX_DOCS_SIDEBAR_WIDTH;
  return Math.min(viewportCap, Math.max(MIN_DOCS_SIDEBAR_WIDTH, Math.round(width)));
};

type SearchFilterKind = "all" | "guides" | "code" | "integrations" | "api";

interface SearchIndexEntry {
  id: string;
  title: string;
  sectionHeading?: string;
  category: string;
  kind: Exclude<SearchFilterKind, "all">;
  href: string;
  dashboardPath?: string;
  lead: string;
  paragraphs: string[];
  steps?: string[];
  bullets?: string[];
  table?: DocTable;
  formExamples?: DocFormExample[];
  codeBlock?: DocCodeBlock;
  callout?: DocCallout;
  searchText: string;
}

function FormExamplesBlock({
  formExamples,
  isLight,
  compact = false,
}: {
  formExamples: DocFormExample[];
  isLight: boolean;
  compact?: boolean;
}) {
  return (
    <div className={compact ? "space-y-3" : "space-y-5 my-5"}>
      {formExamples.map((fe, idx) => (
        <div
          key={`${fe.formName}-${idx}`}
          className={`rounded-2xl border overflow-hidden ${
            isLight
              ? "border-slate-200 bg-slate-50"
              : "border-zinc-800 bg-[#0e0e12]"
          }`}
        >
          <div
            className={`px-4 py-3.5 border-b flex flex-wrap items-center justify-between gap-2 ${
              isLight
                ? "bg-slate-100 border-slate-200"
                : "bg-[#131319] border-zinc-800"
            }`}
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <ClipboardList className="h-4 w-4 text-emerald-400 shrink-0" />
                <span
                  className={`font-semibold ${
                    compact ? "text-[14px]" : "text-[15.5px]"
                  } ${isLight ? "text-slate-950" : "text-white"}`}
                >
                  {fe.formName}
                </span>
              </div>
              <div
                className={`text-[12.5px] mt-0.5 ${
                  isLight ? "text-slate-600" : "text-zinc-400"
                }`}
              >
                Open at: <span className="font-medium">{fe.whereToOpen}</span>
              </div>
            </div>

            <span
              className={`rounded-md border px-2.5 py-0.5 text-[11.5px] font-semibold shrink-0 ${
                isLight
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-emerald-800/70 bg-[#0c1a14] text-emerald-300"
              }`}
            >
              Exact Form Example
            </span>
          </div>

          <div className="px-4 py-3 border-b border-zinc-800/60">
            <p
              className={`${compact ? "text-[13px]" : "text-[14.5px]"} leading-relaxed ${
                isLight ? "text-slate-700" : "text-zinc-300"
              }`}
            >
              {fe.summary}
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr
                  className={`border-b ${
                    isLight
                      ? "border-slate-200 bg-slate-100/70 text-slate-900"
                      : "border-zinc-800 bg-[#121217] text-zinc-200"
                  }`}
                >
                  <th className="px-4 py-2.5 text-[12px] font-semibold uppercase tracking-wider">
                    Field Label (In UI)
                  </th>
                  <th className="px-4 py-2.5 text-[12px] font-semibold uppercase tracking-wider">
                    What to Fill (Plain English)
                  </th>
                  <th className="px-4 py-2.5 text-[12px] font-semibold uppercase tracking-wider">
                    Example Value
                  </th>
                </tr>
              </thead>
              <tbody
                className={`divide-y ${
                  isLight ? "divide-slate-200" : "divide-zinc-800"
                }`}
              >
                {fe.fields.map((row) => (
                  <tr
                    key={row.field}
                    className={
                      isLight ? "hover:bg-slate-100/60" : "hover:bg-[#14141a]"
                    }
                  >
                    <td
                      className={`px-4 py-3 ${
                        compact ? "text-[12.5px]" : "text-[14px]"
                      } font-semibold align-top whitespace-nowrap ${
                        isLight ? "text-slate-900" : "text-white"
                      }`}
                    >
                      {row.field}
                    </td>
                    <td
                      className={`px-4 py-3 ${
                        compact ? "text-[12.5px]" : "text-[14px]"
                      } leading-relaxed align-top ${
                        isLight ? "text-slate-700" : "text-zinc-300"
                      }`}
                    >
                      {row.meaning}
                    </td>
                    <td
                      className={`px-4 py-3 ${
                        compact ? "text-[12px]" : "text-[13.5px]"
                      } font-mono align-top ${
                        isLight ? "text-sky-800" : "text-emerald-300"
                      }`}
                    >
                      {row.example}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div
            className={`px-4 py-3 border-t flex items-start gap-2 ${
              isLight
                ? "bg-slate-100/80 border-slate-200 text-slate-800"
                : "bg-[#111116] border-zinc-800 text-zinc-200"
            }`}
          >
            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
            <span className={compact ? "text-[12.5px]" : "text-[14px]"}>
              {fe.submitNote}
            </span>
          </div>
        </div>
      ))}
    </div>
  );
}

const EXTRA_SEARCH_ENTRIES: SearchIndexEntry[] = [
  {
    id: "provider-github",
    title: "Connect GitHub (OAuth, PR Reviews & Webhooks)",
    category: "PROVIDER INTEGRATIONS",
    kind: "integrations",
    href: "/docs/integrations/github",
    dashboardPath: "/dashboard/settings",
    lead: "Authorize GitHub repositories, automated SDK Setup PRs, branch builds, and verified PR Fix branches.",
    paragraphs: [
      "Open Settings -> Connected Accounts -> Connect GitHub via OAuth. Required for listing private repositories, triggering deployments, running Security Scans on branches, and opening Fix PRs.",
      "Webhooks optionally listen for pull_request opened/synchronize events when enabled per project, plus HMAC-SHA256 verification.",
    ],
    bullets: [
      "Repo & Branch discovery without cloning full git history",
      "1-click Fix PR generation for Agent Code Reviews & Security Ledger findings",
      "Automated SDK Setup PRs for Analytics, Speed Insights & Firewall",
    ],
    searchText:
      "github oauth webhook pull request fix pr repo connect private repository hmac settings",
  },
  {
    id: "provider-vercel",
    title: "Connect Vercel (Frontend Hosting & Env Sync)",
    category: "PROVIDER INTEGRATIONS",
    kind: "integrations",
    href: "/docs/integrations/vercel",
    dashboardPath: "/dashboard/settings",
    lead: "Provision Next.js, React Vite, and static frontends with AES-256 encrypted Vercel Access Tokens.",
    paragraphs: [
      "Generate a scoped Personal Access Token at vercel.com/account/tokens and save it under Settings -> Vercel Integration.",
      "DeployAI creates/updates projects, pushes Frontend + Shared scoped env vars, and reads live build logs and Open Graph metadata automatically.",
    ],
    codeBlock: {
      filename: "Vercel Project Build Defaults",
      language: "json",
      code: `{ "framework": "nextjs | vite", "buildCommand": "npm run build", "outputDirectory": ".next | dist" }`,
    },
    searchText: "vercel access token frontend deploy nextjs vite env sync build logs settings",
  },
  {
    id: "provider-render",
    title: "Connect Render (Backend APIs & Services)",
    category: "PROVIDER INTEGRATIONS",
    kind: "integrations",
    href: "/docs/integrations/render",
    dashboardPath: "/dashboard/settings",
    lead: "Deploy Node.js, Express, Python FastAPI, Go, and background services cleanly with a Render API Key.",
    paragraphs: [
      "Generate an API Key inside Render Account Settings -> API Keys and paste it in DeployAI Settings. Always listen on 0.0.0.0 and process.env.PORT inside your backend server.",
    ],
    codeBlock: {
      filename: "Required Backend Port Binding",
      language: "javascript",
      code: `const port = process.env.PORT || 5000;\napp.listen(port, "0.0.0.0", () => console.log("Listening on", port));`,
    },
    searchText: "render api key backend express fastapi node port 0.0.0.0 service deploy",
  },
  {
    id: "provider-netlify",
    title: "Connect Netlify (Static Sites & SPAs)",
    category: "PROVIDER INTEGRATIONS",
    kind: "integrations",
    href: "/docs/integrations/netlify",
    dashboardPath: "/dashboard/settings",
    lead: "Deploy React, Astro, Vue, and static frontends to Netlify with Personal Access Token authentication.",
    paragraphs: [
      "Generate a Personal Access Token under Netlify User Settings -> Applications -> Personal Access Tokens and paste it into Settings.",
    ],
    searchText: "netlify personal access token frontend static spa build dist",
  },
  {
    id: "provider-railway",
    title: "Connect Railway (Managed Containers & APIs)",
    category: "PROVIDER INTEGRATIONS",
    kind: "integrations",
    href: "/docs/integrations/railway",
    dashboardPath: "/dashboard/settings",
    lead: "Orchestrate Railway backend services, start commands, and runtime variables with an account API Token.",
    paragraphs: [
      "Create an Account Token at railway.app/account/tokens and connect it inside DeployAI Settings for backend/worker deployments.",
    ],
    searchText: "railway token backend container worker api deploy environment",
  },
  {
    id: "provider-cloudflare",
    title: "Connect Cloudflare (Automated DNS & Custom Domains)",
    category: "PROVIDER INTEGRATIONS",
    kind: "integrations",
    href: "/docs/integrations/cloudflare",
    dashboardPath: "/dashboard/domains",
    lead: "Provision CNAME/A/TXT DNS records automatically with a least-privilege Scoped API Token (Zone DNS: Edit, Zone: Read).",
    paragraphs: [
      "Never paste a Global API Key. Create a Scoped Token at dash.cloudflare.com/profile/api-tokens using Edit zone DNS permissions. Keep proxy set to DNS Only (grey cloud) until initial SSL issuance completes.",
    ],
    callout: {
      tone: "warning",
      title: "Required Token Permissions",
      body: "Select Zone -> DNS -> Edit and Zone -> Zone -> Read scoped to your target domain zone.",
    },
    searchText:
      "cloudflare scoped api token dns edit zone read cname a txt ssl proxy grey cloud custom domain",
  },
  {
    id: "uptime-api-mcp-quick",
    title: "Uptime REST API & Streamable HTTP MCP Setup",
    sectionHeading: "Automate Monitors, Incidents, Status Pages & Claude/Cursor MCP",
    category: "RESOURCES & API",
    kind: "api",
    href: "/docs/uptime-api",
    dashboardPath: "/dashboard/uptime-cron/integrations",
    lead: "Use X-API-Key (`dpr_up_...`) over REST, verify HMAC-SHA256 outgoing webhooks, or connect Claude/Cursor to /api/uptime-cron/external/mcp.",
    paragraphs: [
      "Generate scoped keys (`main`, `readonly`, `monitor`) inside Uptime Cron Job -> Integrations & API. All REST routes authenticate with the `X-API-Key` header.",
    ],
    codeBlock: {
      filename: "MCP Server JSON (Claude / Cursor) & REST Example",
      language: "json",
      code: `{
  "mcpServers": {
    "deployai-uptime": {
      "url": "https://your-api.onrender.com/api/uptime-cron/external/mcp",
      "headers": { "X-API-Key": "dpr_up_YOUR_MAIN_KEY" }
    }
  }
}`,
    },
    searchText:
      "uptime api mcp x-api-key dpr_up main readonly monitor webhook hmac sha256 slack discord monitors",
  },
  {
    id: "alert-webhook-integrations",
    title: "Alert, Chat & Incident Integrations (Slack, Discord, Webhook, PagerDuty, ntfy)",
    sectionHeading: "Slack, Discord, Custom Webhooks, Zapier, PagerDuty, Splunk & Push Channels",
    category: "PROVIDER INTEGRATIONS",
    kind: "integrations",
    href: "/docs/integrations#alert-integrations",
    dashboardPath: "/dashboard/uptime-cron/integrations",
    lead: "Route downtime incidents, slow alerts, log rules, and telemetry spikes into Slack, Discord, custom HMAC webhooks, PagerDuty, Splunk, Zapier, Pushover, Pushbullet, or ntfy.",
    paragraphs: [
      "Open Uptime Cron Job -> Integrations & API (or Logs -> Alert Settings) to link chat, push, and on-call incident destinations cleanly.",
    ],
    formExamples: [
      {
        formName: "Connect Chat / Webhook / Incident Integration Modal",
        whereToOpen: "Uptime Cron Job -> Integrations & API -> Click Integration Card",
        summary: "Exact credential inputs accepted across alert & incident connectors:",
        fields: [
          { field: "Slack / Discord Webhook URL", meaning: "Incoming Webhook URL from Slack App or Discord Channel Settings", example: "https://hooks.slack.com/services/T000/B000/XXXX" },
          { field: "Custom Webhook + Signing Secret", meaning: "Any HTTPS POST endpoint + optional secret for `X-Deployra-Signature`", example: "URL: https://api.myapp.com/hooks/uptime · Secret: whsec_prod_123" },
          { field: "PagerDuty Routing Key", meaning: "Events API v2 Integration Key from your PagerDuty Service", example: "32-char PagerDuty Routing Key" },
          { field: "ntfy / Pushover / Splunk HEC", meaning: "Server URL + Topic (`ntfy.sh`), User Key + App Token, or HEC URL + Token", example: "ntfy Server: https://ntfy.sh · Topic: acme-prod-alerts" },
        ],
        submitNote: "Click Save & Test -> DeployAI sends a test notification immediately so you confirm delivery.",
      },
    ],
    searchText:
      "slack discord webhook zapier pagerduty splunk pushover pushbullet ntfy hmac signature alerts notifications integration",
  },
];

function DocsFrame({
  activeSlug,
  rightToc,
  children,
}: {
  activeSlug?: string;
  rightToc?: React.ReactNode;
  children: React.ReactNode;
}) {
  const pathname = usePathname() || "";
  const router = useRouter();
  const { isLight, toggleTheme } = useTheme();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  // Resizable + collapsible desktop sidebar (matching main dashboard Sidebar behavior)
  const [sidebarWidth, setSidebarWidth] = useState<number>(DEFAULT_DOCS_SIDEBAR_WIDTH);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isResizing, setIsResizing] = useState(false);
  const widthRef = useRef<number>(DEFAULT_DOCS_SIDEBAR_WIDTH);
  const collapsedRef = useRef<boolean>(false);

  // Rich Search modal state
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchFilter, setSearchFilter] = useState<SearchFilterKind>("all");
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [copiedSearchCode, setCopiedSearchCode] = useState(false);

  useEffect(() => {
    try {
      const savedWidth = localStorage.getItem(DOCS_SIDEBAR_STORAGE_KEY);
      if (savedWidth) {
        const parsed = Number(savedWidth);
        if (!Number.isNaN(parsed) && parsed >= MIN_DOCS_SIDEBAR_WIDTH) {
          const clamped = clampDocsSidebarWidth(parsed);
          widthRef.current = clamped;
          setSidebarWidth(clamped);
        }
      }
      const savedCollapsed = localStorage.getItem(DOCS_SIDEBAR_COLLAPSED_KEY);
      if (savedCollapsed === "true") {
        collapsedRef.current = true;
        setIsSidebarCollapsed(true);
      }
    } catch {
      // Ignore storage access errors
    }

    const handleWindowResize = () => {
      setSidebarWidth((prev) => {
        const clamped = clampDocsSidebarWidth(prev);
        widthRef.current = clamped;
        return clamped;
      });
    };
    window.addEventListener("resize", handleWindowResize);
    return () => window.removeEventListener("resize", handleWindowResize);
  }, []);

  const toggleSidebarCollapsed = (next?: boolean) => {
    const target = typeof next === "boolean" ? next : !isSidebarCollapsed;
    collapsedRef.current = target;
    setIsSidebarCollapsed(target);
    try {
      localStorage.setItem(DOCS_SIDEBAR_COLLAPSED_KEY, String(target));
    } catch {
      // Ignore storage write errors
    }
  };

  const resetSidebarWidth = () => {
    const clamped = clampDocsSidebarWidth(DEFAULT_DOCS_SIDEBAR_WIDTH);
    toggleSidebarCollapsed(false);
    widthRef.current = clamped;
    setSidebarWidth(clamped);
    try {
      localStorage.setItem(DOCS_SIDEBAR_STORAGE_KEY, String(clamped));
    } catch {
      // Ignore storage write errors
    }
  };

  const startResizing = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    setIsResizing(true);
    document.body.style.userSelect = "none";
    document.body.style.cursor = "col-resize";

    const handlePointerMove = (moveEvent: PointerEvent) => {
      if (moveEvent.clientX < COLLAPSE_DRAG_THRESHOLD) {
        if (!collapsedRef.current) toggleSidebarCollapsed(true);
        return;
      }
      if (collapsedRef.current) toggleSidebarCollapsed(false);
      const nextWidth = clampDocsSidebarWidth(moveEvent.clientX);
      widthRef.current = nextWidth;
      setSidebarWidth(nextWidth);
    };

    const stopResizing = () => {
      setIsResizing(false);
      document.body.style.userSelect = "";
      document.body.style.cursor = "";
      if (!collapsedRef.current) {
        try {
          localStorage.setItem(DOCS_SIDEBAR_STORAGE_KEY, String(widthRef.current));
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

  // Build deep section-level search index across all guides + code + tables + callouts + providers + API
  const allSearchEntries = useMemo<SearchIndexEntry[]>(() => {
    const entries: SearchIndexEntry[] = [];

    for (const p of DOC_PAGES) {
      const baseHref = p.slug === "introduction" ? "/docs" : `/docs/${p.slug}`;
      entries.push({
        id: `page-${p.slug}`,
        title: p.title,
        category: p.category,
        kind: "guides",
        href: baseHref,
        dashboardPath: p.dashboardPath,
        lead: p.lead,
        paragraphs: [p.lead],
        bullets: p.youWillLearn,
        searchText: `${p.title} ${p.category} ${p.lead} ${p.youWillLearn.join(" ")}`.toLowerCase(),
      });

      for (const sec of p.sections) {
        const tableText = sec.table
          ? `${sec.table.headers.join(" ")} ${sec.table.rows.map((r) => r.join(" ")).join(" ")}`
          : "";
        const codeText = sec.codeBlock
          ? `${sec.codeBlock.filename || ""} ${sec.codeBlock.code}`
          : "";
        const calloutText = sec.callout ? `${sec.callout.title} ${sec.callout.body}` : "";
        const formsText = (sec.formExamples || [])
          .map(
            (fe) =>
              `${fe.formName} ${fe.whereToOpen} ${fe.summary} ${fe.submitNote} ${fe.fields
                .map((f) => `${f.field} ${f.meaning} ${f.example}`)
                .join(" ")}`
          )
          .join(" ");

        entries.push({
          id: `sec-${p.slug}-${sec.id}`,
          title: p.title,
          sectionHeading: sec.heading,
          category: p.category,
          kind: sec.codeBlock ? "code" : "guides",
          href: `${baseHref}#${sec.id}`,
          dashboardPath: p.dashboardPath,
          lead: sec.paragraphs[0] || p.lead,
          paragraphs: sec.paragraphs,
          steps: sec.steps,
          bullets: sec.bullets,
          table: sec.table,
          formExamples: sec.formExamples,
          codeBlock: sec.codeBlock,
          callout: sec.callout,
          searchText: `${p.title} ${sec.heading} ${(sec.keywords || []).join(" ")} ${sec.paragraphs.join(" ")} ${(sec.steps || []).join(" ")} ${(sec.bullets || []).join(" ")} ${tableText} ${formsText} ${codeText} ${calloutText}`.toLowerCase(),
        });
      }
    }

    entries.push(...EXTRA_SEARCH_ENTRIES);
    return entries;
  }, []);

  const searchResults = useMemo(() => {
    const pool =
      searchFilter === "all"
        ? allSearchEntries
        : allSearchEntries.filter((item) => item.kind === searchFilter);

    const raw = searchQuery.trim().toLowerCase();
    if (!raw) return pool.slice(0, 14);

    const terms = raw.split(/\s+/).filter(Boolean);
    const scored = pool
      .map((item) => {
        if (!terms.every((t) => item.searchText.includes(t))) return null;
        let score = 0;
        const headingLow = (item.sectionHeading || "").toLowerCase();
        const titleLow = item.title.toLowerCase();
        for (const t of terms) {
          if (titleLow.includes(t)) score += 10;
          if (headingLow.includes(t)) score += 12;
          if (item.codeBlock && item.codeBlock.code.toLowerCase().includes(t)) score += 4;
          if (item.callout && item.callout.body.toLowerCase().includes(t)) score += 3;
          score += 1;
        }
        return { item, score };
      })
      .filter((x): x is { item: SearchIndexEntry; score: number } => Boolean(x))
      .sort((a, b) => b.score - a.score)
      .slice(0, 24)
      .map((x) => x.item);

    return scored;
  }, [allSearchEntries, searchQuery, searchFilter]);

  useEffect(() => {
    setSelectedIdx(0);
    setCopiedSearchCode(false);
  }, [searchQuery, searchFilter, searchOpen]);

  const activeSearchEntry = searchResults[selectedIdx] || searchResults[0] || null;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((v) => !v);
      } else if (searchOpen && e.key === "Escape") {
        setSearchOpen(false);
      } else if (searchOpen && e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIdx((prev) =>
          searchResults.length === 0 ? 0 : (prev + 1) % searchResults.length
        );
      } else if (searchOpen && e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIdx((prev) =>
          searchResults.length === 0
            ? 0
            : (prev - 1 + searchResults.length) % searchResults.length
        );
      } else if (searchOpen && e.key === "Enter" && activeSearchEntry) {
        e.preventDefault();
        setSearchOpen(false);
        router.push(activeSearchEntry.href);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [searchOpen, searchResults, activeSearchEntry, router]);

  const toggleGroup = (title: string) => {
    setCollapsedGroups((prev) => ({ ...prev, [title]: !prev[title] }));
  };

  const isIntegrationsTab = pathname.startsWith("/docs/integrations");
  const isUptimeApiTab = pathname.startsWith("/docs/uptime-api");
  const activeAsideWidth = isSidebarCollapsed ? 0 : sidebarWidth;

  const orderedNavGroups = useMemo(() => {
    if (isIntegrationsTab) {
      return [
        ...DOC_NAV_GROUPS.filter((g) => g.groupTitle === "PROVIDER INTEGRATIONS"),
        ...DOC_NAV_GROUPS.filter((g) => g.groupTitle === "RESOURCES & API"),
        ...DOC_NAV_GROUPS.filter(
          (g) => g.groupTitle !== "PROVIDER INTEGRATIONS" && g.groupTitle !== "RESOURCES & API"
        ),
      ];
    }
    if (isUptimeApiTab) {
      return [
        ...DOC_NAV_GROUPS.filter((g) => g.groupTitle === "RESOURCES & API"),
        ...DOC_NAV_GROUPS.filter((g) => g.groupTitle === "PROVIDER INTEGRATIONS"),
        ...DOC_NAV_GROUPS.filter(
          (g) => g.groupTitle !== "RESOURCES & API" && g.groupTitle !== "PROVIDER INTEGRATIONS"
        ),
      ];
    }
    return DOC_NAV_GROUPS;
  }, [isIntegrationsTab, isUptimeApiTab]);

  const renderSidebarNav = () => (
    <nav className="py-5 px-3.5 space-y-6">
      {(isIntegrationsTab || isUptimeApiTab) && (
        <div className="px-1 pb-1">
          <Link
            href="/docs"
            onClick={() => setMobileNavOpen(false)}
            className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-[13.5px] font-medium transition-colors ${
              isLight
                ? "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 hover:text-slate-950"
                : "border-zinc-800 bg-[#0e0e12] text-zinc-300 hover:bg-[#16161b] hover:text-white"
            }`}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Platform Guides</span>
          </Link>
        </div>
      )}
      {orderedNavGroups.map((group) => {
        const isGroupCollapsed = Boolean(collapsedGroups[group.groupTitle]);
        return (
          <div key={group.groupTitle} className="space-y-1">
            <button
              type="button"
              onClick={() => toggleGroup(group.groupTitle)}
              className={`w-full flex items-center justify-between px-3 py-1.5 text-[12.5px] font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                isLight
                  ? "text-slate-500 hover:text-slate-950"
                  : "text-zinc-400 hover:text-white"
              }`}
            >
              <span>{group.groupTitle}</span>
              {isGroupCollapsed ? (
                <ChevronRight className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </button>

            {!isGroupCollapsed && (
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const targetHref =
                    item.href ||
                    (item.slug === "introduction" ? "/docs" : `/docs/${item.slug}`);
                  const isActive = item.href
                    ? pathname === item.href
                    : item.slug === activeSlug;
                  return (
                    <Link
                      key={item.slug}
                      href={targetHref}
                      onClick={() => setMobileNavOpen(false)}
                      className={`flex items-center justify-between rounded-lg px-3.5 py-2.5 text-[15px] transition-colors ${
                        isActive
                          ? isLight
                            ? "bg-slate-100 text-slate-950 font-semibold border border-slate-200"
                            : "bg-[#16161b] text-white font-semibold border border-zinc-800"
                          : isLight
                            ? "text-slate-700 hover:bg-slate-50 hover:text-slate-950 font-medium"
                            : "text-zinc-300 hover:bg-[#0f0f13] hover:text-white font-medium"
                      }`}
                    >
                      <span className="truncate">{item.title}</span>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );

  return (
    <div
      className={`min-h-screen flex flex-col font-sans antialiased transition-colors ${
        isLight ? "bg-white text-slate-900" : "bg-black text-zinc-100"
      }`}
    >
      {/* Edge-to-Edge DeployAI Top Header */}
      <header
        className={`sticky top-0 z-40 h-[66px] border-b transition-colors ${
          isLight
            ? "bg-white border-slate-200 text-slate-900"
            : "bg-black border-zinc-800 text-white"
        }`}
      >
        <div className="w-full h-full px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen((v) => !v)}
              aria-label="Toggle docs navigation"
              className={`lg:hidden p-2 rounded-lg border ${
                isLight
                  ? "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                  : "border-zinc-800 bg-[#111116] text-zinc-200 hover:bg-[#1a1a22]"
              }`}
            >
              {mobileNavOpen ? <X className="h-4.5 w-4.5" /> : <Menu className="h-4.5 w-4.5" />}
            </button>

            <Link href="/" className="flex items-center gap-2.5">
              <DeployraLogo size="sm" />
            </Link>
            <Link
              href="/docs"
              className={`rounded-md px-2.5 py-1 text-[12.5px] font-semibold border transition-colors ${
                isLight
                  ? "border-slate-200 bg-slate-50 text-slate-700 hover:text-slate-950"
                  : "border-zinc-800 bg-[#121216] text-zinc-200 hover:text-white"
              }`}
            >
              Docs
            </Link>
          </div>

          <button
            type="button"
            onClick={() => {
              setSearchOpen(true);
              setSearchQuery("");
            }}
            className={`hidden sm:flex flex-1 max-w-lg items-center justify-between gap-3 rounded-xl px-4 h-10 border text-[14.5px] transition-colors cursor-pointer ${
              isLight
                ? "border-slate-200 bg-slate-50 text-slate-500 hover:border-slate-300"
                : "border-zinc-800 bg-[#0e0e12] text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
            }`}
          >
            <span className="flex items-center gap-2.5 truncate">
              <Search className="h-4 w-4 shrink-0" />
              <span className="truncate">Search guides, SDK snippets, errors, WAF rules, APIs...</span>
            </span>
            <span className="flex items-center gap-1 shrink-0">
              <kbd
                className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${
                  isLight
                    ? "bg-white border border-slate-200 text-slate-600"
                    : "border border-zinc-700 bg-[#16161b] text-zinc-300"
                }`}
              >
                Ctrl
              </kbd>
              <kbd
                className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${
                  isLight
                    ? "bg-white border border-slate-200 text-slate-600"
                    : "border border-zinc-700 bg-[#16161b] text-zinc-300"
                }`}
              >
                K
              </kbd>
            </span>
          </button>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <Link
              href="/docs"
              className={`hidden md:inline-flex px-3.5 py-1.5 rounded-lg text-[14.5px] font-medium transition-colors ${
                !isIntegrationsTab && !isUptimeApiTab
                  ? isLight
                    ? "bg-slate-100 text-slate-950 font-semibold border border-slate-200"
                    : "bg-[#16161b] text-white font-semibold border border-zinc-800"
                  : isLight
                    ? "text-slate-700 hover:bg-slate-50"
                    : "text-zinc-300 hover:bg-[#121216] hover:text-white"
              }`}
            >
              Guides
            </Link>
            <Link
              href="/docs/integrations"
              className={`hidden md:inline-flex px-3.5 py-1.5 rounded-lg text-[14.5px] font-medium transition-colors ${
                isIntegrationsTab
                  ? isLight
                    ? "bg-slate-100 text-slate-950 font-semibold border border-slate-200"
                    : "bg-[#16161b] text-white font-semibold border border-zinc-800"
                  : isLight
                    ? "text-slate-700 hover:bg-slate-50"
                    : "text-zinc-300 hover:bg-[#121216] hover:text-white"
              }`}
            >
              Integrations
            </Link>
            <Link
              href="/docs/uptime-api"
              className={`hidden md:inline-flex px-3.5 py-1.5 rounded-lg text-[14.5px] font-medium transition-colors ${
                isUptimeApiTab
                  ? isLight
                    ? "bg-slate-100 text-slate-950 font-semibold border border-slate-200"
                    : "bg-[#16161b] text-white font-semibold border border-zinc-800"
                  : isLight
                    ? "text-slate-700 hover:bg-slate-50"
                    : "text-zinc-300 hover:bg-[#121216] hover:text-white"
              }`}
            >
              API &amp; MCP
            </Link>
            <Link
              href="/dashboard/projects"
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-[14px] font-semibold transition-colors ${
                isLight
                  ? "bg-slate-900 text-white hover:bg-slate-800"
                  : "bg-white text-black hover:bg-zinc-200"
              }`}
            >
              <LayoutDashboard className="h-4 w-4" />
              <span className="hidden sm:inline">Dashboard</span>
            </Link>

            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Search docs"
              className={`sm:hidden p-2 rounded-lg border ${
                isLight
                  ? "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                  : "border-zinc-800 bg-[#121216] text-zinc-200 hover:bg-[#1a1a22]"
              }`}
            >
              <Search className="h-4.5 w-4.5" />
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isLight ? "Switch to Dark Mode" : "Switch to Light Mode"}
              title={isLight ? "Switch to Dark Mode" : "Switch to Light Mode"}
              className={`p-2 rounded-lg border transition-colors cursor-pointer ${
                isLight
                  ? "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                  : "border-zinc-800 bg-[#121216] text-zinc-200 hover:bg-[#1a1a22] hover:text-white"
              }`}
            >
              {isLight ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div
          className={`lg:hidden border-b max-h-[75vh] overflow-y-auto sidebar-scrollbar ${
            isLight ? "bg-white border-slate-200" : "bg-black border-zinc-800"
          }`}
        >
          {renderSidebarNav()}
        </div>
      )}

      {/* Full-Width 3-Column Documentation Layout (Maximized Flush-Left Resizable Sidebar) */}
      <div className="flex-1 w-full flex relative">
        <div
          style={{ width: activeAsideWidth }}
          className={`hidden lg:block shrink-0 sticky top-[66px] h-[calc(100vh-66px)] relative group/sidebar ${
            isResizing ? "transition-none" : "transition-[width] duration-150"
          }`}
        >
          <aside
            className={`w-full h-full overflow-y-auto sidebar-scrollbar ${
              isSidebarCollapsed
                ? "opacity-0 pointer-events-none border-r-0"
                : isLight
                  ? "bg-white border-r border-slate-200"
                  : "bg-black border-r border-zinc-800"
            }`}
          >
            {renderSidebarNav()}
          </aside>

          {/* Draggable Right Border Line + Hover Collapse/Expand Circle */}
          {!isSidebarCollapsed && (
            <div className="absolute -right-[14px] inset-y-0 w-[28px] z-30 group/rail pointer-events-none select-none">
              <div
                role="separator"
                aria-orientation="vertical"
                aria-label="Resize documentation sidebar"
                aria-valuenow={activeAsideWidth}
                aria-valuemin={MIN_DOCS_SIDEBAR_WIDTH}
                aria-valuemax={MAX_DOCS_SIDEBAR_WIDTH}
                tabIndex={0}
                onPointerDown={startResizing}
                onDoubleClick={resetSidebarWidth}
                onKeyDown={(e) => {
                  if (e.key === "ArrowRight") {
                    e.preventDefault();
                    const next = clampDocsSidebarWidth(sidebarWidth + 16);
                    widthRef.current = next;
                    setSidebarWidth(next);
                    localStorage.setItem(DOCS_SIDEBAR_STORAGE_KEY, String(next));
                  } else if (e.key === "ArrowLeft") {
                    e.preventDefault();
                    const next = clampDocsSidebarWidth(sidebarWidth - 16);
                    widthRef.current = next;
                    setSidebarWidth(next);
                    localStorage.setItem(DOCS_SIDEBAR_STORAGE_KEY, String(next));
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
                      ? isLight
                        ? "bg-slate-400"
                        : "bg-zinc-600"
                      : isLight
                        ? "bg-transparent group-hover/rail:bg-slate-300"
                        : "bg-transparent group-hover/rail:bg-zinc-700"
                  }`}
                />
              </div>

              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => toggleSidebarCollapsed(true)}
                title="Collapse sidebar"
                className={`pointer-events-auto absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-40 h-7 w-7 rounded-full border flex items-center justify-center transition-all duration-150 shadow-lg cursor-pointer ${
                  isLight
                    ? "border-slate-300 bg-white hover:bg-slate-100 text-slate-600 hover:text-slate-950"
                    : "border-zinc-700 bg-[#141418] hover:bg-[#222229] hover:border-zinc-500 text-zinc-300 hover:text-white"
                } ${
                  isResizing
                    ? "opacity-0 scale-95"
                    : "opacity-0 scale-95 group-hover/rail:opacity-100 group-hover/rail:scale-100 focus-visible:opacity-100 focus-visible:scale-100"
                }`}
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>

        {/* Floating Expand Button if User Collapsed Sidebar */}
        {isSidebarCollapsed && (
          <button
            type="button"
            onClick={() => toggleSidebarCollapsed(false)}
            title="Expand documentation sidebar"
            className={`hidden lg:inline-flex items-center gap-1.5 fixed left-4 top-[82px] z-30 rounded-lg border px-3 py-1.5 text-[13px] font-medium shadow-lg transition-colors cursor-pointer ${
              isLight
                ? "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                : "border-zinc-800 bg-[#111116] text-zinc-200 hover:bg-[#191922]"
            }`}
          >
            <PanelLeftOpen className="h-4 w-4" />
            <span>Menu</span>
          </button>
        )}

        <main id="top" className="flex-1 min-w-0 px-6 sm:px-12 lg:px-16 py-9 sm:py-11">
          {children}
        </main>

        {rightToc}
      </div>

      <Footer />

      {/* Deep Search + Inline Needed Info Modal */}
      {searchOpen && (
        <div
          onClick={() => setSearchOpen(false)}
          className="fixed inset-0 z-50 bg-black/80 flex items-start justify-center pt-12 sm:pt-16 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-5xl rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[82vh] ${
              isLight
                ? "bg-white border-slate-200 text-slate-900"
                : "bg-[#0d0d11] border-zinc-800 text-white"
            }`}
          >
            {/* Modal Search Bar */}
            <div
              className={`flex items-center gap-3 px-4 h-14 border-b shrink-0 ${
                isLight ? "border-slate-200 bg-white" : "border-zinc-800 bg-black"
              }`}
            >
              <Search className="h-5 w-5 text-zinc-400 shrink-0" />
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search any feature, error, command, env var, WAF rule, sandbox, or API..."
                className="flex-1 bg-transparent text-[15.5px] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                className="text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Category Filter Pills */}
            <div
              className={`flex items-center gap-2 px-4 py-2.5 border-b overflow-x-auto shrink-0 ${
                isLight ? "border-slate-200 bg-slate-50" : "border-zinc-800 bg-[#0b0b0e]"
              }`}
            >
              {(
                [
                  { id: "all", label: "All Info" },
                  { id: "guides", label: "Feature Guides" },
                  { id: "code", label: "Code & Examples" },
                  { id: "integrations", label: "Integrations" },
                  { id: "api", label: "API & MCP" },
                ] as { id: SearchFilterKind; label: string }[]
              ).map((tab) => {
                const active = searchFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSearchFilter(tab.id)}
                    className={`rounded-lg px-3 py-1 text-[13px] font-medium transition-colors cursor-pointer shrink-0 ${
                      active
                        ? isLight
                          ? "bg-slate-900 text-white"
                          : "bg-white text-black font-semibold"
                        : isLight
                          ? "bg-white border border-slate-200 text-slate-700 hover:bg-slate-100"
                          : "bg-[#141419] border border-zinc-800 text-zinc-300 hover:text-white"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
              <span className="ml-auto text-[12px] text-zinc-500 hidden sm:inline">
                ↑↓ navigate · Enter open section
              </span>
            </div>

            {/* 2-Column Split: Matches List + Needed Info Instant Preview */}
            <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12 overflow-hidden">
              {/* Left Result List */}
              <div
                className={`md:col-span-5 overflow-y-auto sidebar-scrollbar p-2.5 space-y-1.5 border-b md:border-b-0 md:border-r max-h-[38vh] md:max-h-none ${
                  isLight ? "border-slate-200" : "border-zinc-800"
                }`}
              >
                {searchResults.length === 0 ? (
                  <div className="py-12 px-4 text-center text-[14.5px] text-zinc-400">
                    No matching documentation sections found. Try searching `CORS`, `Auto-Inject`, `WAF`, `LCP`, `Sandbox`, `DNS`, or `MCP`.
                  </div>
                ) : (
                  searchResults.map((item, idx) => {
                    const isSelected = idx === selectedIdx;
                    return (
                      <Link
                        key={item.id}
                        href={item.href}
                        onMouseEnter={() => {
                          setSelectedIdx(idx);
                          setCopiedSearchCode(false);
                        }}
                        onClick={() => setSearchOpen(false)}
                        className={`block rounded-xl px-3.5 py-2.5 border transition-colors ${
                          isSelected
                            ? isLight
                              ? "bg-slate-100 border-slate-300 text-slate-950"
                              : "bg-[#16161c] border-zinc-700 text-white"
                            : isLight
                              ? "border-transparent hover:bg-slate-50"
                              : "border-transparent hover:bg-[#121217]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-sky-400 truncate">
                            {item.category}
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {item.formExamples && item.formExamples.length > 0 && (
                              <span
                                className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10.5px] font-semibold border shrink-0 ${
                                  isLight
                                    ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                    : "border-emerald-800/70 bg-[#0c1a14] text-emerald-300"
                                }`}
                              >
                                <ClipboardList className="h-3 w-3" />
                                Form Guide
                              </span>
                            )}
                            {item.codeBlock && (
                              <span
                                className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10.5px] font-semibold border shrink-0 ${
                                  isLight
                                    ? "border-slate-200 bg-white text-slate-600"
                                    : "border-zinc-700 bg-[#111115] text-zinc-300"
                                }`}
                              >
                                <Code2 className="h-3 w-3" />
                                Code
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="text-[14.5px] font-semibold mt-0.5 leading-snug">
                          {item.sectionHeading ? item.sectionHeading : item.title}
                        </div>
                        {item.sectionHeading && (
                          <div className="text-[12.5px] text-zinc-400 truncate">
                            in {item.title}
                          </div>
                        )}
                        <div className="text-[13px] text-zinc-400 line-clamp-2 mt-1">
                          {item.lead}
                        </div>
                      </Link>
                    );
                  })
                )}
              </div>

              {/* Right Quick-Info Preview Pane */}
              <div className="md:col-span-7 overflow-y-auto sidebar-scrollbar p-5 space-y-4">
                {activeSearchEntry ? (
                  <>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="text-[11.5px] font-bold uppercase tracking-wider text-sky-400">
                          {activeSearchEntry.title}
                        </div>
                        <h3 className="text-[20px] font-bold leading-snug">
                          {activeSearchEntry.sectionHeading || activeSearchEntry.title}
                        </h3>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {activeSearchEntry.dashboardPath && (
                          <Link
                            href={activeSearchEntry.dashboardPath}
                            onClick={() => setSearchOpen(false)}
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[12.5px] font-medium transition-colors ${
                              isLight
                                ? "border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100"
                                : "border-zinc-700 bg-[#141419] text-zinc-200 hover:bg-[#1d1d24]"
                            }`}
                          >
                            <span>Open Feature</span>
                            <ExternalLink className="h-3.5 w-3.5" />
                          </Link>
                        )}
                        <Link
                          href={activeSearchEntry.href}
                          onClick={() => setSearchOpen(false)}
                          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12.5px] font-semibold transition-colors ${
                            isLight
                              ? "bg-slate-900 text-white hover:bg-slate-800"
                              : "bg-white text-black hover:bg-zinc-200"
                          }`}
                        >
                          <span>Go to Section</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </div>
                    </div>

                    <div className="space-y-2.5">
                      {activeSearchEntry.paragraphs.map((p, i) => (
                        <p
                          key={i}
                          className={`text-[14.5px] leading-relaxed ${
                            isLight ? "text-slate-700" : "text-zinc-200"
                          }`}
                        >
                          {p}
                        </p>
                      ))}
                    </div>

                    {activeSearchEntry.steps && activeSearchEntry.steps.length > 0 && (
                      <ol className="space-y-2 pt-1">
                        {activeSearchEntry.steps.map((st, i) => (
                          <li key={i} className="flex items-start gap-2.5 text-[13.5px] leading-relaxed">
                            <span
                              className={`mt-0.5 h-5 w-5 rounded-full border text-[11px] font-bold flex items-center justify-center shrink-0 ${
                                isLight
                                  ? "border-slate-300 bg-slate-100 text-slate-800"
                                  : "border-zinc-700 bg-[#17171d] text-white"
                              }`}
                            >
                              {i + 1}
                            </span>
                            <span className={isLight ? "text-slate-700" : "text-zinc-200"}>{st}</span>
                          </li>
                        ))}
                      </ol>
                    )}

                    {activeSearchEntry.bullets && activeSearchEntry.bullets.length > 0 && (
                      <ul className="space-y-1.5 pt-1">
                        {activeSearchEntry.bullets.map((b, i) => (
                          <li
                            key={i}
                            className={`flex items-start gap-2.5 text-[13.5px] leading-relaxed ${
                              isLight ? "text-slate-700" : "text-zinc-300"
                            }`}
                          >
                            <span className="mt-2 h-1.5 w-1.5 rounded-full bg-emerald-400 shrink-0" />
                            <span>{b}</span>
                          </li>
                        ))}
                      </ul>
                    )}

                    {activeSearchEntry.table && (
                      <div
                        className={`rounded-xl border overflow-x-auto ${
                          isLight ? "border-slate-200 bg-slate-50" : "border-zinc-800 bg-[#121216]"
                        }`}
                      >
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr
                              className={`border-b ${
                                isLight
                                  ? "border-slate-200 bg-slate-100 text-slate-900"
                                  : "border-zinc-800 bg-[#17171d] text-white"
                              }`}
                            >
                              {activeSearchEntry.table.headers.map((h) => (
                                <th key={h} className="px-3 py-2 text-[12px] font-semibold">
                                  {h}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody
                            className={`divide-y ${
                              isLight ? "divide-slate-200" : "divide-zinc-800"
                            }`}
                          >
                            {activeSearchEntry.table.rows.slice(0, 6).map((row, rIdx) => (
                              <tr key={rIdx}>
                                {row.map((cell, cIdx) => (
                                  <td
                                    key={cIdx}
                                    className={`px-3 py-2 text-[12.5px] ${
                                      cIdx === 0
                                        ? isLight
                                          ? "font-semibold text-slate-900"
                                          : "font-semibold text-white"
                                        : isLight
                                          ? "text-slate-700"
                                          : "text-zinc-300"
                                    }`}
                                  >
                                    {cell}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {activeSearchEntry.formExamples && activeSearchEntry.formExamples.length > 0 && (
                      <FormExamplesBlock
                        formExamples={activeSearchEntry.formExamples}
                        isLight={isLight}
                        compact={true}
                      />
                    )}

                    {activeSearchEntry.codeBlock && (
                      <div
                        className={`rounded-xl border overflow-hidden ${
                          isLight
                            ? "border-slate-200 bg-slate-50"
                            : "border-zinc-800 bg-[#09090b]"
                        }`}
                      >
                        <div
                          className={`px-3.5 py-2 border-b flex items-center justify-between text-[12.5px] font-medium ${
                            isLight
                              ? "bg-slate-100 border-slate-200 text-slate-700"
                              : "bg-[#141418] border-zinc-800 text-zinc-200"
                          }`}
                        >
                          <span className="flex items-center gap-1.5">
                            <Terminal className="h-3.5 w-3.5" />
                            {activeSearchEntry.codeBlock.filename ||
                              activeSearchEntry.codeBlock.language}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(
                                activeSearchEntry.codeBlock!.code
                              );
                              setCopiedSearchCode(true);
                              setTimeout(() => setCopiedSearchCode(false), 1500);
                            }}
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[12px] cursor-pointer ${
                              isLight ? "hover:bg-slate-200" : "hover:bg-[#1f1f27]"
                            }`}
                          >
                            {copiedSearchCode ? (
                              <>
                                <Check className="h-3.5 w-3.5 text-emerald-400" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3.5 w-3.5" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                        </div>
                        <pre
                          className={`p-3.5 font-mono text-[13px] leading-relaxed overflow-x-auto ${
                            isLight ? "text-slate-800" : "text-zinc-100"
                          }`}
                        >
                          <code>{activeSearchEntry.codeBlock.code}</code>
                        </pre>
                      </div>
                    )}

                    {activeSearchEntry.callout && (
                      <div
                        className={`rounded-xl border p-4 flex items-start gap-3 ${
                          isLight
                            ? "bg-slate-50 border-slate-200 text-slate-900"
                            : "bg-[#111116] border-zinc-800 text-zinc-100"
                        }`}
                      >
                        {activeSearchEntry.callout.tone === "warning" ? (
                          <TriangleAlert className="h-4.5 w-4.5 text-amber-400 shrink-0 mt-0.5" />
                        ) : activeSearchEntry.callout.tone === "tip" ? (
                          <Lightbulb className="h-4.5 w-4.5 text-emerald-400 shrink-0 mt-0.5" />
                        ) : (
                          <Info className="h-4.5 w-4.5 text-sky-400 shrink-0 mt-0.5" />
                        )}
                        <div className="space-y-1">
                          <div className="text-[14px] font-semibold">
                            {activeSearchEntry.callout.title}
                          </div>
                          <p className="text-[13.5px] leading-relaxed text-zinc-400">
                            {activeSearchEntry.callout.body}
                          </p>
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="h-full flex items-center justify-center text-zinc-500 text-[14px]">
                    Select a matching result on the left to inspect commands, examples, and steps.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function DocsRightToc({
  sections,
}: {
  sections?: { id: string; heading: string }[];
}) {
  const pathname = usePathname() || "";
  const { isLight } = useTheme();
  const [activeId, setActiveId] = useState<string>("overview");
  const [autoSections, setAutoSections] = useState<{ id: string; heading: string }[]>([]);

  useEffect(() => {
    if (sections && sections.length > 0) return;
    if (typeof window === "undefined") return;
    const scanDom = () => {
      const mainEl = document.getElementById("top");
      if (!mainEl) return;
      const nodes = Array.from(mainEl.querySelectorAll("[data-toc-heading]")) as HTMLElement[];
      const mapped = nodes
        .map((el) => ({
          id: el.id,
          heading: el.getAttribute("data-toc-heading") || "",
        }))
        .filter((x) => x.id && x.heading);
      setAutoSections(mapped);
    };
    const timer = setTimeout(scanDom, 30);
    return () => clearTimeout(timer);
  }, [sections, pathname]);

  const effectiveSections = sections && sections.length > 0 ? sections : autoSections;

  useEffect(() => {
    setActiveId("overview");
    if (typeof window === "undefined" || effectiveSections.length === 0) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActiveId(entry.target.id);
            break;
          }
        }
      },
      { rootMargin: "-90px 0px -65% 0px", threshold: 0.01 }
    );
    for (const sec of effectiveSections) {
      const el = document.getElementById(sec.id);
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, [effectiveSections]);

  return (
    <aside className="hidden xl:block w-[265px] shrink-0 sticky top-[66px] h-[calc(100vh-66px)] overflow-y-auto sidebar-scrollbar py-9 pr-6">
      <div className="space-y-3">
        <p
          className={`px-3 text-[12px] font-bold uppercase tracking-wider ${
            isLight ? "text-slate-500" : "text-zinc-400"
          }`}
        >
          ON THIS PAGE
        </p>
        <div className="space-y-1">
          <a
            href="#top"
            onClick={() => setActiveId("overview")}
            className={`block rounded-lg px-3.5 py-2 text-[14px] transition-colors ${
              activeId === "overview"
                ? isLight
                  ? "bg-slate-100 text-slate-950 font-semibold border border-slate-200"
                  : "bg-[#16161b] text-white font-semibold border border-zinc-800"
                : isLight
                  ? "text-slate-600 hover:text-slate-950"
                  : "text-zinc-400 hover:text-white"
            }`}
          >
            Overview
          </a>

          {effectiveSections.map((sec) => {
            const isSecActive = activeId === sec.id;
            return (
              <a
                key={sec.id}
                href={`#${sec.id}`}
                onClick={() => setActiveId(sec.id)}
                className={`block rounded-lg px-3.5 py-2 text-[14px] transition-colors leading-snug ${
                  isSecActive
                    ? isLight
                      ? "bg-slate-100 text-slate-950 font-semibold border border-slate-200"
                      : "bg-[#16161b] text-white font-semibold border border-zinc-800"
                    : isLight
                      ? "text-slate-600 hover:text-slate-950"
                      : "text-zinc-400 hover:text-white"
                }`}
              >
                {sec.heading}
              </a>
            );
          })}
        </div>
      </div>
    </aside>
  );
}

export function DocsIntegrationsFrame({
  tocSections,
  children,
}: {
  tocSections?: { id: string; heading: string }[];
  children: React.ReactNode;
}) {
  return (
    <DocsFrame rightToc={<DocsRightToc sections={tocSections} />}>
      <div className="max-w-4xl mx-auto">{children}</div>
    </DocsFrame>
  );
}

export function DocsPortalShell({ doc }: { doc: DocPage }) {
  const { isLight } = useTheme();
  const [copiedPage, setCopiedPage] = useState(false);
  const [copiedCodeId, setCopiedCodeId] = useState<string | null>(null);
  const [activeSectionId, setActiveSectionId] = useState<string>("overview");

  useEffect(() => {
    setActiveSectionId("overview");
    if (typeof window === "undefined") return;
    const ids = doc.sections.map((s) => s.id);
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActiveSectionId(entry.target.id);
            break;
          }
        }
      },
      { rootMargin: "-90px 0px -65% 0px", threshold: 0.01 }
    );
    for (const id of ids) {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, [doc]);

  const orderedIndex = useMemo(
    () => DOC_PAGES.findIndex((p) => p.slug === doc.slug),
    [doc.slug]
  );
  const prevDoc = orderedIndex > 0 ? DOC_PAGES[orderedIndex - 1] : null;
  const nextDoc =
    orderedIndex >= 0 && orderedIndex < DOC_PAGES.length - 1
      ? DOC_PAGES[orderedIndex + 1]
      : null;

  const handleCopyPage = () => {
    navigator.clipboard.writeText(docPageToMarkdown(doc));
    setCopiedPage(true);
    setTimeout(() => setCopiedPage(false), 1800);
  };

  const handleCopyCode = (id: string, code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCodeId(id);
    setTimeout(() => setCopiedCodeId(null), 1600);
  };

  const rightToc = (
    <aside className="hidden xl:block w-[265px] shrink-0 sticky top-[66px] h-[calc(100vh-66px)] overflow-y-auto sidebar-scrollbar py-9 pr-6">
      <div className="space-y-3">
        <p
          className={`px-3 text-[12px] font-bold uppercase tracking-wider ${
            isLight ? "text-slate-500" : "text-zinc-400"
          }`}
        >
          ON THIS PAGE
        </p>
        <div className="space-y-1">
          <a
            href="#top"
            onClick={() => setActiveSectionId("overview")}
            className={`block rounded-lg px-3.5 py-2 text-[14px] transition-colors ${
              activeSectionId === "overview"
                ? isLight
                  ? "bg-slate-100 text-slate-950 font-semibold border border-slate-200"
                  : "bg-[#16161b] text-white font-semibold border border-zinc-800"
                : isLight
                  ? "text-slate-600 hover:text-slate-950"
                  : "text-zinc-400 hover:text-white"
            }`}
          >
            Overview
          </a>

          {doc.sections.map((sec) => {
            const isSecActive = activeSectionId === sec.id;
            return (
              <a
                key={sec.id}
                href={`#${sec.id}`}
                onClick={() => setActiveSectionId(sec.id)}
                className={`block rounded-lg px-3.5 py-2 text-[14px] transition-colors leading-snug ${
                  isSecActive
                    ? isLight
                      ? "bg-slate-100 text-slate-950 font-semibold border border-slate-200"
                      : "bg-[#16161b] text-white font-semibold border border-zinc-800"
                    : isLight
                      ? "text-slate-600 hover:text-slate-950"
                      : "text-zinc-400 hover:text-white"
                }`}
              >
                {sec.heading}
              </a>
            );
          })}
        </div>
      </div>
    </aside>
  );

  return (
    <DocsFrame activeSlug={doc.slug} rightToc={rightToc}>
      <div className="max-w-4xl mx-auto space-y-9">
        {/* Breadcrumb + Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            className={`inline-flex items-center gap-1.5 text-[13px] font-bold tracking-wider uppercase ${
              isLight ? "text-sky-700" : "text-sky-400"
            }`}
          >
            <span>{doc.breadcrumbGroup}</span>
            <ChevronRight className="h-4 w-4" />
            <span>{doc.title}</span>
          </div>

          <div className="flex items-center gap-2.5">
            {doc.dashboardPath && (
              <Link
                href={doc.dashboardPath}
                className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-[14px] font-medium transition-colors ${
                  isLight
                    ? "border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100"
                    : "border-zinc-800 bg-[#121216] text-zinc-100 hover:bg-[#1a1a20]"
                }`}
              >
                <span>Open Feature</span>
                <ExternalLink className="h-4 w-4" />
              </Link>
            )}

            <button
              type="button"
              onClick={handleCopyPage}
              className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-[14px] font-medium transition-colors cursor-pointer ${
                isLight
                  ? "border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100"
                  : "border-zinc-800 bg-[#121216] text-zinc-100 hover:bg-[#1a1a20]"
              }`}
            >
              {copiedPage ? (
                <>
                  <Check className="h-4 w-4 text-emerald-400" />
                  <span>Copied Markdown</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  <span>Copy page</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Title & Lead */}
        <div className="space-y-4">
          <h1
            className={`text-[36px] sm:text-[44px] font-bold tracking-tight leading-tight ${
              isLight ? "text-slate-950" : "text-white"
            }`}
          >
            {doc.title}
          </h1>
          <p
            className={`text-[19px] sm:text-[20.5px] leading-[1.65] ${
              isLight ? "text-slate-700" : "text-zinc-200"
            }`}
          >
            {doc.lead}
          </p>
        </div>

        {/* "You will learn" Box */}
        <div
          className={`rounded-2xl border p-6 sm:p-7 ${
            isLight
              ? "bg-slate-50 border-slate-200"
              : "bg-[#0e0e12] border-zinc-800"
          }`}
        >
          <h2
            className={`text-[21px] font-semibold mb-4 ${
              isLight ? "text-slate-950" : "text-white"
            }`}
          >
            You will learn
          </h2>
          <ul className="space-y-2.5">
            {doc.youWillLearn.map((item, idx) => (
              <li key={idx} className="flex items-start gap-3 text-[16.5px] leading-relaxed">
                <span
                  className={`mt-2.5 h-2 w-2 rounded-full shrink-0 ${
                    isLight ? "bg-sky-600" : "bg-emerald-400"
                  }`}
                />
                <span className={isLight ? "text-slate-700" : "text-zinc-200"}>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Detailed Feature Sections */}
        <div className="space-y-12">
          {doc.sections.map((section, sIdx) => (
            <section key={section.id} id={section.id} className="scroll-mt-24 space-y-4.5">
              <h2
                className={`text-[26px] sm:text-[30px] font-semibold tracking-tight pt-2 ${
                  isLight ? "text-slate-950" : "text-white"
                }`}
              >
                {section.heading}
              </h2>

              {section.paragraphs.map((p, pIdx) => (
                <p
                  key={pIdx}
                  className={`text-[17px] leading-[1.8] whitespace-pre-line ${
                    isLight ? "text-slate-700" : "text-zinc-200"
                  }`}
                >
                  {p}
                </p>
              ))}

              {section.steps && section.steps.length > 0 && (
                <ol className="space-y-3 pt-1">
                  {section.steps.map((st, idx) => (
                    <li
                      key={idx}
                      className={`flex items-start gap-3.5 rounded-xl border p-4 text-[16px] leading-[1.7] ${
                        isLight
                          ? "bg-slate-50 border-slate-200 text-slate-800"
                          : "bg-[#0e0e12] border-zinc-800 text-zinc-200"
                      }`}
                    >
                      <span
                        className={`mt-0.5 h-6 w-6 rounded-full border text-[12.5px] font-bold flex items-center justify-center shrink-0 ${
                          isLight
                            ? "border-slate-300 bg-white text-slate-900"
                            : "border-zinc-700 bg-[#16161c] text-white"
                        }`}
                      >
                        {idx + 1}
                      </span>
                      <span>{st}</span>
                    </li>
                  ))}
                </ol>
              )}

              {section.bullets && section.bullets.length > 0 && (
                <ul className="space-y-3 pl-1 pt-1">
                  {section.bullets.map((b, bIdx) => (
                    <li
                      key={bIdx}
                      className={`flex items-start gap-3 text-[16.5px] leading-[1.75] ${
                        isLight ? "text-slate-700" : "text-zinc-200"
                      }`}
                    >
                      <span
                        className={`mt-2.5 h-1.5 w-1.5 rounded-full shrink-0 ${
                          isLight ? "bg-slate-400" : "bg-sky-400"
                        }`}
                      />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              )}

              {section.table && (
                <div
                  className={`rounded-2xl border overflow-x-auto my-5 ${
                    isLight ? "border-slate-200 bg-slate-50" : "border-zinc-800 bg-[#0e0e12]"
                  }`}
                >
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr
                        className={`border-b ${
                          isLight
                            ? "border-slate-200 bg-slate-100 text-slate-900"
                            : "border-zinc-800 bg-[#141419] text-white"
                        }`}
                      >
                        {section.table.headers.map((h) => (
                          <th key={h} className="px-4 py-3 text-[13.5px] font-semibold uppercase tracking-wider">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody
                      className={`divide-y ${
                        isLight ? "divide-slate-200" : "divide-zinc-800"
                      }`}
                    >
                      {section.table.rows.map((row, rIdx) => (
                        <tr key={rIdx} className={isLight ? "hover:bg-slate-100/60" : "hover:bg-[#141419]"}>
                          {row.map((cell, cIdx) => (
                            <td
                              key={cIdx}
                              className={`px-4 py-3.5 text-[14.5px] leading-relaxed ${
                                cIdx === 0
                                  ? isLight
                                    ? "font-semibold text-slate-900"
                                    : "font-semibold text-white"
                                  : isLight
                                    ? "text-slate-700"
                                    : "text-zinc-300"
                              }`}
                            >
                              {cell}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {section.formExamples && section.formExamples.length > 0 && (
                <FormExamplesBlock
                  formExamples={section.formExamples}
                  isLight={isLight}
                />
              )}

              {section.codeBlock && (
                <div
                  className={`rounded-2xl border overflow-hidden my-5 ${
                    isLight
                      ? "border-slate-200 bg-slate-50"
                      : "border-zinc-800 bg-[#0b0b0e]"
                  }`}
                >
                  <div
                    className={`px-4 py-3 border-b flex items-center justify-between gap-2 text-[14px] font-medium ${
                      isLight
                        ? "bg-slate-100 border-slate-200 text-slate-700"
                        : "bg-[#121217] border-zinc-800 text-zinc-200"
                    }`}
                  >
                    <span>{section.codeBlock.filename || section.codeBlock.language}</span>
                    <button
                      type="button"
                      onClick={() => handleCopyCode(`${sIdx}-${section.id}`, section.codeBlock!.code)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-[13px] font-medium transition-colors cursor-pointer ${
                        isLight
                          ? "hover:bg-slate-200 text-slate-700"
                          : "hover:bg-[#1c1c23] text-zinc-200"
                      }`}
                    >
                      {copiedCodeId === `${sIdx}-${section.id}` ? (
                        <>
                          <Check className="h-4 w-4 text-emerald-400" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-4 w-4" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                  <pre
                    className={`p-5 font-mono text-[14.5px] sm:text-[15px] leading-relaxed overflow-x-auto ${
                      isLight ? "text-slate-800" : "text-zinc-100"
                    }`}
                  >
                    <code>{section.codeBlock.code}</code>
                  </pre>
                </div>
              )}

              {section.callout && (
                <div
                  className={`rounded-2xl border p-5 sm:p-6 flex items-start gap-4 ${
                    section.callout.tone === "warning"
                      ? isLight
                        ? "bg-amber-50 border-amber-200 text-amber-950"
                        : "bg-[#12100d] border-amber-700/60 text-amber-100"
                      : section.callout.tone === "tip"
                        ? isLight
                          ? "bg-emerald-50 border-emerald-200 text-emerald-950"
                          : "bg-[#0d1411] border-emerald-700/60 text-emerald-100"
                        : isLight
                          ? "bg-slate-50 border-slate-200 text-slate-900"
                          : "bg-[#0e0e12] border-zinc-800 text-zinc-100"
                  }`}
                >
                  <div className="mt-0.5 shrink-0">
                    {section.callout.tone === "warning" ? (
                      <TriangleAlert className="h-5 w-5 text-amber-400" />
                    ) : section.callout.tone === "tip" ? (
                      <Lightbulb className="h-5 w-5 text-emerald-400" />
                    ) : (
                      <Info className="h-5 w-5 text-sky-400" />
                    )}
                  </div>
                  <div className="space-y-1.5">
                    <div className="text-[16.5px] font-semibold">{section.callout.title}</div>
                    <p className="text-[15.5px] leading-relaxed opacity-95">{section.callout.body}</p>
                  </div>
                </div>
              )}
            </section>
          ))}
        </div>

        {/* Previous / Next Pagination Boxes */}
        <div
          className={`pt-8 mt-10 border-t grid grid-cols-1 sm:grid-cols-2 gap-4 ${
            isLight ? "border-slate-200" : "border-zinc-800"
          }`}
        >
          {prevDoc ? (
            <Link
              href={prevDoc.slug === "introduction" ? "/docs" : `/docs/${prevDoc.slug}`}
              className={`rounded-2xl border p-5 transition-colors flex items-center justify-between gap-3 ${
                isLight
                  ? "border-slate-200 hover:border-slate-300 bg-slate-50"
                  : "border-zinc-800 hover:border-zinc-700 bg-[#0e0e12]"
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[12.5px] font-semibold uppercase tracking-wider text-zinc-400">
                  <ArrowLeft className="h-4 w-4" />
                  <span>Previous</span>
                </div>
                <div
                  className={`text-[17px] font-semibold truncate mt-1 ${
                    isLight ? "text-slate-950" : "text-white"
                  }`}
                >
                  {prevDoc.title}
                </div>
              </div>
            </Link>
          ) : (
            <div />
          )}

          {nextDoc && (
            <Link
              href={`/docs/${nextDoc.slug}`}
              className={`rounded-2xl border p-5 transition-colors flex items-center justify-end text-right gap-3 ${
                isLight
                  ? "border-slate-200 hover:border-slate-300 bg-slate-50"
                  : "border-zinc-800 hover:border-zinc-700 bg-[#0e0e12]"
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center justify-end gap-1.5 text-[12.5px] font-semibold uppercase tracking-wider text-zinc-400">
                  <span>Next</span>
                  <ArrowRight className="h-4 w-4" />
                </div>
                <div
                  className={`text-[17px] font-semibold truncate mt-1 ${
                    isLight ? "text-slate-950" : "text-white"
                  }`}
                >
                  {nextDoc.title}
                </div>
              </div>
            </Link>
          )}
        </div>
      </div>
    </DocsFrame>
  );
}

export function getDocPageOrDefault(slug?: string): DocPage {
  if (slug && DOC_PAGE_MAP.has(slug)) {
    return DOC_PAGE_MAP.get(slug)!;
  }
  return DOC_PAGES[0];
}
