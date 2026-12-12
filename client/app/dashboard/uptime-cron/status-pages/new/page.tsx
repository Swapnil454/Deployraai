"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Globe, Loader2, Lock, Save } from "lucide-react";
import MonitorSelectionList, {
  type SelectableMonitor,
  type SelectedMonitorConfig,
} from "../MonitorSelectionList";
import SlugInput, { normalizeStatusSlug } from "../SlugInput";
import { appendWorkspaceQuery, hasWorkspacePermission, notifyWorkspacesUpdated } from "../../workspaceApi";

function NewStatusPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const workspaceId = searchParams?.get("workspace") || null;

  const [monitors, setMonitors] = useState<SelectableMonitor[]>([]);
  const [workspaceRole, setWorkspaceRole] = useState<string>("owner");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showValidationErrors, setShowValidationErrors] = useState(false);

  const canEdit = hasWorkspacePermission(workspaceRole, "editor");
  const canAdmin = hasWorkspacePermission(workspaceRole, "admin");

  // Form state
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTaken, setSlugTaken] = useState(false);
  const [isPublic, setIsPublic] = useState(true);
  const [requestPublish, setRequestPublish] = useState(true);
  const [slugModified, setSlugModified] = useState(false);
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
    fetch(appendWorkspaceQuery(`${API}/monitors`, workspaceId), { credentials: "include" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("Failed to load monitors"))))
      .then((data) => {
        if (!active) return;
        setMonitors(data.monitors || []);
        if (data.workspace_role) setWorkspaceRole(data.workspace_role);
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
  }, [API, workspaceId]);

  const handleTitleChange = (val: string) => {
    setTitle(val);
    if (!slugModified) {
      setSlug(
        val
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/(^-|-$)/g, "")
      );
    }
  };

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

      const res = await fetch(appendWorkspaceQuery(`${API}/status-pages`, workspaceId), {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          slug: cleanSlug,
          is_public: canAdmin ? isPublic : false,
          request_publish: canAdmin ? false : requestPublish,
          monitors: monitorPayload,
          monitor_ids: entries.map(([id]) => id),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create status page");
      notifyWorkspacesUpdated();
      router.push(appendWorkspaceQuery("/dashboard/uptime-cron/status-pages", workspaceId));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to create status page");
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex w-full flex-auto shrink-0 items-center justify-center bg-black">
        <Loader2 className="h-6 w-6 animate-spin text-zinc-500" />
      </div>
    );
  }

  if (!canEdit) {
    return (
      <main className="w-full flex-auto shrink-0 bg-black px-6 py-12 text-zinc-100 lg:px-10">
        <div className="mx-auto max-w-xl rounded-xl border border-zinc-700/75 bg-[#18181b] p-8 text-center shadow-sm">
          <h1 className="text-lg font-semibold text-white">Viewer access is read-only</h1>
          <p className="mt-2 text-[13px] text-zinc-400">
            Viewers cannot create or modify status pages. Ask the team owner or an admin for Editor access.
          </p>
          <Link
            href={appendWorkspaceQuery("/dashboard/uptime-cron/status-pages", workspaceId)}
            className="mt-5 inline-flex h-9 items-center rounded-lg bg-white px-4 text-[13px] font-semibold text-black hover:bg-zinc-200"
          >
            Back to status pages
          </Link>
        </div>
      </main>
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
                Create status page
              </h1>
              <p className="mt-1.5 text-[13.5px] text-zinc-400">
                Configure your public-facing status page and customize each displayed service.
              </p>
            </div>
            <button
              type="submit"
              disabled={saving || !title || !slug}
              className="inline-flex h-9 items-center gap-1.5 self-start rounded-lg bg-white px-4 text-[12.5px] font-semibold text-black transition-colors hover:bg-zinc-200 disabled:cursor-not-allowed disabled:opacity-50 sm:self-auto"
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              <span>
                {saving
                  ? "Creating…"
                  : canAdmin
                    ? "Create status page"
                    : requestPublish
                      ? "Create & request publish"
                      : "Create draft"}
              </span>
            </button>
          </header>
        </div>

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
                onChange={(e) => handleTitleChange(e.target.value)}
                placeholder="e.g. Deployra Systems"
                className="h-10 w-full rounded-lg border border-zinc-700/80 bg-[#111114] px-3 text-[13.5px] text-white placeholder-zinc-500 outline-none transition-colors focus:border-zinc-500"
              />
            </label>

            <SlugInput
              value={slug}
              onChange={(next, fromUser) => {
                setSlug(next);
                if (fromUser) setSlugModified(true);
              }}
              apiBase={API}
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
              ) : (
                <>
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Lock className="h-4 w-4 shrink-0 text-amber-400" />
                    <span className="truncate text-[12.5px] font-medium text-zinc-200">
                      {requestPublish ? "Request Admin approval to publish" : "Save as private draft"}
                    </span>
                  </div>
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
            Cancel
          </Link>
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
            <span>
              {saving
                ? "Creating…"
                : canAdmin
                  ? "Create status page"
                  : requestPublish
                    ? "Create & request publish"
                    : "Create draft"}
            </span>
          </button>
        </div>
      </form>
    </main>
  );
}

export default function NewStatusPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-black" />}>
      <NewStatusPageInner />
    </Suspense>
  );
}
