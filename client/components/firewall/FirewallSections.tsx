"use client";

import React, { useState } from "react";
import {
  Shield,
  ShieldAlert,
  Trash2,
  Plus,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Bot,
  Globe,
  Ban,
  Check,
  Loader2,
} from "lucide-react";
import type {
  FirewallAuditEntry,
  FirewallBundle,
  FirewallConfigDoc,
  PageIntegrityResult,
} from "./types";

export function ActionBadge({ action }: { action: string }) {
  const styles: Record<string, string> = {
    allow: "bg-blue-950/80 text-blue-300 border-blue-800/80",
    deny: "bg-red-950/80 text-red-300 border-red-800/80",
    challenge: "bg-amber-950/80 text-amber-300 border-amber-800/80",
    log: "bg-purple-950/80 text-purple-300 border-purple-800/80",
    rate_limit: "bg-teal-950/80 text-teal-300 border-teal-800/80",
    bypass: "bg-emerald-950/80 text-emerald-300 border-emerald-800/80",
  };
  const label = action === "rate_limit" ? "Rate Limited" : action.charAt(0).toUpperCase() + action.slice(1);
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[12px] font-medium ${
        styles[action] || "bg-[#1a1a20] text-zinc-300 border-zinc-700"
      }`}
    >
      {label}
    </span>
  );
}

export function RulesSection({
  config,
  bundle,
  onOpenModal,
  onToggleRule,
  onDeleteRule,
  onToggleMitigations,
  savingSettings,
}: {
  config: FirewallConfigDoc;
  bundle: FirewallBundle;
  onOpenModal: () => void;
  onToggleRule: (ruleId: string, enabled: boolean) => Promise<void>;
  onDeleteRule: (ruleId: string) => Promise<void>;
  onToggleMitigations: () => Promise<void>;
  savingSettings: boolean;
}) {
  const hitsByRule = new Map(bundle.topRules.map((r) => [r.ruleId, r.hits]));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-[#141417] p-5">
        <div>
          <h3 className="text-[16px] font-semibold text-white">System Mitigations</h3>
          <p className="mt-1 text-[14px] text-zinc-400">
            Protects against malformed HTTP floods, common path probes (`/.env`, `/.git`, `/wp-login.php`), and L7 bursts.
          </p>
        </div>
        <button
          type="button"
          disabled={savingSettings}
          onClick={onToggleMitigations}
          className={`rounded-lg border px-4 py-2 text-[14px] font-medium transition-colors ${
            config.systemMitigationsEnabled
              ? "border-emerald-800 bg-emerald-950/60 text-emerald-200 hover:bg-emerald-950"
              : "border-zinc-700 bg-[#1a1a20] text-zinc-300 hover:bg-[#232329]"
          }`}
        >
          {config.systemMitigationsEnabled ? "Active" : "Paused"}
        </button>
      </div>

      <div className="rounded-xl border border-zinc-800 bg-[#141417]">
        <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-4">
          <div>
            <h3 className="text-[16px] font-semibold text-white">
              Custom Rules ({config.rules.length})
            </h3>
            <p className="text-[13px] text-zinc-400">Evaluated in ascending priority order by @swapnil454/tracepilot/firewall</p>
          </div>
          <button
            type="button"
            onClick={onOpenModal}
            className="inline-flex items-center gap-2 rounded-lg bg-white px-3.5 py-2 text-[13px] font-semibold text-black hover:bg-zinc-200"
          >
            <Plus className="h-4 w-4" /> New Rule
          </button>
        </div>

        {config.rules.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <Shield className="mb-3 h-7 w-7 text-zinc-500" />
            <p className="text-[15px] font-medium text-zinc-200">No custom rules configured</p>
            <p className="mt-1 max-w-md text-[13px] text-zinc-400">
              Add path rate limits, country blocks, or user-agent rules to protect sensitive routes like `/api/auth` or `/api/admin`.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-zinc-800/80">
            {[...config.rules]
              .sort((a, b) => a.priority - b.priority)
              .map((rule) => (
                <div
                  key={rule.id}
                  className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 hover:bg-[#18181d]"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="text-[15px] font-medium text-white">{rule.name}</span>
                      <ActionBadge action={rule.action} />
                      <span className="rounded bg-[#101013] px-2 py-0.5 text-[12px] text-zinc-400 border border-zinc-800">
                        Priority {rule.priority}
                      </span>
                      {hitsByRule.has(rule.id) && (
                        <span className="text-[12px] font-medium text-zinc-300">
                          {hitsByRule.get(rule.id)} hits
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-[13px] text-zinc-400">
                      When <span className="text-zinc-200">{rule.conditionField}</span>{" "}
                      <span className="text-zinc-300">{rule.operator.replace("_", " ")}</span>{" "}
                      <code className="rounded bg-[#101013] px-1.5 py-0.5 text-zinc-200">{rule.value}</code>
                      {rule.action === "rate_limit" &&
                        ` · Limit ${rule.rateLimitMax} req / ${rule.rateLimitWindowSec}s`}
                    </p>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => onToggleRule(rule.id, !rule.enabled)}
                      className={`rounded-lg border px-3 py-1.5 text-[13px] font-medium ${
                        rule.enabled
                          ? "border-emerald-800 bg-emerald-950/50 text-emerald-200"
                          : "border-zinc-700 bg-[#101013] text-zinc-400"
                      }`}
                    >
                      {rule.enabled ? "Enabled" : "Paused"}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteRule(rule.id)}
                      className="rounded-lg border border-zinc-800 bg-[#101013] p-2 text-zinc-400 hover:border-red-900 hover:text-red-300"
                      title="Delete rule"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function AuditLogSection({ auditLogs }: { auditLogs: FirewallAuditEntry[] }) {
  return (
    <div className="rounded-xl border border-zinc-800 bg-[#141417]">
      <div className="border-b border-zinc-800 px-5 py-4">
        <h3 className="text-[16px] font-semibold text-white">Firewall Audit Log</h3>
        <p className="text-[13px] text-zinc-400">Chronological history of rule, IP, bot, and attack mode changes (90-day retention)</p>
      </div>
      {auditLogs.length === 0 ? (
        <div className="py-12 text-center text-[14px] text-zinc-500">
          No firewall configuration changes recorded yet.
        </div>
      ) : (
        <div className="divide-y divide-zinc-800/80">
          {auditLogs.map((entry) => (
            <div key={entry._id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-3.5">
              <div>
                <p className="text-[14px] font-medium text-white">{entry.summary}</p>
                <p className="mt-0.5 text-[12.5px] text-zinc-400">
                  Actor: <span className="text-zinc-300">{entry.actor}</span> · Action:{" "}
                  <span className="text-zinc-300">{entry.actionType}</span>
                </p>
              </div>
              <span className="text-[12.5px] text-zinc-400 tabular-nums">
                {new Date(entry.createdAt).toLocaleString()}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function BotManagementSection({
  config,
  bundle,
  savingSettings,
  onSetBotMode,
}: {
  config: FirewallConfigDoc;
  bundle: FirewallBundle;
  savingSettings: boolean;
  onSetBotMode: (mode: FirewallConfigDoc["botProtectionMode"]) => Promise<void>;
}) {
  const modes: Array<{ id: FirewallConfigDoc["botProtectionMode"]; title: string; desc: string }> = [
    { id: "off", title: "Inactive", desc: "Do not classify or challenge automated user agents." },
    { id: "log", title: "Log Only", desc: "Record suspected scrapers and headless clients without blocking." },
    { id: "challenge", title: "Challenge Scrapers", desc: "Serve 403 verification challenge to automated scrapers while allowing Verified Bots (Googlebot/Bingbot)." },
    { id: "block", title: "Block Scrapers", desc: "Strictly block unverified automation, headless browsers, and script clients." },
  ];

  const categories = ["browser", "verified_bot", "automation", "scraper", "unknown"];
  const map = new Map(bundle.botBreakdown.map((b) => [b.category, b]));
  const totalBots = bundle.botBreakdown.reduce((acc, b) => acc + b.count, 0) || 1;

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-zinc-800 bg-[#141417] p-5">
        <div className="mb-4 flex items-center gap-2.5">
          <Bot className="h-5 w-5 text-zinc-200" />
          <div>
            <h3 className="text-[16px] font-semibold text-white">Bot Protection Policy</h3>
            <p className="text-[13px] text-zinc-400">Controls automated client handling in middleware & edge runtime</p>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {modes.map((m) => {
            const active = config.botProtectionMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                disabled={savingSettings}
                onClick={() => onSetBotMode(m.id)}
                className={`rounded-xl border p-4 text-left transition-colors ${
                  active
                    ? "border-white bg-[#1a1a20]"
                    : "border-zinc-800 bg-[#101013] hover:bg-[#18181d]"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[14px] font-semibold text-white">{m.title}</span>
                  {active && <CheckCircle2 className="h-4 w-4 text-emerald-400" />}
                </div>
                <p className="mt-1 text-[13px] text-zinc-400">{m.desc}</p>
              </button>
            );
          })}
        </div>
      </div>

      <div className="rounded-xl border border-zinc-800 bg-[#141417] p-5">
        <h3 className="mb-4 text-[16px] font-semibold text-white">Observed Client Classification</h3>
        <div className="space-y-3">
          {categories.map((cat) => {
            const item = map.get(cat) || { category: cat, count: 0, mitigated: 0 };
            const pct = Math.round((item.count / totalBots) * 100);
            return (
              <div key={cat} className="space-y-1.5">
                <div className="flex items-center justify-between text-[13.5px]">
                  <span className="font-medium capitalize text-zinc-200">{cat.replace("_", " ")}</span>
                  <span className="text-zinc-400 tabular-nums">
                    {item.count.toLocaleString()} requests ({item.mitigated.toLocaleString()} mitigated)
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[#101013]">
                  <div
                    className="h-full rounded-full bg-blue-500"
                    style={{ width: `${item.count > 0 ? Math.max(3, pct) : 0}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function PageIntegritySection({
  integrity,
  loading,
  onRescan,
}: {
  integrity: PageIntegrityResult | null;
  loading: boolean;
  onRescan: () => void;
}) {
  const headersList = [
    { key: "contentSecurityPolicy", label: "Content-Security-Policy" },
    { key: "strictTransportSecurity", label: "Strict-Transport-Security (HSTS)" },
    { key: "xFrameOptions", label: "X-Frame-Options" },
    { key: "xContentTypeOptions", label: "X-Content-Type-Options" },
    { key: "referrerPolicy", label: "Referrer-Policy" },
    { key: "permissionsPolicy", label: "Permissions-Policy" },
  ] as const;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-[#141417] p-5">
        <div>
          <h3 className="text-[16px] font-semibold text-white">Live Page Integrity & Script Audit</h3>
          <p className="mt-1 text-[13px] text-zinc-400">
            Inspects your live deployed frontend headers, Content-Security-Policy, and loaded &lt;script&gt; origins / SRI hashes.
          </p>
        </div>
        <button
          type="button"
          onClick={onRescan}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-lg border border-zinc-700 bg-[#1a1a20] px-3.5 py-2 text-[13px] font-medium text-white hover:bg-[#232329] disabled:opacity-50"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
          Scan Live Site
        </button>
      </div>

      {!integrity ? (
        <div className="flex items-center justify-center rounded-xl border border-zinc-800 bg-[#141417] py-12 text-zinc-400">
          {loading ? "Inspecting live deployment headers & scripts..." : "Click Scan Live Site to audit headers and scripts."}
        </div>
      ) : !integrity.scanned ? (
        <div className="rounded-xl border border-zinc-800 bg-[#141417] p-6 text-[14px] text-zinc-400">
          {integrity.reason || "Unable to inspect deployed URL."}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="rounded-xl border border-zinc-800 bg-[#141417] p-4">
              <p className="text-[12.5px] font-medium text-zinc-400">Target URL</p>
              <p className="mt-1 truncate text-[14px] font-semibold text-white">{integrity.targetUrl}</p>
              <p className="mt-1 text-[12px] text-zinc-500">HTTP {integrity.statusCode}</p>
            </div>
            <div className="rounded-xl border border-zinc-800 bg-[#141417] p-4">
              <p className="text-[12.5px] font-medium text-zinc-400">Integrity Score</p>
              <p className="mt-1 text-[24px] font-semibold text-white">{integrity.score} / 100</p>
            </div>
            <div className="rounded-xl border border-zinc-800 bg-[#141417] p-4">
              <p className="text-[12.5px] font-medium text-zinc-400">Scripts Inventory</p>
              <p className="mt-1 text-[14px] font-semibold text-white">
                {integrity.summary?.totalScripts || 0} total ({integrity.summary?.thirdPartyScripts || 0} 3rd-party ·{" "}
                {integrity.summary?.inlineScripts || 0} inline)
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-zinc-800 bg-[#141417] p-5">
            <h4 className="mb-3 text-[15px] font-semibold text-white">Security Headers</h4>
            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
              {headersList.map((h) => {
                const value = integrity.headers[h.key];
                return (
                  <div
                    key={h.key}
                    className="flex items-start justify-between gap-3 rounded-lg border border-zinc-800 bg-[#101013] p-3"
                  >
                    <div className="min-w-0">
                      <p className="text-[13.5px] font-medium text-zinc-100">{h.label}</p>
                      <p className="mt-0.5 truncate text-[12px] text-zinc-400">
                        {value || "Missing"}
                      </p>
                    </div>
                    {value ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                    ) : (
                      <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl border border-zinc-800 bg-[#141417]">
            <div className="border-b border-zinc-800 px-5 py-3.5">
              <h4 className="text-[15px] font-semibold text-white">Loaded Scripts ({integrity.scripts.length})</h4>
            </div>
            <div className="max-h-[340px] overflow-y-auto divide-y divide-zinc-800/80">
              {integrity.scripts.map((sc, idx) => (
                <div key={idx} className="flex flex-wrap items-center justify-between gap-3 px-5 py-2.5 text-[13px]">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-mono text-zinc-200">{sc.src}</p>
                    <p className="text-[12px] text-zinc-500">
                      {sc.kind} · {sc.origin}
                    </p>
                  </div>
                  <span
                    className={`rounded border px-2 py-0.5 text-[11.5px] font-medium ${
                      sc.hasSri
                        ? "border-emerald-800 bg-emerald-950/60 text-emerald-300"
                        : sc.kind === "third-party"
                          ? "border-amber-800 bg-amber-950/60 text-amber-300"
                          : "border-zinc-700 bg-[#101013] text-zinc-400"
                    }`}
                  >
                    {sc.hasSri ? "SRI Verified" : sc.kind === "third-party" ? "No SRI" : sc.kind}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export function TrafficSection({ bundle }: { bundle: FirewallBundle }) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-zinc-800 bg-[#141417] p-5">
          <div className="mb-3 flex items-center gap-2">
            <Globe className="h-4 w-4 text-zinc-300" />
            <h3 className="text-[15px] font-semibold text-white">Top Requested Paths</h3>
          </div>
          {bundle.topPaths.length === 0 ? (
            <p className="py-6 text-[13px] text-zinc-500">No path traffic recorded in window.</p>
          ) : (
            <div className="space-y-2">
              {bundle.topPaths.map((p) => (
                <div
                  key={p.path}
                  className="flex items-center justify-between rounded-lg border border-zinc-800/80 bg-[#101013] px-3 py-2 text-[13px]"
                >
                  <span className="truncate font-mono text-zinc-200">{p.path}</span>
                  <span className="shrink-0 text-zinc-400 tabular-nums">
                    {p.requests.toLocaleString()} req ·{" "}
                    <span className={p.blocked > 0 ? "text-red-300" : "text-zinc-400"}>
                      {p.blocked} blocked
                    </span>
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-zinc-800 bg-[#141417] p-5">
          <div className="mb-3 flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-zinc-300" />
            <h3 className="text-[15px] font-semibold text-white">Top Countries / Edge Regions</h3>
          </div>
          {bundle.topCountries.length === 0 ? (
            <p className="py-6 text-[13px] text-zinc-500">No country headers recorded in telemetry.</p>
          ) : (
            <div className="space-y-2">
              {bundle.topCountries.map((c) => (
                <div
                  key={c.country}
                  className="flex items-center justify-between rounded-lg border border-zinc-800/80 bg-[#101013] px-3 py-2 text-[13px]"
                >
                  <span className="font-medium text-zinc-200">{c.country}</span>
                  <span className="text-zinc-400 tabular-nums">
                    {c.requests.toLocaleString()} req · {c.blocked} blocked
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="rounded-xl border border-zinc-800 bg-[#141417]">
        <div className="border-b border-zinc-800 px-5 py-3.5">
          <h3 className="text-[15px] font-semibold text-white">Recent Request Decisions</h3>
        </div>
        {bundle.recentEvents.length === 0 ? (
          <div className="py-10 text-center text-[14px] text-zinc-500">No recent events found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead className="border-b border-zinc-800 text-zinc-400">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Action</th>
                  <th className="px-4 py-2.5 font-medium">Method / Path</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 font-medium">Rule / Reason</th>
                  <th className="px-4 py-2.5 font-medium">Client</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/70 text-zinc-200">
                {bundle.recentEvents.map((ev, i) => (
                  <tr key={i} className="hover:bg-[#18181d]">
                    <td className="px-4 py-2.5">
                      <ActionBadge action={ev.action} />
                    </td>
                    <td className="px-4 py-2.5 font-mono">
                      <span className="text-zinc-400 mr-1.5">{ev.method}</span>
                      {ev.path}
                    </td>
                    <td className="px-4 py-2.5 tabular-nums text-zinc-300">{ev.statusCode}</td>
                    <td className="px-4 py-2.5 text-zinc-300">{ev.ruleName}</td>
                    <td className="px-4 py-2.5 max-w-[220px] truncate text-zinc-400">
                      {ev.country} · {ev.botCategory}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export function PersistentActionsSection({
  config,
  onAddIp,
  onRemoveIp,
}: {
  config: FirewallConfigDoc;
  onAddIp: (payload: { ipOrCidr: string; action: "deny" | "bypass"; notes: string }) => Promise<void>;
  onRemoveIp: (ipId: string) => Promise<void>;
}) {
  const [ipOrCidr, setIpOrCidr] = useState("");
  const [action, setAction] = useState<"deny" | "bypass">("deny");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!ipOrCidr.trim()) {
      setError("Enter an IP address or CIDR block (e.g. 203.0.113.45 or 198.51.100.0/24).");
      return;
    }
    setSaving(true);
    try {
      await onAddIp({ ipOrCidr: ipOrCidr.trim(), action, notes: notes.trim() });
      setIpOrCidr("");
      setNotes("");
    } catch (err: any) {
      setError(err?.message || "Failed to add IP action");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <form onSubmit={handleSubmit} className="rounded-xl border border-zinc-800 bg-[#141417] p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Ban className="h-4 w-4 text-zinc-200" />
          <h3 className="text-[16px] font-semibold text-white">Persistent IP Blocking & Bypass</h3>
        </div>
        {error && (
          <div className="rounded-lg border border-red-900 bg-red-950/60 px-3 py-2 text-[13px] text-red-200">
            {error}
          </div>
        )}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
          <input
            type="text"
            value={ipOrCidr}
            onChange={(e) => setIpOrCidr(e.target.value)}
            placeholder="IP or CIDR (e.g. 203.0.113.10)"
            className="h-10 rounded-lg border border-zinc-800 bg-[#101013] px-3 text-[14px] text-white placeholder-zinc-500 focus:border-zinc-600 focus:outline-none"
          />
          <select
            value={action}
            onChange={(e) => setAction(e.target.value as "deny" | "bypass")}
            className="h-10 rounded-lg border border-zinc-800 bg-[#101013] px-3 text-[14px] text-white focus:border-zinc-600 focus:outline-none"
          >
            <option value="deny">Deny (Block IP)</option>
            <option value="bypass">Bypass Firewall</option>
          </select>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional note..."
            maxLength={140}
            className="h-10 rounded-lg border border-zinc-800 bg-[#101013] px-3 text-[14px] text-white placeholder-zinc-500 focus:border-zinc-600 focus:outline-none"
          />
          <button
            type="submit"
            disabled={saving}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-white px-4 text-[14px] font-semibold text-black hover:bg-zinc-200 disabled:opacity-50"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
            Apply IP Rule
          </button>
        </div>
      </form>

      <div className="rounded-xl border border-zinc-800 bg-[#141417]">
        <div className="border-b border-zinc-800 px-5 py-3.5">
          <h4 className="text-[15px] font-semibold text-white">
            Active IP Entries ({config.ipBlocks.length})
          </h4>
        </div>
        {config.ipBlocks.length === 0 ? (
          <div className="py-10 text-center text-[14px] text-zinc-500">No IP block or bypass entries configured.</div>
        ) : (
          <div className="divide-y divide-zinc-800/80">
            {config.ipBlocks.map((entry) => (
              <div key={entry.id} className="flex items-center justify-between gap-3 px-5 py-3">
                <div className="flex items-center gap-3">
                  <ActionBadge action={entry.action} />
                  <span className="font-mono text-[14px] text-white">{entry.ipOrCidr}</span>
                  {entry.notes && <span className="text-[13px] text-zinc-400">· {entry.notes}</span>}
                </div>
                <button
                  type="button"
                  onClick={() => onRemoveIp(entry.id)}
                  className="rounded-lg border border-zinc-800 bg-[#101013] p-1.5 text-zinc-400 hover:border-red-900 hover:text-red-300"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
