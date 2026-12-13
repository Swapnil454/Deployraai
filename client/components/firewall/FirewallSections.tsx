"use client";

import React, { useMemo, useState } from "react";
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
  Search,
  Sparkles,
  Fingerprint,
  Cpu,
} from "lucide-react";
import { FirewallTrafficChart } from "./FirewallTrafficChart";
import type {
  FirewallAuditEntry,
  FirewallBundle,
  FirewallConfigDoc,
  FirewallRule,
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

function MiniSparkline({ points, color = "#3b82f6" }: { points: number[]; color?: string }) {
  const safe = points.length > 1 ? points : [0, ...points, 0];
  const max = Math.max(1, ...safe);
  const w = 110;
  const h = 22;
  const d = safe
    .map((v, i) => {
      const x = (i / Math.max(1, safe.length - 1)) * w;
      const y = h - (v / max) * (h - 4) - 2;
      return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="shrink-0 opacity-85">
      <path d={d} fill="none" stroke={color} strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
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
          <h3 className="text-[15.5px] font-semibold text-white">System Mitigations</h3>
          <p className="mt-1 text-[13.5px] text-zinc-400">
            Blocks malformed HTTP probes (`/.env`, `/.git`, `/wp-login.php`, SQLi) automatically across active runtimes.
          </p>
        </div>
        <button
          type="button"
          disabled={savingSettings}
          onClick={onToggleMitigations}
          className={`shrink-0 rounded-lg border px-4 py-2 text-[13.5px] font-medium transition-colors ${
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
            <p className="text-[13px] text-zinc-400">
              Evaluated in priority order across Edge, Node.js, Python, Java &amp; Go middlewares
            </p>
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
              Add path rate limits, login logging, country filters, or user-agent blocks without touching code.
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
  const [search, setSearch] = useState("");
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return auditLogs;
    return auditLogs.filter(
      (a) =>
        a.summary.toLowerCase().includes(q) ||
        a.actor.toLowerCase().includes(q) ||
        a.actionType.toLowerCase().includes(q)
    );
  }, [auditLogs, search]);

  return (
    <div className="rounded-xl border border-zinc-800 bg-[#141417]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 px-5 py-4">
        <div>
          <h3 className="text-[16px] font-semibold text-white">Firewall Audit Log</h3>
          <p className="text-[13px] text-zinc-400">
            Chronological history of rule, IP, bot, and attack mode changes (90-day retention)
          </p>
        </div>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-zinc-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter audit log..."
            className="h-9 rounded-lg border border-zinc-800 bg-[#101013] pl-8 pr-3 text-[13px] text-white placeholder-zinc-500 focus:border-zinc-600 focus:outline-none"
          />
        </div>
      </div>
      {filtered.length === 0 ? (
        <div className="py-12 text-center text-[14px] text-zinc-500">
          No matching firewall audit entries recorded yet.
        </div>
      ) : (
        <div className="divide-y divide-zinc-800/80">
          {filtered.map((entry) => (
            <div key={entry._id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-3.5">
              <div>
                <p className="text-[14px] font-medium text-white">{entry.summary}</p>
                <p className="mt-0.5 text-[12.5px] text-zinc-400">
                  Actor: <span className="text-zinc-300">{entry.actor}</span> · Event:{" "}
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
  onSetAiBotsMode,
  onOpenRuleModal,
}: {
  config: FirewallConfigDoc;
  bundle: FirewallBundle;
  savingSettings: boolean;
  onSetBotMode: (mode: FirewallConfigDoc["botProtectionMode"]) => Promise<void>;
  onSetAiBotsMode: (mode: "allow" | "log" | "block") => Promise<void>;
  onOpenRuleModal: (preset?: Partial<Omit<FirewallRule, "id" | "enabled">>) => void;
}) {
  const [showConfig, setShowConfig] = useState(false);

  const totalRequests = useMemo(
    () => bundle.botBreakdown.reduce((acc, b) => acc + b.count, 0),
    [bundle.botBreakdown]
  );

  const botCounts = useMemo(() => {
    const map = new Map(bundle.botBreakdown.map((b) => [b.category, b.count]));
    const verified = map.get("verified_bot") || 0;
    const automation = map.get("automation") || 0;
    const scraper = map.get("scraper") || 0;
    const unknown = map.get("unknown") || 0;
    const totalBots = verified + automation + scraper;
    return { verified, automation, scraper, unknown, totalBots };
  }, [bundle.botBreakdown]);

  const botPct = totalRequests > 0 ? ((botCounts.totalBots / totalRequests) * 100).toFixed(1) : "0.0";
  const verifiedPct = totalRequests > 0 ? ((botCounts.verified / totalRequests) * 100).toFixed(1) : "0.0";
  const unknownOrScraperCount = botCounts.scraper + botCounts.automation + botCounts.unknown;
  const unknownPct = totalRequests > 0 ? ((unknownOrScraperCount / totalRequests) * 100).toFixed(1) : "0.0";

  const sparkPoints = useMemo(
    () => bundle.timeseries.slice(-14).map((t) => t.deny + t.challenge + t.allow),
    [bundle.timeseries]
  );

  const userAgents = bundle.topUserAgents || [];
  const verifiedSources = userAgents.filter((u) => u.botCategory === "verified_bot");
  const automationSources = userAgents.filter(
    (u) => u.botCategory === "automation" || u.botCategory === "scraper" || u.botCategory === "unknown"
  );

  const botRuleCount = config.rules.filter((r) => r.conditionField === "user_agent").length;

  return (
    <div className="space-y-4">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-[13.5px] text-zinc-400">
          Classify verified search bots, AI crawlers (GPTBot / ClaudeBot), and headless scrapers cleanly.
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              onOpenRuleModal({
                name: "Block Suspicious Bot UA",
                conditionField: "user_agent",
                operator: "contains",
                action: "challenge",
                value: "HeadlessChrome",
              })
            }
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white px-3.5 text-[13px] font-semibold text-black hover:bg-zinc-200"
          >
            <Plus className="h-4 w-4" /> Add Rule
          </button>
          <button
            type="button"
            onClick={() => setShowConfig((v) => !v)}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-800 bg-[#141417] px-3.5 text-[13px] font-medium text-zinc-200 hover:bg-[#1e1e24]"
          >
            Configure
          </button>
        </div>
      </div>

      {/* Vercel Summary Banner Card */}
      <div className="grid grid-cols-1 gap-4 rounded-xl border border-zinc-800 bg-[#141417] p-5 lg:grid-cols-12">
        <div className="lg:col-span-5 flex flex-col justify-between border-b border-zinc-800 pb-4 lg:border-b-0 lg:border-r lg:pb-0 lg:pr-5">
          <div className="text-[13.5px] font-medium text-zinc-300">Total Bot Traffic</div>
          <div className="mt-3 flex items-end justify-between gap-4">
            <div className="flex items-baseline gap-2.5">
              <span className="text-[32px] font-semibold tracking-tight text-white tabular-nums">
                {botPct}%
              </span>
              <span className="text-[14px] text-zinc-400 tabular-nums">
                {botCounts.totalBots.toLocaleString()}
              </span>
            </div>
            <MiniSparkline points={sparkPoints} color="#52525b" />
          </div>
        </div>

        <div className="lg:col-span-7 grid grid-cols-2 gap-4 sm:grid-cols-4 items-center lg:pl-2">
          <div>
            <p className="text-[12.5px] text-zinc-400">Bot Protection</p>
            <button
              type="button"
              onClick={() => setShowConfig(true)}
              className="mt-1.5 inline-flex items-center gap-1.5 text-[13.5px] font-medium text-white hover:underline"
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  config.botProtectionMode === "off" ? "bg-zinc-600" : "bg-emerald-400"
                }`}
              />
              {config.botProtectionMode === "off"
                ? "Off"
                : config.botProtectionMode.charAt(0).toUpperCase() + config.botProtectionMode.slice(1)}
            </button>
          </div>
          <div>
            <p className="text-[12.5px] text-zinc-400">AI Bots</p>
            <button
              type="button"
              disabled={savingSettings}
              onClick={() => {
                const next =
                  config.aiBotsMode === "allow"
                    ? "log"
                    : config.aiBotsMode === "log"
                      ? "block"
                      : "allow";
                onSetAiBotsMode(next);
              }}
              className="mt-1.5 inline-flex items-center gap-1.5 text-[13.5px] font-medium text-white hover:underline"
              title="Click to cycle: Allow -> Log -> Block AI Crawlers"
            >
              <Sparkles className="h-3.5 w-3.5 text-zinc-400" />
              {(config.aiBotsMode || "allow").charAt(0).toUpperCase() + (config.aiBotsMode || "allow").slice(1)}
            </button>
          </div>
          <div>
            <p className="text-[12.5px] text-zinc-400">Verified Bots</p>
            <p className="mt-1.5 inline-flex items-center gap-1.5 text-[13.5px] font-medium text-zinc-200">
              <CheckCircle2 className="h-3.5 w-3.5 text-blue-400" /> Allow
            </p>
          </div>
          <div>
            <p className="text-[12.5px] text-zinc-400">UA Rules</p>
            <p className="mt-1.5 text-[13.5px] font-medium text-zinc-200 tabular-nums">
              {botRuleCount || "None"}
            </p>
          </div>
        </div>
      </div>

      {/* Expandable Bot & AI Crawler Controls */}
      {showConfig && (
        <div className="rounded-xl border border-zinc-800 bg-[#141417] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-[15.5px] font-semibold text-white">Configure Bot &amp; AI Crawler Policy</h3>
            <button
              type="button"
              onClick={() => setShowConfig(false)}
              className="text-[12.5px] text-zinc-400 hover:text-white"
            >
              Done
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {(
              [
                { id: "off", title: "Off", desc: "Monitor traffic passively without bot enforcement." },
                { id: "log", title: "Log Only", desc: "Log automation/scrapers cleanly to WAF Telemetry." },
                { id: "challenge", title: "Challenge Scrapers", desc: "Serve 403 challenge to automation while allowing Verified Bots." },
                { id: "block", title: "Strict Block", desc: "Block unverified scrapers and curl/python clients at edge." },
              ] as const
            ).map((m) => {
              const active = config.botProtectionMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  disabled={savingSettings}
                  onClick={() => onSetBotMode(m.id)}
                  className={`rounded-xl border p-3.5 text-left transition-colors ${
                    active ? "border-white bg-[#1a1a20]" : "border-zinc-800 bg-[#101013] hover:bg-[#18181d]"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[14px] font-semibold text-white">{m.title}</span>
                    {active && <CheckCircle2 className="h-4 w-4 text-emerald-400" />}
                  </div>
                  <p className="mt-1 text-[12.5px] text-zinc-400">{m.desc}</p>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Verified Bot Traffic Panel */}
      <div className="grid grid-cols-1 gap-4 rounded-xl border border-zinc-800 bg-[#141417] p-5 lg:grid-cols-12">
        <div className="lg:col-span-4 space-y-3 border-b border-zinc-800 pb-4 lg:border-b-0 lg:border-r lg:pb-0 lg:pr-5">
          <div className="flex items-center gap-2 text-[14px] font-medium text-zinc-200">
            <span>Verified Bot Traffic</span>
            <CheckCircle2 className="h-4 w-4 text-blue-400" />
          </div>
          <div className="flex items-baseline gap-2.5">
            <span className="text-[30px] font-semibold text-white tabular-nums">{verifiedPct}%</span>
            <span className="text-[14px] text-zinc-400 tabular-nums">
              {botCounts.verified.toLocaleString()}
            </span>
          </div>
          <p className="text-[12.5px] text-zinc-400">Top Verified Sources</p>
        </div>
        <div className="lg:col-span-8 lg:pl-2">
          {verifiedSources.length === 0 ? (
            <div className="flex h-full min-h-[120px] items-center justify-center text-[13.5px] text-zinc-500">
              No verified crawler traffic (Googlebot, Bingbot, UptimeRobot) in this window.
            </div>
          ) : (
            <div className="space-y-2">
              {verifiedSources.slice(0, 6).map((s, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between rounded-lg border border-zinc-800/80 bg-[#101013] px-3 py-2 text-[13px]"
                >
                  <span className="truncate font-mono text-zinc-200 max-w-[75%]">{s.userAgent}</span>
                  <span className="text-zinc-300 tabular-nums">{s.requests.toLocaleString()}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Automation, Scraper & Unknown Bot Traffic Panel */}
      <div className="grid grid-cols-1 gap-4 rounded-xl border border-zinc-800 bg-[#141417] p-5 lg:grid-cols-12">
        <div className="lg:col-span-4 space-y-3 border-b border-zinc-800 pb-4 lg:border-b-0 lg:border-r lg:pb-0 lg:pr-5">
          <div className="flex items-center gap-2 text-[14px] font-medium text-zinc-200">
            <Bot className="h-4 w-4 text-zinc-400" />
            <span>Automation, Scraper &amp; Unknown</span>
          </div>
          <div className="flex items-baseline gap-2.5">
            <span className="text-[30px] font-semibold text-white tabular-nums">{unknownPct}%</span>
            <span className="text-[14px] text-zinc-400 tabular-nums">
              {unknownOrScraperCount.toLocaleString()}
            </span>
          </div>
          <p className="text-[12.5px] text-zinc-400">
            Automation: {botCounts.automation.toLocaleString()} · Scrapers: {botCounts.scraper.toLocaleString()}
          </p>
        </div>
        <div className="lg:col-span-8 lg:pl-2">
          {automationSources.length === 0 ? (
            <div className="flex h-full min-h-[120px] items-center justify-center text-[13.5px] text-zinc-500">
              No suspicious automation or scraper user-agents observed in this window.
            </div>
          ) : (
            <div className="space-y-2">
              {automationSources.slice(0, 6).map((s, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between gap-3 rounded-lg border border-zinc-800/80 bg-[#101013] px-3 py-2 text-[13px]"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-mono text-zinc-200">{s.userAgent}</p>
                    <p className="text-[11.5px] text-zinc-500 capitalize">
                      {s.botCategory.replace("_", " ")} · {s.blocked} mitigated
                    </p>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <span className="text-zinc-300 tabular-nums">{s.requests.toLocaleString()}</span>
                    <button
                      type="button"
                      onClick={() =>
                        onOpenRuleModal({
                          name: `Mitigate ${s.userAgent.slice(0, 24)}`,
                          conditionField: "user_agent",
                          operator: "contains",
                          action: "log",
                          value: s.userAgent.slice(0, 48),
                        })
                      }
                      className="rounded border border-zinc-700 bg-[#18181d] px-2 py-0.5 text-[11px] text-zinc-300 hover:text-white"
                    >
                      + Rule
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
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
          <h3 className="text-[16px] font-semibold text-white">Live Page Integrity &amp; Script Audit</h3>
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
                      <p className="mt-0.5 truncate text-[12px] text-zinc-400">{value || "Missing"}</p>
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

export function TrafficSection({
  bundle,
  loading,
  onOpenRuleModal,
}: {
  bundle: FirewallBundle;
  loading: boolean;
  onOpenRuleModal: (preset?: Partial<Omit<FirewallRule, "id" | "enabled">>) => void;
}) {
  const [searchTerm, setSearchTerm] = useState("");
  const q = searchTerm.trim().toLowerCase();

  const ipDigests = bundle.topIpDigests || [];
  const userAgents = bundle.topUserAgents || [];

  const filteredEvents = useMemo(() => {
    if (!q) return bundle.recentEvents;
    return bundle.recentEvents.filter(
      (ev) =>
        ev.path.toLowerCase().includes(q) ||
        ev.ruleName.toLowerCase().includes(q) ||
        ev.country.toLowerCase().includes(q) ||
        ev.userAgent.toLowerCase().includes(q)
    );
  }, [bundle.recentEvents, q]);

  const maxPathReq = Math.max(1, ...(bundle.topPaths || []).map((p) => p.requests));
  const maxIpReq = Math.max(1, ...ipDigests.map((i) => i.requests));
  const maxUaReq = Math.max(1, ...userAgents.map((u) => u.requests));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-zinc-500" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Filter traffic by path, rule, country, or UA..."
            className="h-9 w-full rounded-lg border border-zinc-800 bg-[#141417] pl-9 pr-3 text-[13.5px] text-white placeholder-zinc-500 focus:border-zinc-600 focus:outline-none"
          />
        </div>
      </div>

      {/* Main Group-By Chart */}
      <FirewallTrafficChart
        bundle={bundle}
        loading={loading}
        headerLeft={
          <span className="rounded-md border border-zinc-800 bg-[#101013] px-2.5 py-1 text-[12px] font-medium text-zinc-300">
            Group by Action
          </span>
        }
      />

      {/* Vercel 3-Card Deep Breakdown Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Card 1: Top IP Digests */}
        <div className="rounded-xl border border-zinc-800 bg-[#141417] p-4">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Fingerprint className="h-4 w-4 text-zinc-400" />
              <h3 className="text-[14.5px] font-semibold text-white">Top Client Digests</h3>
            </div>
            <span className="text-[11.5px] text-zinc-500">Privacy-hashed</span>
          </div>
          {ipDigests.length === 0 ? (
            <p className="py-6 text-center text-[13px] text-zinc-500">
              {bundle.source === "firewall_events"
                ? "No client digests in range."
                : "Requires WAF middleware telemetry."}
            </p>
          ) : (
            <div className="space-y-2">
              {ipDigests.slice(0, 6).map((item) => (
                <div key={item.digest} className="space-y-1 rounded-lg border border-zinc-800/80 bg-[#101013] px-3 py-2">
                  <div className="flex items-center justify-between text-[12.5px]">
                    <span className="font-mono text-zinc-200 truncate">
                      {item.country} · {item.digest}
                    </span>
                    <span className="text-zinc-300 tabular-nums shrink-0">{item.requests.toLocaleString()}</span>
                  </div>
                  <div className="h-1 w-full rounded-full bg-zinc-900 overflow-hidden">
                    <div
                      className="h-full bg-blue-500/80"
                      style={{ width: `${Math.max(4, Math.round((item.requests / maxIpReq) * 100))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Card 2: Top Paths + Quick Rule Action */}
        <div className="rounded-xl border border-zinc-800 bg-[#141417] p-4">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Globe className="h-4 w-4 text-zinc-400" />
              <h3 className="text-[14.5px] font-semibold text-white">Top Requested Paths</h3>
            </div>
          </div>
          {bundle.topPaths.length === 0 ? (
            <p className="py-6 text-center text-[13px] text-zinc-500">No path traffic recorded.</p>
          ) : (
            <div className="space-y-2">
              {bundle.topPaths.slice(0, 6).map((p) => (
                <div key={p.path} className="space-y-1 rounded-lg border border-zinc-800/80 bg-[#101013] px-3 py-2">
                  <div className="flex items-center justify-between gap-2 text-[12.5px]">
                    <span className="truncate font-mono text-zinc-200">{p.path}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-zinc-300 tabular-nums">{p.requests.toLocaleString()}</span>
                      <button
                        type="button"
                        onClick={() =>
                          onOpenRuleModal({
                            name: `Protect ${p.path}`,
                            conditionField: "path",
                            operator: "starts_with",
                            action: "rate_limit",
                            value: p.path,
                            rateLimitMax: 60,
                          })
                        }
                        className="rounded border border-zinc-700 bg-[#18181d] px-1.5 py-0.5 text-[10.5px] text-zinc-300 hover:text-white"
                      >
                        + Rule
                      </button>
                    </div>
                  </div>
                  <div className="h-1 w-full rounded-full bg-zinc-900 overflow-hidden">
                    <div
                      className="h-full bg-emerald-500/80"
                      style={{ width: `${Math.max(4, Math.round((p.requests / maxPathReq) * 100))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Card 3: Top User-Agents & Countries */}
        <div className="rounded-xl border border-zinc-800 bg-[#141417] p-4">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Cpu className="h-4 w-4 text-zinc-400" />
              <h3 className="text-[14.5px] font-semibold text-white">Top Clients &amp; Regions</h3>
            </div>
          </div>
          {userAgents.length === 0 && bundle.topCountries.length === 0 ? (
            <p className="py-6 text-center text-[13px] text-zinc-500">No client headers recorded.</p>
          ) : (
            <div className="space-y-2">
              {(userAgents.length > 0 ? userAgents : bundle.topCountries.map((c) => ({ userAgent: c.country, botCategory: "region", requests: c.requests, blocked: c.blocked }))).slice(0, 6).map((u, i) => (
                <div key={i} className="space-y-1 rounded-lg border border-zinc-800/80 bg-[#101013] px-3 py-2">
                  <div className="flex items-center justify-between gap-2 text-[12.5px]">
                    <span className="truncate font-mono text-zinc-200">{u.userAgent}</span>
                    <span className="text-zinc-300 tabular-nums shrink-0">{u.requests.toLocaleString()}</span>
                  </div>
                  <div className="h-1 w-full rounded-full bg-zinc-900 overflow-hidden">
                    <div
                      className="h-full bg-purple-500/80"
                      style={{ width: `${Math.max(4, Math.round((u.requests / (userAgents.length > 0 ? maxUaReq : 100)) * 100))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Live Request Stream Table */}
      <div className="rounded-xl border border-zinc-800 bg-[#141417]">
        <div className="border-b border-zinc-800 px-5 py-3.5 flex items-center justify-between">
          <h3 className="text-[15px] font-semibold text-white">
            Recent Request Decisions ({filteredEvents.length})
          </h3>
        </div>
        {filteredEvents.length === 0 ? (
          <div className="py-10 text-center text-[14px] text-zinc-500">No matching events found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead className="border-b border-zinc-800 text-zinc-400">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Action</th>
                  <th className="px-4 py-2.5 font-medium">Method / Path</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 font-medium">Rule</th>
                  <th className="px-4 py-2.5 font-medium">Client / Region</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/70 text-zinc-200">
                {filteredEvents.map((ev, i) => (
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
                    <td className="px-4 py-2.5 max-w-[260px] truncate text-zinc-400">
                      {ev.country} · {ev.botCategory} · {ev.userAgent}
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
  const [filterAction, setFilterAction] = useState<"all" | "deny" | "bypass">("all");
  const [search, setSearch] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return config.ipBlocks.filter((e) => {
      if (filterAction !== "all" && e.action !== filterAction) return false;
      if (!q) return true;
      return e.ipOrCidr.toLowerCase().includes(q) || String(e.notes || "").toLowerCase().includes(q);
    });
  }, [config.ipBlocks, filterAction, search]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmed = ipOrCidr.trim();
    if (!trimmed) {
      setError("Enter an IP address or CIDR block (e.g. 203.0.113.45 or 198.51.100.0/24).");
      return;
    }
    if (action === "deny" && (trimmed === "0.0.0.0/0" || trimmed === "::/0" || trimmed === "0.0.0.0")) {
      setError(`Anti-lockout guard: Blocking ${trimmed} would disconnect 100% of internet traffic.`);
      return;
    }
    setSaving(true);
    try {
      await onAddIp({ ipOrCidr: trimmed, action, notes: notes.trim() });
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
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Ban className="h-4 w-4 text-zinc-200" />
            <h3 className="text-[16px] font-semibold text-white">Persistent IP Actions</h3>
          </div>
          <span className="text-[12px] text-zinc-500">Protected by anti-lockout CIDR validation</span>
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

      {/* Search + Action Filter Bar + Table matching Vercel Screenshot 5 */}
      <div className="flex flex-wrap items-center gap-2.5">
        <select
          value={filterAction}
          onChange={(e) => setFilterAction(e.target.value as any)}
          className="h-9 rounded-lg border border-zinc-800 bg-[#141417] px-3 text-[13px] font-medium text-zinc-200 focus:border-zinc-600 focus:outline-none"
        >
          <option value="all">All Actions</option>
          <option value="deny">Deny</option>
          <option value="bypass">Bypass</option>
        </select>
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-zinc-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by IP or note..."
            className="h-9 w-full rounded-lg border border-zinc-800 bg-[#141417] pl-8 pr-3 text-[13px] text-white placeholder-zinc-500 focus:border-zinc-600 focus:outline-none"
          />
        </div>
      </div>

      <div className="rounded-xl border border-zinc-800 bg-[#141417] overflow-hidden">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-14 text-center">
            <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-800 bg-[#101013] text-zinc-400">
              <Ban className="h-4 w-4" />
            </div>
            <p className="text-[14.5px] font-medium text-white">No persistent actions</p>
            <p className="mt-1 text-[13px] text-zinc-500">
              Nothing has been persistently denied or bypassed in this project.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead className="border-b border-zinc-800 text-zinc-400">
                <tr>
                  <th className="px-4 py-3 font-medium">Type</th>
                  <th className="px-4 py-3 font-medium">Action</th>
                  <th className="px-4 py-3 font-medium">IP Address / CIDR</th>
                  <th className="px-4 py-3 font-medium">Notes</th>
                  <th className="px-4 py-3 font-medium">Created</th>
                  <th className="px-4 py-3 text-right font-medium">Remove</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/70 text-zinc-200">
                {filtered.map((entry) => (
                  <tr key={entry.id} className="hover:bg-[#18181d]">
                    <td className="px-4 py-3 text-zinc-400">Persistent IP</td>
                    <td className="px-4 py-3">
                      <ActionBadge action={entry.action} />
                    </td>
                    <td className="px-4 py-3 font-mono text-white">{entry.ipOrCidr}</td>
                    <td className="px-4 py-3 text-zinc-400">{entry.notes || "—"}</td>
                    <td className="px-4 py-3 text-zinc-400 tabular-nums">
                      {entry.createdAt ? new Date(entry.createdAt).toLocaleDateString() : "Active"}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => onRemoveIp(entry.id)}
                        className="rounded-lg border border-zinc-800 bg-[#101013] p-1.5 text-zinc-400 hover:border-red-900 hover:text-red-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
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
