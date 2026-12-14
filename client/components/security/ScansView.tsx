"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Bug,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  GitBranch,
  Loader2,
  Play,
  Radar,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  X,
} from "lucide-react";
import { SecurityVulnerabilityItem, VulnerabilityCard } from "./VulnerabilityCard";

interface ScanRecord {
  _id: string;
  projectId: any;
  repoFullName: string;
  branch: string;
  commitSha: string;
  environment: string;
  status: "queued" | "running" | "completed" | "failed";
  currentPhase: string;
  filesScannedCount: number;
  dependenciesCheckedCount: number;
  bundlesAnalyzedCount: number;
  severityCounts: { critical: number; high: number; medium: number; low: number };
  newFindingsCount: number;
  resolvedFindingsCount: number;
  securityScore: number;
  executiveSummary?: string;
  reportPublishedToGithub?: boolean;
  durationMs?: number;
  errorMessage?: string;
  createdAt: string;
}

export function ScansView({ projectId }: { projectId?: string }) {
  const [scans, setScans] = useState<ScanRecord[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [summary, setSummary] = useState({
    totalScans: 0,
    runningScans: 0,
    openVulnerabilities: 0,
    criticalOpen: 0,
    highOpen: 0,
  });
  const [loading, setLoading] = useState(true);

  const [searchQuery, setSearchQuery] = useState("");
  const [hasVulnsFilter, setHasVulnsFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [severityFilter, setSeverityFilter] = useState("all");

  const [expandedScanId, setExpandedScanId] = useState<string | null>(null);
  const [scanDetailMap, setScanDetailMap] = useState<
    Record<string, { findings: SecurityVulnerabilityItem[]; resolvedInThisScan: SecurityVulnerabilityItem[] }>
  >({});
  const [loadingDetailId, setLoadingDetailId] = useState<string | null>(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedProjectId, setSelectedProjectId] = useState(projectId || "");
  const [scanEnvironment, setScanEnvironment] = useState<"production" | "preview">("production");
  const [branchOverride, setBranchOverride] = useState("");
  const [publishGithubStatus, setPublishGithubStatus] = useState(true);
  const [triggering, setTriggering] = useState(false);

  const [fixingId, setFixingId] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [publishingId, setPublishingId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: "success" | "error"; text: string; url?: string } | null>(null);

  const fetchScans = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const params = new URLSearchParams();
        if (projectId) params.set("projectId", projectId);
        if (statusFilter !== "all") params.set("status", statusFilter);
        if (severityFilter !== "all") params.set("severity", severityFilter);
        if (hasVulnsFilter !== "all") params.set("hasVulnerabilities", hasVulnsFilter);
        if (searchQuery.trim()) params.set("search", searchQuery.trim());

        const res = await fetch(
          `${process.env.NEXT_PUBLIC_API_URL || ""}/api/security/scans?${params.toString()}`,
          { credentials: "include" }
        );
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to load scans");

        setScans(Array.isArray(data.scans) ? data.scans : []);
        setProjects(Array.isArray(data.projects) ? data.projects : []);
        if (data.summary) setSummary(data.summary);

        if (!selectedProjectId && Array.isArray(data.projects) && data.projects.length > 0) {
          setSelectedProjectId(projectId || data.projects[0]._id);
        }
      } catch (err: any) {
        setBanner({ type: "error", text: err.message });
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [projectId, statusFilter, severityFilter, hasVulnsFilter, searchQuery, selectedProjectId]
  );

  useEffect(() => {
    fetchScans();
  }, [fetchScans]);

  // Live poll while any scan is queued/running
  useEffect(() => {
    const hasActive = scans.some((s) => s.status === "queued" || s.status === "running");
    if (!hasActive) return;
    const id = setInterval(() => {
      fetchScans(true);
    }, 2500);
    return () => clearInterval(id);
  }, [scans, fetchScans]);

  const loadScanDetails = async (scanId: string) => {
    setLoadingDetailId(scanId);
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || ""}/api/security/scans/${scanId}`, {
        credentials: "include",
      });
      const data = await res.json();
      if (res.ok) {
        setScanDetailMap((prev) => ({
          ...prev,
          [scanId]: {
            findings: data.findings || [],
            resolvedInThisScan: data.resolvedInThisScan || [],
          },
        }));
      }
    } finally {
      setLoadingDetailId(null);
    }
  };

  const handleToggleScan = async (scan: ScanRecord) => {
    if (expandedScanId === scan._id) {
      setExpandedScanId(null);
      return;
    }
    setExpandedScanId(scan._id);
    await loadScanDetails(scan._id);
  };

  const handleTriggerManualScan = async () => {
    const targetPid = projectId || selectedProjectId;
    if (!targetPid) return;
    setTriggering(true);
    setBanner(null);
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || ""}/api/security/scans/${targetPid}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          environment: scanEnvironment,
          branch: branchOverride.trim() || undefined,
          publishGithubStatus,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to start scan");

      setIsModalOpen(false);
      setExpandedScanId(data.scan?._id || null);
      setBanner({
        type: "success",
        text: "Manual deep security scan started. Tracking archive unpack, OSV CVEs & cross-file execution traces...",
      });
      await fetchScans(true);
    } catch (err: any) {
      setBanner({ type: "error", text: err.message });
    } finally {
      setTriggering(false);
    }
  };

  const handleReportGithub = async (scanId: string) => {
    setPublishingId(scanId);
    try {
      const res = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL || ""}/api/security/scans/${scanId}/report-github`,
        { method: "POST", credentials: "include" }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed publishing status to GitHub");
      setBanner({ type: "success", text: "Published DeployAI Security Scan commit status to GitHub." });
      fetchScans(true);
    } catch (err: any) {
      setBanner({ type: "error", text: err.message });
    } finally {
      setPublishingId(null);
    }
  };

  const handleVulnStatusChange = async (id: string, nextStatus: "open" | "ignored", scanId: string) => {
    setUpdatingId(id);
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || ""}/api/security/vulnerabilities/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ status: nextStatus }),
      });
      if (!res.ok) throw new Error("Failed updating status");
      await loadScanDetails(scanId);
      fetchScans(true);
    } catch (err: any) {
      setBanner({ type: "error", text: err.message });
    } finally {
      setUpdatingId(null);
    }
  };

  const handleFixWithAgent = async (vuln: SecurityVulnerabilityItem, scanId: string) => {
    setFixingId(vuln._id);
    try {
      const res = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL || ""}/api/security/vulnerabilities/${vuln._id}/fix-pr`,
        { method: "POST", credentials: "include" }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed creating Fix PR");
      setBanner({
        type: "success",
        text: `Opened verified Security Fix PR #${data.prNumber || ""} on GitHub.`,
        url: data.prUrl,
      });
      await loadScanDetails(scanId);
    } catch (err: any) {
      setBanner({ type: "error", text: err.message });
    } finally {
      setFixingId(null);
    }
  };

  return (
    <div className="min-h-screen bg-black text-zinc-100 font-sans">
      <div className="max-w-[1440px] mx-auto px-5 sm:px-8 py-7 space-y-6">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 xl:gap-4">
          <div className="min-w-0">
            <h1 className="text-[24px] xl:text-[28px] font-semibold text-white tracking-tight">Scans</h1>
            <p className="text-[13.5px] xl:text-[15px] text-zinc-400 mt-1">
              On-demand cross-file code security audits, credential scanning, and live OSV CVE dependency checks.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-nowrap shrink-0">
            <Link
              href={
                projectId
                  ? `/dashboard/security/vulnerabilities/${projectId}`
                  : "/dashboard/security/vulnerabilities"
              }
              className="h-9 xl:h-10 px-3 xl:px-3.5 rounded-lg border border-zinc-700 bg-[#18181f] hover:bg-[#22222c] text-[12.5px] xl:text-[13.5px] font-medium text-zinc-100 flex items-center gap-1.5 xl:gap-2 whitespace-nowrap"
            >
              <Bug className="h-3.5 w-3.5 xl:h-4 xl:w-4 text-zinc-300 shrink-0" />
              Vulnerabilities ({summary.openVulnerabilities})
            </Link>
            <button
              type="button"
              onClick={() => fetchScans(false)}
              title="Refresh"
              aria-label="Refresh"
              className="h-9 w-9 xl:h-10 xl:w-10 rounded-lg border border-zinc-700 bg-[#18181f] hover:bg-[#22222c] text-zinc-100 flex items-center justify-center shrink-0 transition-colors"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            </button>
            <button
              type="button"
              onClick={() => setIsModalOpen(true)}
              className="h-9 xl:h-10 px-3.5 xl:px-4 rounded-lg bg-white hover:bg-zinc-200 text-[13px] xl:text-[14px] font-semibold text-black flex items-center gap-1.5 xl:gap-2 whitespace-nowrap transition-colors"
            >
              <Play className="h-3.5 w-3.5 fill-black shrink-0" />
              Run Deep Scan
            </button>
          </div>
        </div>

        {/* Summary Strip */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 lg:gap-3">
          {[
            { label: "Total Scans", value: summary.totalScans },
            { label: "Running Now", value: summary.runningScans },
            { label: "Open Vulnerabilities", value: summary.openVulnerabilities },
            { label: "Critical / High Open", value: summary.criticalOpen + summary.highOpen },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-xl border border-zinc-800 bg-[#111115] px-3 py-2.5 xl:px-4 xl:py-3 flex items-center justify-between gap-2 min-w-0"
            >
              <span className="text-[11.5px] xl:text-[13px] font-medium text-zinc-400 truncate">{stat.label}</span>
              <span className="text-[17px] xl:text-[20px] font-semibold text-white shrink-0 tabular-nums">{stat.value}</span>
            </div>
          ))}
        </div>

        {banner && (
          <div
            className={`rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-[14px] ${
              banner.type === "error"
                ? "border-[#7a2830] bg-[#241114] text-[#ffb4bc]"
                : "border-[#1f573b] bg-[#0f291c] text-[#86efac]"
            }`}
          >
            <span>{banner.text}</span>
            <div className="flex items-center gap-3">
              {banner.url && (
                <a
                  href={banner.url}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-1 rounded-md bg-white text-black text-[12.5px] font-semibold inline-flex items-center gap-1.5"
                >
                  Open PR <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
              <button type="button" onClick={() => setBanner(null)} className="text-zinc-400 hover:text-white text-[13px]">
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* Filter Bar matching Vercel Scans */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-[minmax(160px,1fr)_auto_auto_auto] gap-2 lg:gap-2.5">
          <div className="relative min-w-0">
            <Search className="h-4 w-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search scans by project, branch, or commit SHA..."
              className="w-full h-10 xl:h-11 rounded-lg border border-zinc-800 bg-[#141418] pl-9 pr-3 text-[13px] xl:text-[14px] text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-600"
            />
          </div>

          <select
            value={hasVulnsFilter}
            onChange={(e) => setHasVulnsFilter(e.target.value)}
            className="h-10 xl:h-11 rounded-lg border border-zinc-800 bg-[#141418] pl-3 pr-8 text-[12.5px] xl:text-[14px] font-medium text-zinc-100 focus:outline-none focus:border-zinc-600 whitespace-nowrap"
          >
            <option value="all">Has Vulnerabilities: All</option>
            <option value="yes">Has Vulnerabilities</option>
            <option value="no">Clean (0 Findings)</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-10 xl:h-11 rounded-lg border border-zinc-800 bg-[#141418] pl-3 pr-8 text-[12.5px] xl:text-[14px] font-medium text-zinc-100 focus:outline-none focus:border-zinc-600 whitespace-nowrap"
          >
            <option value="all">Status: All</option>
            <option value="running">Status Running</option>
            <option value="completed">Completed</option>
            <option value="failed">Failed</option>
          </select>

          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            className="h-10 xl:h-11 rounded-lg border border-zinc-800 bg-[#141418] pl-3 pr-8 text-[12.5px] xl:text-[14px] font-medium text-zinc-100 focus:outline-none focus:border-zinc-600 whitespace-nowrap"
          >
            <option value="all">Severity: All</option>
            <option value="critical">Severity Critical</option>
            <option value="high">Severity High</option>
            <option value="medium">Severity Medium</option>
            <option value="low">Severity Low</option>
          </select>
        </div>

        {/* Scans Table */}
        {loading ? (
          <div className="rounded-xl border border-zinc-800 bg-[#111115] py-16 flex justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-zinc-400" />
          </div>
        ) : scans.length === 0 ? (
          <div className="rounded-xl border border-zinc-800 bg-[#111115] py-16 px-6 text-center space-y-3">
            <div className="mx-auto h-11 w-11 rounded-xl border border-zinc-800 bg-[#18181f] flex items-center justify-center">
              <Radar className="h-5 w-5 text-zinc-300" />
            </div>
            <h3 className="text-[17px] font-semibold text-white">No security scans run yet</h3>
            <p className="text-[14px] text-zinc-400 max-w-lg mx-auto">
              Scans run only when manually triggered so your repositories and LLM usage stay strictly under your control.
            </p>
            <button
              type="button"
              onClick={() => setIsModalOpen(true)}
              className="inline-flex h-10 px-4 rounded-lg bg-white hover:bg-zinc-200 text-[14px] font-semibold text-black items-center gap-2"
            >
              <Play className="h-3.5 w-3.5 fill-black" />
              Run First Deep Scan
            </button>
          </div>
        ) : (
          <div className="space-y-3.5">
            {scans.map((scan) => {
              const isExpanded = expandedScanId === scan._id;
              const detail = scanDetailMap[scan._id];
              const totalFindings =
                (scan.severityCounts?.critical || 0) +
                (scan.severityCounts?.high || 0) +
                (scan.severityCounts?.medium || 0) +
                (scan.severityCounts?.low || 0);
              const isRunning = scan.status === "queued" || scan.status === "running";

              return (
                <div key={scan._id} className="rounded-xl border border-zinc-800 bg-[#111115] overflow-hidden">
                  <div className="p-4 sm:px-5 sm:py-4 bg-[#141419] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => handleToggleScan(scan)}
                          className="text-zinc-400 hover:text-white"
                        >
                          {isExpanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                        </button>

                        {isRunning ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border border-[#254d7a] bg-[#0f2136] text-[12px] font-semibold text-[#93c5fd]">
                            <Loader2 className="h-3 w-3 animate-spin" />
                            Running
                          </span>
                        ) : scan.status === "failed" ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border border-[#7a2830] bg-[#361317] text-[12px] font-semibold text-[#ffb4bc]">
                            Failed
                          </span>
                        ) : totalFindings > 0 ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border border-[#6e4c14] bg-[#2e200a] text-[12px] font-semibold text-[#ffd47a]">
                            <ShieldAlert className="h-3.5 w-3.5" />
                            {totalFindings} Finding{totalFindings === 1 ? "" : "s"}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border border-[#1f573b] bg-[#0f291c] text-[12px] font-semibold text-[#86efac]">
                            <ShieldCheck className="h-3.5 w-3.5" />
                            Clean
                          </span>
                        )}

                        <button
                          type="button"
                          onClick={() => handleToggleScan(scan)}
                          className="text-[15.5px] font-semibold text-white hover:underline text-left"
                        >
                          {scan.projectId?.repoName || scan.repoFullName}
                        </button>

                        <span className="px-2 py-0.5 rounded border border-zinc-700 bg-[#1a1a22] text-[11.5px] font-medium text-zinc-200 capitalize">
                          {scan.environment}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 text-[13px] text-zinc-400 pl-6">
                        <span className="inline-flex items-center gap-1 text-zinc-300">
                          <GitBranch className="h-3.5 w-3.5 text-zinc-500" />
                          {scan.branch} · {scan.commitSha?.slice(0, 7)}
                        </span>
                        <span>·</span>
                        <span>{scan.currentPhase}</span>
                        <span>·</span>
                        <span>{new Date(scan.createdAt).toLocaleString()}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 pl-6 lg:pl-0 shrink-0">
                      {scan.status === "completed" && (
                        <>
                          <span className="px-2.5 py-1 rounded-md border border-zinc-800 bg-[#18181f] text-[12.5px] font-medium text-zinc-200">
                            Score {scan.securityScore}/100
                          </span>
                          {(scan.severityCounts?.critical || 0) > 0 && (
                            <span className="px-2.5 py-1 rounded-md border border-[#7a2830] bg-[#361317] text-[12px] font-semibold text-[#ffb4bc]">
                              {scan.severityCounts.critical} Critical
                            </span>
                          )}
                          {(scan.severityCounts?.high || 0) > 0 && (
                            <span className="px-2.5 py-1 rounded-md border border-[#7c3d19] bg-[#331b0d] text-[12px] font-semibold text-[#ffbe8f]">
                              {scan.severityCounts.high} High
                            </span>
                          )}
                          {!scan.reportPublishedToGithub ? (
                            <button
                              type="button"
                              onClick={() => handleReportGithub(scan._id)}
                              disabled={publishingId === scan._id}
                              className="h-8 px-3 rounded-lg border border-zinc-700 bg-[#18181f] hover:bg-[#22222c] text-[12.5px] font-medium text-zinc-200 inline-flex items-center gap-1.5"
                            >
                              {publishingId === scan._id ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <ExternalLink className="h-3 w-3" />
                              )}
                              Report to GitHub
                            </button>
                          ) : (
                            <span className="px-2.5 py-1 rounded-md border border-zinc-800 bg-[#18181f] text-[12px] text-emerald-300">
                              Reported to GitHub
                            </span>
                          )}
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() => handleToggleScan(scan)}
                        className="h-8 px-3 rounded-lg border border-zinc-700 bg-[#1c1c24] hover:bg-[#262631] text-[12.5px] font-medium text-white"
                      >
                        {isExpanded ? "Hide Details" : "Inspect"}
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="border-t border-zinc-800 p-5 space-y-4 bg-[#0d0d11]">
                      <div className="rounded-xl border border-zinc-800 bg-[#131318] p-4 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-zinc-400">
                          <span>
                            <strong className="text-white">{scan.filesScannedCount}</strong> files unpacked ·{" "}
                            <strong className="text-white">{scan.dependenciesCheckedCount}</strong> deps OSV-audited ·{" "}
                            <strong className="text-white">{scan.bundlesAnalyzedCount}</strong> cross-file bundles traced
                          </span>
                          <span>
                            {scan.newFindingsCount} new · {scan.resolvedFindingsCount} resolved
                            {scan.durationMs ? ` · ${(scan.durationMs / 1000).toFixed(1)}s` : ""}
                          </span>
                        </div>
                        {scan.errorMessage ? (
                          <p className="text-[13.5px] text-red-300">{scan.errorMessage}</p>
                        ) : (
                          <p className="text-[14px] text-zinc-200 leading-relaxed">
                            {scan.executiveSummary || scan.currentPhase}
                          </p>
                        )}
                      </div>

                      {loadingDetailId === scan._id ? (
                        <div className="py-8 flex justify-center">
                          <Loader2 className="h-5 w-5 animate-spin text-zinc-400" />
                        </div>
                      ) : detail ? (
                        <div className="space-y-4">
                          {detail.resolvedInThisScan.length > 0 && (
                            <div className="rounded-xl border border-[#1f573b] bg-[#0f291c] p-4 space-y-1.5">
                              <div className="text-[13.5px] font-semibold text-[#86efac] flex items-center gap-2">
                                <CheckCircle2 className="h-4 w-4" />
                                Automatically Closed ({detail.resolvedInThisScan.length} previously open finding(s) no longer detected)
                              </div>
                              <ul className="list-disc pl-5 text-[13px] text-zinc-100 space-y-0.5">
                                {detail.resolvedInThisScan.map((r) => (
                                  <li key={r._id}>
                                    {r.title} ({r.filePath})
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}

                          {detail.findings.length === 0 ? (
                            scan.status === "completed" && (
                              <div className="rounded-xl border border-[#1f573b] bg-[#0f291c] px-4 py-3.5 text-[14px] font-medium text-[#86efac] flex items-center gap-2">
                                <CheckCircle2 className="h-4 w-4 shrink-0" />
                                No open vulnerabilities detected in this snapshot.
                              </div>
                            )
                          ) : (
                            detail.findings.map((vuln) => (
                              <VulnerabilityCard
                                key={vuln._id}
                                vuln={vuln}
                                fixingId={fixingId}
                                updatingId={updatingId}
                                onStatusChange={(id, st) => handleVulnStatusChange(id, st, scan._id)}
                                onFixWithAgent={(v) => handleFixWithAgent(v, scan._id)}
                              />
                            ))
                          )}
                        </div>
                      ) : null}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Run Manual Deep Scan Modal */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 px-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !triggering) setIsModalOpen(false);
          }}
        >
          <div className="w-full max-w-lg rounded-xl border border-zinc-800 bg-[#0b0b0e] shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-zinc-800 px-6 py-4 bg-[#111115]">
              <h2 className="text-[17px] font-semibold text-white">Run Deep Security Scan</h2>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="h-8 w-8 rounded-lg border border-zinc-800 bg-[#18181f] text-zinc-400 hover:text-white flex items-center justify-center"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              {!projectId && (
                <div>
                  <label className="block text-[13.5px] font-medium text-zinc-200 mb-1.5">Project</label>
                  <select
                    value={selectedProjectId}
                    onChange={(e) => setSelectedProjectId(e.target.value)}
                    className="w-full h-11 rounded-lg border border-zinc-800 bg-[#141418] px-3.5 text-[14px] text-white"
                  >
                    {projects.map((p) => (
                      <option key={p._id} value={p._id}>
                        {p.repoName} ({p.repoFullName})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[13.5px] font-medium text-zinc-200 mb-1.5">Environment</label>
                  <select
                    value={scanEnvironment}
                    onChange={(e) => setScanEnvironment(e.target.value as any)}
                    className="w-full h-11 rounded-lg border border-zinc-800 bg-[#141418] px-3.5 text-[14px] text-white"
                  >
                    <option value="production">Production</option>
                    <option value="preview">Preview</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[13.5px] font-medium text-zinc-200 mb-1.5">
                    Branch (optional)
                  </label>
                  <input
                    type="text"
                    value={branchOverride}
                    onChange={(e) => setBranchOverride(e.target.value)}
                    placeholder="Default project branch"
                    className="w-full h-11 rounded-lg border border-zinc-800 bg-[#141418] px-3.5 text-[14px] text-white placeholder-zinc-500"
                  />
                </div>
              </div>

              <label className="flex items-start gap-3 rounded-lg border border-zinc-800 bg-[#141418] p-3.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={publishGithubStatus}
                  onChange={(e) => setPublishGithubStatus(e.target.checked)}
                  className="mt-1 rounded border-zinc-600 bg-[#18181f]"
                />
                <div>
                  <div className="text-[13.5px] font-medium text-white">Report status on GitHub commit</div>
                  <div className="text-[12px] text-zinc-400 mt-0.5">
                    Updates commit status badge on GitHub once the deep cross-file scan completes.
                  </div>
                </div>
              </label>
            </div>

            <div className="flex items-center justify-end gap-2.5 border-t border-zinc-800 px-6 py-4 bg-[#111115]">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="h-10 px-4 rounded-lg border border-zinc-700 bg-[#18181f] text-[14px] font-medium text-zinc-200"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleTriggerManualScan}
                disabled={triggering || !(projectId || selectedProjectId)}
                className="h-10 px-4 rounded-lg bg-white hover:bg-zinc-200 text-[14px] font-semibold text-black flex items-center gap-2 disabled:opacity-50"
              >
                {triggering ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-3.5 w-3.5 fill-black" />}
                Start Scan
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
