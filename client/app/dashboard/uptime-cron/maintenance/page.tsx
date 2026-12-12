"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Calendar,
  Check,
  Clock,
  Loader2,
  Monitor as MonitorIcon,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import { appendWorkspaceQuery, hasWorkspacePermission } from "../workspaceApi";
import ConfirmModal from "../ConfirmModal";

interface MaintenanceWindow {
  id: string;
  name: string;
  timezone: string;
  recurrence_type: string;
  start_time: string | null;
  duration_minutes: number;
  days_of_week: string[] | null;
  one_time_start_at: string | null;
  active: boolean;
  monitor_ids: string[];
  total_suppressed_checks: number;
  failed_suppressed_checks: number;
}

interface MonitorItem {
  id: string;
  monitor_type: string;
  url?: string;
  target_host?: string;
  dns_hostname?: string;
  udp_dns_query_name?: string;
  group_name?: string;
}

const getMonitorTarget = (m: MonitorItem) => {
  if (m.monitor_type === "http" || m.monitor_type === "keyword" || m.monitor_type === "api") {
    return m.url || "HTTP Monitor";
  }
  if (m.monitor_type === "ping" || m.monitor_type === "port") {
    return m.target_host || "Host Monitor";
  }
  if (m.monitor_type === "dns") return m.dns_hostname || "DNS Monitor";
  if (m.monitor_type === "udp") return m.udp_dns_query_name || m.target_host || "UDP Probe";
  return m.url || "Monitor";
};

const WEEKDAYS = [
  { value: "MO", label: "Mo" },
  { value: "TU", label: "Tu" },
  { value: "WE", label: "We" },
  { value: "TH", label: "Th" },
  { value: "FR", label: "Fr" },
  { value: "SA", label: "Sa" },
  { value: "SU", label: "Su" },
];

const DURATION_PRESETS = [15, 30, 60, 120, 240];

