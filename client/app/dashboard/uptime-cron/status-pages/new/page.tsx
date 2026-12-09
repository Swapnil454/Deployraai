"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Globe, Loader2, Lock, Save } from "lucide-react";
import MonitorSelectionList, {
  type SelectableMonitor,
  type SelectedMonitorConfig,
} from "../MonitorSelectionList";

export default function NewStatusPage() {
  const router = useRouter();
  const [monitors, setMonitors] = useState<SelectableMonitor[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showValidationErrors, setShowValidationErrors] = useState(false);

  // Form state
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [isPublic, setIsPublic] = useState(true);
  const [slugModified, setSlugModified] = useState(false);
  const [selectedMap, setSelectedMap] = useState<Record<string, SelectedMonitorConfig>>({});

  const API = `${process.env.NEXT_PUBLIC_API_URL || ""}/api/uptime-cron`;

  useEffect(() => {
    let active = true;
    fetch(`${API}/monitors`, { credentials: "include" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("Failed to load monitors"))))
      .then((data) => {
        if (!active) return;
        setMonitors(data.monitors || []);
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
  }, [API]);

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

      const res = await fetch(`${API}/status-pages`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          slug,
          is_public: isPublic,
          monitors: monitorPayload,
          monitor_ids: entries.map(([id]) => id),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create status page");
      router.push("/dashboard/uptime-cron/status-pages");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to create status page");
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex w-full flex-auto shrink-0 items-center justify-center bg-[#09090b]">
        <Loader2 className="h-6 w-6 animate-spin text-zinc-500" />
      </div>
    );
  }

  return (
    <main className="w-full flex-auto shrink-0 bg-[#09090b] px-6 py-7 pb-16 text-zinc-100 lg:px-10">
      <form onSubmit={handleSave} className="mx-auto w-full max-w-7xl space-y-6">
        <div>
          <Link
            href="/dashboard/uptime-cron/status-pages"
            className="mb-4 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-zinc-500 transition-colors hover:text-zinc-200"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to status pages</span>
          </Link>

          <header className="flex flex-col justify-between gap-4 border-b border-[#1f2026] pb-6 sm:flex-row sm:items-end">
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
              <span>{saving ? "Creating…" : "Create status page"}</span>
            </button>
          </header>
        </div>

        {error && (
          <div className="rounded-lg border border-[#361b1e] border-l-2 border-l-red-500 bg-[#140e0f] px-4 py-3 text-[13px] text-red-300">
            {error}
          </div>
        )}

        {/* Section 1: General Settings */}
        <section className="overflow-hidden rounded-lg border border-[#1f2026] bg-[#0c0d11]">
          <div className="border-b border-[#1f2026] bg-[#111217] px-5 py-3">
            <h2 className="text-[13.5px] font-semibold text-white">1. General settings</h2>
          </div>

          <div className="grid gap-4 p-5 lg:grid-cols-12 lg:items-end">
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
                className="h-10 w-full rounded-lg border border-[#23252d] bg-[#090a0d] px-3 text-[13.5px] text-white placeholder-zinc-600 outline-none transition-colors focus:border-zinc-500"
              />
            </label>

            <label className="block lg:col-span-4">
              <span className="mb-1.5 block text-[12.5px] font-medium text-zinc-300">
                URL Slug
              </span>
              <div className="flex h-10 overflow-hidden rounded-lg border border-[#23252d] bg-[#090a0d] transition-colors focus-within:border-zinc-500">
                <span className="inline-flex shrink-0 items-center whitespace-nowrap border-r border-[#23252d] bg-[#14161c] px-3 font-mono text-[12px] text-zinc-400">
                  /status-page/
                </span>
                <input
                  required
                  type="text"
                  value={slug}
                  onChange={(e) => {
                    setSlug(e.target.value);
                    setSlugModified(true);
                  }}
                  placeholder="my-company"
                  className="min-w-0 flex-1 bg-transparent px-3 text-[13.5px] text-white placeholder-zinc-600 outline-none"
                />
              </div>
            </label>

            <div className="flex h-10 items-center justify-between gap-3 rounded-lg border border-[#23252d] bg-[#0e1015] px-3.5 lg:col-span-4">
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
        />

        {/* Bottom Actions */}
        <div className="flex items-center justify-end gap-3 border-t border-[#1f2026] pt-5">
          <Link
            href="/dashboard/uptime-cron/status-pages"
            className="inline-flex h-9 items-center rounded-lg border border-[#23252d] bg-[#111217] px-4 text-[13px] font-medium text-zinc-300 transition-colors hover:border-[#323540] hover:text-white"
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
            <span>{saving ? "Creating…" : "Create status page"}</span>
          </button>
        </div>
      </form>
    </main>
  );
}
