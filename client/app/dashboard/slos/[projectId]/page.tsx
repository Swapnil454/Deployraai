"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import { useParams } from "next/navigation";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Plus,
  Trash2,
  Loader2,
  Target,
  Clock,
  Activity,
  RefreshCw,
  Pencil,
  Pause,
  Play,
  Gauge,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  ChevronDown,
  ChevronUp,
  Search,
} from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { ObservabilitySetup } from "@/components/observability/ObservabilitySetup";

type SloType = "uptime" | "success_rate" | "latency";
type MetricSource = "synthetic_checks" | "metrics_minutely";

interface SloFormState {
  name: string;
  type: SloType;
  target_percentage: string;
  window_days: string;
  metric_source: MetricSource;
  latency_threshold_ms: string;
}

const DEFAULT_FORM: SloFormState = {
  name: "",
  type: "uptime",
  target_percentage: "99.9",
  window_days: "30",
  metric_source: "synthetic_checks",
  latency_threshold_ms: "300",
};

const SOURCE_LABELS: Record<string, string> = {
  monitor_checks: "Monitor Checks",
  uptime_clickhouse: "Uptime Telemetry",
  postgres_synthetic_checks: "Synthetic Checks",
  clickhouse_spans: "ClickHouse Spans",
  none: "Awaiting Samples",
};

