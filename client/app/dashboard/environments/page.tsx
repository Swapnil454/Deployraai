"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Loader2,
  Plus,
  RefreshCw,
  Rocket,
  Search,
  Variable,
} from "lucide-react";
import { ProjectAvatar } from "@/components/dashboard/ProjectAvatar";
import { EnvVariableRow } from "@/components/environments/EnvVariableRow";
import { EnvEditorModal, EnvRedeployModal, EnvViewModal } from "@/components/environments/EnvModals";
import { EnvScope, EnvVariableItem, ProjectEnvGroup } from "@/components/environments/types";

const INITIAL_VISIBLE_ROWS = 5;

export default function AllProjectsEnvironmentsPage() {
  const router = useRouter();

  const [projects, setProjects] = useState<ProjectEnvGroup[]>([]);
  const [summary, setSummary] = useState({
    totalProjects: 0,
    totalVariables: 0,
    totalSecrets: 0,
    totalConfig: 0,
    projectsWithPendingSync: 0,
  });
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"projects" | "shared">("projects");

  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | "secret" | "config" | "url_target">("all");
  const [scopeFilter, setScopeFilter] = useState<"all" | EnvScope>("all");
  const [envFilter, setEnvFilter] = useState<"all" | "production" | "preview" | "development">("all");
  const [sortBy, setSortBy] = useState<"updated" | "key_asc" | "most_vars">("updated");

  const [expandedProjects, setExpandedProjects] = useState<Record<string, boolean>>({});
  const [bannerMsg, setBannerMsg] = useState<{ type: "success" | "error"; text: string; deploymentId?: string } | null>(null);

  // Modal states
  const [editorState, setEditorState] = useState<{
    isOpen: boolean;
    mode: "add" | "edit";
    project: ProjectEnvGroup | null;
    variable: EnvVariableItem | null;
  }>({ isOpen: false, mode: "add", project: null, variable: null });

  const [viewState, setViewState] = useState<{
    isOpen: boolean;
    project: ProjectEnvGroup | null;
    variable: EnvVariableItem | null;
  }>({ isOpen: false, project: null, variable: null });

  const [redeployState, setRedeployState] = useState<{
    isOpen: boolean;
    project: ProjectEnvGroup | null;
    defaultTarget: "frontend" | "backend" | "all";
  }>({ isOpen: false, project: null, defaultTarget: "all" });

  const fetchAll = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || ""}/api/environments`, {
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to fetch environment variables");
      const data = await res.json();
      setProjects(Array.isArray(data.projects) ? data.projects : []);
      if (data.summary) setSummary(data.summary);
    } catch (err: any) {
      setBannerMsg({ type: "error", text: err.message || "Failed to load environment variables" });
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const mapped = projects.map((proj) => {
      const projectNameMatches = q ? String(proj.repoName || "").toLowerCase().includes(q) : false;

      let vars = (proj.variables || []).filter((v) => {
        if (activeTab === "shared" && v.scope !== "shared") return false;
        if (scopeFilter !== "all" && v.scope !== scopeFilter) return false;
        if (typeFilter === "secret" && !v.isSecret) return false;
        if (typeFilter === "config" && v.isSecret) return false;
        if (typeFilter === "url_target" && !v.isBackendUrlTarget && !v.isFrontendUrlTarget) return false;
        if (envFilter !== "all" && !(v.environments || ["production"]).includes(envFilter)) return false;

        if (q && !projectNameMatches) {
          return v.key.toLowerCase().includes(q);
        }
        return true;
      });

      if (sortBy === "key_asc") {
        vars = [...vars].sort((a, b) => a.key.localeCompare(b.key));
      } else {
        vars = [...vars].sort((a, b) => {
          const ta = a.updatedAt ? new Date(a.updatedAt).getTime() : 0;
          const tb = b.updatedAt ? new Date(b.updatedAt).getTime() : 0;
          return tb - ta;
        });
      }

      return { ...proj, filteredVariables: vars };
    });

    const visible = mapped.filter((p) => {
      if (activeTab === "shared") return p.filteredVariables.length > 0;
      if (q || typeFilter !== "all" || scopeFilter !== "all" || envFilter !== "all") {
        return p.filteredVariables.length > 0 || (q && String(p.repoName || "").toLowerCase().includes(q));
      }
      return true;
    });

    if (sortBy === "most_vars") {
      visible.sort((a, b) => b.filteredVariables.length - a.filteredVariables.length);
    }

    return visible;
  }, [projects, searchQuery, typeFilter, scopeFilter, envFilter, sortBy, activeTab]);

  const handleDelete = async (project: ProjectEnvGroup, variable: EnvVariableItem) => {
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || ""}/api/environments/${project._id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ key: variable.key, scope: variable.scope, syncToProvider: true }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to delete variable");
      setBannerMsg({ type: "success", text: `Deleted ${variable.key} from ${project.repoName}.` });
      fetchAll(true);
    } catch (err: any) {
      setBannerMsg({ type: "error", text: err.message || "Delete failed" });
    }
  };

  const handleSync = async (project: ProjectEnvGroup, scope: EnvScope) => {
    try {
      const target = scope === "shared" ? "all" : scope;
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || ""}/api/environments/${project._id}/sync`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ target }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Sync failed");
      setBannerMsg({ type: "success", text: `Synced environment variables for ${project.repoName}.` });
    } catch (err: any) {
      setBannerMsg({ type: "error", text: err.message || "Provider sync failed" });
    }
  };

  return (
    <div className="min-h-screen bg-black text-zinc-100 font-sans">
      <div className="max-w-[1440px] mx-auto px-5 sm:px-8 py-7 space-y-6">
        {/* Top Heading */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-[28px] font-semibold text-white tracking-tight">Environment Variables</h1>
            <p className="text-[15px] text-zinc-400 mt-1">
              Manage encrypted secrets and configuration across all projects. Select a project to open its dedicated view.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-nowrap shrink-0">
            <button
              type="button"
              onClick={() => fetchAll(false)}
              title="Refresh"
              aria-label="Refresh"
              className="h-9 w-9 xl:h-10 xl:w-10 rounded-lg border border-zinc-700 bg-[#18181f] hover:bg-[#22222b] text-zinc-100 flex items-center justify-center shrink-0 transition-colors"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>

        {/* Feedback Banner */}
        {bannerMsg && (
          <div
            className={`rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-[13.5px] ${
              bannerMsg.type === "error"
                ? "border-red-900/70 bg-red-950/40 text-red-200"
                : "border-emerald-900/70 bg-emerald-950/35 text-emerald-200"
            }`}
          >
            <span>{bannerMsg.text}</span>
            <div className="flex items-center gap-3">
              {bannerMsg.deploymentId && (
                <Link
                  href={`/dashboard/deployments/${bannerMsg.deploymentId}`}
                  className="px-3 py-1 rounded-md bg-white text-black text-[12.5px] font-semibold hover:bg-zinc-200"
                >
                  View Deployment
                </Link>
              )}
              <button
                type="button"
                onClick={() => setBannerMsg(null)}
                className="text-zinc-400 hover:text-white text-[12.5px]"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="border-b border-zinc-800 flex items-center gap-6">
          <button
            type="button"
            onClick={() => setActiveTab("projects")}
            className={`pb-3 text-[14.5px] font-medium border-b-2 transition-colors ${
              activeTab === "projects"
                ? "border-white text-white"
                : "border-transparent text-zinc-400 hover:text-zinc-200"
            }`}
          >
            Projects ({projects.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("shared")}
            className={`pb-3 text-[14.5px] font-medium border-b-2 transition-colors ${
              activeTab === "shared"
                ? "border-white text-white"
                : "border-transparent text-zinc-400 hover:text-zinc-200"
            }`}
          >
            Shared Variables
          </button>
        </div>

        {/* Filter Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-[minmax(140px,1fr)_auto_auto_auto_auto] gap-2 lg:gap-2.5">
          <div className="relative min-w-0">
            <Search className="h-4 w-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search variables or projects..."
              className="w-full h-10 xl:h-11 rounded-lg border border-zinc-800 bg-[#141418] pl-9 pr-3 text-[13px] xl:text-[14.5px] text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-600"
            />
          </div>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as any)}
            className="h-10 xl:h-11 rounded-lg border border-zinc-800 bg-[#141418] pl-3 pr-7 text-[12.5px] xl:text-[14px] font-medium text-zinc-100 focus:outline-none focus:border-zinc-600 whitespace-nowrap"
          >
            <option value="all">All Types</option>
            <option value="secret">Secret</option>
            <option value="config">Config</option>
            <option value="url_target">Auto URL Target</option>
          </select>

          <select
            value={scopeFilter}
            onChange={(e) => setScopeFilter(e.target.value as any)}
            className="h-10 xl:h-11 rounded-lg border border-zinc-800 bg-[#141418] pl-3 pr-7 text-[12.5px] xl:text-[14px] font-medium text-zinc-100 focus:outline-none focus:border-zinc-600 whitespace-nowrap"
          >
            <option value="all">All Scopes</option>
            <option value="frontend">Frontend</option>
            <option value="backend">Backend</option>
            <option value="shared">Shared</option>
          </select>

          <select
            value={envFilter}
            onChange={(e) => setEnvFilter(e.target.value as any)}
            className="h-10 xl:h-11 rounded-lg border border-zinc-800 bg-[#141418] pl-3 pr-7 text-[12.5px] xl:text-[14px] font-medium text-zinc-100 focus:outline-none focus:border-zinc-600 whitespace-nowrap"
          >
            <option value="all">All Environments</option>
            <option value="production">Production</option>
            <option value="preview">Preview</option>
            <option value="development">Development</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as any)}
            className="h-10 xl:h-11 rounded-lg border border-zinc-800 bg-[#141418] pl-3 pr-7 text-[12.5px] xl:text-[14px] font-medium text-zinc-100 focus:outline-none focus:border-zinc-600 whitespace-nowrap"
          >
            <option value="updated">Last Updated</option>
            <option value="key_asc">Key A–Z</option>
            <option value="most_vars">Most Variables</option>
          </select>
        </div>

        {/* Grouped Project Cards */}
        {loading ? (
          <div className="rounded-xl border border-zinc-800 bg-[#0d0d10] py-16 flex flex-col items-center justify-center gap-3">
            <Loader2 className="h-6 w-6 text-zinc-400 animate-spin" />
            <span className="text-[14px] text-zinc-400">Loading project environment variables...</span>
          </div>
        ) : filteredProjects.length === 0 ? (
          <div className="rounded-xl border border-zinc-800 bg-[#0d0d10] py-16 px-6 text-center space-y-3">
            <div className="mx-auto h-11 w-11 rounded-xl border border-zinc-800 bg-[#141417] flex items-center justify-center">
              <Variable className="h-5 w-5 text-zinc-400" />
            </div>
            <h3 className="text-[16px] font-semibold text-white">No matching variables found</h3>
            <p className="text-[13.5px] text-zinc-400 max-w-md mx-auto">
              Try adjusting your search or filters, or open a project to add new environment variables.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {filteredProjects.map((proj) => {
              const isExpanded = Boolean(expandedProjects[proj._id]);
              const vars = proj.filteredVariables;
              const shownVars = isExpanded ? vars : vars.slice(0, INITIAL_VISIBLE_ROWS);
              const hiddenCount = Math.max(0, vars.length - INITIAL_VISIBLE_ROWS);

              return (
                <div
                  key={proj._id}
                  className="rounded-xl border border-zinc-800 bg-[#111115] overflow-visible"
                >
                  {/* Project Card Header */}
                  <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 bg-[#16161c] rounded-t-xl">
                    <div className="flex items-center gap-3 min-w-0">
                      <button
                        type="button"
                        onClick={() => router.push(`/dashboard/environments/${proj._id}`)}
                        className="flex items-center gap-2.5 min-w-0 group text-left"
                      >
                        <div className="h-6 w-6 rounded-full overflow-hidden shrink-0">
                          <ProjectAvatar project={proj} />
                        </div>
                        <span className="text-[16px] font-semibold text-white group-hover:underline truncate">
                          {proj.repoName}
                        </span>
                      </button>

                      <span className="px-2.5 py-0.5 rounded-full bg-[#22222b] border border-zinc-700/80 text-[12.5px] font-semibold text-zinc-200">
                        {vars.length}
                      </span>

                      {proj.capabilities?.frontendPlatform && proj.capabilities.frontendPlatform !== "none" && (
                        <span className="hidden sm:inline-block px-2.5 py-0.5 rounded-md bg-[#1d1d25] border border-zinc-800 text-[12px] font-medium text-zinc-300 capitalize">
                          FE: {proj.capabilities.frontendPlatform}
                        </span>
                      )}
                      {proj.capabilities?.backendPlatform && proj.capabilities.backendPlatform !== "none" && (
                        <span className="hidden sm:inline-block px-2.5 py-0.5 rounded-md bg-[#1d1d25] border border-zinc-800 text-[12px] font-medium text-zinc-300 capitalize">
                          BE: {proj.capabilities.backendPlatform}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setEditorState({ isOpen: true, mode: "add", project: proj, variable: null })
                        }
                        className="h-9 px-3.5 rounded-lg border border-zinc-700 bg-[#1c1c24] hover:bg-[#252530] text-[13.5px] font-medium text-zinc-100 flex items-center gap-1.5 transition-colors"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add Variable
                      </button>
                      {(proj.capabilities?.hasFrontendService || proj.capabilities?.hasBackendService) && (
                        <button
                          type="button"
                          onClick={() =>
                            setRedeployState({ isOpen: true, project: proj, defaultTarget: "all" })
                          }
                          className="h-9 px-3.5 rounded-lg border border-zinc-700 bg-[#1c1c24] hover:bg-[#252530] text-[13.5px] font-medium text-zinc-100 flex items-center gap-1.5 transition-colors"
                        >
                          <Rocket className="h-3.5 w-3.5" />
                          Redeploy
                        </button>
                      )}
                      <Link
                        href={`/dashboard/environments/${proj._id}`}
                        className="h-9 px-3.5 rounded-lg bg-white hover:bg-zinc-200 text-[13.5px] font-semibold text-black flex items-center gap-1.5 transition-colors"
                      >
                        Manage
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>

                  {/* Variable Rows */}
                  {vars.length === 0 ? (
                    <div className="border-t border-zinc-800/80 px-5 py-6 flex flex-wrap items-center justify-between gap-3 text-[13.5px] text-zinc-500">
                      <span>No environment variables configured for this project yet.</span>
                      <button
                        type="button"
                        onClick={() =>
                          setEditorState({ isOpen: true, mode: "add", project: proj, variable: null })
                        }
                        className="text-[13px] font-medium text-zinc-200 hover:text-white underline"
                      >
                        Add first variable
                      </button>
                    </div>
                  ) : (
                    <>
                      {shownVars.map((variable) => (
                        <EnvVariableRow
                          key={`${proj._id}-${variable.scope}-${variable.key}`}
                          projectId={proj._id}
                          variable={variable}
                          onViewModal={(v) => setViewState({ isOpen: true, project: proj, variable: v })}
                          onEdit={(v) => setEditorState({ isOpen: true, mode: "edit", project: proj, variable: v })}
                          onDelete={(v) => handleDelete(proj, v)}
                          onSync={(scope) => handleSync(proj, scope)}
                          onRedeploy={(scope) =>
                            setRedeployState({
                              isOpen: true,
                              project: proj,
                              defaultTarget: scope === "shared" ? "all" : scope,
                            })
                          }
                        />
                      ))}

                      {hiddenCount > 0 && (
                        <div className="border-t border-zinc-800/80 py-2.5 flex justify-center bg-[#0d0d10] rounded-b-xl">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedProjects((prev) => ({ ...prev, [proj._id]: !isExpanded }))
                            }
                            className="h-8 px-4 rounded-full border border-zinc-800 bg-[#15151a] hover:bg-[#1e1e26] text-[13px] font-medium text-zinc-200 flex items-center gap-1.5 transition-colors"
                          >
                            {isExpanded ? (
                              <>
                                Show Less
                                <ChevronUp className="h-3.5 w-3.5" />
                              </>
                            ) : (
                              <>
                                Show More ({hiddenCount})
                                <ChevronDown className="h-3.5 w-3.5" />
                              </>
                            )}
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modals */}
      {editorState.project && (
        <EnvEditorModal
          isOpen={editorState.isOpen}
          mode={editorState.mode}
          projectId={editorState.project._id}
          projectName={editorState.project.repoName}
          capabilities={editorState.project.capabilities}
          initialVariable={editorState.variable}
          onClose={() => setEditorState((s) => ({ ...s, isOpen: false }))}
          onSaved={(opts) => {
            setBannerMsg({
              type: "success",
              text: opts?.message || "Environment variables updated.",
              deploymentId: opts?.deploymentId,
            });
            fetchAll(true);
          }}
        />
      )}

      {viewState.project && (
        <EnvViewModal
          isOpen={viewState.isOpen}
          projectId={viewState.project._id}
          projectName={viewState.project.repoName}
          variable={viewState.variable}
          onClose={() => setViewState((s) => ({ ...s, isOpen: false }))}
          onEdit={(v) =>
            setEditorState({ isOpen: true, mode: "edit", project: viewState.project, variable: v })
          }
          onRedeploy={(scope) =>
            setRedeployState({
              isOpen: true,
              project: viewState.project,
              defaultTarget: scope === "shared" ? "all" : scope,
            })
          }
        />
      )}

      {redeployState.project && (
        <EnvRedeployModal
          isOpen={redeployState.isOpen}
          projectId={redeployState.project._id}
          projectName={redeployState.project.repoName}
          capabilities={redeployState.project.capabilities}
          defaultTarget={redeployState.defaultTarget}
          onClose={() => setRedeployState((s) => ({ ...s, isOpen: false }))}
          onRedeployStarted={(deploymentId, message) => {
            setBannerMsg({
              type: "success",
              text: message || "Redeployment started.",
              deploymentId,
            });
            fetchAll(true);
          }}
        />
      )}
    </div>
  );
}
