"use client";

import Link from "next/link";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Activity,
  Bell,
  Bot,
  Check,
  Copy,
  ExternalLink,
  Hash,
  Key,
  Loader2,
  Plus,
  Radio,
  RefreshCw,
  Search,
  Send,
  Shield,
  Terminal,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { appendWorkspaceQuery, hasWorkspacePermission } from "../workspaceApi";
import IntegrationBrandIcon from "./IntegrationBrandIcon";
import ConfirmModal from "../ConfirmModal";

type CategoryId =
  | "all"
  | "chat"
  | "webhooks"
  | "connectors"
  | "push"
  | "api";

interface IntegrationItem {
  id: string;
  provider: string;
  name: string;
  enabled: boolean;
  notify_up_down: boolean;
  notify_ssl: boolean;
  endpoint_preview: string;
  has_secret: boolean;
  last_tested_at: string | null;
  last_status: string | null;
  last_error: string | null;
  created_at: string;
}

interface ApiKeyItem {
  id: string;
  name: string;
  key_type: "main" | "readonly" | "monitor";
  monitor_id: string | null;
  monitor_target: string | null;
  key_prefix: string;
  last_used_at: string | null;
  created_at: string;
}

interface MonitorRef {
  id: string;
  url: string | null;
  target_host: string | null;
  dns_hostname: string | null;
  monitor_type: string;
}

interface FieldSpec {
  key: string;
  label: string;
  placeholder: string;
  type?: "text" | "url" | "password";
  required?: boolean;
  defaultValue?: string;
  hint?: string;
}

interface ProviderDef {
  id: string;
  name: string;
  category: Exclude<CategoryId, "all" | "api">;
  description: string;
  fields: FieldSpec[];
}

const PROVIDERS: ProviderDef[] = [
  {
    id: "slack",
    name: "Slack",
    category: "chat",
    description: "Get updated about up, down, SSL, and domain alerts directly in your Slack channel.",
    fields: [
      {
        key: "webhook_url",
        label: "Slack Incoming Webhook URL",
        placeholder: "https://hooks.slack.com/services/T000/B000/XXXX",
        type: "url",
        required: true,
        hint: "Create an Incoming Webhook in your Slack App settings and paste the URL here.",
      },
    ],
  },
  {
    id: "slack_legacy",
    name: "Slack webhook (legacy)",
    category: "chat",
    description: "Send alerts to a Slack channel using a legacy incoming webhook URL.",
    fields: [
      {
        key: "webhook_url",
        label: "Legacy Webhook URL",
        placeholder: "https://hooks.slack.com/services/...",
        type: "url",
        required: true,
      },
    ],
  },
  {
    id: "telegram",
    name: "Telegram",
    category: "chat",
    description: "Receive instant downtime and recovery messages in Telegram chats or groups.",
    fields: [
      {
        key: "bot_token",
        label: "Telegram Bot Token",
        placeholder: "123456789:ABCdefGHIjklMNOpqrsTUVwxyz",
        type: "password",
        required: true,
        hint: "Create a bot via @BotFather in Telegram to obtain your bot token.",
      },
      {
        key: "chat_id",
        label: "Chat or Group ID",
        placeholder: "-1001234567890 or 987654321",
        type: "text",
        required: true,
        hint: "Use @userinfobot or add the bot to your group to grab the numeric chat ID.",
      },
    ],
  },
  {
    id: "discord",
    name: "Discord",
    category: "chat",
    description: "Get rich color-coded monitor incident embeds in your Discord channel.",
    fields: [
      {
        key: "webhook_url",
        label: "Discord Webhook URL",
        placeholder: "https://discord.com/api/webhooks/...",
        type: "url",
        required: true,
        hint: "Channel Settings -> Integrations -> Webhooks -> Copy Webhook URL.",
      },
    ],
  },
  {
    id: "mattermost",
    name: "Mattermost",
    category: "chat",
    description: "Get real-time incident status updates right in your Mattermost channels.",
    fields: [
      {
        key: "webhook_url",
        label: "Mattermost Webhook URL",
        placeholder: "https://mattermost.company.com/hooks/...",
        type: "url",
        required: true,
      },
    ],
  },
  {
    id: "ms_teams",
    name: "MS Teams",
    category: "chat",
    description: "Send actionable incident notifications inside your Microsoft Teams channel.",
    fields: [
      {
        key: "webhook_url",
        label: "MS Teams Webhook / Workflow URL",
        placeholder: "https://outlook.office.com/webhook/...",
        type: "url",
        required: true,
      },
    ],
  },
  {
    id: "google_chat",
    name: "Google Chat",
    category: "chat",
    description: "Deliver incident alerts into Google Chat by pasting your Space incoming webhook URL.",
    fields: [
      {
        key: "webhook_url",
        label: "Google Chat Space Webhook URL",
        placeholder: "https://chat.googleapis.com/v1/spaces/.../messages?key=...",
        type: "url",
        required: true,
      },
    ],
  },
  {
    id: "webhook",
    name: "Webhook",
    category: "webhooks",
    description: "Push signed JSON payloads to your own API, serverless function, or automation endpoint.",
    fields: [
      {
        key: "webhook_url",
        label: "Destination URL",
        placeholder: "https://api.yourdomain.com/hooks/uptime",
        type: "url",
        required: true,
      },
      {
        key: "secret",
        label: "Signing Secret (optional)",
        placeholder: "Optional HMAC-SHA256 secret for X-Deployra-Signature",
        type: "password",
      },
    ],
  },
  {
    id: "zapier",
    name: "Zapier",
    category: "connectors",
    description: "Trigger Zapier workflows automatically whenever a monitor goes down or recovers.",
    fields: [
      {
        key: "webhook_url",
        label: "Zapier Catch Hook URL",
        placeholder: "https://hooks.zapier.com/hooks/catch/...",
        type: "url",
        required: true,
      },
    ],
  },
  {
    id: "pagerduty",
    name: "PagerDuty",
    category: "connectors",
    description: "Trigger on-call PagerDuty incidents on downtime and auto-resolve when monitors recover.",
    fields: [
      {
        key: "routing_key",
        label: "PagerDuty Routing / Integration Key (Events API v2)",
        placeholder: "32-character routing key",
        type: "password",
        required: true,
      },
    ],
  },
  {
    id: "splunk",
    name: "Splunk",
    category: "connectors",
    description: "Forward monitor incident events to Splunk HTTP Event Collector or Splunk On-Call.",
    fields: [
      {
        key: "webhook_url",
        label: "Splunk Webhook / HEC Endpoint URL",
        placeholder: "https://http-inputs-xxx.splunkcloud.com/services/collector/event",
        type: "url",
        required: true,
      },
      {
        key: "auth_token",
        label: "Splunk HEC Token (optional)",
        placeholder: "Optional Splunk Authorization token",
        type: "password",
      },
    ],
  },
  {
    id: "pushover",
    name: "Pushover",
    category: "push",
    description: "High-priority mobile and desktop push notifications on Android, iOS, and macOS.",
    fields: [
      {
        key: "api_token",
        label: "Application API Token",
        placeholder: "a...",
        type: "password",
        required: true,
      },
      {
        key: "user_key",
        label: "Pushover User Key",
        placeholder: "u...",
        type: "text",
        required: true,
      },
    ],
  },
  {
    id: "pushbullet",
    name: "Pushbullet",
    category: "push",
    description: "Get instant push notifications across Android phones, browsers, and desktops.",
    fields: [
      {
        key: "api_token",
        label: "Pushbullet Access Token",
        placeholder: "o.xxxxxxxxxxxxxxxx",
        type: "password",
        required: true,
      },
    ],
  },
  {
    id: "ntfy",
    name: "ntfy (Android & iOS Push)",
    category: "push",
    description: "Push downtime notifications directly to Android and iOS devices via an ntfy topic.",
    fields: [
      {
        key: "server_url",
        label: "Server URL",
        placeholder: "https://ntfy.sh",
        type: "url",
        defaultValue: "https://ntfy.sh",
      },
      {
        key: "topic",
        label: "Topic Name",
        placeholder: "deployra-prod-alerts-9f2a",
        type: "text",
        required: true,
        hint: "Subscribe to this secret topic inside the ntfy iOS/Android app.",
      },
    ],
  },
];