export default function SLODashboard() {
  const params = useParams();
  const projectId = params?.projectId as string;
  const apiBase = process.env.NEXT_PUBLIC_API_URL || "";

  const [slos, setSlos] = useState<any[]>([]);
  const [statuses, setStatuses] = useState<Record<string, any>>({});
  const [project, setProject] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [showSetupDrawer, setShowSetupDrawer] = useState(false);
  const createRequestInFlight = useRef(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingSloId, setEditingSloId] = useState<string | null>(null);
  const [formState, setFormState] = useState<SloFormState>(DEFAULT_FORM);

  const [typeFilter, setTypeFilter] = useState<"all" | SloType>("all");
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    if (!projectId) return;
    void fetchSLOs();
  }, [projectId]);

  async function fetchSLOStatus(sloId: string) {
    try {
      const res = await fetch(`${apiBase}/api/projects/${projectId}/slos/${sloId}/status`, {
        credentials: "include",
      });
      if (res.ok) {
        const data = await res.json();
        setStatuses((prev) => ({ ...prev, [sloId]: data }));
      }
    } catch (err) {
      console.error(err);
    }
  }

  async function fetchSLOs(isManualRefresh = false) {
    try {
      if (isManualRefresh) setRefreshing(true);
      else setLoading(true);

      const [slosRes, projectRes] = await Promise.all([
        fetch(`${apiBase}/api/projects/${projectId}/slos`, { credentials: "include" }),
        fetch(`${apiBase}/api/projects/${projectId}`, { credentials: "include" }),
      ]);

      if (!slosRes.ok) throw new Error("Failed to load SLOs");
      const data = await slosRes.json();
      const rows = Array.isArray(data) ? data : [];
      setSlos(rows);

      if (projectRes.ok) {
        setProject(await projectRes.json());
      }

      await Promise.all(rows.map((slo: any) => fetchSLOStatus(slo.id)));
    } catch (err) {
      toast.error("Failed to load SLOs");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  function openCreateModal() {
    setEditingSloId(null);
    setFormState(DEFAULT_FORM);
    setModalOpen(true);
  }

  function openEditModal(slo: any) {
    setEditingSloId(slo.id);
    setFormState({
      name: slo.name || "",
      type: (slo.type as SloType) || "uptime",
      target_percentage: String(slo.target_percentage ?? "99.9"),
      window_days: String(slo.window_days ?? "30"),
      metric_source: (slo.metric_source as MetricSource) || "synthetic_checks",
      latency_threshold_ms: String(slo.latency_threshold_ms ?? "300"),
    });
    setModalOpen(true);
  }

  async function handleSubmitSLO(e: React.FormEvent) {
    e.preventDefault();
    if (createRequestInFlight.current) return;
    createRequestInFlight.current = true;
    try {
      setIsSubmitting(true);
      const isEdit = Boolean(editingSloId);
      const endpoint = isEdit
        ? `${apiBase}/api/projects/${projectId}/slos/${editingSloId}`
        : `${apiBase}/api/projects/${projectId}/slos`;

      const res = await fetch(endpoint, {
        method: isEdit ? "PATCH" : "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: formState.name.trim(),
          type: formState.type,
          target_percentage: parseFloat(formState.target_percentage),
          window_days: parseInt(formState.window_days, 10),
          metric_source: formState.metric_source,
          latency_threshold_ms:
            formState.type === "latency"
              ? Math.max(1, parseInt(formState.latency_threshold_ms || "300", 10) || 300)
              : null,
        }),
      });
      const result = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(result.error || `Failed to ${isEdit ? "update" : "create"} SLO`);

      toast.success(isEdit ? "SLO updated successfully" : "SLO created successfully");
      setModalOpen(false);
      setEditingSloId(null);
      setFormState(DEFAULT_FORM);
      await fetchSLOs(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save SLO");
    } finally {
      createRequestInFlight.current = false;
      setIsSubmitting(false);
    }
  }

  async function handleToggleEnabled(slo: any) {
    try {
      const res = await fetch(`${apiBase}/api/projects/${projectId}/slos/${slo.id}`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: !slo.enabled }),
      });
      if (!res.ok) throw new Error("Failed to toggle SLO");
      const updated = await res.json();
      setSlos((prev) => prev.map((item) => (item.id === slo.id ? updated : item)));
      toast.success(updated.enabled ? "SLO resumed" : "SLO paused");
    } catch {
      toast.error("Could not update SLO state");
    }
  }

  async function handleDeleteSLO(sloId: string) {
    try {
      setDeletingId(sloId);
      const res = await fetch(`${apiBase}/api/projects/${projectId}/slos/${sloId}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to delete");
      toast.success("SLO deleted");
      setSlos((prev) => prev.filter((s) => s.id !== sloId));
      setConfirmDeleteId(null);
    } catch {
      toast.error("Failed to delete SLO");
    } finally {
      setDeletingId(null);
    }
  }

  const filteredSlos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return slos.filter((s) => {
      if (typeFilter !== "all" && s.type !== typeFilter) return false;
      if (q && !String(s.name || "").toLowerCase().includes(q)) return false;
      return true;
    });
  }, [slos, typeFilter, searchQuery]);

  const summary = useMemo(() => {
    const evaluated = slos.map((s) => ({ slo: s, st: statuses[s.id] })).filter((x) => x.st);
    const withData = evaluated.filter((x) => x.st.hasData);
    const meeting = withData.filter((x) => x.st.isMet && x.st.budgetRemainingPercentage > 0).length;
    const breached = withData.filter((x) => !x.st.isMet || x.st.budgetRemainingPercentage <= 0).length;
    const avgCompliance =
      withData.length > 0
        ? withData.reduce((acc, x) => acc + Number(x.st.actualSuccessPercentage || 0), 0) / withData.length
        : null;
    return {
      total: slos.length,
      meeting,
      breached,
      avgCompliance,
    };
  }, [slos, statuses]);

  if (loading) {
    return (
      <div className="w-full flex flex-col min-h-[calc(100vh-64px)] bg-black p-4 sm:p-8 pb-24 shrink-0 font-sans">
        <div className="w-full space-y-6">
          <div className="h-14 w-72 bg-[#18181d] border border-zinc-700/80 rounded-2xl animate-pulse" />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-28 rounded-2xl border border-zinc-700/80 bg-[#18181d] animate-pulse" />
            ))}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {[1, 2].map((i) => (
              <div key={i} className="h-72 rounded-2xl border border-zinc-700/80 bg-[#18181d] animate-pulse" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full flex flex-col min-h-[calc(100vh-64px)] bg-black text-zinc-100 p-4 sm:p-8 pb-24 shrink-0 font-sans">
      <div className="w-full space-y-6">
        {/* HEADER & CONTROLS */}
        <header className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 border-b border-zinc-800/80 pb-5">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-zinc-400">
              Reliability Engineering
            </span>
            <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-3 mt-1.5">
              <span className="w-9 h-9 rounded-lg bg-[#18181b] border border-zinc-700/80 flex items-center justify-center shrink-0">
                <Target className="h-4 w-4 text-indigo-400" />
              </span>
              Service Level Objectives
            </h1>
            <p className="text-sm text-zinc-400 mt-1.5">
              Define availability, success-rate, and latency SLA targets with live burn-rate and error budget tracking.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 bg-[#18181d] border border-zinc-700/80 rounded-xl p-1.5 self-start lg:self-auto">
            <button
              onClick={() => fetchSLOs(true)}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-[#272730] hover:bg-[#31313c] border border-zinc-600/80 text-xs font-medium text-zinc-200 transition-colors"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin text-indigo-400" : "text-zinc-400"}`} />
              Refresh
            </button>
            <button
              onClick={openCreateModal}
              className="flex items-center gap-2 h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white transition-colors"
            >
              <Plus className="h-4 w-4" />
              New SLO
            </button>
          </div>
        </header>

        {/* NON-BLOCKING SDK SETUP BANNER WHEN INTERNAL TELEMETRY NOT YET VERIFIED */}
        {project && !project.observability?.verified && (
          <div className="rounded-2xl border border-zinc-700/80 bg-[#18181d] overflow-hidden">
            <div className="px-5 py-3.5 bg-[#21212a] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start sm:items-center gap-3">
                <span className="w-8 h-8 rounded-lg bg-[#272730] border border-zinc-600/80 flex items-center justify-center shrink-0">
                  <Activity className="h-4 w-4 text-amber-400" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-white">
                    External Uptime &amp; Latency SLOs are ready — Internal SDK Telemetry is optional
                  </p>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Create SLOs backed by Monitor Checks right away, or connect the TracePilot SDK to evaluate ClickHouse request spans.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowSetupDrawer((prev) => !prev)}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#272730] hover:bg-[#31313c] border border-zinc-600/80 text-xs font-medium text-zinc-100 transition-colors shrink-0 self-start sm:self-auto"
              >
                {showSetupDrawer ? "Hide SDK Setup" : "Setup Observability SDK"}
                {showSetupDrawer ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              </button>
            </div>
            {showSetupDrawer && (
              <div className="p-5 bg-[#141418] border-t border-zinc-700/75">
                <ObservabilitySetup
                  project={project}
                  onVerified={() => {
                    setShowSetupDrawer(false);
                    void fetchSLOs(true);
                  }}
                />
              </div>
            )}
          </div>
        )}

        {/* SUMMARY KPI STRIP */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-2xl border border-zinc-700/80 bg-[#18181d] p-5">
            <div className="flex items-center justify-between text-xs font-medium text-zinc-400 mb-2">
              <span>Configured SLOs</span>
              <Target className="h-4 w-4 text-indigo-400" />
            </div>
            <p className="text-3xl font-bold text-white tabular-nums">{summary.total}</p>
            <p className="text-xs text-zinc-500 mt-1">Across uptime, errors &amp; latency</p>
          </div>

          <div className="rounded-2xl border border-zinc-700/80 bg-[#18181d] p-5">
            <div className="flex items-center justify-between text-xs font-medium text-zinc-400 mb-2">
              <span>Meeting Target</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            </div>
            <p className="text-3xl font-bold text-emerald-400 tabular-nums">{summary.meeting}</p>
            <p className="text-xs text-zinc-500 mt-1">Within allowed error budget</p>
          </div>

          <div className="rounded-2xl border border-zinc-700/80 bg-[#18181d] p-5">
            <div className="flex items-center justify-between text-xs font-medium text-zinc-400 mb-2">
              <span>At Risk / Breached</span>
              <ShieldAlert className="h-4 w-4 text-rose-400" />
            </div>
            <p className={`text-3xl font-bold tabular-nums ${summary.breached > 0 ? "text-rose-400" : "text-zinc-200"}`}>
              {summary.breached}
            </p>
            <p className="text-xs text-zinc-500 mt-1">Budget exhausted or below target</p>
          </div>

          <div className="rounded-2xl border border-zinc-700/80 bg-[#18181d] p-5">
            <div className="flex items-center justify-between text-xs font-medium text-zinc-400 mb-2">
              <span>Avg Live Compliance</span>
              <Gauge className="h-4 w-4 text-sky-400" />
            </div>
            <p className="text-3xl font-bold text-white tabular-nums">
              {summary.avgCompliance !== null ? `${summary.avgCompliance.toFixed(2)}%` : "—"}
            </p>
            <p className="text-xs text-zinc-500 mt-1">Mean across SLOs with samples</p>
          </div>
        </div>

        {/* FILTER BAR */}
        {slos.length > 0 && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#18181d] border border-zinc-700/80 rounded-2xl p-3">
            <div className="flex flex-wrap items-center gap-1.5 bg-[#121216] border border-zinc-800 rounded-xl p-1">
              {[
                { id: "all", label: `All (${slos.length})` },
                { id: "uptime", label: "Uptime" },
                { id: "success_rate", label: "Success Rate" },
                { id: "latency", label: "Latency" },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setTypeFilter(tab.id as any)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                    typeFilter === tab.id
                      ? "bg-[#272730] text-white border border-zinc-600/80"
                      : "text-zinc-400 hover:text-zinc-200 border border-transparent"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-[260px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
              <Input
                placeholder="Filter SLOs by name..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 h-9 bg-[#121216] border-zinc-700/80 text-xs text-zinc-100 placeholder:text-zinc-500 rounded-lg"
              />
            </div>
          </div>
        )}

        {/* EMPTY STATE OR SLO CARDS */}
        {slos.length === 0 ? (
          <div className="bg-[#18181d] border border-zinc-700/80 rounded-2xl overflow-hidden">
            <div className="px-5 py-4 bg-[#21212a] border-b border-zinc-700/75 flex items-center justify-between">
              <span className="text-sm font-semibold text-white">Reliability Objectives</span>
              <span className="px-2.5 py-1 rounded-md bg-[#272730] border border-zinc-600/80 text-[11px] font-mono text-zinc-300">
                0 SLOs
              </span>
            </div>
            <div className="flex flex-col items-center justify-center py-24 px-6 bg-[#141418] text-center">
              <div className="w-12 h-12 rounded-xl bg-[#272730] border border-zinc-600/80 flex items-center justify-center mb-4">
                <Target className="h-6 w-6 text-indigo-400" />
              </div>
              <p className="text-white font-semibold text-base">No SLOs configured yet</p>
              <p className="text-sm text-zinc-400 mt-1 mb-5 max-w-md">
                Define uptime, success-rate, or latency targets to monitor error budgets and burn rates automatically.
              </p>
              <button
                onClick={openCreateModal}
                className="flex items-center gap-2 h-9 px-4 rounded-lg bg-[#272730] hover:bg-[#31313c] border border-zinc-600/80 text-xs font-medium text-zinc-100 transition-colors"
              >
                <Plus className="h-3.5 w-3.5" />
                Create your first SLO
              </button>
            </div>
          </div>
        ) : filteredSlos.length === 0 ? (
          <div className="bg-[#18181d] border border-zinc-700/80 rounded-2xl p-12 text-center text-sm text-zinc-400">
            No SLOs match the active filter.
          </div>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            {filteredSlos.map((slo) => {
              const status = statuses[slo.id];
              const isPaused = slo.enabled === false;
              const isConfirmingDelete = confirmDeleteId === slo.id;

              const statusPill = !status
                ? { label: "Evaluating", cls: "bg-[#272730] text-zinc-300 border-zinc-600/80" }
                : isPaused
                  ? { label: "Paused", cls: "bg-[#272730] text-zinc-400 border-zinc-600/80" }
                  : !status.hasData
                    ? { label: "Awaiting Samples", cls: "bg-amber-500/10 text-amber-300 border-amber-500/30" }
                    : status.isMet && status.budgetRemainingPercentage > 0
                      ? { label: "Meeting Target", cls: "bg-emerald-500/10 text-emerald-400 border-emerald-500/30" }
                      : { label: "Budget Breached", cls: "bg-rose-500/10 text-rose-400 border-rose-500/30" };

              return (
                <div
                  key={slo.id}
                  className={`w-full rounded-2xl border border-zinc-700/80 bg-[#18181d] overflow-hidden flex flex-col ${
                    isPaused ? "opacity-75" : ""
                  }`}
                >
                  <div className="px-5 py-4 bg-[#21212a] border-b border-zinc-700/75 flex justify-between items-start gap-4">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h3 className="font-semibold text-base sm:text-lg text-white truncate">{slo.name}</h3>
                        <span className={`px-2 py-0.5 text-[11px] font-medium rounded-md border ${statusPill.cls}`}>
                          {statusPill.label}
                        </span>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-400 font-medium">
                        <span className="flex items-center gap-1.5">
                          <Target className="w-3.5 h-3.5 text-indigo-400" />
                          {Number(slo.target_percentage).toFixed(2)}% target
                        </span>
                        <span className="text-zinc-600">·</span>
                        <span className="flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-zinc-400" />
                          {slo.window_days}d window
                        </span>
                        <span className="text-zinc-600">·</span>
                        <span className="px-2 py-0.5 rounded bg-[#272730] border border-zinc-600/80 text-[11px] font-mono text-zinc-200 uppercase">
                          {slo.type === "latency"
                            ? `latency <= ${slo.latency_threshold_ms || 300}ms`
                            : slo.type.replace("_", " ")}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => handleToggleEnabled(slo)}
                        title={isPaused ? "Resume SLO" : "Pause SLO"}
                        className="h-8 w-8 rounded-lg bg-[#272730] hover:bg-[#31313c] border border-zinc-600/80 flex items-center justify-center text-zinc-300 hover:text-white transition-colors"
                      >
                        {isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        onClick={() => openEditModal(slo)}
                        title="Edit SLO"
                        className="h-8 w-8 rounded-lg bg-[#272730] hover:bg-[#31313c] border border-zinc-600/80 flex items-center justify-center text-zinc-300 hover:text-white transition-colors"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      {isConfirmingDelete ? (
                        <div className="flex items-center gap-1 bg-[#121216] border border-rose-500/40 rounded-lg px-1.5 h-8">
                          <button
                            onClick={() => handleDeleteSLO(slo.id)}
                            disabled={deletingId === slo.id}
                            className="text-[11px] font-semibold text-rose-400 hover:text-rose-300 px-1.5"
                          >
                            {deletingId === slo.id ? "..." : "Confirm"}
                          </button>
                          <button
                            onClick={() => setConfirmDeleteId(null)}
                            className="text-[11px] text-zinc-400 hover:text-white px-1"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => setConfirmDeleteId(slo.id)}
                          title="Delete SLO"
                          className="h-8 w-8 rounded-lg bg-[#272730] hover:bg-rose-500/15 border border-zinc-600/80 hover:border-rose-500/40 flex items-center justify-center text-zinc-300 hover:text-rose-400 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="p-5 sm:p-6 bg-[#141418] flex-1">
                    {status ? (
                      <div className="space-y-5">
                        <div>
                          <div className="mb-2 flex justify-between text-xs sm:text-sm font-medium">
                            <span className="text-zinc-300">Error budget remaining</span>
                            <span
                              className={`font-mono font-semibold ${
                                !status.hasData
                                  ? "text-zinc-300"
                                  : status.budgetRemainingPercentage > 50
                                    ? "text-emerald-400"
                                    : status.budgetRemainingPercentage > 0
                                      ? "text-amber-400"
                                      : "text-rose-400"
                              }`}
                            >
                              {Math.max(0, status.budgetRemainingPercentage).toFixed(1)}%
                            </span>
                          </div>
                          <Progress
                            value={Math.max(0, Math.min(100, status.budgetRemainingPercentage))}
                            className="h-2 bg-[#121216] border border-zinc-800"
                            indicatorClassName={
                              !status.hasData
                                ? "bg-zinc-600"
                                : status.budgetRemainingPercentage > 50
                                  ? "bg-emerald-500"
                                  : status.budgetRemainingPercentage > 0
                                    ? "bg-amber-500"
                                    : "bg-rose-500"
                            }
                          />
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 border-t border-zinc-800 pt-4">
                          <div className="rounded-xl bg-[#18181d] border border-zinc-700/80 p-3">
                            <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">Burn rate</p>
                            <p
                              className={`font-mono text-lg font-bold tabular-nums ${
                                status.burnRate > 1
                                  ? "text-rose-400"
                                  : status.burnRate > 0.8
                                    ? "text-amber-400"
                                    : "text-white"
                              }`}
                            >
                              {Number(status.burnRate || 0).toFixed(2)}x
                            </p>
                          </div>

                          <div className="rounded-xl bg-[#18181d] border border-zinc-700/80 p-3">
                            <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">Exhaustion</p>
                            <p className="text-sm sm:text-base font-bold text-white mt-0.5">
                              {!status.hasData
                                ? "No Data"
                                : status.budgetRemainingPercentage <= 0
                                  ? "Exhausted"
                                  : status.budgetExhaustionDays
                                    ? `~${status.budgetExhaustionDays}d`
                                    : "Healthy"}
                            </p>
                          </div>

                          <div className="rounded-xl bg-[#18181d] border border-zinc-700/80 p-3 col-span-2 sm:col-span-1">
                            <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                              {status.p95LatencyMs != null ? "P95 Latency" : "Compliance"}
                            </p>
                            <p className="font-mono text-lg font-bold text-white tabular-nums">
                              {status.p95LatencyMs != null
                                ? `${status.p95LatencyMs}ms`
                                : status.hasData
                                  ? `${Number(status.actualSuccessPercentage).toFixed(2)}%`
                                  : "—"}
                            </p>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3 rounded-xl border border-zinc-700/80 bg-[#121216] p-3.5 text-sm">
                          <div>
                            <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">Allowed downtime</p>
                            <p className="font-mono font-semibold text-zinc-100 tabular-nums">
                              {Number(status.allowedDowntimeMinutes || 0).toFixed(1)} min
                            </p>
                          </div>
                          <div>
                            <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">Used error</p>
                            <p className="font-mono font-semibold text-zinc-100 tabular-nums">
                              {Number(status.usedDowntimeMinutes || 0).toFixed(1)} min
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400 pt-1">
                          <span>
                            Compliance:{" "}
                            <strong className="font-mono text-zinc-100">
                              {status.hasData ? `${Number(status.actualSuccessPercentage).toFixed(3)}%` : "No samples"}
                            </strong>
                            {status.hasData && (
                              <span className="text-zinc-500 ml-1.5 font-mono">
                                ({status.failedSamples ?? 0}/{status.totalSamples ?? 0} bad)
                              </span>
                            )}
                          </span>
                          <span className="inline-flex items-center gap-1.5 rounded-md border border-zinc-700/80 bg-[#18181d] px-2.5 py-1 text-[11px] font-medium text-zinc-300">
                            <Activity className="w-3 h-3 text-indigo-400" />
                            {SOURCE_LABELS[status.dataSourceUsed] ||
                              (slo.metric_source === "synthetic_checks" ? "External Monitors" : "Internal Telemetry")}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div className="py-10 text-center text-sm text-zinc-400">
                        <Loader2 className="mr-2 inline h-4 w-4 animate-spin text-indigo-400" /> Calculating budget...
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* CREATE / EDIT SLO DIALOG */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-lg p-0 overflow-hidden bg-[#18181d] border border-zinc-700/80 rounded-2xl text-zinc-100">
          <DialogHeader className="px-6 py-4 bg-[#21212a] border-b border-zinc-700/75 text-left">
            <DialogTitle className="text-base sm:text-lg font-semibold text-white">
              {editingSloId ? "Edit Service Level Objective" : "Create New SLO"}
            </DialogTitle>
            <p className="text-xs text-zinc-400 mt-0.5">
              Track reliability targets, burn rate, and remaining error budget in real time.
            </p>
          </DialogHeader>

          <form onSubmit={handleSubmitSLO} className="p-6 space-y-5 bg-[#141418]">
            <div className="space-y-2">
              <Label className="text-xs font-semibold uppercase tracking-wider text-zinc-300">SLO Name</Label>
              <Input
                required
                placeholder="e.g., Production API Uptime"
                value={formState.name}
                onChange={(e) => setFormState({ ...formState, name: e.target.value })}
                className="bg-[#121216] border-zinc-700/80 text-sm text-zinc-100 placeholder:text-zinc-500 h-10 rounded-lg focus-visible:ring-1 focus-visible:ring-zinc-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-xs font-semibold uppercase tracking-wider text-zinc-300">Metric Type</Label>
                <Select
                  value={formState.type}
                  onValueChange={(val: SloType) => {
                    const suggestedSource: MetricSource =
                      val === "uptime" ? "synthetic_checks" : formState.metric_source;
                    setFormState({ ...formState, type: val, metric_source: suggestedSource });
                  }}
                >
                  <SelectTrigger className="bg-[#121216] border-zinc-700/80 text-zinc-100 h-10 rounded-lg">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-[#1c1c22] border-zinc-700 text-zinc-100">
                    <SelectItem value="uptime">Uptime (%)</SelectItem>
                    <SelectItem value="success_rate">Success Rate (%)</SelectItem>
                    <SelectItem value="latency">Latency SLA (ms)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label className="text-xs font-semibold uppercase tracking-wider text-zinc-300">Data Source</Label>
                <Select
                  value={formState.metric_source}
                  onValueChange={(val: MetricSource) => setFormState({ ...formState, metric_source: val })}
                >
                  <SelectTrigger className="bg-[#121216] border-zinc-700/80 text-zinc-100 h-10 rounded-lg">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-[#1c1c22] border-zinc-700 text-zinc-100">
                    <SelectItem value="synthetic_checks">External Monitors (Uptime Checks)</SelectItem>
                    <SelectItem value="metrics_minutely">Internal Telemetry (ClickHouse Spans)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {formState.type === "latency" && (
              <div className="space-y-2 rounded-xl border border-zinc-700/80 bg-[#18181d] p-4">
                <div className="flex items-center justify-between gap-2">
                  <Label className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
                    Max Latency Threshold (ms)
                  </Label>
                  <div className="flex gap-1">
                    {["150", "300", "500", "1000"].map((ms) => (
                      <button
                        key={ms}
                        type="button"
                        onClick={() => setFormState({ ...formState, latency_threshold_ms: ms })}
                        className={`px-2 py-0.5 text-[11px] font-mono rounded border transition-colors ${
                          formState.latency_threshold_ms === ms
                            ? "bg-[#272730] text-white border-zinc-500"
                            : "bg-[#121216] text-zinc-400 border-zinc-700/80 hover:text-zinc-200"
                        }`}
                      >
                        {ms}ms
                      </button>
                    ))}
                  </div>
                </div>
                <Input
                  required
                  type="number"
                  min="1"
                  value={formState.latency_threshold_ms}
                  onChange={(e) => setFormState({ ...formState, latency_threshold_ms: e.target.value })}
                  className="bg-[#121216] border-zinc-700/80 text-sm text-zinc-100 font-mono h-10 rounded-lg focus-visible:ring-1 focus-visible:ring-zinc-500"
                />
                <p className="text-[11px] text-zinc-400">
                  Requests or checks faster than this threshold count as compliant toward your target.
                </p>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-semibold uppercase tracking-wider text-zinc-300">Target (%)</Label>
                  <div className="flex gap-1">
                    {["99.0", "99.9", "99.95"].map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setFormState({ ...formState, target_percentage: t })}
                        className={`px-1.5 py-0.5 text-[10px] font-mono rounded border ${
                          formState.target_percentage === t
                            ? "bg-[#272730] text-white border-zinc-500"
                            : "bg-[#121216] text-zinc-400 border-zinc-700/80"
                        }`}
                      >
                        {t}%
                      </button>
                    ))}
                  </div>
                </div>
                <Input
                  required
                  type="number"
                  step="0.01"
                  min="1"
                  max="100"
                  value={formState.target_percentage}
                  onChange={(e) => setFormState({ ...formState, target_percentage: e.target.value })}
                  className="bg-[#121216] border-zinc-700/80 text-sm text-zinc-100 font-mono h-10 rounded-lg focus-visible:ring-1 focus-visible:ring-zinc-500"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-semibold uppercase tracking-wider text-zinc-300">Window (Days)</Label>
                  <div className="flex gap-1">
                    {["7", "14", "30"].map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setFormState({ ...formState, window_days: d })}
                        className={`px-1.5 py-0.5 text-[10px] font-mono rounded border ${
                          formState.window_days === d
                            ? "bg-[#272730] text-white border-zinc-500"
                            : "bg-[#121216] text-zinc-400 border-zinc-700/80"
                        }`}
                      >
                        {d}d
                      </button>
                    ))}
                  </div>
                </div>
                <Input
                  required
                  type="number"
                  min="1"
                  max="365"
                  value={formState.window_days}
                  onChange={(e) => setFormState({ ...formState, window_days: e.target.value })}
                  className="bg-[#121216] border-zinc-700/80 text-sm text-zinc-100 font-mono h-10 rounded-lg focus-visible:ring-1 focus-visible:ring-zinc-500"
                />
              </div>
            </div>

            {formState.metric_source === "metrics_minutely" && project && !project.observability?.verified && (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-amber-200">
                <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                <span>
                  Internal Telemetry requires SDK spans in ClickHouse. You can switch Data Source to{" "}
                  <strong>External Monitors</strong> if you want immediate evaluation without an SDK.
                </span>
              </div>
            )}

            <div className="pt-2 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="h-9 px-4 rounded-lg bg-[#272730] hover:bg-[#31313c] border border-zinc-600/80 text-xs font-medium text-zinc-200 transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting || !formState.name.trim()}
                className="h-9 px-5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white transition-colors disabled:opacity-50"
              >
                {isSubmitting ? (editingSloId ? "Saving..." : "Creating...") : editingSloId ? "Save Changes" : "Create SLO"}
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