function MaintenanceWindowsPageInner() {
  const searchParams = useSearchParams();
  const workspaceId = searchParams?.get("workspace") || null;

  const [windows, setWindows] = useState<MaintenanceWindow[]>([]);
  const [monitors, setMonitors] = useState<MonitorItem[]>([]);
  const [workspaceRole, setWorkspaceRole] = useState<string>("owner");
  const [workspaceTeamName, setWorkspaceTeamName] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const canEdit = hasWorkspacePermission(workspaceRole, "editor");
  const canAdmin = hasWorkspacePermission(workspaceRole, "admin");

  const [isCreating, setIsCreating] = useState(false);
  const [monitorQuery, setMonitorQuery] = useState("");
  const [formData, setFormData] = useState({
    name: "",
    recurrence_type: "one_time",
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    start_time: "09:00",
    duration_minutes: 60,
    days_of_week: [] as string[],
    one_time_start_at: "",
    monitor_ids: [] as string[],
  });
  const [submitting, setSubmitting] = useState(false);
  const [confirmDeleteWindowId, setConfirmDeleteWindowId] = useState<string | null>(null);
  const [deletingWindow, setDeletingWindow] = useState(false);

  const timezones = Intl.supportedValuesOf("timeZone");
  const API = `${process.env.NEXT_PUBLIC_API_URL || ""}/api/uptime-cron`;

  const reloadAll = useCallback(async () => {
    setRefreshing(true);
    try {
      const [wRes, mRes] = await Promise.all([
        fetch(appendWorkspaceQuery(`${API}/maintenance`, workspaceId), { credentials: "include" }),
        fetch(appendWorkspaceQuery(`${API}/monitors`, workspaceId), { credentials: "include" }),
      ]);
      if (!wRes.ok) throw new Error("Failed to load maintenance windows");
      const wData = await wRes.json();
      setWindows(wData.windows || []);
      if (wData.workspace_role) setWorkspaceRole(wData.workspace_role);
      setWorkspaceTeamName(wData.workspace_team_name || null);
      if (mRes.ok) {
        const mData = await mRes.json();
        setMonitors(mData.monitors || []);
      }
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load maintenance windows");
    } finally {
      setRefreshing(false);
    }
  }, [API, workspaceId]);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch(appendWorkspaceQuery(`${API}/maintenance`, workspaceId), { credentials: "include" }).then(
        async (res) => {
          if (!res.ok) throw new Error("Failed to load maintenance windows");
          return res.json();
        }
      ),
      fetch(appendWorkspaceQuery(`${API}/monitors`, workspaceId), { credentials: "include" })
        .then((res) => (res.ok ? res.json() : null))
        .catch(() => null),
    ])
      .then(([wData, mData]) => {
        if (!active) return;
        setWindows(wData.windows || []);
        if (wData.workspace_role) setWorkspaceRole(wData.workspace_role);
        setWorkspaceTeamName(wData.workspace_team_name || null);
        if (mData?.monitors) setMonitors(mData.monitors);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Failed to load maintenance windows");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [API, workspaceId]);

  const toggleDay = (day: string) => {
    setFormData((prev) => ({
      ...prev,
      days_of_week: prev.days_of_week.includes(day)
        ? prev.days_of_week.filter((d) => d !== day)
        : [...prev.days_of_week, day],
    }));
  };

  const toggleMonitor = (id: string) => {
    setFormData((prev) => ({
      ...prev,
      monitor_ids: prev.monitor_ids.includes(id)
        ? prev.monitor_ids.filter((m) => m !== id)
        : [...prev.monitor_ids, id],
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!formData.name.trim()) {
      setFormError("Please enter a name for this maintenance window.");
      return;
    }

    if (formData.recurrence_type === "weekly" && formData.days_of_week.length === 0) {
      setFormError("Select at least one weekday for a weekly maintenance window.");
      return;
    }

    let finalOneTime: string | null = null;
    if (formData.recurrence_type === "one_time") {
      if (!formData.one_time_start_at) {
        setFormError("Please choose a start date and time for the one-time window.");
        return;
      }
      finalOneTime = new Date(formData.one_time_start_at).toISOString();
    }

    setSubmitting(true);
    try {
      const res = await fetch(appendWorkspaceQuery(`${API}/maintenance`, workspaceId), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          ...formData,
          name: formData.name.trim(),
          duration_minutes: Math.max(1, Math.min(1440, Number(formData.duration_minutes) || 60)),
          one_time_start_at: finalOneTime,
          start_time: formData.recurrence_type === "weekly" ? formData.start_time : null,
          days_of_week: formData.recurrence_type === "weekly" ? formData.days_of_week : null,
        }),
      });

      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(d.error || "Failed to create maintenance window");
      }

      await reloadAll();
      setIsCreating(false);
      setMonitorQuery("");
      setFormData({
        name: "",
        recurrence_type: "one_time",
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        start_time: "09:00",
        duration_minutes: 60,
        days_of_week: [],
        one_time_start_at: "",
        monitor_ids: [],
      });
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : "Failed to create maintenance window");
    } finally {
      setSubmitting(false);
    }
  };

  const toggleActive = async (id: string, current: boolean) => {
    if (!canEdit) return;
    try {
      await fetch(appendWorkspaceQuery(`${API}/maintenance/${id}/toggle`, workspaceId), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ active: !current }),
      });
      await reloadAll();
    } catch (err) {
      console.error(err);
    }
  };

  const deleteWindow = (id: string) => {
    if (!canAdmin) return;
    setConfirmDeleteWindowId(id);
  };

  const executeDeleteWindow = async () => {
    if (!canAdmin || !confirmDeleteWindowId || deletingWindow) return;
    setDeletingWindow(true);
    try {
      await fetch(appendWorkspaceQuery(`${API}/maintenance/${confirmDeleteWindowId}`, workspaceId), {
        method: "DELETE",
        credentials: "include",
      });
      setConfirmDeleteWindowId(null);
      await reloadAll();
    } catch (err) {
      console.error(err);
    } finally {
      setDeletingWindow(false);
    }
  };

  if (isCreating) {
    const filteredMonitors = monitors.filter((m) => {
      if (!monitorQuery.trim()) return true;
      const q = monitorQuery.toLowerCase();
      return (
        getMonitorTarget(m).toLowerCase().includes(q) ||
        (m.group_name || "").toLowerCase().includes(q) ||
        m.monitor_type.toLowerCase().includes(q)
      );
    });

    const groupedMonitors = filteredMonitors.reduce((acc, m) => {
      const group = m.group_name || "Monitors (default)";
      if (!acc[group]) acc[group] = [];
      acc[group].push(m);
      return acc;
    }, {} as Record<string, MonitorItem[]>);

    return (
      <main className="w-full min-w-0 flex-auto shrink-0 bg-black px-6 py-7 pb-16 text-zinc-100 lg:px-10">
        <form onSubmit={handleSubmit} className="mx-auto w-full max-w-7xl space-y-6">
          <div>
            <button
              type="button"
              onClick={() => {
                setIsCreating(false);
                setFormError(null);
              }}
              className="mb-4 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-zinc-400 transition-colors hover:text-zinc-100"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to maintenance</span>
            </button>

            <header className="flex flex-col justify-between gap-4 border-b border-zinc-800 pb-6 sm:flex-row sm:items-end">
              <div>
                <p className="mb-1.5 text-[11px] font-medium uppercase tracking-[0.16em] text-zinc-400">
                  {workspaceTeamName
                    ? `Uptime Cron Job (${workspaceTeamName}) · ${workspaceRole}`
                    : "Maintenance"}
                </p>
                <h1 className="text-2xl font-semibold tracking-tight text-white">
                  Create maintenance window
                </h1>
                <p className="mt-1.5 text-[13.5px] text-zinc-400">
                  Silence incident alerts cleanly during deployments, database migrations, or scheduled upkeep.
                </p>
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex h-9 items-center gap-1.5 self-start rounded-lg bg-white px-4 text-[13px] font-semibold text-black transition-colors hover:bg-zinc-200 disabled:cursor-not-allowed disabled:opacity-50 sm:self-auto"
              >
                {submitting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Check className="h-3.5 w-3.5" />
                )}
                <span>{submitting ? "Saving..." : "Save maintenance window"}</span>
              </button>
            </header>
          </div>

          {formError && (
            <div className="rounded-lg border border-[#361b1e] border-l-2 border-l-red-500 bg-[#140e0f] px-4 py-3 text-[13px] text-red-300">
              {formError}
            </div>
          )}

          {/* Section 1: Schedule */}
          <section className="overflow-hidden rounded-xl border border-zinc-700/75 bg-[#161619] shadow-sm">
            <div className="border-b border-zinc-700/75 bg-[#202025] px-5 py-3">
              <h2 className="text-[13.5px] font-semibold text-white">
                1. Schedule &amp; timing
              </h2>
            </div>

            <div className="space-y-5 p-5">
              <div className="grid gap-4 md:grid-cols-12">
                <label className="block md:col-span-5">
                  <span className="mb-1.5 block text-[12.5px] font-medium text-zinc-300">
                    Friendly Name
                  </span>
                  <input
                    required
                    type="text"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="e.g. Weekly Database Migration"
                    className="h-10 w-full rounded-lg border border-zinc-700/80 bg-[#111114] px-3 text-[13.5px] text-white placeholder-zinc-500 outline-none transition-colors focus:border-zinc-500"
                  />
                </label>

                <div className="md:col-span-4">
                  <span className="mb-1.5 block text-[12.5px] font-medium text-zinc-300">
                    Recurrence
                  </span>
                  <div className="grid h-10 grid-cols-2 rounded-lg border border-zinc-700/80 bg-[#111114] p-1">
                    <button
                      type="button"
                      onClick={() =>
                        setFormData({ ...formData, recurrence_type: "one_time" })
                      }
                      className={`rounded-md text-[12.5px] font-medium transition-colors ${
                        formData.recurrence_type === "one_time"
                          ? "bg-[#26262e] text-white"
                          : "text-zinc-400 hover:text-zinc-200"
                      }`}
                    >
                      One-time
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setFormData({ ...formData, recurrence_type: "weekly" })
                      }
                      className={`rounded-md text-[12.5px] font-medium transition-colors ${
                        formData.recurrence_type === "weekly"
                          ? "bg-[#26262e] text-white"
                          : "text-zinc-400 hover:text-zinc-200"
                      }`}
                    >
                      Weekly
                    </button>
                  </div>
                </div>

                <label className="block md:col-span-3">
                  <span className="mb-1.5 block text-[12.5px] font-medium text-zinc-300">
                    Duration
                  </span>
                  <div className="relative flex items-center">
                    <input
                      required
                      type="number"
                      min={1}
                      max={1440}
                      value={formData.duration_minutes}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          duration_minutes: Math.max(1, parseInt(e.target.value, 10) || 1),
                        })
                      }
                      className="h-10 w-full rounded-lg border border-zinc-700/80 bg-[#111114] pl-3 pr-14 text-[13.5px] text-white outline-none transition-colors focus:border-zinc-500"
                    />
                    <span className="pointer-events-none absolute right-3 text-[12px] text-zinc-500">
                      min
                    </span>
                  </div>
                </label>
              </div>

              <div className="grid gap-4 md:grid-cols-12 md:items-start">
                {formData.recurrence_type === "weekly" ? (
                  <>
                    <div className="md:col-span-5">
                      <span className="mb-1.5 block text-[12.5px] font-medium text-zinc-300">
                        Days to repeat
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {WEEKDAYS.map((day) => {
                          const selected = formData.days_of_week.includes(day.value);
                          return (
                            <button
                              type="button"
                              key={day.value}
                              onClick={() => toggleDay(day.value)}
                              className={`h-10 w-10 rounded-lg border text-[12px] font-semibold transition-colors ${
                                selected
                                  ? "border-white bg-white text-black"
                                  : "border-zinc-700/80 bg-[#111114] text-zinc-400 hover:border-zinc-500 hover:text-zinc-200"
                              }`}
                            >
                              {day.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <label className="block md:col-span-3">
                      <span className="mb-1.5 block text-[12.5px] font-medium text-zinc-300">
                        Start Time
                      </span>
                      <input
                        required
                        type="time"
                        value={formData.start_time}
                        onChange={(e) =>
                          setFormData({ ...formData, start_time: e.target.value })
                        }
                        className="h-10 w-full rounded-lg border border-zinc-700/80 bg-[#111114] px-3 text-[13.5px] text-white outline-none transition-colors focus:border-zinc-500 [color-scheme:dark]"
                      />
                    </label>
                  </>
                ) : (
                  <label className="block md:col-span-5">
                    <span className="mb-1.5 block text-[12.5px] font-medium text-zinc-300">
                      Start Date &amp; Time
                    </span>
                    <input
                      required
                      type="datetime-local"
                      value={formData.one_time_start_at}
                      onChange={(e) =>
                        setFormData({ ...formData, one_time_start_at: e.target.value })
                      }
                      className="h-10 w-full rounded-lg border border-zinc-700/80 bg-[#111114] px-3 text-[13.5px] text-white outline-none transition-colors focus:border-zinc-500 [color-scheme:dark]"
                    />
                  </label>
                )}

                <label
                  className={`block ${
                    formData.recurrence_type === "weekly" ? "md:col-span-4" : "md:col-span-7"
                  }`}
                >
                  <span className="mb-1.5 block text-[12.5px] font-medium text-zinc-300">
                    IANA Timezone
                  </span>
                  <select
                    value={formData.timezone}
                    onChange={(e) =>
                      setFormData({ ...formData, timezone: e.target.value })
                    }
                    className="h-10 w-full rounded-lg border border-zinc-700/80 bg-[#111114] px-3 text-[13.5px] text-white outline-none transition-colors focus:border-zinc-500"
                  >
                    {timezones.map((tz) => (
                      <option key={tz} value={tz}>
                        {tz}
                      </option>
                    ))}
                  </select>
                  <span className="mt-1.5 block text-[11px] text-zinc-400">
                    Evaluated strictly in this timezone (automatic DST handling).
                  </span>
                </label>
              </div>

              {/* Quick Duration Presets */}
              <div className="flex flex-wrap items-center gap-2 border-t border-zinc-800/90 pt-4">
                <span className="text-[11.5px] text-zinc-400">Quick duration:</span>
                {DURATION_PRESETS.map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => setFormData((f) => ({ ...f, duration_minutes: mins }))}
                    className={`rounded-md border px-2.5 py-1 text-[11.5px] font-medium transition-colors ${
                      formData.duration_minutes === mins
                        ? "border-zinc-400 bg-[#26262e] text-white"
                        : "border-zinc-700/80 bg-[#111114] text-zinc-300 hover:border-zinc-500 hover:text-white"
                    }`}
                  >
                    {mins >= 60 ? `${mins / 60}h` : `${mins}m`}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* Section 2: Monitor Scope */}
          <section className="overflow-hidden rounded-xl border border-zinc-700/75 bg-[#161619] shadow-sm">
            <div className="flex flex-col justify-between gap-3 border-b border-zinc-700/75 bg-[#202025] px-5 py-3 sm:flex-row sm:items-center">
              <div>
                <h2 className="text-[13.5px] font-semibold text-white">2. Monitor Scope</h2>
                <p className="text-[12px] text-zinc-400">
                  Leave empty to apply this window to all monitors, or choose specific targets below.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="rounded-md border border-zinc-700/80 bg-[#242429] px-2.5 py-1 text-[11.5px] font-medium text-zinc-200">
                  {formData.monitor_ids.length === 0
                    ? "All monitors"
                    : `${formData.monitor_ids.length} selected`}
                </span>
                {formData.monitor_ids.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setFormData((f) => ({ ...f, monitor_ids: [] }))}
                    className="rounded-md border border-zinc-700/80 bg-[#18181b] px-2.5 py-1 text-[11.5px] font-medium text-zinc-300 hover:text-white"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-4 p-5">
              <label className="flex h-9 max-w-md items-center gap-2 rounded-lg border border-zinc-700/80 bg-[#111114] px-3 focus-within:border-zinc-500">
                <Search className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                <input
                  type="text"
                  value={monitorQuery}
                  onChange={(e) => setMonitorQuery(e.target.value)}
                  placeholder="Filter monitors by URL, host, or group..."
                  className="w-full bg-transparent text-[13px] text-white outline-none placeholder:text-zinc-500"
                />
              </label>

              {monitors.length === 0 ? (
                <p className="py-6 text-center text-[13px] text-zinc-400">
                  No monitors found in this workspace.
                </p>
              ) : filteredMonitors.length === 0 ? (
                <p className="py-6 text-center text-[13px] text-zinc-400">
                  No monitors match &quot;{monitorQuery}&quot;.
                </p>
              ) : (
                <div className="max-h-[340px] space-y-5 overflow-y-auto pr-1">
                  {Object.entries(groupedMonitors).map(([group, groupMonitors]) => (
                    <div key={group} className="space-y-2">
                      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                        {group}
                      </h3>
                      <div className="grid gap-2.5 sm:grid-cols-2">
                        {groupMonitors.map((m) => {
                          const checked = formData.monitor_ids.includes(m.id);
                          return (
                            <button
                              type="button"
                              key={m.id}
                              onClick={() => toggleMonitor(m.id)}
                              className={`flex items-center gap-3 rounded-lg border px-3.5 py-2.5 text-left transition-colors ${
                                checked
                                  ? "border-white/50 bg-[#25252c]"
                                  : "border-zinc-700/80 bg-[#18181b] hover:border-zinc-600"
                              }`}
                            >
                              <span
                                className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                                  checked
                                    ? "border-white bg-white text-black"
                                    : "border-zinc-600 bg-[#141417] text-transparent"
                                }`}
                              >
                                <Check className="h-3 w-3 stroke-[2.75]" />
                              </span>
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-[13px] font-medium text-white">
                                  {getMonitorTarget(m)}
                                </p>
                                <p className="font-mono text-[10.5px] uppercase text-zinc-500">
                                  {m.monitor_type}
                                </p>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* Bottom Bar */}
          <div className="flex items-center justify-end gap-3 border-t border-zinc-800 pt-5">
            <button
              type="button"
              onClick={() => {
                setIsCreating(false);
                setFormError(null);
              }}
              className="inline-flex h-9 items-center rounded-lg border border-zinc-700/80 bg-[#18181b] px-4 text-[13px] font-medium text-zinc-200 transition-colors hover:border-zinc-600 hover:bg-[#242429] hover:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white px-5 text-[13px] font-semibold text-black transition-colors hover:bg-zinc-200 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Check className="h-3.5 w-3.5" />
              )}
              <span>{submitting ? "Saving..." : "Save maintenance window"}</span>
            </button>
          </div>
        </form>
      </main>
    );
  }

  const activeWindowsCount = windows.filter((w) => w.active).length;
  const totalSuppressedCount = windows.reduce(
    (sum, w) => sum + (w.total_suppressed_checks || 0),
    0
  );
  const failedSuppressedCount = windows.reduce(
    (sum, w) => sum + (w.failed_suppressed_checks || 0),
    0
  );

  return (
    <main className="w-full min-w-0 flex-auto shrink-0 bg-black px-6 py-7 pb-16 text-zinc-100 lg:px-10">
      <div className="mx-auto w-full max-w-7xl space-y-6">
        <header className="flex flex-col justify-between gap-4 border-b border-zinc-800 pb-6 md:flex-row md:items-end">
          <div>
            <p className="mb-1.5 text-[11px] font-medium uppercase tracking-[0.16em] text-zinc-400">
              {workspaceTeamName
                ? `Uptime Cron Job (${workspaceTeamName}) · ${workspaceRole}`
                : "Uptime Monitoring"}
            </p>
            <h1 className="flex items-center gap-3 text-2xl font-semibold tracking-tight text-white">
              <span className="grid h-9 w-9 place-items-center rounded-lg border border-zinc-700/80 bg-[#18181b] text-zinc-100 shadow-sm">
                <ShieldAlert className="h-4 w-4" />
              </span>
              <span>Maintenance windows</span>
              {loading && <Loader2 className="h-4 w-4 animate-spin text-zinc-400" />}
            </h1>
            <p className="mt-2 text-[13.5px] text-zinc-400">
              Plan scheduled downtime without triggering incident alerts or noisy notifications.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void reloadAll()}
              disabled={refreshing}
              title="Refresh"
              className="grid h-9 w-9 place-items-center rounded-lg border border-zinc-700/80 bg-[#18181b] text-zinc-300 transition-colors hover:border-zinc-600 hover:bg-[#242429] hover:text-white disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
            </button>
            {canEdit && (
              <button
                type="button"
                onClick={() => {
                  setFormError(null);
                  setIsCreating(true);
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white px-4 text-[13px] font-semibold text-black transition-colors hover:bg-zinc-200"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Schedule maintenance</span>
              </button>
            )}
          </div>
        </header>

        {/* Solid KPI Boxes */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-zinc-700/75 bg-[#18181b] px-4 py-4 shadow-sm transition-colors hover:border-zinc-600">
            <p className="text-[11.5px] font-medium text-zinc-300">
              Windows
            </p>
            <p className="mt-2 text-2xl font-bold tracking-tight tabular-nums text-white">
              {windows.length}
            </p>
          </div>
          <div className="rounded-xl border border-zinc-700/75 bg-[#18181b] px-4 py-4 shadow-sm transition-colors hover:border-zinc-600">
            <p className="text-[11.5px] font-medium text-zinc-300">
              Active Now
            </p>
            <p className="mt-2 text-2xl font-bold tracking-tight tabular-nums text-emerald-400">
              {activeWindowsCount}
            </p>
          </div>
          <div className="rounded-xl border border-zinc-700/75 bg-[#18181b] px-4 py-4 shadow-sm transition-colors hover:border-zinc-600">
            <p className="text-[11.5px] font-medium text-zinc-300">
              Checks Suppressed
            </p>
            <p className="mt-2 text-2xl font-bold tracking-tight tabular-nums text-white">
              {totalSuppressedCount}
            </p>
          </div>
          <div className="rounded-xl border border-zinc-700/75 bg-[#18181b] px-4 py-4 shadow-sm transition-colors hover:border-zinc-600">
            <p className="text-[11.5px] font-medium text-zinc-300">
              Errors Silenced
            </p>
            <p className="mt-2 text-2xl font-bold tracking-tight tabular-nums text-zinc-200">
              {failedSuppressedCount}
            </p>
          </div>
        </div>

        {/* Content */}
        {loading ? (
          <div className="flex min-h-[260px] items-center justify-center rounded-xl border border-zinc-700/75 bg-[#18181b]">
            <Loader2 className="h-6 w-6 animate-spin text-zinc-500" />
          </div>
        ) : error ? (
          <div className="rounded-xl border border-[#361b1e] bg-[#140e0f] px-4 py-6 text-center text-[13px] text-red-300">
            {error}
          </div>
        ) : windows.length === 0 ? (
          <section className="flex min-h-[300px] flex-col items-center justify-center rounded-xl border border-zinc-700/75 bg-[#18181b] p-8 text-center shadow-sm">
            <span className="grid h-11 w-11 place-items-center rounded-xl border border-zinc-700 bg-[#242429] text-zinc-200">
              <ShieldAlert className="h-5 w-5" />
            </span>
            <h2 className="mt-4 text-base font-semibold text-white">
              No maintenance windows scheduled
            </h2>
            <p className="mt-1.5 max-w-md text-[13px] text-zinc-400">
              Create a one-time or recurring maintenance window to suppress alerts cleanly during planned updates.
            </p>
            {canEdit && (
              <button
                type="button"
                onClick={() => {
                  setFormError(null);
                  setIsCreating(true);
                }}
                className="mt-5 inline-flex h-9 items-center gap-1.5 rounded-lg bg-white px-4 text-[13px] font-semibold text-black transition-colors hover:bg-zinc-200"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Schedule maintenance</span>
              </button>
            )}
          </section>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {windows.map((w) => (
              <div
                key={w.id}
                className={`flex flex-col rounded-xl border border-zinc-700/75 bg-[#18181b] p-5 shadow-sm transition-all hover:border-zinc-600 ${
                  w.active ? "" : "opacity-70"
                }`}
              >
                <div className="mb-4 flex items-start justify-between gap-2">
                  <h3 className="truncate text-[15px] font-semibold text-white" title={w.name}>
                    {w.name}
                  </h3>
                  <button
                    type="button"
                    disabled={!canEdit}
                    onClick={() => toggleActive(w.id, w.active)}
                    className={`shrink-0 inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors disabled:cursor-default ${
                      w.active
                        ? "border-[#1a3326] bg-[#0e1a14] text-emerald-400 hover:bg-[#13241b]"
                        : "border-zinc-700 bg-[#242429] text-zinc-300 hover:text-white"
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        w.active ? "bg-emerald-500" : "bg-zinc-500"
                      }`}
                    />
                    {w.active ? "Active" : "Paused"}
                  </button>
                </div>

                <div className="mb-5 space-y-2.5 text-[12.5px] text-zinc-400">
                  <div className="flex items-center gap-2.5">
                    <Clock className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                    <span>{w.duration_minutes} minutes</span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <Calendar className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                    <span className="truncate">
                      {w.recurrence_type === "weekly"
                        ? `Weekly (${w.days_of_week?.join(", ")}) at ${w.start_time}`
                        : `One-time on ${new Date(w.one_time_start_at || "").toLocaleString()}`}
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <MonitorIcon className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                    <span>
                      {w.monitor_ids.length === 0
                        ? "All monitors"
                        : `${w.monitor_ids.length} specific monitor${
                            w.monitor_ids.length === 1 ? "" : "s"
                          }`}
                    </span>
                  </div>
                </div>

                <div className="mb-4 grid grid-cols-2 gap-2">
                  <div className="rounded-lg border border-zinc-700/75 bg-[#202025] px-3 py-2">
                    <span className="block text-[10.5px] font-medium uppercase tracking-wider text-zinc-400">
                      Suppressed
                    </span>
                    <span className="mt-0.5 block text-base font-semibold tabular-nums text-white">
                      {w.total_suppressed_checks || 0}
                    </span>
                  </div>
                  <div className="rounded-lg border border-zinc-700/75 bg-[#202025] px-3 py-2">
                    <span className="block text-[10.5px] font-medium uppercase tracking-wider text-zinc-400">
                      Errors silenced
                    </span>
                    <span className="mt-0.5 block text-base font-semibold tabular-nums text-red-400">
                      {w.failed_suppressed_checks || 0}
                    </span>
                  </div>
                </div>

                <div className="mt-auto flex items-center justify-between border-t border-zinc-800/90 pt-3.5">
                  <span className="truncate font-mono text-[11.5px] text-zinc-500">
                    {w.timezone}
                  </span>
                  {canAdmin && (
                    <button
                      type="button"
                      onClick={() => deleteWindow(w.id)}
                      title="Delete maintenance window"
                      className="inline-flex h-7 items-center gap-1 rounded-md bg-red-600/90 px-2.5 text-[11.5px] font-semibold text-white transition-colors hover:bg-red-500"
                    >
                      <Trash2 className="h-3 w-3" />
                      Delete
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <ConfirmModal
        open={Boolean(confirmDeleteWindowId)}
        title="Delete maintenance window?"
        description="This permanently deletes the maintenance schedule. Future monitor alerts will no longer be suppressed during this window."
        confirmLabel="Delete window"
        loading={deletingWindow}
        onCancel={() => setConfirmDeleteWindowId(null)}
        onConfirm={executeDeleteWindow}
      />
    </main>
  );
}

export default function MaintenanceWindowsPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-black" />}>
      <MaintenanceWindowsPageInner />
    </Suspense>
  );
}
