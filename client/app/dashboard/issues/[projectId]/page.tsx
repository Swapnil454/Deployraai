"use client";

import { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import { Badge } from "@/components/ui/Badge";
import Link from "next/link";
import { Input } from "@/components/ui/input";
import { ObservabilitySetup } from "@/components/observability/ObservabilitySetup";
import { CustomSelect } from "@/components/ui/CustomSelect";
import { AlertCircle, Search, History, ChevronRight } from "lucide-react";

export default function IssueInboxPage() {
  const params = useParams();
  const projectId = params?.projectId;
  const [issues, setIssues] = useState([]);
  const [project, setProject] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const [statusFilter, setStatusFilter] = useState("open");
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (!projectId) return;
    fetchIssues();
  }, [projectId, statusFilter]);

  async function fetchIssues() {
    try {
      setLoading(true);
      const qs = new URLSearchParams();
      if (statusFilter !== "all") qs.set("status", statusFilter);
      if (search) qs.set("search", search);
      const apiBase = process.env.NEXT_PUBLIC_API_URL || "";
      const issuesUrl = `${apiBase}/api/projects/${projectId}/issues${qs.toString() ? `?${qs.toString()}` : ""}`;

      const [issuesRes, projectRes] = await Promise.all([
        fetch(issuesUrl, { credentials: "include" }),
        fetch(`${apiBase}/api/projects/${projectId}`, { credentials: "include" })
      ]);

      if (issuesRes.ok) {
        const data = await issuesRes.json();
        setIssues(data);
      }
      if (projectRes.ok) {
        setProject(await projectRes.json());
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  function getStatusBadge(status: string) {
    if (status === 'resolved') return <Badge className="bg-emerald-500/10 text-emerald-400 border-emerald-500/20">Resolved</Badge>;
    if (status === 'ignored') return <Badge variant="outline" className="bg-zinc-800/50 text-zinc-400 border-zinc-700">Ignored</Badge>;
    if (status === 'regressed') return <Badge className="bg-rose-500/10 text-rose-400 border-rose-500/20">Regressed</Badge>;
    return <Badge className="bg-blue-500/10 text-blue-400 border-blue-500/20">Open</Badge>;
  }

  if (project && !project.observability?.verified) {
    return (
      <div className="flex flex-col shrink-0 min-h-[calc(100vh-64px)] bg-black text-zinc-200 pb-24 font-sans p-4 sm:p-8">
        <ObservabilitySetup project={project} onVerified={fetchIssues} />
      </div>
    );
  }

  return (
    <div className="w-full flex flex-col min-h-[calc(100vh-64px)] bg-black p-4 sm:p-8 pb-24 shrink-0 font-sans">
      <div className="w-full space-y-6">
        {/* HEADER & CONTROLS */}
        <header className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 border-b border-zinc-800/80 pb-5">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-zinc-400">
              Error Triage
            </span>
            <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-3 mt-1.5">
              <span className="w-9 h-9 rounded-lg bg-[#18181b] border border-zinc-700/80 flex items-center justify-center shrink-0">
                <AlertCircle className="h-4 w-4 text-orange-400" />
              </span>
              Issue Inbox
            </h1>
            <p className="text-sm text-zinc-400 mt-1.5">Grouped exceptions and stack traces waiting for triage and resolution.</p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full lg:w-auto bg-[#18181d] border border-zinc-700/80 rounded-xl p-1.5">
            {/* Search Bar */}
            <div className="relative w-full sm:w-[280px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
              <Input
                placeholder="Search by title or message..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && fetchIssues()}
                className="w-full pl-9 bg-[#121216] border-zinc-700/80 text-[13px] text-zinc-100 placeholder:text-zinc-500 h-9 rounded-lg focus-visible:ring-1 focus-visible:ring-zinc-500"
              />
            </div>

            {/* Status Filter */}
            <div className="w-full sm:w-[150px]">
              <CustomSelect
                value={statusFilter}
                onChange={setStatusFilter}
                options={[
                  { value: "all", label: "All Issues" },
                  { value: "open", label: "Open" },
                  { value: "regressed", label: "Regressed" },
                  { value: "resolved", label: "Resolved" },
                  { value: "ignored", label: "Ignored" }
                ]}
                placeholder="Status"
              />
            </div>

            <Link href={`/dashboard/issues/${projectId}/alerts`}>
              <button className="w-full sm:w-auto flex items-center justify-center gap-2 h-9 px-3.5 rounded-lg bg-[#272730] hover:bg-[#31313c] border border-zinc-600/80 text-xs font-medium text-zinc-100 transition-colors">
                <History className="h-3.5 w-3.5 text-zinc-300" />
                History
              </button>
            </Link>
          </div>
        </header>

        <div className="space-y-4">
          {loading ? (
            <div className="flex flex-col gap-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="w-full h-28 rounded-2xl border border-zinc-700/80 bg-[#18181d] animate-pulse" />
              ))}
            </div>
          ) : issues.length === 0 ? (
            <div className="bg-[#18181d] border border-zinc-700/80 rounded-2xl overflow-hidden">
              <div className="px-5 py-4 bg-[#21212a] border-b border-zinc-700/75 flex items-center justify-between">
                <span className="text-sm font-semibold text-white">Grouped Issues</span>
                <span className="px-2.5 py-1 rounded-md bg-[#272730] border border-zinc-600/80 text-[11px] font-mono text-zinc-300 capitalize">
                  {statusFilter} · 0 issues
                </span>
              </div>
              <div className="flex flex-col items-center justify-center py-24 px-6 bg-[#141418] text-center">
                <div className="w-12 h-12 rounded-xl bg-[#272730] border border-zinc-600/80 flex items-center justify-center mb-4">
                  <AlertCircle className="h-6 w-6 text-zinc-400" />
                </div>
                <p className="text-white font-semibold text-base">No issues found</p>
                <p className="text-sm text-zinc-400 mt-1 max-w-md">
                  No grouped exceptions match your current filter. Try switching to All Issues or clearing your search query.
                </p>
                {(statusFilter !== "all" || search) && (
                  <button
                    onClick={() => {
                      setStatusFilter("all");
                      setSearch("");
                    }}
                    className="mt-5 px-4 py-2 rounded-lg bg-[#272730] hover:bg-[#31313c] border border-zinc-600/80 text-xs font-medium text-zinc-100 transition-colors"
                  >
                    Show All Issues
                  </button>
                )}
              </div>
            </div>
          ) : (
            issues.map((issue: any) => (
              <Link key={issue.id} href={`/dashboard/issues/${projectId}/${issue.id}`} className="block group">
                <div className="w-full rounded-2xl border border-zinc-700/80 bg-[#18181d] overflow-hidden hover:border-zinc-600 hover:bg-[#1e1e25] transition-colors">
                  <div className="p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-6">
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2.5 mb-2">
                        <h3 className="font-semibold text-base sm:text-lg text-white truncate max-w-2xl">{issue.title}</h3>
                        {getStatusBadge(issue.status)}
                        <Badge variant="outline" className={`capitalize text-xs font-medium ${issue.severity === 'critical' ? 'border-red-500/30 text-red-400 bg-red-500/10' :
                            issue.severity === 'error' ? 'border-orange-500/30 text-orange-400 bg-orange-500/10' :
                              issue.severity === 'warning' ? 'border-yellow-500/30 text-yellow-400 bg-yellow-500/10' :
                                'border-zinc-700 bg-[#272730] text-zinc-300'
                          }`}>
                          {issue.severity}
                        </Badge>
                      </div>
                      <p className="text-sm text-zinc-300 line-clamp-1 max-w-3xl leading-relaxed">{issue.message}</p>
                      <div className="flex flex-wrap items-center gap-3 mt-3 text-xs text-zinc-400 font-medium">
                        <span className="flex items-center gap-1.5">
                          <span className="h-1.5 w-1.5 rounded-full bg-blue-400" />
                          Seen {new Date(issue.last_seen_at).toLocaleString()}
                        </span>
                        <span className="text-zinc-600">·</span>
                        <span>First seen {new Date(issue.first_seen_at).toLocaleDateString()}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="flex flex-row gap-3">
                        <div className="rounded-xl bg-[#121216] border border-zinc-800 px-3.5 py-2 text-right min-w-[82px]">
                          <div className="text-sm font-semibold text-white tabular-nums">{issue.event_count.toLocaleString()}</div>
                          <div className="text-[10px] font-medium tracking-wider uppercase text-zinc-400 mt-0.5">Events</div>
                        </div>
                        <div className="rounded-xl bg-[#121216] border border-zinc-800 px-3.5 py-2 text-right min-w-[82px]">
                          <div className="text-sm font-semibold text-white tabular-nums">{issue.affected_users ? issue.affected_users.toLocaleString() : 0}</div>
                          <div className="text-[10px] font-medium tracking-wider uppercase text-zinc-400 mt-0.5">Users</div>
                        </div>
                      </div>
                      <ChevronRight className="h-5 w-5 text-zinc-500 group-hover:text-zinc-200 transition-colors hidden md:block ml-1" />
                    </div>
                  </div>
                </div>
              </Link>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
