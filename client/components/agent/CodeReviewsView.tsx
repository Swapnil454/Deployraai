"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Bot,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  ExternalLink,
  GitBranch,
  GitMerge,
  GitPullRequest,
  Loader2,
  MessageSquare,
  RefreshCw,
  Search,
  Settings2,
  ShieldCheck,
  Sparkles,
  Wrench,
  X,
} from "lucide-react";

interface Finding {
  findingId: string;
  filePath: string;
  startLine: number;
  endLine: number;
  severity: "critical" | "high" | "medium" | "low";
  category: "security" | "bug" | "framework" | "performance" | "env";
  title: string;
  explanation: string;
  originalCode: string;
  suggestedCode: string;
  diffPreview?: string;
  validationStatus: "verified" | "unverified" | "rejected";
  validationChecks?: string[];
  validationDetails?: string;
  postedToGithub?: boolean;
  appliedPrUrl?: string | null;
}

interface FileWalkthroughItem {
  filePath: string;
  changeType: string;
  status: "clean" | "note" | "warning" | "risk";
  summary: string;
  keyChanges?: string[];
  riskNotes?: string;
}

interface AuditCheckItem {
  category: string;
  status: "pass" | "warning" | "fail";
  detail: string;
}

interface ReviewRecord {
  _id: string;
  status: string;
  frameworkDetected?: string;
  verdict?: "safe_to_merge" | "needs_attention" | "changes_requested";
  summary: string;
  architectureImpact?: string;
  riskScore: number;
  riskBreakdown?: {
    security?: number;
    reliability?: number;
    performance?: number;
    maintainability?: number;
  };
  auditChecks?: AuditCheckItem[];
  fileWalkthrough?: FileWalkthroughItem[];
  testingRecommendations?: string[];
  filesAnalyzedCount: number;
  findings: Finding[];
  rejectedFindingsCount?: number;
  postedReviewUrl?: string | null;
  postedToGithubAt?: string | null;
  tokensUsed?: number;
  modelUsed?: string | null;
  durationMs?: number;
  createdAt?: string;
}

interface PrReviewListItem {
  projectId: string;
  projectName: string;
  repoFullName: string;
  prNumber: number;
  prTitle: string;
  prUrl: string;
  prState: "open" | "closed" | "merged";
  authorLogin: string;
  authorAvatarUrl?: string;
  headBranch: string;
  baseBranch: string;
  headSha: string;
  updatedAt: string;
  review: ReviewRecord | null;
  staleReview?: boolean;
  autoReviewEnabled?: boolean;
}

const SEVERITY_BADGE: Record<string, string> = {
  critical: "border-red-800/80 bg-red-950/60 text-red-200",
  high: "border-orange-800/80 bg-orange-950/50 text-orange-200",
  medium: "border-amber-800/70 bg-amber-950/40 text-amber-200",
  low: "border-zinc-700 bg-[#1a1a22] text-zinc-300",
};

