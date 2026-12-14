"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Download,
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

export default function ProjectEnvironmentsPage() {
  const params = useParams<{ projectId: string }>();
  const projectId = params?.projectId || "";

  const [project, setProject] = useState<ProjectEnvGroup | null>(null);
  const [variables, setVariables] = useState<EnvVariableItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);

  const [activeTab, setActiveTab] = useState<"all" | EnvScope>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | "secret" | "config" | "url_target">("all");
  const [envFilter, setEnvFilter] = useState<"all" | "production" | "preview" | "development">("all");
  const [sortBy, setSortBy] = useState<"updated" | "key_asc">("updated");

  const [bannerMsg, setBannerMsg] = useState<{ type: "success" | "error"; text: string; deploymentId?: string } | null>(null);

  const [editorState, setEditorState] = useState<{
    isOpen: boolean;
    mode: "add" | "edit";
    variable: EnvVariableItem | null;
  }>({ isOpen: false, mode: "add", variable: null });

  const [viewVariable, setViewVariable] = useState<EnvVariableItem | null>(null);
  const [redeployModal, setRedeployModal] = useState<{
    isOpen: boolean;
    defaultTarget: "frontend" | "backend" | "all";
  }>({ isOpen: false, defaultTarget: "all" });

  const fetchProjectEnvs = useCallback(
    async (silent = false) => {
      if (!projectId) return;
      if (!silent) setLoading(true);
      try {
        const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || ""}/api/environments/${projectId}`, {
          credentials: "include",
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to load project environment variables");
        setProject(data.project);
        setVariables(Array.isArray(data.variables) ? data.variables : []);
      } catch (err: any) {
        setBannerMsg({ type: "error", text: err.message || "Load failed" });
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [projectId]
  );

  useEffect(() => {
    fetchProjectEnvs();
  }, [fetchProjectEnvs]);

  const counts = useMemo(() => {
    const c = { all: variables.length, frontend: 0, backend: 0, shared: 0, pendingRedeploy: 0 };
    for (const v of variables) {
      c[v.scope] += 1;
      if (v.needsRedeploy) c.pendingRedeploy += 1;
    }
    return c;
  }, [variables]);

  const filteredVariables = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = variables.filter((v) => {
      if (activeTab !== "all" && v.scope !== activeTab) return false;
      if (typeFilter === "secret" && !v.isSecret) return false;
      if (typeFilter === "config" && v.isSecret) return false;
      if (typeFilter === "url_target" && !v.isBackendUrlTarget && !v.isFrontendUrlTarget) return false;
      if (envFilter !== "all" && !(v.environments || ["production"]).includes(envFilter)) return false;
      if (q && !v.key.toLowerCase().includes(q)) return false;
      return true;
    });

    if (sortBy === "key_asc") {
      return [...list].sort((a, b) => a.key.localeCompare(b.key));
    }
    return [...list].sort((a, b) => {
      const ta = a.updatedAt ? new Date(a.updatedAt).getTime() : 0;
      const tb = b.updatedAt ? new Date(b.updatedAt).getTime() : 0;
      return tb - ta;
    });
  }, [variables, activeTab, typeFilter, envFilter, searchQuery, sortBy]);

  const handleDelete = async (variable: EnvVariableItem) => {
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || ""}/api/environments/${projectId}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ key: variable.key, scope: variable.scope, syncToProvider: true }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to delete variable");
      setBannerMsg({ type: "success", text: `Deleted ${variable.key}.` });
      fetchProjectEnvs(true);
    } catch (err: any) {
      setBannerMsg({ type: "error", text: err.message });
    }
  };

  const handleSync = async (target: "frontend" | "backend" | "all" = "all") => {
    setSyncing(true);
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || ""}/api/environments/${projectId}/sync`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ target }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Sync failed");
      const summaryParts: string[] = [];
      if (data.syncResult?.frontend) {
        summaryParts.push(`Frontend (${data.syncResult.frontend.platform || "none"}): ${data.syncResult.frontend.status}`);
      }
      if (data.syncResult?.backend) {
        summaryParts.push(`Backend (${data.syncResult.backend.platform || "none"}): ${data.syncResult.backend.status}`);
      }
      setBannerMsg({
        type: "success",
        text: summaryParts.length > 0 ? summaryParts.join(" · ") : "Environment variables synced.",
      });
    } catch (err: any) {
      setBannerMsg({ type: "error", text: err.message });
    } finally {
      setSyncing(false);
    }
  };

  const handleExportEnv = async () => {
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || ""}/api/environments/${projectId}/export`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ scope: activeTab }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Export failed");
      const blob = new Blob([data.content], { type: "text/plain;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = data.filename || `${project?.repoName || "project"}.env`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      setBannerMsg({ type: "error", text: err.message });
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center">
        <Loader2 className="h-6 w-6 text-zinc-400 animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-black text-zinc-100 font-sans">
      <div className="max-w-[1440px] mx-auto px-5 sm:px-8 py-7 space-y-6">
        {/* Top Breadcrumb + Title + Actions */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-[13px] text-zinc-400">
              <Link href="/dashboard/environments" className="hover:text-white flex items-center gap-1 transition-colors">
                <ArrowLeft className="h-3.5 w-3.5" />
                All Projects
              </Link>
              <span>/</span>
              <span className="flex items-center gap-2 text-zinc-200 font-medium">
                {project && (
                  <span className="h-4 w-4 rounded-full overflow-hidden inline-flex">
                    <ProjectAvatar project={project} />
                  </span>
                )}
                {project?.repoName || "Project"}
              </span>
            </div>

            <h1 className="text-[28px] font-semibold text-white tracking-tight">Environment Variables</h1>
            <p className="text-[15px] text-zinc-400">
              Store API keys, tokens, and runtime configuration securely for{" "}
              <span className="text-zinc-200 font-medium">{project?.repoName}</span>.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-nowrap shrink-0 overflow-x-auto">
            <button
              type="button"
              onClick={handleExportEnv}
              className="h-9 xl:h-10 px-2.5 xl:px-3.5 rounded-lg border border-zinc-700 bg-[#18181f] hover:bg-[#22222b] text-[12.5px] xl:text-[13.5px] font-medium text-zinc-100 flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <Download className="h-3.5 w-3.5 xl:h-4 xl:w-4 shrink-0" />
              Export .env
            </button>
            <button
              type="button"
              onClick={() => handleSync("all")}
              disabled={syncing}
              className="h-9 xl:h-10 px-2.5 xl:px-3.5 rounded-lg border border-zinc-700 bg-[#18181f] hover:bg-[#22222b] text-[12.5px] xl:text-[13.5px] font-medium text-zinc-100 flex items-center gap-1.5 whitespace-nowrap transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 xl:h-4 xl:w-4 shrink-0 ${syncing ? "animate-spin" : ""}`} />
              Sync to Provider
            </button>
            <button
              type="button"
              onClick={() => setRedeployModal({ isOpen: true, defaultTarget: "all" })}
              className="h-9 xl:h-10 px-2.5 xl:px-3.5 rounded-lg border border-zinc-600 bg-[#1e1e26] hover:bg-[#272732] text-[12.5px] xl:text-[13.5px] font-medium text-white flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <Rocket className="h-3.5 w-3.5 xl:h-4 xl:w-4 shrink-0" />
              Redeploy
            </button>
            <button
              type="button"
              onClick={() => setEditorState({ isOpen: true, mode: "add", variable: null })}
              className="h-9 xl:h-10 px-3 xl:px-4 rounded-lg bg-white hover:bg-zinc-200 text-[12.5px] xl:text-[14px] font-semibold text-black flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <Plus className="h-3.5 w-3.5 xl:h-4 xl:w-4 shrink-0" />
              Add Environment Variable
            </button>
          </div>
        </div>

        {/* Feedback / Pending Redeploy Banner */}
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
              <button type="button" onClick={() => setBannerMsg(null)} className="text-zinc-400 hover:text-white text-[12.5px]">
                Dismiss
              </button>
            </div>
          </div>
        )}

        {counts.pendingRedeploy > 0 && (
          <div className="rounded-xl border border-amber-900/60 bg-amber-950/25 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <span className="text-[13.5px] text-amber-200">
              {counts.pendingRedeploy} variable{counts.pendingRedeploy === 1 ? "" : "s"} modified after the latest deployment. Redeploy to apply changes to live services.
            </span>
            <button
              type="button"
              onClick={() => setRedeployModal({ isOpen: true, defaultTarget: "all" })}
              className="h-8 px-3.5 rounded-lg bg-white hover:bg-zinc-200 text-[12.5px] font-semibold text-black flex items-center gap-1.5"
            >
              <Rocket className="h-3.5 w-3.5" />
              Redeploy Now
            </button>
          </div>
        )}

        {/* Scope Tabs */}
        <div className="border-b border-zinc-800 flex items-center gap-6 overflow-x-auto">
          {[
            { id: "all", label: `Project (${counts.all})` },
            { id: "frontend", label: `Frontend (${counts.frontend})` },
            { id: "backend", label: `Backend (${counts.backend})` },
            { id: "shared", label: `Shared (${counts.shared})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as any)}
              className={`pb-3 text-[14.5px] font-medium border-b-2 whitespace-nowrap transition-colors ${
                activeTab === tab.id
                  ? "border-white text-white"
                  : "border-transparent text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Filter Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-[minmax(150px,1fr)_auto_auto_auto] gap-2 lg:gap-2.5">
          <div className="relative min-w-0">
            <Search className="h-4 w-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search variables..."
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
          </select>
        </div>

        {/* Variables Table Card */}
        <div className="rounded-xl border border-zinc-800 bg-[#111115]">
          <div className="hidden lg:grid grid-cols-[minmax(240px,1.55fr)_minmax(180px,1.15fr)_minmax(160px,1fr)_100px_135px_84px] gap-3.5 px-5 py-3.5 text-[13px] font-medium text-zinc-400 bg-[#16161c] rounded-t-xl">
            <div>Key</div>
            <div>Value</div>
            <div>Environments</div>
            <div>Type</div>
            <div>Updated</div>
            <div className="text-right">Actions</div>
          </div>

          {filteredVariables.length === 0 ? (
            <div className="py-16 px-6 text-center space-y-3 border-t border-zinc-800/80">
              <div className="mx-auto h-11 w-11 rounded-xl border border-zinc-800 bg-[#141417] flex items-center justify-center">
                <Variable className="h-5 w-5 text-zinc-400" />
              </div>
              <h3 className="text-[16px] font-semibold text-white">No environment variables</h3>
              <p className="text-[13.5px] text-zinc-400">
                Add a variable individually or paste your <code className="text-zinc-200">.env</code> file to get started.
              </p>
              <button
                type="button"
                onClick={() => setEditorState({ isOpen: true, mode: "add", variable: null })}
                className="inline-flex h-9 px-4 rounded-lg bg-white hover:bg-zinc-200 text-[13.5px] font-semibold text-black items-center gap-2"
              >
                <Plus className="h-4 w-4" />
                Add Environment Variable
              </button>
            </div>
          ) : (
            filteredVariables.map((variable) => (
              <EnvVariableRow
                key={`${variable.scope}-${variable.key}`}
                projectId={projectId}
                variable={variable}
                showScopeBadge={activeTab === "all"}
                onViewModal={(v) => setViewVariable(v)}
                onEdit={(v) => setEditorState({ isOpen: true, mode: "edit", variable: v })}
                onDelete={(v) => handleDelete(v)}
                onSync={(scope) => handleSync(scope === "shared" ? "all" : scope)}
                onRedeploy={(scope) =>
                  setRedeployModal({ isOpen: true, defaultTarget: scope === "shared" ? "all" : scope })
                }
              />
            ))
          )}
        </div>

        {/* Footer Platform Strip */}
        {project && (
          <div className="rounded-xl border border-zinc-800 bg-[#141418] px-5 py-4 flex flex-wrap items-center justify-between gap-3 text-[14px] text-zinc-400">
            <div className="flex flex-wrap items-center gap-5">
              <span>
                Frontend: <strong className="text-zinc-100 capitalize">{project.capabilities?.frontendPlatform || "none"}</strong>
              </span>
              <span>
                Backend: <strong className="text-zinc-100 capitalize">{project.capabilities?.backendPlatform || "none"}</strong>
              </span>
              <span>
                Branch: <strong className="text-zinc-100">{project.selectedBranch || "main"}</strong>
              </span>
            </div>
            <Link
              href={`/dashboard/projects/${projectId}/deployments`}
              className="text-zinc-300 hover:text-white font-medium"
            >
              View Project Deployments →
            </Link>
          </div>
        )}
      </div>

      {/* Modals */}
      {project && (
        <>
          <EnvEditorModal
            isOpen={editorState.isOpen}
            mode={editorState.mode}
            projectId={projectId}
            projectName={project.repoName}
            capabilities={project.capabilities}
            initialVariable={editorState.variable}
            initialScope={activeTab === "all" ? "frontend" : activeTab}
            onClose={() => setEditorState((s) => ({ ...s, isOpen: false }))}
            onSaved={(opts) => {
              setBannerMsg({
                type: "success",
                text: opts?.message || "Environment variables saved.",
                deploymentId: opts?.deploymentId,
              });
              fetchProjectEnvs(true);
            }}
          />

          <EnvViewModal
            isOpen={Boolean(viewVariable)}
            projectId={projectId}
            projectName={project.repoName}
            variable={viewVariable}
            onClose={() => setViewVariable(null)}
            onEdit={(v) => setEditorState({ isOpen: true, mode: "edit", variable: v })}
            onRedeploy={(scope) =>
              setRedeployModal({ isOpen: true, defaultTarget: scope === "shared" ? "all" : scope })
            }
          />

          <EnvRedeployModal
            isOpen={redeployModal.isOpen}
            projectId={projectId}
            projectName={project.repoName}
            capabilities={project.capabilities}
            defaultTarget={redeployModal.defaultTarget}
            onClose={() => setRedeployModal((s) => ({ ...s, isOpen: false }))}
            onRedeployStarted={(deploymentId, message) => {
              setBannerMsg({
                type: "success",
                text: message || "Redeployment started.",
                deploymentId,
              });
              fetchProjectEnvs(true);
            }}
          />
        </>
      )}
    </div>
  );
}
