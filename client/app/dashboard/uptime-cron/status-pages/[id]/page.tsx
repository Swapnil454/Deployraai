"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useParams, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  ExternalLink,
  Globe,
  Loader2,
  Lock,
  Save,
  Trash2,
  X,
} from "lucide-react";
import MonitorSelectionList, {
  type SelectableMonitor,
  type SelectedMonitorConfig,
} from "../MonitorSelectionList";
import SlugInput, { normalizeStatusSlug } from "../SlugInput";
import { appendWorkspaceQuery, hasWorkspacePermission, notifyWorkspacesUpdated } from "../../workspaceApi";
import ConfirmModal from "../../ConfirmModal";

interface StatusPageMonitorRef {
  monitor_id: string;
  display_name?: string | null;
  description?: string | null;
}

function EditStatusPageInner() {
  const router = useRouter();
  const params = useParams();
  const searchParams = useSearchParams();
  const workspaceId = searchParams?.get("workspace") || null;
  const pageId = params.id as string;

  const [monitors, setMonitors] = useState<SelectableMonitor[]>([]);
  const [workspaceRole, setWorkspaceRole] = useState<string>("owner");
  const canEdit = hasWorkspacePermission(workspaceRole, "editor");
  const canAdmin = hasWorkspacePermission(workspaceRole, "admin");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deciding, setDeciding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showValidationErrors, setShowValidationErrors] = useState(false);

  // Form state
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTaken, setSlugTaken] = useState(false);
  const [isPublic, setIsPublic] = useState(true);
  const [publishStatus, setPublishStatus] = useState<string>("draft");
  const [requestPublish, setRequestPublish] = useState(false);
  const [selectedMap, setSelectedMap] = useState<Record<string, SelectedMonitorConfig>>({});

  const API = `${process.env.NEXT_PUBLIC_API_URL || ""}/api/uptime-cron`;

  const handleSlugStatusChange = useCallback(
    (status: { checking: boolean; available: boolean | null }) => {
      setSlugTaken(!status.checking && status.available === false);
    },
    []
  );

  useEffect(() => {
    let active = true;

    Promise.all([
      fetch(appendWorkspaceQuery(`${API}/monitors`, workspaceId), { credentials: "include" }).then((r) =>
        r.ok ? r.json() : Promise.reject(new Error("Failed to load monitors"))
      ),
      fetch(appendWorkspaceQuery(`${API}/status-pages/${pageId}`, workspaceId), { credentials: "include" }).then((r) =>
        r.ok ? r.json() : Promise.reject(new Error("Failed to load status page"))
      ),
    ])
      .then(([monitorsData, pageData]) => {
        if (!active) return;
        setMonitors(monitorsData.monitors || []);
        if (monitorsData.workspace_role) setWorkspaceRole(monitorsData.workspace_role);

        const page = pageData.status_page;
        setTitle(page.title);
        setSlug(page.slug);
        setIsPublic(page.is_public);
        const pStatus = page.publish_status || (page.is_public ? "published" : "draft");
        setPublishStatus(pStatus);
        setRequestPublish(pStatus === "pending_approval");

        const initialMap: Record<string, SelectedMonitorConfig> = {};
        if (page.monitors && Array.isArray(page.monitors)) {
          (page.monitors as StatusPageMonitorRef[]).forEach((m) => {
            initialMap[m.monitor_id] = {
              display_name: m.display_name || "",
              description: m.description || "",
            };
          });
        }
        setSelectedMap(initialMap);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message);
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [pageId, API, workspaceId]);

  const toggleMonitor = (monitor: SelectableMonitor) => {
    setSelectedMap((prev) => {
      const next = { ...prev };
      if (next[monitor.id]) {
        delete next[monitor.id];
      } else {
        next[monitor.id] = { display_name: "", description: "" };
      }
      return next;
    });
  };

  const updateMonitorField = (
    monitorId: string,
    field: keyof SelectedMonitorConfig,
    value: string
  ) => {
    setSelectedMap((prev) => {
      const current = prev[monitorId];
      if (!current) return prev;
      return {
        ...prev,
        [monitorId]: { ...current, [field]: value },
      };
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanSlug = normalizeStatusSlug(slug);
    if (!cleanSlug) {
      setError("Please enter a valid URL slug using letters or numbers.");
      return;
    }
    if (slugTaken) {
      setError("That URL slug is already taken. Choose another slug or pick the suggested one.");
      return;
    }
    const entries = Object.entries(selectedMap);
    const hasMissingFields = entries.some(
      ([, cfg]) => !cfg.display_name.trim() || !cfg.description.trim()
    );
    if (hasMissingFields) {
      setShowValidationErrors(true);
      setError("Please provide a Display Title and Description for every selected monitor.");
      return;
    }

    setSaving(true);
    setError(null);
    setShowValidationErrors(false);
    try {
      const monitorPayload = entries.map(([monitor_id, cfg]) => ({
        monitor_id,
        display_name: cfg.display_name.trim(),
        description: cfg.description.trim(),
      }));

      const res = await fetch(appendWorkspaceQuery(`${API}/status-pages/${pageId}`, workspaceId), {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          slug: cleanSlug,
          ...(canAdmin ? { is_public: isPublic } : { request_publish: requestPublish }),
          monitors: monitorPayload,
          monitor_ids: entries.map(([id]) => id),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update status page");
      notifyWorkspacesUpdated();
      router.push(appendWorkspaceQuery("/dashboard/uptime-cron/status-pages", workspaceId));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to update status page");
      setSaving(false);
    }
  };

  const handlePublishDecision = async (action: "approve" | "reject") => {
    setDeciding(true);
    setError(null);
    try {
      const res = await fetch(appendWorkspaceQuery(`${API}/status-pages/${pageId}/publish-decision`, workspaceId), {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to update publish status");
      setIsPublic(Boolean(data.status_page?.is_public));
      setPublishStatus(data.status_page?.publish_status || (action === "approve" ? "published" : "rejected"));
      notifyWorkspacesUpdated();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Action failed");
    } finally {
      setDeciding(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      const res = await fetch(appendWorkspaceQuery(`${API}/status-pages/${pageId}`, workspaceId), {
        method: "DELETE",
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to delete status page");
      setConfirmDeleteOpen(false);
      router.push(appendWorkspaceQuery("/dashboard/uptime-cron/status-pages", workspaceId));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to delete status page");
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex w-full flex-auto shrink-0 items-center justify-center bg-black">
        <Loader2 className="h-6 w-6 animate-spin text-zinc-500" />
      </div>
    );
  }

  return (
    <main className="w-full flex-auto shrink-0 bg-black px-6 py-7 pb-16 text-zinc-100 lg:px-10">
      <form onSubmit={handleSave} className="mx-auto w-full max-w-7xl space-y-6">
        <div>
          <Link
            href={appendWorkspaceQuery("/dashboard/uptime-cron/status-pages", workspaceId)}
            className="mb-4 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-zinc-400 transition-colors hover:text-zinc-100"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to status pages</span>
          </Link>

          <header className="flex flex-col justify-between gap-4 border-b border-zinc-800 pb-6 sm:flex-row sm:items-end">
            <div>
              <p className="mb-1.5 text-[11px] font-medium uppercase tracking-[0.16em] text-zinc-400">
                Status Pages
              </p>
              <h1 className="text-2xl font-semibold tracking-tight text-white">
                Edit status page
              </h1>
              <p className="mt-1.5 text-[13.5px] text-zinc-400">
                Configure branding, public visibility, and displayed services.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {slug && isPublic && (
                <Link
                  href={`/status-page/${slug}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-700/80 bg-[#18181b] px-3.5 text-[12.5px] font-medium text-zinc-200 transition-colors hover:border-zinc-600 hover:bg-[#242429] hover:text-white"
                >
                  <ExternalLink className="h-3.5 w-3.5 text-zinc-400" />
                  <span>View live page</span>
                </Link>
              )}
              {canAdmin && (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteOpen(true)}
                  disabled={deleting}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-red-600 px-3.5 text-[12.5px] font-semibold text-white transition-colors hover:bg-red-500 disabled:opacity-50"
                >
                  {deleting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="h-3.5 w-3.5" />
                  )}
                  <span>Delete page</span>
                </button>
              )}
              {canEdit && (
                <button
                  type="submit"
                  disabled={saving || !title || !slug}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white px-4 text-[12.5px] font-semibold text-black transition-colors hover:bg-zinc-200 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {saving ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Save className="h-3.5 w-3.5" />
                  )}
                  <span>{saving ? "Saving…" : "Save changes"}</span>
                </button>
              )}
            </div>
          </header>
        </div>

        {canAdmin && publishStatus === "pending_approval" && (
          <div className="flex flex-col justify-between gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 sm:flex-row sm:items-center">
            <div>
              <p className="text-[13px] font-semibold text-amber-200">
                Publish approval requested by an Editor
              </p>
              <p className="text-[12px] text-amber-200/75">
                Approve to make this status page publicly accessible at /status-page/{slug}, or reject to keep it private.
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                disabled={deciding}
                onClick={() => handlePublishDecision("reject")}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-700 bg-zinc-900 px-3 text-[12px] font-medium text-zinc-200 hover:bg-zinc-800 disabled:opacity-50"
              >
                <X className="h-3.5 w-3.5" /> Reject
              </button>
              <button
                type="button"
                disabled={deciding}
                onClick={() => handlePublishDecision("approve")}
                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-emerald-600 px-3.5 text-[12px] font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
              >
                <Check className="h-3.5 w-3.5" /> Approve &amp; Publish
              </button>
            </div>
          </div>
        )}

        {error && (
          <div className="rounded-lg border border-[#361b1e] border-l-2 border-l-red-500 bg-[#140e0f] px-4 py-3 text-[13px] text-red-300">
            {error}
          </div>
        )}

        {/* Section 1: General Settings */}
        <section className="overflow-hidden rounded-xl border border-zinc-700/75 bg-[#161619] shadow-sm">
          <div className="border-b border-zinc-700/75 bg-[#202025] px-5 py-3">
            <h2 className="text-[13.5px] font-semibold text-white">1. General settings</h2>
          </div>

          <div className="grid gap-4 p-5 lg:grid-cols-12 lg:items-start">
            <label className="block lg:col-span-4">
              <span className="mb-1.5 block text-[12.5px] font-medium text-zinc-300">
                Status Page Name
              </span>
              <input
                required
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Deployra Systems"
                className="h-10 w-full rounded-lg border border-zinc-700/80 bg-[#111114] px-3 text-[13.5px] text-white placeholder-zinc-500 outline-none transition-colors focus:border-zinc-500"
              />
            </label>

            <SlugInput
              value={slug}
              onChange={(next) => setSlug(next)}
              apiBase={API}
              excludeId={pageId}
              onStatusChange={handleSlugStatusChange}
            />

            <div className="flex h-10 items-center justify-between gap-3 rounded-lg border border-zinc-700/80 bg-[#202025] px-3.5 lg:col-span-4 lg:mt-[24px]">
              {canAdmin ? (
                <>
                  <div className="flex min-w-0 items-center gap-2.5">
                    {isPublic ? (
                      <Globe className="h-4 w-4 shrink-0 text-emerald-400" />
                    ) : (
                      <Lock className="h-4 w-4 shrink-0 text-zinc-500" />
                    )}
                    <span className="truncate text-[13px] font-medium text-zinc-200">
                      {isPublic ? "Public page" : "Private (members only)"}
                    </span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={isPublic}
                    aria-label="Make this status page public"
                    onClick={() => setIsPublic((v) => !v)}
                    className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
                      isPublic
                        ? "border-emerald-500/60 bg-emerald-500"
                        : "border-[#2a2d37] bg-[#181a20]"
                    }`}
                  >
                    <span
                      className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${
                        isPublic ? "translate-x-4.5" : "translate-x-0.5"
                      }`}
                    />
                  </button>
                </>
              ) : isPublic ? (
                <div className="flex min-w-0 items-center gap-2.5">
                  <Globe className="h-4 w-4 shrink-0 text-emerald-400" />
                  <span className="truncate text-[12.5px] font-medium text-emerald-300">
                    Published (Admin-approved)
                  </span>
                </div>
              ) : (
                <>
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Lock className="h-4 w-4 shrink-0 text-amber-400" />
                    <span className="truncate text-[12.5px] font-medium text-zinc-200">
                      {requestPublish ? "Publish approval requested" : "Draft (Private)"}
                    </span>
                  </div>
                  {canEdit && (
                    <button
                      type="button"
                      role="switch"
                      aria-checked={requestPublish}
                      aria-label="Request admin approval to publish"
                      onClick={() => setRequestPublish((v) => !v)}
                      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
                        requestPublish
                          ? "border-amber-500/60 bg-amber-500"
                          : "border-[#2a2d37] bg-[#181a20]"
                      }`}
                    >
                      <span
                        className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${
                          requestPublish ? "translate-x-4.5" : "translate-x-0.5"
                        }`}
                      />
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        </section>

        {/* Section 2: Monitors */}
        <MonitorSelectionList
          monitors={monitors}
          selectedMap={selectedMap}
          showValidationErrors={showValidationErrors}
          onToggleMonitor={toggleMonitor}
          onUpdateField={updateMonitorField}
          workspaceId={workspaceId}
        />

        {/* Bottom Actions */}
        <div className="flex items-center justify-end gap-3 border-t border-zinc-800 pt-5">
          <Link
            href={appendWorkspaceQuery("/dashboard/uptime-cron/status-pages", workspaceId)}
            className="inline-flex h-9 items-center rounded-lg border border-zinc-700/80 bg-[#18181b] px-4 text-[13px] font-medium text-zinc-200 transition-colors hover:border-zinc-600 hover:bg-[#242429] hover:text-white"
          >
            {canEdit ? "Cancel" : "Back"}
          </Link>
          {canEdit && (
            <button
              type="submit"
              disabled={saving || !title || !slug}
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-white px-5 text-[13px] font-semibold text-black transition-colors hover:bg-zinc-200 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              <span>{saving ? "Saving…" : "Save changes"}</span>
            </button>
          )}
        </div>
      </form>

      <ConfirmModal
        open={confirmDeleteOpen}
        title="Delete status page?"
        description={`Are you sure you want to delete "${title || "this status page"}"? Its public URL (/status-page/${slug || "..."}) will immediately stop working and cannot be undone.`}
        confirmLabel="Delete page"
        loading={deleting}
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={handleDelete}
      />
    </main>
  );
}

export default function EditStatusPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-black" />}>
      <EditStatusPageInner />
    </Suspense>
  );
}
