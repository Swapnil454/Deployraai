"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import {
  Shield,
  ShieldCheck,
  ShieldAlert,
  Plus,
  RefreshCw,
  Loader2,
  Code2,
  AlertCircle,
  Bell,
} from "lucide-react";
import type {
  FirewallAction,
  FirewallAuditEntry,
  FirewallBundle,
  FirewallCapabilities,
  FirewallConfigDoc,
  FirewallRule,
  FirewallTab,
  PageIntegrityResult,
  WindowOption,
} from "@/components/firewall/types";
import { FirewallTrafficChart } from "@/components/firewall/FirewallTrafficChart";
import {
  ActionBadge,
  AuditLogSection,
  BotManagementSection,
  PageIntegritySection,
  PersistentActionsSection,
  RulesSection,
  TrafficSection,
} from "@/components/firewall/FirewallSections";
import { RuleModal } from "@/components/firewall/RuleModal";
import { SdkSetupModal } from "@/components/firewall/SdkSetupModal";

const EMPTY_BUNDLE: FirewallBundle = {
  source: "unavailable",
  totalsByAction: { allow: 0, deny: 0, challenge: 0, log: 0, rate_limit: 0 },
  timeseries: [],
  botBreakdown: [],
  topPaths: [],
  topCountries: [],
  topRules: [],
  topIpDigests: [],
  topUserAgents: [],
  recentEvents: [],
};

const VALID_TABS = new Set<FirewallTab>([
  "overview",
  "rules",
  "audit",
  "bots",
  "integrity",
  "traffic",
  "persistent",
]);

