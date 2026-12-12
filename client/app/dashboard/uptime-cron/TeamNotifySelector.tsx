"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Check, Loader2, Mail, Phone, PhoneCall, Radio, Smartphone, Users } from "lucide-react";
import { appendWorkspaceQuery } from "./workspaceApi";
import IntegrationBrandIcon from "./integrations/IntegrationBrandIcon";

interface TeamMemberSummary {
  id: string;
  name: string | null;
  email: string;
  phone: string | null;
  seat_type: "full" | "notify_only";
  role: string;
  status: string;
  email_enabled: boolean;
  sms_enabled: boolean;
  voice_enabled: boolean;
  push_enabled: boolean;
  delay_seconds: number;
  repeat_interval_seconds: number;
}

interface IntegrationSummary {
  id: string;
  provider: string;
  name: string;
  enabled: boolean;
  endpoint_preview: string;
}

interface TeamNotifySelectorProps {
  selectedIds: string[];
  onChange: (nextIds: string[]) => void;
  selectedIntegrationIds?: string[];
  onIntegrationsChange?: (nextIds: string[]) => void;
  compact?: boolean;
  workspaceId?: string | null;
}

const API = `${process.env.NEXT_PUBLIC_API_URL || ""}/api/uptime-cron`;

function formatSchedule(delay: number, repeat: number) {
  const d = delay <= 0 ? "No delay" : `Wait ${Math.round(delay / 60)}m`;
  const r = repeat <= 0 ? "no repeat" : `every ${repeat >= 3600 ? `${Math.round(repeat / 3600)}h` : `${Math.round(repeat / 60)}m`}`;
  return `${d}, ${r}`;
}

/**
 * Monitor-level "Who will notify you?" selector allowing users to pick team members
 * and notify-only seats for downtime and recovery alerts.
 */
