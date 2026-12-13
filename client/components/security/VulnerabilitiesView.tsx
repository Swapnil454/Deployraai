"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Bug, ExternalLink, Loader2, Radar, RefreshCw, Search, ShieldCheck } from "lucide-react";
import { SecurityVulnerabilityItem, VulnerabilityCard } from "./VulnerabilityCard";

export function VulnerabilitiesView({ projectId }: { projectId?: string }) {
  const [vulnerabilities, setVulnerabilities] = useState<SecurityVulnerabilityItem[]>([]);
  const [summary, setSummary] = useState({
    open: 0,
    fixed: 0,
    ignored: 0,
    openSeverityCounts: { critical: 0, high: 0, medium: 0, low: 0 },
  });
  const [loading, setLoading] = useState(true);

  const [statusTab, setStatusTab] = useState<"open" | "fixed" | "ignored" | "all">("open");
  const [searchQuery, setSearchQuery] = useState("");
  const [severityFilter, setSeverityFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");

  const [fixingId, setFixingId] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: "success" | "error"; text: string; url?: string } | null>(null);

  const fetchVulns = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const params = new URLSearchParams();
        if (projectId) params.set("projectId", projectId);
        params.set("status", statusTab);
        if (severityFilter !== "all") params.set("severity", severityFilter);
        if (categoryFilter !== "all") params.set("category", categoryFilter);
        if (searchQuery.trim()) params.set("search", searchQuery.trim());

        const res = await fetch(
          `${process.env.NEXT_PUBLIC_API_URL || ""}/api/security/vulnerabilities?${params.toString()}`,
          { credentials: "include" }
        );
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to load vulnerabilities");

        setVulnerabilities(Array.isArray(data.vulnerabilities) ? data.vulnerabilities : []);
        if (data.summary) setSummary(data.summary);
      } catch (err: any) {
        setBanner({ type: "error", text: err.message });
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [projectId, statusTab, severityFilter, categoryFilter, searchQuery]
  );

  useEffect(() => {
    fetchVulns();
  }, [fetchVulns]);

  const handleStatusChange = async (id: string, nextStatus: "open" | "ignored") => {
    setUpdatingId(id);
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || ""}/api/security/vulnerabilities/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ status: nextStatus }),
      });
      if (!res.ok) throw new Error("Failed updating status");
      await fetchVulns(true);
    } catch (err: any) {
      setBanner({ type: "error", text: err.message });
    } finally {
      setUpdatingId(null);
    }
  };

  const handleFixWithAgent = async (vuln: SecurityVulnerabilityItem) => {
    setFixingId(vuln._id);
    try {
      const res = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL || ""}/api/security/vulnerabilities/${vuln._id}/fix-pr`,
        { method: "POST", credentials: "include" }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed opening Fix PR");
      setBanner({
        type: "success",
        text: `Opened verified Security Fix PR #${data.prNumber || ""} for "${vuln.title}".`,
        url: data.prUrl,
      });
      await fetchVulns(true);
    } catch (err: any) {
      setBanner({ type: "error", text: err.message });
    } finally {
      setFixingId(null);
    }
  };

  return (
    <div className="min-h-screen bg-black text-zinc-100 font-sans">
      <div className="max-w-[1440px] mx-auto px-5 sm:px-8 py-7 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h1 className="text-[28px] font-semibold text-white tracking-tight">Vulnerabilities</h1>
            <p className="text-[15px] text-zinc-400 mt-1">
              Persistent finding ledger — each finding remains open until a later scan confirms it fixed.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href={projectId ? `/dashboard/security/scans/${projectId}` : "/dashboard/security/scans"}
              className="h-10 px-4 rounded-lg bg-white hover:bg-zinc-200 text-[13.5px] font-semibold text-black flex items-center gap-2"
            >
              <Radar className="h-4 w-4" />
              Security Scans
            </Link>
            <button
              type="button"
              onClick={() => fetchVulns(false)}
              className="h-10 px-3.5 rounded-lg border border-zinc-700 bg-[#18181f] hover:bg-[#22222c] text-[13.5px] font-medium text-zinc-100 flex items-center gap-2"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
          </div>
        </div>

        {/* Severity Counters */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: "Critical Open", value: summary.openSeverityCounts?.critical || 0 },
            { label: "High Open", value: summary.openSeverityCounts?.high || 0 },
            { label: "Medium Open", value: summary.openSeverityCounts?.medium || 0 },
            { label: "Fixed Findings", value: summary.fixed || 0 },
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

        {/* Tabs */}
        <div className="border-b border-zinc-800 flex items-center gap-6">
          {[
            { id: "open", label: `Open (${summary.open})` },
            { id: "fixed", label: `Fixed (${summary.fixed})` },
            { id: "ignored", label: `Ignored (${summary.ignored})` },
            { id: "all", label: "All" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusTab(tab.id as any)}
              className={`pb-3 text-[14.5px] font-medium border-b-2 transition-colors ${
                statusTab === tab.id ? "border-white text-white" : "border-transparent text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div className="relative">
            <Search className="h-4 w-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search findings, file paths, or CVE IDs..."
              className="w-full h-11 rounded-lg border border-zinc-800 bg-[#141418] pl-10 pr-4 text-[14px] text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-600"
            />
          </div>

          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            className="h-11 rounded-lg border border-zinc-800 bg-[#141418] px-3.5 text-[14px] font-medium text-zinc-100"
          >
            <option value="all">Severity: All</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="h-11 rounded-lg border border-zinc-800 bg-[#141418] px-3.5 text-[14px] font-medium text-zinc-100"
          >
            <option value="all">Category: All</option>
            <option value="auth_bypass">Auth Bypass / IDOR</option>
            <option value="credential_exposure">Credential Exposure</option>
            <option value="injection">Code / SQL Injection</option>
            <option value="cve_dependency">CVE Dependency</option>
            <option value="ssrf">SSRF</option>
            <option value="race_condition">Race Condition</option>
            <option value="mass_assignment">Mass Assignment</option>
            <option value="xss">XSS</option>
            <option value="crypto">Crypto / Timing</option>
          </select>
        </div>

        {/* List */}
        {loading ? (
          <div className="rounded-xl border border-zinc-800 bg-[#111115] py-16 flex justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-zinc-400" />
          </div>
        ) : vulnerabilities.length === 0 ? (
          <div className="rounded-xl border border-zinc-800 bg-[#111115] py-16 px-6 text-center space-y-2.5">
            <ShieldCheck className="h-8 w-8 text-emerald-400 mx-auto" />
            <h3 className="text-[17px] font-semibold text-white">No vulnerabilities in this view</h3>
            <p className="text-[14px] text-zinc-400">
              Run a manual Deep Security Scan on your project to inspect code paths and dependencies.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {vulnerabilities.map((vuln) => (
              <VulnerabilityCard
                key={vuln._id}
                vuln={vuln}
                fixingId={fixingId}
                updatingId={updatingId}
                onStatusChange={handleStatusChange}
                onFixWithAgent={handleFixWithAgent}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