const CATEGORIES: Array<{ id: CategoryId; label: string }> = [
  { id: "all", label: "All integrations" },
  { id: "chat", label: "Chat platforms" },
  { id: "webhooks", label: "Webhooks" },
  { id: "connectors", label: "Connectors & Incident manag." },
  { id: "push", label: "Push notifications" },
  { id: "api", label: "API" },
];

const CATEGORY_TITLES: Record<Exclude<CategoryId, "all" | "api">, string> = {
  chat: "Chat platforms",
  webhooks: "Webhooks",
  connectors: "Connectors & Incident management",
  push: "Push notifications",
};

const API = `${process.env.NEXT_PUBLIC_API_URL || ""}/api/uptime-cron`;

function IntegrationsPageInner() {
  const searchParams = useSearchParams();
  const workspaceId = searchParams?.get("workspace") || null;

  const [category, setCategory] = useState<CategoryId>("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshTick, setRefreshTick] = useState(0);

  const [workspaceRole, setWorkspaceRole] = useState<string>("owner");
  const [workspaceTeamName, setWorkspaceTeamName] = useState<string | null>(null);
  const [integrations, setIntegrations] = useState<IntegrationItem[]>([]);
  const [apiKeys, setApiKeys] = useState<ApiKeyItem[]>([]);
  const [monitors, setMonitors] = useState<MonitorRef[]>([]);

  const canAdmin = hasWorkspacePermission(workspaceRole, "admin");

  // Modal state for adding/editing integration
  const [modalProvider, setModalProvider] = useState<ProviderDef | null>(null);
  const [editingIntegration, setEditingIntegration] = useState<IntegrationItem | null>(null);
  const [formName, setFormName] = useState("");
  const [formConfig, setFormConfig] = useState<Record<string, string>>({});
  const [notifyUpDown, setNotifyUpDown] = useState(true);
  const [notifySsl, setNotifySsl] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<
    | { type: "integration"; item: IntegrationItem }
    | { type: "api_key"; id: string; name: string }
    | null
  >(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  // API key creation state
  const [keyModalType, setKeyModalType] = useState<"main" | "readonly" | "monitor" | null>(null);
  const [keyName, setKeyName] = useState("");
  const [selectedMonitorId, setSelectedMonitorId] = useState("");
  const [creatingKey, setCreatingKey] = useState(false);
  const [createdPlaintextKey, setCreatedPlaintextKey] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);
  const [copiedMcp, setCopiedMcp] = useState(false);
  const [showMcpModal, setShowMcpModal] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch(appendWorkspaceQuery(`${API}/integrations`, workspaceId), {
        credentials: "include",
      }).then(async (r) => {
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.error || "Failed to load integrations");
        return d;
      }),
      fetch(appendWorkspaceQuery(`${API}/monitors`, workspaceId), {
        credentials: "include",
      })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
    ])
      .then(([intData, monData]) => {
        if (!active) return;
        setIntegrations(intData.integrations || []);
        setApiKeys(intData.api_keys || []);
        if (intData.workspace_role) setWorkspaceRole(intData.workspace_role);
        setWorkspaceTeamName(intData.workspace_team_name || null);
        if (monData?.monitors) {
          setMonitors(monData.monitors);
          if (monData.monitors.length > 0) {
            setSelectedMonitorId((prev) => prev || monData.monitors[0].id);
          }
        }
      })
      .catch((err) => {
        if (!active) return;
        toast.error(err instanceof Error ? err.message : "Failed to load integrations");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [workspaceId, refreshTick]);

  const reload = useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  const openAddModal = (provider: ProviderDef) => {
    const defaults: Record<string, string> = {};
    provider.fields.forEach((f) => {
      defaults[f.key] = f.defaultValue || "";
    });
    setEditingIntegration(null);
    setModalProvider(provider);
    setFormName(`${provider.name} Alerts`);
    setFormConfig(defaults);
    setNotifyUpDown(true);
    setNotifySsl(true);
    setModalError(null);
  };

  const openEditModal = (item: IntegrationItem) => {
    const def = PROVIDERS.find((p) => p.id === item.provider);
    if (!def) return;
    const blanks: Record<string, string> = {};
    def.fields.forEach((f) => {
      blanks[f.key] = "";
    });
    setEditingIntegration(item);
    setModalProvider(def);
    setFormName(item.name);
    setFormConfig(blanks);
    setNotifyUpDown(item.notify_up_down);
    setNotifySsl(item.notify_ssl);
    setModalError(null);
  };

  const handleSaveIntegration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalProvider) return;
    setModalError(null);
    setSubmitting(true);

    try {
      const hasAnyConfigInput = Object.values(formConfig).some((v) => v.trim() !== "");
      if (editingIntegration) {
        const res = await fetch(
          appendWorkspaceQuery(`${API}/integrations/${editingIntegration.id}`, workspaceId),
          {
            method: "PATCH",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              name: formName.trim(),
              notify_up_down: notifyUpDown,
              notify_ssl: notifySsl,
              ...(hasAnyConfigInput ? { config: formConfig } : {}),
            }),
          }
        );
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "Failed to update integration");
        toast.success(`Updated "${formName.trim()}"`);
      } else {
        const res = await fetch(appendWorkspaceQuery(`${API}/integrations`, workspaceId), {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            provider: modalProvider.id,
            name: formName.trim(),
            config: formConfig,
            notify_up_down: notifyUpDown,
            notify_ssl: notifySsl,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "Failed to add integration");
        toast.success(`Connected ${modalProvider.name}! Attach it to monitors in "Who will notify you?".`);
      }

      setModalProvider(null);
      setEditingIntegration(null);
      reload();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : "Could not save integration.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleEnabled = async (item: IntegrationItem) => {
    if (!canAdmin) return;
    setBusyId(item.id);
    try {
      const res = await fetch(
        appendWorkspaceQuery(`${API}/integrations/${item.id}`, workspaceId),
        {
          method: "PATCH",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ enabled: !item.enabled }),
        }
      );
      if (!res.ok) throw new Error("Failed to toggle integration");
      setIntegrations((prev) =>
        prev.map((i) => (i.id === item.id ? { ...i, enabled: !item.enabled } : i))
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Action failed");
    } finally {
      setBusyId(null);
    }
  };

  const handleTestIntegration = async (item: IntegrationItem) => {
    setBusyId(item.id);
    try {
      const res = await fetch(
        appendWorkspaceQuery(`${API}/integrations/${item.id}/test`, workspaceId),
        { method: "POST", credentials: "include" }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Test delivery failed");
      toast.success(`Test alert sent to ${item.name} (HTTP ${data.status_code})`);
      reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Test delivery failed");
      reload();
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteIntegration = (item: IntegrationItem) => {
    if (!canAdmin) return;
    setConfirmAction({ type: "integration", item });
  };

  const executeConfirmAction = async () => {
    if (!confirmAction || !canAdmin) return;
    setConfirmLoading(true);
    try {
      if (confirmAction.type === "integration") {
        const item = confirmAction.item;
        const res = await fetch(
          appendWorkspaceQuery(`${API}/integrations/${item.id}`, workspaceId),
          { method: "DELETE", credentials: "include" }
        );
        if (!res.ok) throw new Error("Failed to delete integration");
        setIntegrations((prev) => prev.filter((i) => i.id !== item.id));
        toast.success(`Removed "${item.name}"`);
      } else {
        const { id } = confirmAction;
        const res = await fetch(appendWorkspaceQuery(`${API}/api-keys/${id}`, workspaceId), {
          method: "DELETE",
          credentials: "include",
        });
        if (!res.ok) throw new Error("Failed to revoke API key");
        setApiKeys((prev) => prev.filter((k) => k.id !== id));
        toast.success("API key revoked");
      }
      setConfirmAction(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setConfirmLoading(false);
    }
  };

  const handleCreateApiKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!keyModalType) return;
    setCreatingKey(true);
    try {
      const res = await fetch(appendWorkspaceQuery(`${API}/api-keys`, workspaceId), {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: keyName.trim(),
          key_type: keyModalType,
          monitor_id: keyModalType === "monitor" ? selectedMonitorId : null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to create API key");
      setCreatedPlaintextKey(data.plaintext_key);
      setKeyModalType(null);
      setKeyName("");
      reload();
      toast.success("API key created! Copy it now — it will not be shown again.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not create API key");
    } finally {
      setCreatingKey(false);
    }
  };

  const handleDeleteApiKey = (keyId: string) => {
    if (!canAdmin) return;
    const found = apiKeys.find((k) => k.id === keyId);
    setConfirmAction({ type: "api_key", id: keyId, name: found?.name || "this API key" });
  };

  const providerMap = useMemo(() => new Map(PROVIDERS.map((p) => [p.id, p])), []);

  const filteredProviders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return PROVIDERS.filter((p) => {
      if (category !== "all" && category !== "api" && p.category !== category) return false;
      if (category === "api") return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [category, search]);

  const groupedProviders = useMemo(() => {
    const groups: Array<{
      id: Exclude<CategoryId, "all" | "api">;
      title: string;
      items: ProviderDef[];
    }> = [];
    const order: Array<Exclude<CategoryId, "all" | "api">> = [
      "chat",
      "webhooks",
      "connectors",
      "push",
    ];
    for (const catKey of order) {
      const items = filteredProviders.filter((p) => p.category === catKey);
      if (items.length > 0) {
        groups.push({ id: catKey, title: CATEGORY_TITLES[catKey], items });
      }
    }
    return groups;
  }, [filteredProviders]);

  const filteredConnected = useMemo(() => {
    const q = search.trim().toLowerCase();
    return integrations.filter((item) => {
      const def = providerMap.get(item.provider);
      if (category !== "all" && category !== "api" && def?.category !== category) return false;
      if (category === "api") return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.provider.toLowerCase().includes(q) ||
        (def?.name.toLowerCase().includes(q) ?? false)
      );
    });
  }, [integrations, category, search, providerMap]);

  const showApiSection =
    category === "api" ||
    (category === "all" &&
      (!search.trim() ||
        "api key mcp external rest".includes(search.trim().toLowerCase())));

  const mainKeys = apiKeys.filter((k) => k.key_type === "main" || k.key_type === "readonly");
  const monitorKeys = apiKeys.filter((k) => k.key_type === "monitor");

  const externalApiBase = `${
    process.env.NEXT_PUBLIC_API_URL ||
    (typeof window !== "undefined" ? window.location.origin : "http://localhost:5000")
  }/api/uptime-cron/external`;

  const mcpConfigJson = JSON.stringify(
    {
      mcpServers: {
        "deployra-uptime": {
          url: `${externalApiBase}/mcp`,
          headers: {
            "X-API-Key": createdPlaintextKey || "dpr_up_YOUR_API_KEY",
          },
        },
      },
    },
    null,
    2
  );

  return (
    <main className="w-full min-w-0 flex-auto shrink-0 bg-black px-6 py-7 pb-16 text-zinc-100 lg:px-10">
      <div className="mx-auto w-full max-w-7xl space-y-6">
        {/* Header */}
        <header className="flex flex-col justify-between gap-4 border-b border-zinc-800 pb-6 md:flex-row md:items-end">
          <div>
            <p className="mb-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-zinc-400">
              {workspaceTeamName
                ? `Uptime Cron Job (${workspaceTeamName}) · ${workspaceRole}`
                : "Uptime Monitoring"}
            </p>
            <h1 className="flex items-center gap-3 text-[28px] font-bold tracking-tight text-white sm:text-3xl">
              <span className="grid h-10 w-10 place-items-center rounded-xl border border-zinc-700/80 bg-[#18181b] text-zinc-100 shadow-sm">
                <Radio className="h-5 w-5" />
              </span>
              <span>Integrations &amp; API</span>
              {loading && <Loader2 className="h-5 w-5 animate-spin text-zinc-400" />}
            </h1>
            <p className="mt-2.5 text-[15px] leading-relaxed text-zinc-400">
              Connect real-time chat channels, signed webhooks, incident tools, and API keys to route monitor alerts automatically.
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-10 items-center gap-2 rounded-lg border border-zinc-700/80 bg-[#18181b] px-4 text-sm text-zinc-200">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              <strong className="font-semibold text-white">
                {integrations.filter((i) => i.enabled).length}
              </strong>{" "}
              active channels
            </span>
            <button
              type="button"
              onClick={reload}
              title="Refresh"
              className="grid h-10 w-10 place-items-center rounded-lg border border-zinc-600/80 bg-[#23232a] text-zinc-200 transition-colors hover:border-zinc-500 hover:bg-[#2c2c35] hover:text-white"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Permission Info Banner for Viewer / Editor */}
        {!loading && !canAdmin && (
          <div className="flex items-center gap-3 rounded-xl border border-zinc-700/80 bg-[#18181b] px-4 py-3.5 text-sm text-zinc-200">
            <Shield className="h-4 w-4 shrink-0 text-zinc-400" />
            <span>
              Viewing shared workspace as <strong className="capitalize text-white">{workspaceRole}</strong>. Only Admins or Owners can add, test, edit, or revoke integrations and API keys.
            </span>
          </div>
        )}

        {/* One-time created API key banner */}
        {createdPlaintextKey && (
          <div className="flex flex-col justify-between gap-3 rounded-xl border border-[#24593c] border-l-2 border-l-emerald-500 bg-[#101c16] p-4 sm:flex-row sm:items-center">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-emerald-300">
                API Key Generated — Copy it now (it won&apos;t be revealed again)
              </p>
              <p className="mt-1 break-all font-mono text-[13.5px] text-white">
                {createdPlaintextKey}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(createdPlaintextKey);
                  setCopiedKey(true);
                  setTimeout(() => setCopiedKey(false), 1800);
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-600 bg-[#272730] px-3.5 text-[13px] font-semibold text-white hover:bg-[#32323d]"
              >
                {copiedKey ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
                {copiedKey ? "Copied" : "Copy key"}
              </button>
              <button
                type="button"
                onClick={() => setCreatedPlaintextKey(null)}
                className="grid h-9 w-9 place-items-center rounded-lg text-zinc-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* Main 2-column layout */}
        <div className="grid grid-cols-1 gap-7 lg:grid-cols-[260px_minmax(0,1fr)]">
          {/* Left Category Sidebar */}
          <aside className="space-y-4 lg:sticky lg:top-16 lg:self-start">
            <nav className="space-y-1.5">
              {CATEGORIES.map((cat) => {
                const isActive = category === cat.id;
                const count =
                  cat.id === "all"
                    ? integrations.length
                    : cat.id === "api"
                      ? apiKeys.length
                      : integrations.filter((i) => providerMap.get(i.provider)?.category === cat.id).length;

                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategory(cat.id)}
                    className={`group flex w-full items-center justify-between rounded-lg px-3.5 py-2.5 text-left text-sm transition-colors ${
                      isActive
                        ? "bg-[#222229] font-semibold text-white border border-zinc-700/80"
                        : "text-zinc-400 hover:bg-[#18181b] hover:text-zinc-200 border border-transparent"
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={`h-2 w-2 shrink-0 rounded-full transition-colors ${
                          isActive ? "bg-emerald-400" : "bg-transparent group-hover:bg-zinc-600"
                        }`}
                      />
                      <span className="truncate">{cat.label}</span>
                    </span>
                    {count > 0 && (
                      <span className="rounded-md border border-zinc-600/80 bg-[#2a2a32] px-2 py-0.5 text-xs font-semibold text-zinc-100">
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            <div className="rounded-xl border border-zinc-700/75 bg-[#18181b] p-4 text-[13.5px] text-zinc-300 shadow-sm">
              <p className="text-sm font-semibold text-white">How alert routing works</p>
              <ol className="mt-2.5 space-y-2 leading-relaxed text-zinc-400">
                <li>1. Connect channels here.</li>
                <li>
                  2. Open any monitor&apos;s{" "}
                  <span className="font-medium text-zinc-200">Who will notify you?</span> section and tick the channels to notify on downtime &amp; recovery.
                </li>
              </ol>
            </div>
          </aside>

          {/* Right Integrations & API Content */}
          <div className="min-w-0 space-y-6">
            {/* Search bar */}
            <label className="flex h-11 w-full items-center gap-2.5 rounded-lg border border-zinc-700/80 bg-[#18181b] px-4 transition-colors focus-within:border-zinc-500">
              <Search className="h-4 w-4 shrink-0 text-zinc-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by integration type (e.g. Slack, Discord, Webhook, PagerDuty)..."
                className="w-full bg-transparent text-[14.5px] text-white outline-none placeholder:text-zinc-500"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  className="text-zinc-400 hover:text-zinc-200"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </label>

            {/* Connected Channels List */}
            {filteredConnected.length > 0 && (
              <section className="overflow-hidden rounded-xl border border-zinc-700/75 bg-[#161619] shadow-sm">
                <div className="flex items-center justify-between border-b border-zinc-700/75 bg-[#202025] px-6 py-4">
                  <h2 className="text-base font-semibold text-white">
                    Connected channels
                  </h2>
                  <span className="rounded-lg border border-zinc-600/80 bg-[#2a2a32] px-3 py-1 text-xs font-semibold text-zinc-100">
                    {filteredConnected.length} configured
                  </span>
                </div>

                <div className="divide-y divide-zinc-800/90">
                  {filteredConnected.map((item) => {
                    const def = providerMap.get(item.provider);
                    const isBusy = busyId === item.id;
                    return (
                      <div
                        key={item.id}
                        className="flex flex-col justify-between gap-3 px-6 py-4 transition-colors hover:bg-[#1f1f24] sm:flex-row sm:items-center"
                      >
                        <div className="flex min-w-0 items-center gap-4">
                          <IntegrationBrandIcon provider={item.provider} size="md" />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="truncate text-[15px] font-semibold text-white">
                                {item.name}
                              </span>
                              <span className="rounded-md border border-zinc-600/80 bg-[#272730] px-2 py-0.5 text-xs font-medium text-zinc-200">
                                {def?.name || item.provider}
                              </span>
                              {item.last_status === "ok" && (
                                <span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-emerald-400">
                                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                                  Verified
                                </span>
                              )}
                              {item.last_status === "error" && (
                                <span
                                  title={item.last_error || "Last delivery failed"}
                                  className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-red-400"
                                >
                                  <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
                                  Delivery error
                                </span>
                              )}
                            </div>
                            <p className="mt-1 truncate text-[13px] text-zinc-400">
                              {item.endpoint_preview || "Configured"}
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={!canAdmin || isBusy}
                            onClick={() => handleToggleEnabled(item)}
                            className={`inline-flex h-8.5 items-center gap-1.5 rounded-lg border px-3 text-[13px] font-semibold transition-colors disabled:opacity-60 ${
                              item.enabled
                                ? "border-[#24593c] bg-[#153624] text-emerald-300"
                                : "border-zinc-600/80 bg-[#272730] text-zinc-300"
                            }`}
                          >
                            <span
                              className={`h-2 w-2 rounded-full ${
                                item.enabled ? "bg-emerald-400" : "bg-zinc-500"
                              }`}
                            />
                            {item.enabled ? "Active" : "Paused"}
                          </button>

                          {canAdmin && (
                            <>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleTestIntegration(item)}
                                className="inline-flex h-8.5 items-center gap-1.5 rounded-lg border border-zinc-600/80 bg-[#272730] px-3 text-[13px] font-medium text-white transition-colors hover:bg-[#32323d] disabled:opacity-50"
                              >
                                {isBusy ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Send className="h-3.5 w-3.5" />
                                )}
                                Test
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => openEditModal(item)}
                                className="inline-flex h-8.5 items-center rounded-lg border border-zinc-600/80 bg-[#272730] px-3 text-[13px] font-medium text-white transition-colors hover:bg-[#32323d]"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleDeleteIntegration(item)}
                                title="Delete integration"
                                className="grid h-8.5 w-8.5 place-items-center rounded-lg border border-red-500 bg-red-600 text-white transition-colors hover:bg-red-500 disabled:opacity-50"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Catalog Sections */}
            {groupedProviders.map((group) => (
              <section key={group.id} className="space-y-3">
                {category === "all" && (
                  <div className="flex items-center justify-between px-0.5 pt-1">
                    <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-zinc-400">
                      {group.title}
                    </h2>
                    <span className="text-xs text-zinc-500">
                      {group.items.length} available
                    </span>
                  </div>
                )}

                <div className="space-y-3">
                  {group.items.map((provider) => {
                    const connectedCount = integrations.filter(
                      (i) => i.provider === provider.id
                    ).length;

                    return (
                      <div
                        key={provider.id}
                        className="group flex flex-col justify-between gap-4 rounded-xl border border-zinc-700/75 bg-[#18181b] px-6 py-4.5 shadow-sm transition-colors hover:border-zinc-600 hover:bg-[#1f1f24] sm:flex-row sm:items-center"
                      >
                        <div className="flex min-w-0 items-start gap-4 sm:items-center">
                          <IntegrationBrandIcon provider={provider.id} size="lg" />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2.5">
                              <h3 className="text-base font-semibold tracking-tight text-white">
                                {provider.name}
                              </h3>
                              {connectedCount > 0 && (
                                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#24593c] bg-[#153624] px-2.5 py-0.5 text-xs font-semibold text-emerald-300">
                                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                                  {connectedCount} active
                                </span>
                              )}
                            </div>
                            <p className="mt-1 text-sm leading-relaxed text-zinc-400">
                              {provider.description}
                            </p>
                          </div>
                        </div>

                        {canAdmin && (
                          <div className="flex shrink-0 items-center">
                            <button
                              type="button"
                              onClick={() => openAddModal(provider)}
                              className="inline-flex h-9.5 items-center gap-1.5 rounded-lg bg-white px-4 text-sm font-semibold text-black transition-colors hover:bg-zinc-200"
                            >
                              <Plus className="h-4 w-4" />
                              <span>Add</span>
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}

            {/* API Keys & MCP Section */}
            {showApiSection && (
              <section className="space-y-3.5">
                {category === "all" && (
                  <div className="px-0.5 pt-2">
                    <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-zinc-400">
                      Developer API &amp; MCP
                    </h2>
                  </div>
                )}

                <div className="space-y-3.5">
                  {/* Main API Keys */}
                  <div className="overflow-hidden rounded-xl border border-zinc-700/75 bg-[#161619] shadow-sm">
                    <div className="flex flex-col justify-between gap-3 border-b border-zinc-700/75 bg-[#202025] px-6 py-4 sm:flex-row sm:items-center">
                      <div className="flex items-center gap-3.5">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-zinc-600/80 bg-[#272730] text-zinc-100">
                          <Key className="h-4 w-4" />
                        </span>
                        <div>
                          <h3 className="text-base font-semibold text-white">Main API keys</h3>
                          <p className="mt-0.5 text-[13.5px] text-zinc-400">
                            Authenticate scripts via{" "}
                            <code className="font-mono text-zinc-200">X-API-Key</code> or{" "}
                            <code className="font-mono text-zinc-200">Authorization: Bearer</code>.
                          </p>
                        </div>
                      </div>
                      <Link
                        href="/docs/uptime-api"
                        className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-zinc-600/80 bg-[#272730] px-4 text-[13.5px] font-medium text-white transition-colors hover:bg-[#32323d]"
                      >
                        <ExternalLink className="h-4 w-4" />
                        API documentation
                      </Link>
                    </div>

                    <div className="divide-y divide-zinc-800/90">
                      <div className="flex items-center justify-between gap-4 px-6 py-4">
                        <div>
                          <p className="text-[15px] font-semibold text-white">Main API key</p>
                          <p className="mt-0.5 text-[13.5px] text-zinc-400">
                            Full programmatic access across this Uptime Cron Job workspace.
                          </p>
                        </div>
                        {canAdmin && (
                          <button
                            type="button"
                            onClick={() => {
                              setKeyModalType("main");
                              setKeyName("Main Automation Key");
                            }}
                            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-zinc-600/80 bg-[#272730] px-3.5 text-[13px] font-semibold text-white transition-colors hover:bg-[#32323d]"
                          >
                            <Plus className="h-4 w-4" /> Create
                          </button>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-4 px-6 py-4">
                        <div>
                          <p className="text-[15px] font-semibold text-white">Read-only API key</p>
                          <p className="mt-0.5 text-[13.5px] text-zinc-400">
                            Safe read-only token for dashboards, metrics exporters, and CI checks.
                          </p>
                        </div>
                        {canAdmin && (
                          <button
                            type="button"
                            onClick={() => {
                              setKeyModalType("readonly");
                              setKeyName("Read-only Telemetry Key");
                            }}
                            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-zinc-600/80 bg-[#272730] px-3.5 text-[13px] font-semibold text-white transition-colors hover:bg-[#32323d]"
                          >
                            <Plus className="h-4 w-4" /> Create
                          </button>
                        )}
                      </div>

                      {mainKeys.map((k) => (
                        <div
                          key={k.id}
                          className="flex flex-wrap items-center justify-between gap-3 bg-[#141417] px-6 py-3 text-sm"
                        >
                          <div className="flex items-center gap-2.5">
                            <span className="rounded-md border border-zinc-600/80 bg-[#272730] px-2 py-0.5 text-xs font-semibold uppercase text-zinc-100">
                              {k.key_type}
                            </span>
                            <span className="font-semibold text-white">{k.name}</span>
                            <span className="text-[13px] text-zinc-400">{k.key_prefix}</span>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="text-[13px] text-zinc-400">
                              {k.last_used_at
                                ? `Last used ${new Date(k.last_used_at).toLocaleDateString()}`
                                : "Never used"}
                            </span>
                            {canAdmin && (
                              <button
                                type="button"
                                disabled={busyId === k.id}
                                onClick={() => handleDeleteApiKey(k.id)}
                                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-red-600 px-3 text-xs font-semibold text-white hover:bg-red-500"
                              >
                                <Trash2 className="h-3.5 w-3.5" /> Revoke
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Monitor-specific API keys */}
                  <div className="overflow-hidden rounded-xl border border-zinc-700/75 bg-[#161619] shadow-sm">
                    <div className="flex flex-col justify-between gap-3 border-b border-zinc-700/75 bg-[#202025] px-6 py-4 sm:flex-row sm:items-center">
                      <div className="flex items-center gap-3.5">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-zinc-600/80 bg-[#272730] text-zinc-100">
                          <Activity className="h-4 w-4" />
                        </span>
                        <div>
                          <h3 className="text-base font-semibold text-white">
                            Monitor-specific API keys
                          </h3>
                          <p className="mt-0.5 text-[13.5px] text-zinc-400">
                            Read-only API token restricted to a single monitor ID.
                          </p>
                        </div>
                      </div>
                      {canAdmin && (
                        <button
                          type="button"
                          disabled={monitors.length === 0}
                          onClick={() => {
                            setKeyModalType("monitor");
                            setKeyName("Single-Monitor Key");
                          }}
                          className="inline-flex h-9.5 shrink-0 items-center gap-1.5 rounded-lg bg-white px-4 text-sm font-semibold text-black hover:bg-zinc-200 disabled:opacity-40"
                        >
                          <Plus className="h-4 w-4" /> Create monitor API key
                        </button>
                      )}
                    </div>

                    {monitorKeys.length === 0 ? (
                      <div className="px-6 py-5 text-sm text-zinc-400">
                        No monitor-specific API keys created yet.
                      </div>
                    ) : (
                      <div className="divide-y divide-zinc-800/90">
                        {monitorKeys.map((k) => (
                          <div
                            key={k.id}
                            className="flex flex-wrap items-center justify-between gap-3 px-6 py-3.5 text-sm"
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <Hash className="h-4 w-4 shrink-0 text-zinc-500" />
                              <span className="font-semibold text-white">{k.name}</span>
                              {k.monitor_target && (
                                <span className="truncate text-[13px] text-zinc-400">
                                  ({k.monitor_target})
                                </span>
                              )}
                              <span className="text-[13px] text-zinc-400">{k.key_prefix}</span>
                            </div>
                            {canAdmin && (
                              <button
                                type="button"
                                onClick={() => handleDeleteApiKey(k.id)}
                                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-red-600 px-3 text-xs font-semibold text-white hover:bg-red-500"
                              >
                                <Trash2 className="h-3.5 w-3.5" /> Revoke
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* MCP Card */}
                  <div className="flex flex-col justify-between gap-4 rounded-xl border border-zinc-700/75 bg-[#18181b] px-6 py-4.5 shadow-sm sm:flex-row sm:items-center">
                    <div className="flex items-center gap-3.5">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-zinc-600/80 bg-[#272730] text-zinc-100">
                        <Bot className="h-4 w-4" />
                      </span>
                      <div>
                        <h3 className="text-base font-semibold text-white">
                          MCP &amp; REST Endpoint
                        </h3>
                        <p className="mt-0.5 text-[13.5px] text-zinc-400">
                          Connect AI assistants or curl{" "}
                          <code className="font-mono text-zinc-200">/api/uptime-cron/external/monitors</code>{" "}
                          using your generated key.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowMcpModal(true)}
                      className="inline-flex h-9.5 shrink-0 items-center gap-1.5 rounded-lg bg-white px-4 text-sm font-semibold text-black hover:bg-zinc-200"
                    >
                      <Terminal className="h-4 w-4" /> Get Started
                    </button>
                  </div>
                </div>
              </section>
            )}

            {filteredProviders.length === 0 && !showApiSection && (
              <div className="rounded-xl border border-zinc-700/75 bg-[#18181b] px-6 py-12 text-center text-sm text-zinc-400">
                No integrations match &quot;{search}&quot;.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Connect / Edit Integration Modal */}
      {modalProvider && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-lg overflow-hidden rounded-xl border border-zinc-700/80 bg-[#18181b] shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-700/80 bg-[#202025] px-6 py-4">
              <div className="flex items-center gap-3">
                <IntegrationBrandIcon provider={modalProvider.id} size="md" />
                <div>
                  <h2 className="text-base font-semibold text-white">
                    {editingIntegration ? `Edit ${modalProvider.name}` : `Connect ${modalProvider.name}`}
                  </h2>
                  <p className="text-[13px] text-zinc-400">{modalProvider.description}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalProvider(null)}
                className="grid h-9 w-9 place-items-center rounded-lg bg-[#2a2a32] text-zinc-300 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveIntegration} className="space-y-4 p-6">
              {modalError && (
                <div className="rounded-lg border border-[#361b1e] bg-[#180e10] px-4 py-3 text-[13.5px] text-red-300">
                  {modalError}
                </div>
              )}

              <label className="block">
                <span className="mb-1.5 block text-[13.5px] font-medium text-zinc-300">
                  Friendly Name <span className="text-red-400">*</span>
                </span>
                <input
                  required
                  type="text"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder={`e.g. #prod-${modalProvider.id}-alerts`}
                  className="h-10 w-full rounded-lg border border-zinc-700 bg-[#111114] px-3.5 text-sm text-white placeholder-zinc-500 outline-none focus:border-zinc-500"
                />
              </label>

              {modalProvider.fields.map((field) => (
                <label key={field.key} className="block">
                  <span className="mb-1.5 block text-[13.5px] font-medium text-zinc-300">
                    {field.label}{" "}
                    {field.required && !editingIntegration && (
                      <span className="text-red-400">*</span>
                    )}
                  </span>
                  <input
                    required={Boolean(field.required && !editingIntegration)}
                    type={field.type || "text"}
                    value={formConfig[field.key] ?? ""}
                    onChange={(e) =>
                      setFormConfig((prev) => ({ ...prev, [field.key]: e.target.value }))
                    }
                    placeholder={
                      editingIntegration
                        ? `Leave blank to keep existing (${editingIntegration.endpoint_preview || "saved"})`
                        : field.placeholder
                    }
                    className="h-10 w-full rounded-lg border border-zinc-700 bg-[#111114] px-3.5 text-sm text-white placeholder-zinc-500 outline-none focus:border-zinc-500"
                  />
                  {field.hint && (
                    <span className="mt-1.5 block text-xs text-zinc-400">{field.hint}</span>
                  )}
                </label>
              ))}

              <div className="space-y-2.5 rounded-lg border border-zinc-700/80 bg-[#202025] p-4 text-[13.5px]">
                <p className="flex items-center gap-2 font-semibold text-zinc-100">
                  <Bell className="h-4 w-4 text-zinc-400" />
                  Events to deliver
                </p>
                <label className="flex cursor-pointer items-center gap-2.5 text-zinc-300">
                  <input
                    type="checkbox"
                    checked={notifyUpDown}
                    onChange={(e) => setNotifyUpDown(e.target.checked)}
                    className="h-4 w-4 accent-white"
                  />
                  <span>Monitor Down &amp; Recovered (UP) events</span>
                </label>
                <label className="flex cursor-pointer items-center gap-2.5 text-zinc-300">
                  <input
                    type="checkbox"
                    checked={notifySsl}
                    onChange={(e) => setNotifySsl(e.target.checked)}
                    className="h-4 w-4 accent-white"
                  />
                  <span>SSL &amp; Domain alert events</span>
                </label>
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-zinc-700/80 pt-4">
                <button
                  type="button"
                  onClick={() => setModalProvider(null)}
                  className="inline-flex h-10 items-center rounded-lg border border-zinc-600/80 bg-[#272730] px-4 text-sm font-semibold text-white hover:bg-[#32323d]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || !formName.trim()}
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-white px-4 text-sm font-semibold text-black hover:bg-zinc-200 disabled:opacity-50"
                >
                  {submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Check className="h-4 w-4" />
                  )}
                  {editingIntegration ? "Save changes" : `Connect ${modalProvider.name}`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create API Key Modal */}
      {keyModalType && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-md overflow-hidden rounded-xl border border-zinc-700/80 bg-[#18181b] shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-700/80 bg-[#202025] px-5 py-4">
              <h2 className="text-base font-semibold text-white">
                Create {keyModalType === "monitor" ? "Monitor-specific" : keyModalType === "main" ? "Main" : "Read-only"} API key
              </h2>
              <button
                type="button"
                onClick={() => setKeyModalType(null)}
                className="text-zinc-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateApiKey} className="space-y-4 p-5">
              <label className="block">
                <span className="mb-1.5 block text-[13.5px] font-medium text-zinc-300">
                  Key Name <span className="text-red-400">*</span>
                </span>
                <input
                  required
                  type="text"
                  value={keyName}
                  onChange={(e) => setKeyName(e.target.value)}
                  placeholder="e.g. Grafana Exporter"
                  className="h-10 w-full rounded-lg border border-zinc-700 bg-[#111114] px-3.5 text-sm text-white outline-none focus:border-zinc-500"
                />
              </label>

              {keyModalType === "monitor" && (
                <label className="block">
                  <span className="mb-1.5 block text-[13.5px] font-medium text-zinc-300">
                    Target Monitor <span className="text-red-400">*</span>
                  </span>
                  <select
                    required
                    value={selectedMonitorId}
                    onChange={(e) => setSelectedMonitorId(e.target.value)}
                    className="h-10 w-full rounded-lg border border-zinc-700 bg-[#111114] px-3.5 text-sm text-white outline-none focus:border-zinc-500"
                  >
                    {monitors.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.url || m.target_host || m.dns_hostname || m.id} ({m.monitor_type})
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setKeyModalType(null)}
                  className="inline-flex h-10 items-center rounded-lg border border-zinc-600/80 bg-[#272730] px-4 text-sm font-semibold text-white hover:bg-[#32323d]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingKey || !keyName.trim()}
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-white px-4 text-sm font-semibold text-black hover:bg-zinc-200 disabled:opacity-50"
                >
                  {creatingKey && <Loader2 className="h-4 w-4 animate-spin" />}
                  Generate key
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MCP & REST Snippet Modal */}
      {showMcpModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-xl overflow-hidden rounded-xl border border-zinc-700/80 bg-[#18181b] shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-700/80 bg-[#202025] px-5 py-4">
              <h2 className="text-base font-semibold text-white">
                External REST API &amp; MCP Config
              </h2>
              <button
                type="button"
                onClick={() => setShowMcpModal(false)}
                className="text-zinc-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-4 p-5 text-sm text-zinc-300">
              <div>
                <p className="mb-1.5 font-semibold text-white">REST API Example</p>
                <pre className="overflow-x-auto rounded-lg border border-zinc-700/80 bg-[#111114] p-3.5 font-mono text-xs text-zinc-300">
                  {`curl -H "X-API-Key: ${createdPlaintextKey || "dpr_up_YOUR_KEY"}" \\\n  ${externalApiBase}/monitors`}
                </pre>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <p className="font-semibold text-white">MCP Client Configuration (Streamable HTTP)</p>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(mcpConfigJson);
                      setCopiedMcp(true);
                      setTimeout(() => setCopiedMcp(false), 1800);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-md border border-zinc-600/80 bg-[#272730] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#32323d]"
                  >
                    {copiedMcp ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedMcp ? "Copied" : "Copy"}
                  </button>
                </div>
                <pre className="overflow-x-auto rounded-lg border border-zinc-700/80 bg-[#111114] p-3.5 font-mono text-xs text-zinc-300">
                  {mcpConfigJson}
                </pre>
              </div>

              <div>
                <p className="mb-1.5 font-semibold text-white">Quick MCP Tools List Test</p>
                <pre className="overflow-x-auto rounded-lg border border-zinc-700/80 bg-[#111114] p-3.5 font-mono text-xs text-zinc-300">
                  {`curl -X POST ${externalApiBase}/mcp \\\n  -H "Content-Type: application/json" \\\n  -H "X-API-Key: ${createdPlaintextKey || "dpr_up_YOUR_KEY"}" \\\n  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'`}
                </pre>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(confirmAction)}
        title={
          confirmAction?.type === "integration"
            ? `Remove "${confirmAction.item.name}"?`
            : `Revoke "${confirmAction?.name ?? "API key"}"?`
        }
        description={
          confirmAction?.type === "integration"
            ? "This channel will immediately stop receiving monitor downtime and recovery alerts."
            : "Any scripts, CI pipelines, or MCP clients using this API key will lose access immediately."
        }
        confirmLabel={confirmAction?.type === "integration" ? "Remove integration" : "Revoke key"}
        loading={confirmLoading}
        onCancel={() => setConfirmAction(null)}
        onConfirm={executeConfirmAction}
      />
    </main>
  );
}

export default function UptimeIntegrationsPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-black" />}>
      <IntegrationsPageInner />
    </Suspense>
  );
}