function FirewallWorkspaceInner() {
  const params = useParams() as { projectId?: string };
  const router = useRouter();
  const searchParams = useSearchParams();
  const projectId = String(params?.projectId || "");
  const API_BASE = process.env.NEXT_PUBLIC_API_URL || "";

  const tabParam = searchParams?.get("tab") as FirewallTab | null;
  const activeTab: FirewallTab = tabParam && VALID_TABS.has(tabParam) ? tabParam : "overview";

  const [windowFilter, setWindowFilter] = useState<WindowOption>("1h");
  const [actionFilter, setActionFilter] = useState<"all" | FirewallAction>("all");
  const [config, setConfig] = useState<FirewallConfigDoc>({
    projectId,
    firewallEnabled: true,
    attackModeEnabled: false,
    systemMitigationsEnabled: true,
    aiBotsMode: "allow",
    botProtectionMode: "off",
    rules: [],
    ipBlocks: [],
    sdkVerification: { verified: false },
  });
  const [auditLogs, setAuditLogs] = useState<FirewallAuditEntry[]>([]);
  const [capabilities, setCapabilities] = useState<FirewallCapabilities | null>(null);
  const [bundle, setBundle] = useState<FirewallBundle>(EMPTY_BUNDLE);
  const [integrity, setIntegrity] = useState<PageIntegrityResult | null>(null);

  const [loadingConfig, setLoadingConfig] = useState(true);
  const [loadingBundle, setLoadingBundle] = useState(true);
  const [loadingIntegrity, setLoadingIntegrity] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);

  const [ruleModalOpen, setRuleModalOpen] = useState(false);
  const [rulePreset, setRulePreset] = useState<Partial<Omit<FirewallRule, "id" | "enabled">> | null>(null);
  const [sdkModalOpen, setSdkModalOpen] = useState(false);
  const [sdkAutoVerify, setSdkAutoVerify] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const bundleCacheRef = useRef<Map<string, { data: FirewallBundle; ts: number }>>(new Map());
  const abortRef = useRef<AbortController | null>(null);

  const notify = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg((curr) => (curr === msg ? null : curr)), 3500);
  };

  const setTab = (next: FirewallTab) => {
    const qs = new URLSearchParams(searchParams?.toString() || "");
    qs.set("tab", next);
    router.replace(`/dashboard/firewall/${projectId}?${qs.toString()}`, { scroll: false });
  };

  const openRuleModal = (preset?: Partial<Omit<FirewallRule, "id" | "enabled">>) => {
    setRulePreset(preset || null);
    setRuleModalOpen(true);
  };

  const fetchConfig = useCallback(async (force = false) => {
    if (!projectId) return;
    try {
      const res = await fetch(
        `${API_BASE}/api/firewall/${projectId}/config${force ? "?refresh=1" : ""}`,
        { credentials: "include" }
      );
      if (!res.ok) return;
      const data = await res.json();
      if (data?.config) setConfig(data.config);
      if (Array.isArray(data?.auditLogs)) setAuditLogs(data.auditLogs);
      if (data?.capabilities) setCapabilities(data.capabilities);
    } catch (err) {
      console.error("Failed to fetch firewall config:", err);
    } finally {
      setLoadingConfig(false);
    }
  }, [API_BASE, projectId]);

  const fetchBundle = useCallback(
    async (force = false) => {
      if (!projectId) return;
      const cacheKey = `${projectId}:${windowFilter}:${actionFilter}`;
      const cached = bundleCacheRef.current.get(cacheKey);
      if (!force && cached && Date.now() - cached.ts < 25_000) {
        setBundle(cached.data);
        setLoadingBundle(false);
        return;
      }

      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      setLoadingBundle(true);

      try {
        const qs = new URLSearchParams({
          projectId,
          window: windowFilter,
          action: actionFilter,
          ...(force ? { refresh: "1" } : {}),
        });
        const res = await fetch(`${API_BASE}/api/observability/firewall/bundle?${qs.toString()}`, {
          credentials: "include",
          signal: ctrl.signal,
        });
        if (!res.ok) return;
        const data: FirewallBundle = await res.json();
        bundleCacheRef.current.set(cacheKey, { data, ts: Date.now() });
        setBundle(data);
      } catch (err: any) {
        if (err?.name !== "AbortError") {
          console.error("Failed to fetch firewall bundle:", err);
        }
      } finally {
        if (!ctrl.signal.aborted) {
          setLoadingBundle(false);
        }
      }
    },
    [API_BASE, projectId, windowFilter, actionFilter]
  );

  const fetchPageIntegrity = useCallback(
    async (force = false) => {
      if (!projectId) return;
      setLoadingIntegrity(true);
      try {
        const res = await fetch(
          `${API_BASE}/api/firewall/${projectId}/page-integrity${force ? "?force=1" : ""}`,
          { credentials: "include" }
        );
        if (res.ok) {
          setIntegrity(await res.json());
        }
      } catch (err) {
        console.error("Failed to scan page integrity:", err);
      } finally {
        setLoadingIntegrity(false);
      }
    },
    [API_BASE, projectId]
  );

  useEffect(() => {
    fetchConfig();
  }, [fetchConfig]);

  useEffect(() => {
    fetchBundle();
  }, [fetchBundle]);

  useEffect(() => {
    if (activeTab === "integrity" && !integrity && !loadingIntegrity) {
      fetchPageIntegrity(false);
    }
  }, [activeTab, integrity, loadingIntegrity, fetchPageIntegrity]);

  const updateSettings = async (patch: Partial<FirewallConfigDoc>) => {
    setSavingSettings(true);
    try {
      const res = await fetch(`${API_BASE}/api/firewall/${projectId}/settings`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Failed to update settings");
      if (data?.config) setConfig(data.config);
      if (data?.auditLog) setAuditLogs((prev) => [data.auditLog, ...prev]);
      notify("Firewall settings updated");
    } catch (err: any) {
      notify(err?.message || "Update failed");
    } finally {
      setSavingSettings(false);
    }
  };

  const handleCreateRule = async (
    payload: Omit<FirewallRule, "id" | "enabled"> & { confirmDestructive?: boolean }
  ) => {
    const res = await fetch(`${API_BASE}/api/firewall/${projectId}/rules`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || "Failed to create rule");
    if (data?.config) setConfig(data.config);
    if (data?.auditLog) setAuditLogs((prev) => [data.auditLog, ...prev]);
    notify(`Rule "${payload.name}" active`);
  };

  const handleToggleRule = async (ruleId: string, enabled: boolean) => {
    const res = await fetch(`${API_BASE}/api/firewall/${projectId}/rules/${ruleId}`, {
      method: "PATCH",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled }),
    });
    const data = await res.json();
    if (res.ok) {
      if (data?.config) setConfig(data.config);
      if (data?.auditLog) setAuditLogs((prev) => [data.auditLog, ...prev]);
    }
  };

  const handleDeleteRule = async (ruleId: string) => {
    const res = await fetch(`${API_BASE}/api/firewall/${projectId}/rules/${ruleId}`, {
      method: "DELETE",
      credentials: "include",
    });
    const data = await res.json();
    if (res.ok) {
      if (data?.config) setConfig(data.config);
      if (data?.auditLog) setAuditLogs((prev) => [data.auditLog, ...prev]);
      notify("Rule removed");
    }
  };

  const handleAddIp = async (payload: { ipOrCidr: string; action: "deny" | "bypass"; notes: string }) => {
    const res = await fetch(`${API_BASE}/api/firewall/${projectId}/ips`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || "Failed to add IP rule");
    if (data?.config) setConfig(data.config);
    if (data?.auditLog) setAuditLogs((prev) => [data.auditLog, ...prev]);
    notify(`IP ${payload.ipOrCidr} updated`);
  };

  const handleRemoveIp = async (ipId: string) => {
    const res = await fetch(`${API_BASE}/api/firewall/${projectId}/ips/${ipId}`, {
      method: "DELETE",
      credentials: "include",
    });
    const data = await res.json();
    if (res.ok) {
      if (data?.config) setConfig(data.config);
      if (data?.auditLog) setAuditLogs((prev) => [data.auditLog, ...prev]);
      notify("IP entry removed");
    }
  };

  const handleSetupPr = async () => {
    const res = await fetch(`${API_BASE}/api/firewall/${projectId}/setup-pr`, {
      method: "POST",
      credentials: "include",
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || "Failed to open SDK PR");
    fetchConfig();
    return data;
  };

  const botStatusLabel =
    config.botProtectionMode === "off"
      ? "Inactive"
      : config.botProtectionMode.charAt(0).toUpperCase() + config.botProtectionMode.slice(1);

  const isSdkVerified = Boolean(config.sdkVerification?.verified);
  const codeRemovedWarning =
    !loadingConfig &&
    !isSdkVerified &&
    Boolean(config.sdkVerification?.reason?.toLowerCase().includes("removed"));

  const anomalyAlerts = useMemo(() => {
    const items: Array<{ severity: "warn" | "info"; title: string; detail: string }> = [];
    const blockedCount =
      (bundle.totalsByAction.deny || 0) +
      (bundle.totalsByAction.challenge || 0) +
      (bundle.totalsByAction.rate_limit || 0);
    if (blockedCount > 0) {
      items.push({
        severity: "warn",
        title: `${blockedCount} blocked or rate-limited requests`,
        detail: "Mitigated requests triggered active WAF rules in this window.",
      });
    }
    if (!config.firewallEnabled) {
      items.push({
        severity: "warn",
        title: "Emergency Firewall Pause active",
        detail: "All incoming requests bypass rule evaluation until re-enabled.",
      });
    }
    return items;
  }, [bundle.totalsByAction, config.firewallEnabled]);

  return (
    <div className="min-h-full w-full bg-black px-5 py-6 text-zinc-100 font-sans sm:px-7">
      <div className="mx-auto max-w-[1600px] space-y-5">
        {/* Top Control Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={windowFilter}
              onChange={(e) => setWindowFilter(e.target.value as WindowOption)}
              className="h-9 rounded-lg border border-zinc-800 bg-[#141417] px-3 text-[13.5px] font-medium text-white focus:border-zinc-600 focus:outline-none"
            >
              <option value="1h">Past Hour</option>
              <option value="24h">Past Day</option>
              <option value="7d">Last 7 Days</option>
              <option value="30d">Last 30 Days</option>
            </select>

            <select
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value as any)}
              className="h-9 rounded-lg border border-zinc-800 bg-[#141417] px-3 text-[13.5px] font-medium text-zinc-200 focus:border-zinc-600 focus:outline-none"
            >
              <option value="all">All Actions</option>
              <option value="allow">Allowed</option>
              <option value="deny">Denied</option>
              <option value="challenge">Challenged</option>
              <option value="log">Logged</option>
              <option value="rate_limit">Rate Limited</option>
            </select>

            <button
              type="button"
              onClick={() => {
                fetchBundle(true);
                fetchConfig(true);
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-800 bg-[#141417] px-3 text-[13.5px] font-medium text-zinc-200 hover:bg-[#1e1e24]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingBundle ? "animate-spin" : ""}`} />
              Refresh
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={savingSettings || loadingConfig}
              onClick={() => updateSettings({ attackModeEnabled: !config.attackModeEnabled })}
              className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-[13px] font-medium transition-colors ${
                config.attackModeEnabled
                  ? "border-amber-700 bg-amber-950/70 text-amber-200 hover:bg-amber-950"
                  : "border-zinc-800 bg-[#141417] text-zinc-200 hover:bg-[#1e1e24]"
              }`}
            >
              <ShieldAlert className="h-4 w-4" />
              {config.attackModeEnabled ? "Disable Attack Mode" : "Attack Challenge Mode"}
            </button>

            {!loadingConfig && !isSdkVerified && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setSdkAutoVerify(false);
                    setSdkModalOpen(true);
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-800 bg-[#141417] px-3 text-[13px] font-medium text-zinc-200 hover:bg-[#1e1e24]"
                >
                  <Code2 className="h-4 w-4" />
                  SDK Setup
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSdkAutoVerify(true);
                    setSdkModalOpen(true);
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-emerald-800/80 bg-emerald-950/50 px-3 text-[13px] font-medium text-emerald-200 hover:bg-emerald-950"
                >
                  <ShieldCheck className="h-4 w-4" />
                  Verify Setup
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => openRuleModal()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white px-3.5 text-[13.5px] font-semibold text-black hover:bg-zinc-200"
            >
              <Plus className="h-4 w-4" />
              Add Rule
            </button>
          </div>
        </div>

        {/* Status / Feedback Strip */}
        {(toastMsg || codeRemovedWarning || (!loadingConfig && !isSdkVerified)) && (
          <div
            className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-[13px] ${
              codeRemovedWarning
                ? "border-amber-900/70 bg-amber-950/25 text-amber-200"
                : "border-zinc-800 bg-[#141417] text-zinc-300"
            }`}
          >
            <div className="flex items-center gap-2">
              <AlertCircle
                className={`h-4 w-4 shrink-0 ${codeRemovedWarning ? "text-amber-400" : "text-blue-400"}`}
              />
              {toastMsg ? (
                <span className="font-medium text-white">{toastMsg}</span>
              ) : codeRemovedWarning ? (
                <span>
                  Firewall integration code was removed from your repository. Re-run{" "}
                  <button
                    type="button"
                    onClick={() => {
                      setSdkAutoVerify(false);
                      setSdkModalOpen(true);
                    }}
                    className="font-semibold text-white underline"
                  >
                    SDK Setup
                  </button>{" "}
                  to restore live WAF enforcement.
                </span>
              ) : (
                <span>
                  {bundle.source === "firewall_events"
                    ? "Receiving live WAF events. Click Verify Setup to confirm repository & runtime status."
                    : "Firewall SDK not verified yet. Open SDK Setup to connect Node.js, Next.js, Python, Java, Go, or Frontend SPA."}{" "}
                  <button
                    type="button"
                    onClick={() => {
                      setSdkAutoVerify(true);
                      setSdkModalOpen(true);
                    }}
                    className="font-medium text-white underline hover:text-zinc-200 ml-1"
                  >
                    Verify Setup
                  </button>
                </span>
              )}
            </div>
            {capabilities?.hasVercel && config.vercelSync?.lastSyncedAt && (
              <span className="text-[12px] text-zinc-400">
                Vercel WAF Sync: {config.vercelSync.synced ? "Synced" : "Local policy active"}
              </span>
            )}
          </div>
        )}

        {/* Active Tab Content — Full Horizontal Canvas */}
        {activeTab === "overview" && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
              {/* Vercel Status Card (Left) */}
              <div
                className="xl:col-span-4 flex flex-col justify-between rounded-xl border border-zinc-800 p-5"
                style={{
                  background: config.attackModeEnabled
                    ? "radial-gradient(120% 70% at 50% 0%, rgba(245, 158, 11, 0.14) 0%, #141417 65%)"
                    : config.firewallEnabled
                      ? "radial-gradient(120% 70% at 50% 0%, rgba(59, 130, 246, 0.14) 0%, #141417 65%)"
                      : "#141417",
                }}
              >
                <div className="flex flex-col items-center justify-center py-6 text-center">
                  <div
                    className={`mb-3.5 flex h-12 w-12 items-center justify-center rounded-xl border ${
                      config.attackModeEnabled
                        ? "border-amber-800 bg-amber-950/60"
                        : config.firewallEnabled
                          ? "border-blue-800/80 bg-blue-950/60"
                          : "border-zinc-700 bg-[#1a1a20]"
                    }`}
                  >
                    {config.attackModeEnabled ? (
                      <ShieldAlert className="h-6 w-6 text-amber-400" />
                    ) : (
                      <ShieldCheck className="h-6 w-6 text-blue-400" />
                    )}
                  </div>
                  <h2 className="text-[17px] font-semibold text-white">
                    {!config.firewallEnabled
                      ? "Firewall is paused"
                      : config.attackModeEnabled
                        ? "Attack Challenge Mode"
                        : "Firewall is active"}
                  </h2>
                  <p className="mt-1 text-[13.5px] text-zinc-400">
                    {!config.firewallEnabled
                      ? "Emergency bypass active"
                      : config.attackModeEnabled
                        ? "Challenging suspicious traffic"
                        : "All systems normal"}
                  </p>
                </div>

                <div className="divide-y divide-zinc-800/80 border-t border-zinc-800 pt-2 text-[14px]">
                  <div className="flex items-center justify-between py-2.5">
                    <span className="text-zinc-400">System Mitigations</span>
                    <button
                      type="button"
                      onClick={() =>
                        updateSettings({ systemMitigationsEnabled: !config.systemMitigationsEnabled })
                      }
                      className="font-medium text-white hover:underline"
                    >
                      {config.systemMitigationsEnabled ? "Active" : "Paused"}
                    </button>
                  </div>
                  <div className="flex items-center justify-between py-2.5">
                    <span className="text-zinc-400">Custom Rules</span>
                    <button
                      type="button"
                      onClick={() => setTab("rules")}
                      className="font-medium text-white tabular-nums hover:underline"
                    >
                      {config.rules.filter((r) => r.enabled).length}
                    </button>
                  </div>
                  <div className="flex items-center justify-between py-2.5">
                    <span className="text-zinc-400">Bot Protection</span>
                    <button
                      type="button"
                      onClick={() => setTab("bots")}
                      className="font-medium text-zinc-200 hover:underline"
                    >
                      {botStatusLabel}
                    </button>
                  </div>
                  <div className="flex items-center justify-between py-2.5">
                    <span className="text-zinc-400">Safety Kill-Switch</span>
                    <button
                      type="button"
                      disabled={savingSettings}
                      onClick={() => updateSettings({ firewallEnabled: !config.firewallEnabled })}
                      className={`text-[13px] font-medium hover:underline ${
                        config.firewallEnabled ? "text-emerald-300" : "text-amber-300"
                      }`}
                    >
                      {config.firewallEnabled ? "Enforced (Pause)" : "Paused (Resume)"}
                    </button>
                  </div>
                </div>
              </div>

              {/* Main Time-Series Chart (Right) */}
              <div className="xl:col-span-8 min-w-0">
                <FirewallTrafficChart bundle={bundle} loading={loadingBundle} />
              </div>
            </div>

            {/* Bottom Row: Rules Card + Alerts & Recent Requests */}
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
              <div className="xl:col-span-4 rounded-xl border border-zinc-800 bg-[#141417] p-5">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-[15px] font-semibold text-white">Rules</h3>
                  <button
                    type="button"
                    onClick={() => setTab("rules")}
                    className="text-[12.5px] font-medium text-zinc-400 hover:text-white"
                  >
                    Manage
                  </button>
                </div>
                {config.rules.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-8 text-center">
                    <Shield className="mb-2 h-5 w-5 text-zinc-500" />
                    <p className="text-[14px] text-zinc-400">There are no enforced rules</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {config.rules.slice(0, 5).map((r) => (
                      <div
                        key={r.id}
                        className="flex items-center justify-between rounded-lg border border-zinc-800/80 bg-[#101013] px-3 py-2"
                      >
                        <div className="min-w-0 pr-2">
                          <p className="truncate text-[13.5px] font-medium text-white">{r.name}</p>
                          <p className="truncate text-[12px] text-zinc-400">
                            {r.conditionField}: {r.value}
                          </p>
                        </div>
                        <ActionBadge action={r.action} />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="xl:col-span-8 rounded-xl border border-zinc-800 bg-[#141417] p-5">
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Bell className="h-4 w-4 text-zinc-400" />
                    <h3 className="text-[15px] font-semibold text-white">
                      Alerts &amp; Recent Activity
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTab("traffic")}
                    className="text-[12.5px] font-medium text-zinc-400 hover:text-white"
                  >
                    View Traffic
                  </button>
                </div>

                {anomalyAlerts.length > 0 && (
                  <div className="mb-3 space-y-2">
                    {anomalyAlerts.map((al, i) => (
                      <div
                        key={i}
                        className={`rounded-lg border px-3.5 py-2 text-[12.5px] ${
                          al.severity === "warn"
                            ? "border-amber-900/70 bg-amber-950/30 text-amber-200"
                            : "border-purple-900/70 bg-purple-950/30 text-purple-200"
                        }`}
                      >
                        <span className="font-semibold">{al.title}:</span> {al.detail}
                      </div>
                    ))}
                  </div>
                )}

                {loadingBundle && bundle.recentEvents.length === 0 ? (
                  <div className="flex items-center justify-center py-8 text-zinc-400">
                    <Loader2 className="h-5 w-5 animate-spin mr-2" /> Loading telemetry...
                  </div>
                ) : bundle.recentEvents.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-8 text-center text-[14px] text-zinc-400">
                    There are no active security alerts in this time range.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {bundle.recentEvents.slice(0, 5).map((ev, idx) => (
                      <div
                        key={idx}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-800/80 bg-[#101013] px-3.5 py-2 text-[13px]"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <ActionBadge action={ev.action} />
                          <span className="truncate font-mono text-zinc-200">
                            {ev.method} {ev.path}
                          </span>
                        </div>
                        <div className="flex items-center gap-3 text-[12px] text-zinc-400">
                          <span>{ev.ruleName}</span>
                          <span className="tabular-nums">HTTP {ev.statusCode}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === "rules" && (
          <RulesSection
            config={config}
            bundle={bundle}
            onOpenModal={() => openRuleModal()}
            onToggleRule={handleToggleRule}
            onDeleteRule={handleDeleteRule}
            onToggleMitigations={() =>
              updateSettings({ systemMitigationsEnabled: !config.systemMitigationsEnabled })
            }
            savingSettings={savingSettings}
          />
        )}

        {activeTab === "audit" && <AuditLogSection auditLogs={auditLogs} />}

        {activeTab === "bots" && (
          <BotManagementSection
            config={config}
            bundle={bundle}
            savingSettings={savingSettings}
            onSetBotMode={(mode) => updateSettings({ botProtectionMode: mode })}
            onSetAiBotsMode={(mode) => updateSettings({ aiBotsMode: mode })}
            onOpenRuleModal={(preset) => openRuleModal(preset)}
          />
        )}

        {activeTab === "integrity" && (
          <PageIntegritySection
            integrity={integrity}
            loading={loadingIntegrity}
            onRescan={() => fetchPageIntegrity(true)}
          />
        )}

        {activeTab === "traffic" && (
          <TrafficSection
            bundle={bundle}
            loading={loadingBundle}
            onOpenRuleModal={(preset) => openRuleModal(preset)}
          />
        )}

        {activeTab === "persistent" && (
          <PersistentActionsSection
            config={config}
            onAddIp={handleAddIp}
            onRemoveIp={handleRemoveIp}
          />
        )}
      </div>

      <RuleModal
        open={ruleModalOpen}
        initialPreset={rulePreset}
        onClose={() => {
          setRuleModalOpen(false);
          setRulePreset(null);
        }}
        onCreate={handleCreateRule}
      />
      <SdkSetupModal
        open={sdkModalOpen}
        onClose={() => {
          setSdkModalOpen(false);
          setSdkAutoVerify(false);
        }}
        projectId={projectId}
        apiBase={API_BASE}
        autoVerifyOnOpen={sdkAutoVerify}
        onVerifiedSuccess={() => {
          fetchBundle(true);
          fetchConfig(true);
        }}
        onCreatePr={handleSetupPr}
      />
    </div>
  );
}

export default function FirewallProjectPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-full items-center justify-center bg-black text-zinc-400">
          <Loader2 className="h-5 w-5 animate-spin mr-2" /> Loading Firewall...
        </div>
      }
    >
      <FirewallWorkspaceInner />
    </Suspense>
  );
}