function formatRelativeDate(iso?: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function CodeReviewsView({ projectId }: { projectId?: string }) {
  const [items, setItems] = useState<PrReviewListItem[]>([]);
  const [authors, setAuthors] = useState<string[]>([]);
  const [summary, setSummary] = useState({
    openCount: 0,
    closedCount: 0,
    reviewedCount: 0,
    verifiedFindingsCount: 0,
    fixPrsCount: 0,
  });
  const [githubConnected, setGithubConnected] = useState(true);
  const [loading, setLoading] = useState(true);

  const [stateFilter, setStateFilter] = useState<"open" | "closed" | "all">("open");
  const [searchQuery, setSearchQuery] = useState("");
  const [authorFilter, setAuthorFilter] = useState("all");

  const [expandedPrKey, setExpandedPrKey] = useState<string | null>(null);
  const [runningKey, setRunningKey] = useState<string | null>(null);
  const [postingId, setPostingId] = useState<string | null>(null);
  const [applyingFindingId, setApplyingFindingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [banner, setBanner] = useState<{ type: "success" | "error"; text: string; url?: string } | null>(null);

  // Webhook Automation Settings Modal (available when projectId is set)
  const [isConfigOpen, setIsConfigOpen] = useState(false);
  const [configLoading, setConfigLoading] = useState(false);
  const [configSaving, setConfigSaving] = useState(false);
  const [autoReviewEnabled, setAutoReviewEnabled] = useState(false);
  const [autoPostToGithub, setAutoPostToGithub] = useState(false);
  const [reviewFocus, setReviewFocus] = useState<string[]>(["security", "bug", "framework", "env"]);
  const [webhookUrl, setWebhookUrl] = useState("");
  const [isLocalhost, setIsLocalhost] = useState(false);
  const [webhookId, setWebhookId] = useState<number | null>(null);

  const fetchReviews = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const params = new URLSearchParams();
        if (projectId) params.set("projectId", projectId);
        params.set("state", stateFilter);

        const res = await fetch(
          `${process.env.NEXT_PUBLIC_API_URL || ""}/api/agent/reviews?${params.toString()}`,
          { credentials: "include" }
        );
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to load code reviews");

        setItems(Array.isArray(data.items) ? data.items : []);
        setAuthors(Array.isArray(data.authors) ? data.authors : []);
        setGithubConnected(data.githubConnected !== false);
        if (data.summary) setSummary(data.summary);

        // Auto-expand first reviewed PR if nothing expanded yet
        if (!expandedPrKey && Array.isArray(data.items)) {
          const firstReviewed = data.items.find((i: PrReviewListItem) => i.review);
          if (firstReviewed) {
            setExpandedPrKey(`${firstReviewed.projectId}:${firstReviewed.prNumber}`);
          }
        }
      } catch (err: any) {
        setBanner({ type: "error", text: err.message });
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [projectId, stateFilter]
  );

  useEffect(() => {
    fetchReviews();
  }, [fetchReviews]);

  const openWebhookConfigModal = async () => {
    if (!projectId) return;
    setIsConfigOpen(true);
    setConfigLoading(true);
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || ""}/api/agent/config/${projectId}`, {
        credentials: "include",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load config");
      setAutoReviewEnabled(Boolean(data.config?.autoReviewEnabled));
      setAutoPostToGithub(Boolean(data.config?.autoPostToGithub));
      setReviewFocus(data.config?.reviewFocus || ["security", "bug", "framework", "env"]);
      setWebhookUrl(data.webhookUrl || "");
      setIsLocalhost(Boolean(data.isLocalhost));
      setWebhookId(data.config?.githubWebhookId || null);
    } catch (err: any) {
      setBanner({ type: "error", text: err.message });
    } finally {
      setConfigLoading(false);
    }
  };

  const handleSaveConfig = async () => {
    if (!projectId) return;
    setConfigSaving(true);
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || ""}/api/agent/config/${projectId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ autoReviewEnabled, autoPostToGithub, reviewFocus }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save config");
      setWebhookId(data.config?.githubWebhookId || null);
      setIsConfigOpen(false);
      setBanner({
        type: "success",
        text: data.webhookWarning || "Saved GitHub PR Auto-Review settings.",
      });
      fetchReviews(true);
    } catch (err: any) {
      setBanner({ type: "error", text: err.message });
    } finally {
      setConfigSaving(false);
    }
  };

  const handleRunReview = async (item: PrReviewListItem, force = false) => {
    const key = `${item.projectId}:${item.prNumber}`;
    setRunningKey(key);
    setBanner(null);
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || ""}/api/agent/reviews/${item.projectId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ prNumber: item.prNumber, force }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "PR review failed");

      setExpandedPrKey(key);
      const count = data.review?.findings?.length || 0;
      setBanner({
        type: "success",
        text: `Reviewed PR #${item.prNumber} — ${count} validated suggestion${count === 1 ? "" : "s"} found.`,
      });
      await fetchReviews(true);
    } catch (err: any) {
      setBanner({ type: "error", text: err.message });
    } finally {
      setRunningKey(null);
    }
  };

  const handlePostToGithub = async (item: PrReviewListItem) => {
    if (!item.review?._id) return;
    setPostingId(item.review._id);
    try {
      const res = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL || ""}/api/agent/reviews/${item.projectId}/${item.review._id}/post-github`,
        { method: "POST", credentials: "include" }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to post to GitHub");
      setBanner({
        type: "success",
        text: `Posted validated inline suggestions to PR #${item.prNumber} on GitHub.`,
        url: data.review?.postedReviewUrl || item.prUrl,
      });
      await fetchReviews(true);
    } catch (err: any) {
      setBanner({ type: "error", text: err.message });
    } finally {
      setPostingId(null);
    }
  };

  const handleApplyFixPr = async (item: PrReviewListItem, finding: Finding) => {
    if (!item.review?._id) return;
    setApplyingFindingId(finding.findingId);
    try {
      const res = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL || ""}/api/agent/reviews/${item.projectId}/${item.review._id}/apply-fix`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ findingId: finding.findingId }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create Fix PR");
      setBanner({
        type: "success",
        text: `Opened verified Fix PR for "${finding.title}".`,
        url: data.prUrl,
      });
      await fetchReviews(true);
    } catch (err: any) {
      setBanner({ type: "error", text: err.message });
    } finally {
      setApplyingFindingId(null);
    }
  };

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (authorFilter !== "all" && item.authorLogin !== authorFilter) return false;
      if (q) {
        return (
          item.prTitle.toLowerCase().includes(q) ||
          item.projectName.toLowerCase().includes(q) ||
          String(item.prNumber).includes(q) ||
          item.authorLogin.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [items, searchQuery, authorFilter]);

  return (
    <div className="min-h-screen bg-black text-zinc-100 font-sans">
      <div className="max-w-[1440px] mx-auto px-5 sm:px-8 py-7 space-y-6">
        {/* Top Heading */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 xl:gap-4">
          <div className="min-w-0">
            <h1 className="text-[24px] xl:text-[28px] font-semibold text-white tracking-tight">Code Reviews</h1>
            <p className="text-[13.5px] xl:text-[15px] text-zinc-400 mt-1">
              Validated security &amp; framework reviews for your GitHub pull requests and deployment fixes.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-nowrap shrink-0">
            <Link
              href={projectId ? `/dashboard/agent/chat?projectId=${projectId}` : "/dashboard/agent/chat"}
              className="h-9 xl:h-10 px-3 xl:px-3.5 rounded-lg border border-zinc-700 bg-[#18181f] hover:bg-[#22222b] text-[12.5px] xl:text-[13.5px] font-medium text-zinc-100 flex items-center gap-1.5 xl:gap-2 whitespace-nowrap transition-colors"
            >
              <MessageSquare className="h-4 w-4 text-zinc-300 shrink-0" />
              Open Agent Chat
            </Link>
            {projectId && (
              <button
                type="button"
                onClick={openWebhookConfigModal}
                className="h-9 xl:h-10 px-3 xl:px-3.5 rounded-lg border border-zinc-700 bg-[#18181f] hover:bg-[#22222b] text-[12.5px] xl:text-[13.5px] font-medium text-zinc-100 flex items-center gap-1.5 xl:gap-2 whitespace-nowrap transition-colors"
              >
                <Settings2 className="h-4 w-4 text-zinc-300 shrink-0" />
                Webhook Auto-Review
              </button>
            )}
            <button
              type="button"
              onClick={() => fetchReviews(false)}
              title="Refresh"
              aria-label="Refresh"
              className="h-9 w-9 xl:h-10 xl:w-10 rounded-lg border border-zinc-700 bg-[#18181f] hover:bg-[#22222b] text-zinc-100 flex items-center justify-center shrink-0 transition-colors"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>

        {/* Compact Summary Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: "Reviewed PRs", value: summary.reviewedCount },
            { label: "Validated Patches", value: summary.verifiedFindingsCount },
            { label: "Open PRs Tracked", value: summary.openCount },
            { label: "Deployment Fix PRs", value: summary.fixPrsCount },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-xl border border-zinc-800 bg-[#111115] px-4 py-3 flex items-center justify-between"
            >
              <span className="text-[13px] font-medium text-zinc-400">{stat.label}</span>
              <span className="text-[20px] font-semibold text-white">{stat.value}</span>
            </div>
          ))}
        </div>

        {banner && (
          <div
            className={`rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-[14px] ${
              banner.type === "error"
                ? "border-red-900/70 bg-red-950/45 text-red-200"
                : "border-emerald-900/70 bg-emerald-950/35 text-emerald-200"
            }`}
          >
            <span>{banner.text}</span>
            <div className="flex items-center gap-3">
              {banner.url && (
                <a
                  href={banner.url}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-1 rounded-md bg-white text-black text-[12.5px] font-semibold hover:bg-zinc-200 inline-flex items-center gap-1.5"
                >
                  Open on GitHub
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
              <button type="button" onClick={() => setBanner(null)} className="text-zinc-400 hover:text-white text-[13px]">
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* Filter Bar (matching Vercel Code Reviews) */}
        <div className="flex flex-col md:flex-row md:items-center gap-2.5">
          <div className="inline-flex rounded-lg border border-zinc-800 bg-[#111115] p-1 shrink-0">
            {[
              { id: "open", label: "Open" },
              { id: "closed", label: "Closed" },
              { id: "all", label: "All" },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStateFilter(tab.id as any)}
                className={`px-3.5 py-1.5 rounded-md text-[13.5px] font-medium transition-colors ${
                  stateFilter === tab.id ? "bg-[#22222b] text-white" : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative flex-1">
            <Search className="h-4 w-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search pull requests, repositories, or PR numbers..."
              className="w-full h-11 rounded-lg border border-zinc-800 bg-[#141418] pl-10 pr-4 text-[14.5px] text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-600"
            />
          </div>

          <select
            value={authorFilter}
            onChange={(e) => setAuthorFilter(e.target.value)}
            className="h-11 rounded-lg border border-zinc-800 bg-[#141418] px-3.5 text-[14px] font-medium text-zinc-100 focus:outline-none focus:border-zinc-600 md:w-48"
          >
            <option value="all">All Authors</option>
            {authors.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </div>

        {/* Pull Requests List */}
        {loading ? (
          <div className="rounded-xl border border-zinc-800 bg-[#111115] py-16 flex flex-col items-center justify-center gap-3">
            <Loader2 className="h-6 w-6 text-zinc-400 animate-spin" />
            <span className="text-[14.5px] text-zinc-400">Loading pull requests across your repositories...</span>
          </div>
        ) : !githubConnected ? (
          <div className="rounded-xl border border-zinc-800 bg-[#111115] py-14 px-6 text-center space-y-3">
            <GitPullRequest className="h-8 w-8 text-zinc-400 mx-auto" />
            <h3 className="text-[17px] font-semibold text-white">Connect GitHub to Review PRs</h3>
            <p className="text-[14px] text-zinc-400 max-w-md mx-auto">
              Connect your GitHub account in Settings so DeployAI Agent can read pull requests, run syntax-verified reviews, and post inline code suggestions.
            </p>
            <Link
              href="/dashboard/settings"
              className="inline-flex h-10 px-4 rounded-lg bg-white text-black text-[14px] font-semibold items-center"
            >
              Go to Settings
            </Link>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="rounded-xl border border-zinc-800 bg-[#111115] py-16 px-6 text-center space-y-2.5">
            <GitPullRequest className="h-7 w-7 text-zinc-500 mx-auto" />
            <h3 className="text-[17px] font-semibold text-white">No pull requests match this view</h3>
            <p className="text-[14px] text-zinc-400 max-w-lg mx-auto">
              Switch between Open / Closed / All PRs, or trigger a manual review on any pull request as soon as it opens.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredItems.map((item) => {
              const prKey = `${item.projectId}:${item.prNumber}`;
              const isExpanded = expandedPrKey === prKey;
              const isRunning = runningKey === prKey;
              const review = item.review;
              const verifiedCount = (review?.findings || []).filter(
                (f) => f.validationStatus === "verified"
              ).length;

              return (
                <div key={prKey} className="rounded-xl border border-zinc-800 bg-[#111115] overflow-hidden">
                  {/* PR Summary Header */}
                  <div className="p-4 sm:px-5 sm:py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-[#141419]">
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => setExpandedPrKey(isExpanded ? null : prKey)}
                          className="text-zinc-400 hover:text-white"
                          title={isExpanded ? "Collapse" : "Expand details"}
                        >
                          {isExpanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                        </button>

                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[12px] font-semibold ${
                            item.prState === "open"
                              ? "bg-emerald-950/70 border border-emerald-800/80 text-emerald-300"
                              : item.prState === "merged"
                                ? "bg-violet-950/70 border border-violet-800/80 text-violet-300"
                                : "bg-zinc-900 border border-zinc-700 text-zinc-300"
                          }`}
                        >
                          {item.prState === "merged" ? (
                            <GitMerge className="h-3 w-3" />
                          ) : (
                            <GitPullRequest className="h-3 w-3" />
                          )}
                          <span className="capitalize">{item.prState}</span>
                        </span>

                        <span className="text-[15.5px] font-semibold text-white truncate">
                          {item.prTitle}
                        </span>
                        <a
                          href={item.prUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[13.5px] text-zinc-400 hover:text-white inline-flex items-center gap-1"
                        >
                          #{item.prNumber}
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 text-[13px] text-zinc-400 pl-6">
                        <span className="text-zinc-200 font-medium">{item.projectName}</span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1 text-zinc-300">
                          <GitBranch className="h-3.5 w-3.5 text-zinc-500" />
                          {item.headBranch} → {item.baseBranch}
                        </span>
                        <span>·</span>
                        <span>by {item.authorLogin}</span>
                        {item.updatedAt && (
                          <>
                            <span>·</span>
                            <span>{formatRelativeDate(item.updatedAt)}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 pl-6 lg:pl-0 shrink-0">
                      {review && (
                        <>
                          <span className="px-2.5 py-1 rounded-md border border-zinc-800 bg-[#18181f] text-[12.5px] font-medium text-zinc-200">
                            Risk {review.riskScore}/100
                          </span>
                          <span className="px-2.5 py-1 rounded-md border border-emerald-900/70 bg-emerald-950/40 text-[12.5px] font-medium text-emerald-300 inline-flex items-center gap-1.5">
                            <ShieldCheck className="h-3.5 w-3.5" />
                            {verifiedCount} Verified
                          </span>
                          {review.status === "completed" && !review.postedReviewUrl && (
                            <button
                              type="button"
                              onClick={() => handlePostToGithub(item)}
                              disabled={postingId === review._id}
                              className="h-9 px-3 rounded-lg border border-zinc-700 bg-[#1c1c24] hover:bg-[#252531] text-[13px] font-medium text-white flex items-center gap-1.5 transition-colors disabled:opacity-50"
                            >
                              {postingId === review._id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <ExternalLink className="h-3.5 w-3.5" />
                              )}
                              Post to GitHub
                            </button>
                          )}
                          {review.postedReviewUrl && (
                            <a
                              href={review.postedReviewUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="h-9 px-3 rounded-lg border border-zinc-800 bg-[#18181f] text-[12.5px] font-medium text-zinc-300 hover:text-white inline-flex items-center gap-1.5"
                            >
                              <Check className="h-3.5 w-3.5 text-emerald-400" />
                              Posted
                            </a>
                          )}
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() => handleRunReview(item, Boolean(review))}
                        disabled={isRunning}
                        className={`h-9 px-3.5 rounded-lg text-[13.5px] font-semibold flex items-center gap-2 transition-colors disabled:opacity-50 ${
                          review && !item.staleReview
                            ? "border border-zinc-700 bg-[#18181f] hover:bg-[#22222c] text-zinc-200"
                            : "bg-white hover:bg-zinc-200 text-black"
                        }`}
                      >
                        {isRunning ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="h-3.5 w-3.5" />
                        )}
                        {isRunning
                          ? "Reviewing..."
                          : review && !item.staleReview
                            ? "Re-review"
                            : "Review PR"}
                      </button>
                    </div>
                  </div>

                  {/* Expanded Review Content */}
                  {isExpanded && (
                    <div className="border-t border-zinc-800 p-5 space-y-5 bg-[#0d0d11]">
                      {!review ? (
                        <div className="rounded-lg border border-zinc-800 bg-[#141418] p-6 text-center space-y-2">
                          <p className="text-[14.5px] text-zinc-200 font-medium">
                            This pull request has not been reviewed by DeployAI Agent yet.
                          </p>
                          <p className="text-[13px] text-zinc-400">
                            Click &ldquo;Review PR&rdquo; above to run multi-pass security, framework, and syntax-verified diff analysis.
                          </p>
                        </div>
                      ) : (
                        <>
                          {/* Verdict + Risk Breakdown + Executive Summary */}
                          <div className="rounded-xl border border-zinc-800 bg-[#131318] p-5 space-y-4">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <div className="flex flex-wrap items-center gap-2.5 text-[15px] font-semibold text-white">
                                <Bot className="h-4 w-4 text-zinc-300" />
                                <span>DeployAI Deep Code Review</span>
                                {review.frameworkDetected && (
                                  <span className="px-2.5 py-0.5 rounded-md bg-[#1d1d26] border border-zinc-700 text-[12px] font-medium text-zinc-200">
                                    {review.frameworkDetected}
                                  </span>
                                )}
                                <span
                                  className={`px-2.5 py-0.5 rounded-full border text-[12px] font-semibold ${
                                    review.verdict === "changes_requested"
                                      ? "border-red-800/80 bg-red-950/60 text-red-200"
                                      : review.verdict === "needs_attention"
                                        ? "border-amber-800/80 bg-amber-950/50 text-amber-200"
                                        : "border-emerald-800/80 bg-emerald-950/50 text-emerald-300"
                                  }`}
                                >
                                  {review.verdict === "changes_requested"
                                    ? "Changes Requested"
                                    : review.verdict === "needs_attention"
                                      ? "Needs Attention"
                                      : "Safe to Merge"}
                                </span>
                              </div>
                              <div className="text-[13px] text-zinc-400">
                                {review.filesAnalyzedCount} files analyzed
                                {review.durationMs ? ` · ${(review.durationMs / 1000).toFixed(1)}s` : ""}
                                {(review.rejectedFindingsCount || 0) > 0
                                  ? ` · ${review.rejectedFindingsCount} unverified filtered out`
                                  : ""}
                              </div>
                            </div>

                            <p className="text-[14.5px] text-zinc-200 leading-relaxed">{review.summary}</p>

                            {review.architectureImpact && (
                              <div className="rounded-lg border border-zinc-800 bg-[#0e0e13] p-3.5 space-y-1">
                                <div className="text-[12.5px] font-semibold uppercase tracking-wide text-zinc-400">
                                  Architecture &amp; Runtime Impact
                                </div>
                                <p className="text-[13.5px] text-zinc-300 leading-relaxed">
                                  {review.architectureImpact}
                                </p>
                              </div>
                            )}

                            {review.riskBreakdown && (
                              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                                {[
                                  { label: "Security Risk", value: review.riskBreakdown.security ?? 0 },
                                  { label: "Reliability Risk", value: review.riskBreakdown.reliability ?? 0 },
                                  { label: "Performance Risk", value: review.riskBreakdown.performance ?? 0 },
                                  { label: "Maintainability Risk", value: review.riskBreakdown.maintainability ?? 0 },
                                ].map((m) => (
                                  <div
                                    key={m.label}
                                    className="rounded-lg border border-zinc-800/90 bg-[#101014] px-3 py-2.5 space-y-1.5"
                                  >
                                    <div className="flex items-center justify-between text-[12px]">
                                      <span className="text-zinc-400">{m.label}</span>
                                      <span className="text-zinc-100 font-semibold">{m.value}/100</span>
                                    </div>
                                    <div className="h-1.5 rounded-full bg-zinc-800 overflow-hidden">
                                      <div
                                        style={{ width: `${Math.max(4, m.value)}%` }}
                                        className={`h-full rounded-full ${
                                          m.value >= 60
                                            ? "bg-red-400"
                                            : m.value >= 30
                                              ? "bg-amber-400"
                                              : "bg-emerald-400"
                                        }`}
                                      />
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>

                          {/* 5-Category Engineering Audit Checklist */}
                          {review.auditChecks && review.auditChecks.length > 0 && (
                            <div className="rounded-xl border border-zinc-800 bg-[#121216] p-4 space-y-3">
                              <div className="text-[14px] font-semibold text-white">
                                Engineering &amp; Security Audit Checklist
                              </div>
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                                {review.auditChecks.map((chk, idx) => (
                                  <div
                                    key={`${chk.category}-${idx}`}
                                    className="rounded-lg border border-zinc-800 bg-[#16161c] p-3 flex items-start gap-2.5"
                                  >
                                    <span
                                      className={`mt-0.5 px-2 py-0.5 rounded text-[11px] font-semibold uppercase shrink-0 border ${
                                        chk.status === "fail"
                                          ? "border-red-800/80 bg-red-950/60 text-red-200"
                                          : chk.status === "warning"
                                            ? "border-amber-800/80 bg-amber-950/50 text-amber-200"
                                            : "border-emerald-800/80 bg-emerald-950/50 text-emerald-300"
                                      }`}
                                    >
                                      {chk.status}
                                    </span>
                                    <div className="min-w-0">
                                      <div className="text-[13.5px] font-semibold text-white">{chk.category}</div>
                                      <div className="text-[13px] text-zinc-300 mt-0.5 leading-snug">{chk.detail}</div>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* File-by-File Walkthrough */}
                          {review.fileWalkthrough && review.fileWalkthrough.length > 0 && (
                            <div className="rounded-xl border border-zinc-800 bg-[#121216] overflow-hidden">
                              <div className="px-4 py-3 border-b border-zinc-800 bg-[#16161c] text-[14px] font-semibold text-white">
                                File-by-File Technical Walkthrough ({review.fileWalkthrough.length})
                              </div>
                              <div className="divide-y divide-zinc-800/80">
                                {review.fileWalkthrough.map((fw, idx) => (
                                  <div key={`${fw.filePath}-${idx}`} className="p-4 space-y-2">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <div className="flex items-center gap-2 min-w-0">
                                        <span className="text-[13.5px] font-semibold text-zinc-100 truncate">
                                          {fw.filePath}
                                        </span>
                                        <span className="px-2 py-0.5 rounded border border-zinc-700 bg-[#1c1c24] text-[11.5px] text-zinc-300 capitalize">
                                          {fw.changeType}
                                        </span>
                                      </div>
                                      <span
                                        className={`px-2 py-0.5 rounded-full border text-[11.5px] font-medium capitalize ${
                                          fw.status === "risk"
                                            ? "border-red-800/80 bg-red-950/60 text-red-200"
                                            : fw.status === "warning"
                                              ? "border-amber-800/80 bg-amber-950/50 text-amber-200"
                                              : fw.status === "note"
                                                ? "border-sky-800/70 bg-sky-950/40 text-sky-200"
                                                : "border-emerald-800/70 bg-emerald-950/40 text-emerald-300"
                                        }`}
                                      >
                                        {fw.status}
                                      </span>
                                    </div>
                                    <p className="text-[13.5px] text-zinc-300">{fw.summary}</p>
                                    {fw.keyChanges && fw.keyChanges.length > 0 && (
                                      <ul className="list-disc pl-5 space-y-1 text-[13px] text-zinc-400">
                                        {fw.keyChanges.map((kc, kIdx) => (
                                          <li key={kIdx}>{kc}</li>
                                        ))}
                                      </ul>
                                    )}
                                    {fw.riskNotes && (
                                      <div className="text-[12.5px] text-amber-300/90 bg-amber-950/25 border border-amber-900/50 rounded-md px-3 py-1.5">
                                        Note: {fw.riskNotes}
                                      </div>
                                    )}
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* Testing & Verification Plan */}
                          {review.testingRecommendations && review.testingRecommendations.length > 0 && (
                            <div className="rounded-xl border border-zinc-800 bg-[#121216] p-4 space-y-2">
                              <div className="text-[14px] font-semibold text-white">
                                Recommended Verification &amp; Tests
                              </div>
                              <ul className="list-disc pl-5 space-y-1 text-[13.5px] text-zinc-300">
                                {review.testingRecommendations.map((rec, rIdx) => (
                                  <li key={rIdx}>{rec}</li>
                                ))}
                              </ul>
                            </div>
                          )}

                          {/* Validated Findings / Code Patches */}
                          {review.findings.length === 0 ? (
                            <div className="rounded-xl border border-emerald-900/50 bg-emerald-950/20 px-4 py-3.5 flex items-center gap-2.5 text-[14px] text-emerald-200">
                              <CheckCircle2 className="h-4 w-4 shrink-0" />
                              No breaking bugs or syntax-breaking security patches required on top of the audit notes above.
                            </div>
                          ) : (
                            <div className="space-y-4">
                              <div className="text-[14px] font-semibold text-white">
                                Validated Code Suggestions &amp; Fixes ({review.findings.length})
                              </div>
                              {review.findings.map((f) => (
                                <div
                                  key={f.findingId}
                                  className="rounded-xl border border-zinc-800 bg-[#121216] overflow-hidden"
                                >
                                  <div className="px-4 py-3 border-b border-zinc-800 bg-[#16161c] flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span
                                        className={`px-2 py-0.5 rounded border text-[11px] font-semibold uppercase ${
                                          SEVERITY_BADGE[f.severity] || SEVERITY_BADGE.medium
                                        }`}
                                      >
                                        {f.severity}
                                      </span>
                                      <span className="px-2 py-0.5 rounded border border-zinc-700 bg-[#1e1e26] text-[11.5px] font-medium text-zinc-200 capitalize">
                                        {f.category}
                                      </span>
                                      <span className="text-[14.5px] font-semibold text-white">{f.title}</span>
                                    </div>

                                    {f.validationStatus === "verified" ? (
                                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-emerald-800/80 bg-emerald-950/60 text-[12px] font-medium text-emerald-300">
                                        <ShieldCheck className="h-3.5 w-3.5" />
                                        Validated Patch
                                      </span>
                                    ) : (
                                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-zinc-700 bg-[#1a1a22] text-[12px] text-zinc-300">
                                        <AlertTriangle className="h-3.5 w-3.5" />
                                        Anchored Finding
                                      </span>
                                    )}
                                  </div>

                                  <div className="p-4 space-y-3">
                                    <div className="text-[13px] font-medium text-zinc-400">
                                      {f.filePath}{" "}
                                      <span className="text-zinc-500">
                                        (lines {f.startLine}–{f.endLine})
                                      </span>
                                    </div>

                                    {/* Diff Block */}
                                    {(f.originalCode || f.suggestedCode) && (
                                      <div className="rounded-lg border border-zinc-800 bg-[#0b0b0e] overflow-x-auto text-[13px] leading-relaxed font-mono">
                                        {f.originalCode &&
                                          f.originalCode.split("\n").map((line, idx) => (
                                            <div
                                              key={`orig-${idx}`}
                                              className="px-3.5 py-0.5 bg-red-950/35 text-red-200/90 flex gap-3"
                                            >
                                              <span className="text-red-400/70 select-none w-9 text-right shrink-0">
                                                -{f.startLine + idx}
                                              </span>
                                              <span className="whitespace-pre">{line}</span>
                                            </div>
                                          ))}
                                        {f.suggestedCode &&
                                          f.suggestedCode.split("\n").map((line, idx) => (
                                            <div
                                              key={`sugg-${idx}`}
                                              className="px-3.5 py-0.5 bg-emerald-950/40 text-emerald-200 flex gap-3"
                                            >
                                              <span className="text-emerald-400 select-none w-9 text-right shrink-0">
                                                +{f.startLine + idx}
                                              </span>
                                              <span className="whitespace-pre">{line}</span>
                                            </div>
                                          ))}
                                      </div>
                                    )}

                                    <p className="text-[14px] text-zinc-300 leading-relaxed">{f.explanation}</p>

                                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                                      <div className="text-[12px] text-zinc-500">
                                        {(f.validationChecks || []).join(" · ")}
                                      </div>

                                      <div className="flex flex-wrap items-center gap-2">
                                        {f.suggestedCode && (
                                          <button
                                            type="button"
                                            onClick={async () => {
                                              await navigator.clipboard.writeText(f.suggestedCode);
                                              setCopiedId(f.findingId);
                                              setTimeout(() => setCopiedId(null), 1500);
                                            }}
                                            className="h-8 px-3 rounded-lg border border-zinc-700 bg-[#18181f] hover:bg-[#22222c] text-[12.5px] font-medium text-zinc-200 inline-flex items-center gap-1.5"
                                          >
                                            {copiedId === f.findingId ? (
                                              <Check className="h-3.5 w-3.5 text-emerald-400" />
                                            ) : (
                                              <Copy className="h-3.5 w-3.5" />
                                            )}
                                            Copy Patch
                                          </button>
                                        )}

                                        {f.appliedPrUrl ? (
                                          <a
                                            href={f.appliedPrUrl}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="h-8 px-3 rounded-lg border border-emerald-800/80 bg-emerald-950/50 text-[12.5px] font-semibold text-emerald-200 inline-flex items-center gap-1.5"
                                          >
                                            Fix PR Opened
                                            <ExternalLink className="h-3.5 w-3.5" />
                                          </a>
                                        ) : (
                                          f.suggestedCode && (
                                            <button
                                              type="button"
                                              onClick={() => handleApplyFixPr(item, f)}
                                              disabled={applyingFindingId === f.findingId}
                                              className="h-8 px-3 rounded-lg bg-white hover:bg-zinc-200 text-[12.5px] font-semibold text-black inline-flex items-center gap-1.5 disabled:opacity-50"
                                            >
                                              {applyingFindingId === f.findingId ? (
                                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                              ) : (
                                                <Wrench className="h-3.5 w-3.5" />
                                              )}
                                              Open Fix PR
                                            </button>
                                          )
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Webhook Auto-Review Configuration Modal */}
      {isConfigOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 px-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setIsConfigOpen(false);
          }}
        >
          <div className="w-full max-w-lg rounded-xl border border-zinc-800 bg-[#0b0b0e] shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-zinc-800 px-6 py-4 bg-[#111115]">
              <h2 className="text-[17px] font-semibold text-white">GitHub Webhook Auto-Review</h2>
              <button
                type="button"
                onClick={() => setIsConfigOpen(false)}
                className="h-8 w-8 rounded-lg border border-zinc-800 bg-[#18181f] text-zinc-400 hover:text-white flex items-center justify-center"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              {configLoading ? (
                <div className="py-8 flex justify-center">
                  <Loader2 className="h-5 w-5 animate-spin text-zinc-400" />
                </div>
              ) : (
                <>
                  <label className="flex items-start gap-3 rounded-lg border border-zinc-800 bg-[#141418] p-3.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoReviewEnabled}
                      onChange={(e) => setAutoReviewEnabled(e.target.checked)}
                      className="mt-1 rounded border-zinc-600 bg-[#18181f]"
                    />
                    <div>
                      <div className="text-[14px] font-semibold text-white">
                        Automatically review new Pull Requests
                      </div>
                      <div className="text-[12.5px] text-zinc-400 mt-0.5">
                        Registers an HMAC-SHA256 verified GitHub webhook so PRs are reviewed immediately when opened or updated.
                      </div>
                    </div>
                  </label>

                  <label className="flex items-start gap-3 rounded-lg border border-zinc-800 bg-[#141418] p-3.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoPostToGithub}
                      onChange={(e) => setAutoPostToGithub(e.target.checked)}
                      className="mt-1 rounded border-zinc-600 bg-[#18181f]"
                    />
                    <div>
                      <div className="text-[14px] font-semibold text-white">
                        Auto-post verified suggestions onto GitHub PR
                      </div>
                      <div className="text-[12.5px] text-zinc-400 mt-0.5">
                        Posts validated line comments directly on the GitHub Pull Request as soon as review finishes.
                      </div>
                    </div>
                  </label>

                  <div>
                    <div className="text-[13px] font-medium text-zinc-300 mb-2">Review Focus</div>
                    <div className="flex flex-wrap gap-2">
                      {["security", "bug", "framework", "performance", "env"].map((focus) => {
                        const active = reviewFocus.includes(focus);
                        return (
                          <button
                            key={focus}
                            type="button"
                            onClick={() =>
                              setReviewFocus((prev) =>
                                prev.includes(focus)
                                  ? prev.length > 1
                                    ? prev.filter((x) => x !== focus)
                                    : prev
                                  : [...prev, focus]
                              )
                            }
                            className={`px-3 py-1.5 rounded-lg border text-[13px] font-medium capitalize transition-colors ${
                              active
                                ? "border-zinc-400 bg-[#1b1b23] text-white"
                                : "border-zinc-800 bg-[#141418] text-zinc-400"
                            }`}
                          >
                            {focus}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="rounded-lg border border-zinc-800 bg-[#111115] p-3 text-[12.5px] text-zinc-400 space-y-1">
                    <div>
                      Webhook Endpoint: <span className="text-zinc-200 break-all">{webhookUrl}</span>
                    </div>
                    {webhookId && <div className="text-emerald-300">GitHub Webhook Registered (ID #{webhookId})</div>}
                    {isLocalhost && (
                      <div className="text-amber-300">
                        Running on localhost — deploy backend (or set BACKEND_PUBLIC_URL) for GitHub delivery.
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>

            <div className="flex items-center justify-end gap-2.5 border-t border-zinc-800 px-6 py-4 bg-[#111115]">
              <button
                type="button"
                onClick={() => setIsConfigOpen(false)}
                className="h-9 px-4 rounded-lg border border-zinc-700 bg-[#18181f] text-[13.5px] font-medium text-zinc-200"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveConfig}
                disabled={configSaving}
                className="h-9 px-4 rounded-lg bg-white hover:bg-zinc-200 text-[13.5px] font-semibold text-black flex items-center gap-2 disabled:opacity-50"
              >
                {configSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Save Settings
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