export default function TeamNotifySelector({
  selectedIds,
  onChange,
  selectedIntegrationIds = [],
  onIntegrationsChange,
  compact = false,
  workspaceId = null,
}: TeamNotifySelectorProps) {
  const [members, setMembers] = useState<TeamMemberSummary[]>([]);
  const [integrations, setIntegrations] = useState<IntegrationSummary[]>([]);
  const [ownerEmail, setOwnerEmail] = useState<string>("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch(appendWorkspaceQuery(`${API}/team-members`, workspaceId), { credentials: "include" })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
      fetch(appendWorkspaceQuery(`${API}/integrations`, workspaceId), { credentials: "include" })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
    ])
      .then(([teamData, intData]) => {
        if (!active) return;
        if (teamData) {
          setMembers(teamData.members || []);
          setOwnerEmail(teamData.owner?.email || "");
        }
        if (intData) {
          setIntegrations(intData.integrations || []);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [workspaceId]);

  const toggleId = (id: string) => {
    if (selectedIds.includes(id)) {
      onChange(selectedIds.filter((cur) => cur !== id));
    } else {
      onChange([...selectedIds, id]);
    }
  };

  const toggleIntegrationId = (id: string) => {
    if (!onIntegrationsChange) return;
    if (selectedIntegrationIds.includes(id)) {
      onIntegrationsChange(selectedIntegrationIds.filter((cur) => cur !== id));
    } else {
      onIntegrationsChange([...selectedIntegrationIds, id]);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center gap-2 py-3 text-xs text-zinc-500">
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        Loading alert recipients…
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Default workspace owner notification info */}
      <div className="flex items-center justify-between gap-3 rounded-lg border border-zinc-700/80 bg-[#18181b] px-3.5 py-2.5 text-xs">
        <div className="flex items-center gap-2.5 min-w-0">
          <Mail className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
          <div className="min-w-0">
            <span className="font-medium text-zinc-200">Workspace owner</span>
            {ownerEmail && <span className="ml-2 truncate text-zinc-400">({ownerEmail})</span>}
          </div>
        </div>
        <span className="shrink-0 rounded bg-[#242429] px-2 py-0.5 text-[10.5px] font-medium text-zinc-300">
          Default
        </span>
      </div>

      {members.length === 0 ? (
        <div className="rounded-lg border border-dashed border-zinc-700/80 bg-[#141417] p-4 text-center text-xs text-zinc-400">
          <Users className="mx-auto mb-1.5 h-4 w-4 text-zinc-500" />
          No team members or notify-only seats configured yet.{" "}
          <Link href={appendWorkspaceQuery("/dashboard/uptime-cron/team-members", workspaceId)} className="font-medium text-white underline underline-offset-4">
            Invite team members
          </Link>
        </div>
      ) : (
        <div className={compact ? "space-y-1.5 max-h-56 overflow-y-auto" : "grid gap-2 sm:grid-cols-2"}>
          {members.map((m) => {
            const checked = selectedIds.includes(m.id);
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => toggleId(m.id)}
                className={`flex w-full items-start gap-3 rounded-lg border p-3 text-left transition-colors ${
                  checked
                    ? "border-white/50 bg-[#25252c]"
                    : "border-zinc-700/80 bg-[#18181b] hover:border-zinc-600"
                }`}
              >
                <span
                  className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                    checked ? "border-white bg-white text-black" : "border-zinc-600 bg-[#141417] text-transparent"
                  }`}
                >
                  <Check className="h-3 w-3 stroke-[2.75]" />
                </span>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate text-[13px] font-medium text-white">
                      {m.name || m.email}
                    </span>
                    <span className="rounded bg-[#242429] px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-zinc-200">
                      {m.seat_type === "full" ? m.role : "notify-only"}
                    </span>
                    {m.status !== "active" && (
                      <span className="rounded bg-amber-500/15 border border-amber-500/30 px-1.5 py-0.5 text-[10px] font-medium text-amber-300">
                        {m.status === "pending" ? "Pending invite" : m.status}
                      </span>
                    )}
                  </div>
                  {m.name && <p className="truncate text-[11.5px] text-zinc-400">{m.email}</p>}

                  <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-zinc-400">
                    {m.email_enabled && <span className="inline-flex items-center gap-1"><Mail className="h-3 w-3" />Email</span>}
                    {m.sms_enabled && <span className="inline-flex items-center gap-1"><Phone className="h-3 w-3" />SMS</span>}
                    {m.voice_enabled && <span className="inline-flex items-center gap-1"><PhoneCall className="h-3 w-3" />Voice</span>}
                    {m.push_enabled && <span className="inline-flex items-center gap-1"><Smartphone className="h-3 w-3" />Push</span>}
                    <span className="text-zinc-500">&middot; {formatSchedule(m.delay_seconds, m.repeat_interval_seconds)}</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      <p className="text-xs text-zinc-500">
        Manage members, alert channels &amp; escalation delays in{" "}
        <Link href={appendWorkspaceQuery("/dashboard/uptime-cron/team-members", workspaceId)} className="font-medium text-zinc-200 underline underline-offset-4 hover:text-white">
          Team members
        </Link>
        .
      </p>

      {/* Integrations & Webhook Channels */}
      {onIntegrationsChange && (
        <div className="mt-4 space-y-2.5 border-t border-zinc-800 pt-4">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-[12px] font-semibold text-zinc-200">
              <Radio className="h-3.5 w-3.5 text-emerald-400" />
              Integrations &amp; alert channels
            </span>
            <Link
              href={appendWorkspaceQuery("/dashboard/uptime-cron/integrations", workspaceId)}
              className="text-[11.5px] font-medium text-zinc-400 underline underline-offset-4 hover:text-white"
            >
              Manage integrations
            </Link>
          </div>

          {integrations.length === 0 ? (
            <div className="rounded-lg border border-dashed border-zinc-700/80 bg-[#141417] p-3 text-center text-xs text-zinc-400">
              No integrations connected yet (Slack, Discord, Telegram, Webhook, PagerDuty).{" "}
              <Link
                href={appendWorkspaceQuery("/dashboard/uptime-cron/integrations", workspaceId)}
                className="font-medium text-white underline underline-offset-4"
              >
                Add integration
              </Link>
            </div>
          ) : (
            <div className={compact ? "space-y-1.5 max-h-44 overflow-y-auto" : "grid gap-2 sm:grid-cols-2"}>
              {integrations.map((intg) => {
                const checked = selectedIntegrationIds.includes(intg.id);
                return (
                  <button
                    key={intg.id}
                    type="button"
                    onClick={() => toggleIntegrationId(intg.id)}
                    className={`flex w-full items-start gap-3 rounded-lg border p-3 text-left transition-colors ${
                      checked
                        ? "border-white/50 bg-[#25252c]"
                        : "border-zinc-700/80 bg-[#18181b] hover:border-zinc-600"
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                        checked ? "border-white bg-white text-black" : "border-zinc-600 bg-[#141417] text-transparent"
                      }`}
                    >
                      <Check className="h-3 w-3 stroke-[2.75]" />
                    </span>
                    <div className="flex min-w-0 flex-1 items-center gap-2.5">
                      <IntegrationBrandIcon provider={intg.provider} size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate text-[13px] font-medium text-white">
                            {intg.name}
                          </span>
                          {!intg.enabled && (
                            <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] text-zinc-400">
                              Paused
                            </span>
                          )}
                        </div>
                        {intg.endpoint_preview && (
                          <p className="mt-0.5 truncate font-mono text-[11px] text-zinc-500">
                            {intg.endpoint_preview}
                          </p>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
