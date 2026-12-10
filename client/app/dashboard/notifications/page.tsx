"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Bell,
  Check,
  Clock,
  RefreshCw,
  Shield,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { appendWorkspaceQuery, notifyWorkspacesUpdated } from "../uptime-cron/workspaceApi";

interface WorkspaceInvite {
  id: string;
  owner_user_id: string;
  team_name: string;
  role: "admin" | "editor" | "viewer" | string;
  status: string;
  email: string;
  invited_at: string;
  accepted_at?: string | null;
  invite_token?: string | null;
  owner_name: string;
  owner_email: string;
}

interface PendingStatusPageApproval {
  id: string;
  workspace_owner_id: string;
  is_personal: boolean;
  team_name: string;
  title: string;
  slug: string;
  requested_at: string | null;
  requester_name: string;
  requester_email: string;
}

const API = `${process.env.NEXT_PUBLIC_API_URL || ""}/api`;

const ROLE_DESCRIPTION: Record<string, string> = {
  admin: "Full Uptime Cron Job access: create & delete monitors, publish status pages, and manage team members.",
  editor: "Edit & pause monitors, add maintenance windows, and create/edit status pages (Admin approval required to publish).",
  viewer: "Read-only access to monitors, latency charts, incident history, status pages, and maintenance windows.",
};

export default function NotificationsPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [refreshTick, setRefreshTick] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pendingInvites, setPendingInvites] = useState<WorkspaceInvite[]>([]);
  const [pendingApprovals, setPendingApprovals] = useState<PendingStatusPageApproval[]>([]);
  const [workspaces, setWorkspaces] = useState<WorkspaceInvite[]>([]);
  const [historyInvites, setHistoryInvites] = useState<WorkspaceInvite[]>([]);

  useEffect(() => {
    let active = true;
    fetch(`${API}/uptime-cron/workspaces`, { credentials: "include" })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "Failed to load notifications.");
        if (!active) return;
        setPendingInvites(data.pending_invites || []);
        setPendingApprovals(data.pending_status_page_approvals || []);
        setWorkspaces(data.workspaces || []);
        setHistoryInvites(data.history_invites || []);
      })
      .catch((err) => {
        if (!active) return;
        toast.error(err instanceof Error ? err.message : "Failed to load notifications.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [refreshTick]);

  const handleRespond = async (invite: WorkspaceInvite, action: "accept" | "decline") => {
    setBusyId(invite.id);
    try {
      const res = await fetch(`${API}/uptime-cron/workspaces/invites/${invite.id}/respond`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ action }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Failed to ${action} invitation.`);

      notifyWorkspacesUpdated();
      setRefreshTick((t) => t + 1);

      if (action === "accept") {
        toast.success(`Joined Uptime Cron Job (${invite.team_name})!`);
        router.push(`/dashboard/uptime-cron?workspace=${encodeURIComponent(invite.owner_user_id)}`);
      } else {
        toast.info(`Declined invitation to ${invite.team_name}.`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Action failed.");
    } finally {
      setBusyId(null);
    }
  };

  const handleStatusPageDecision = async (
    approval: PendingStatusPageApproval,
    action: "approve" | "reject"
  ) => {
    setBusyId(approval.id);
    try {
      const url = appendWorkspaceQuery(
        `${API}/uptime-cron/status-pages/${approval.id}/publish-decision`,
        approval.is_personal ? null : approval.workspace_owner_id
      );
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ action }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to process status page decision.");

      notifyWorkspacesUpdated();
      setRefreshTick((t) => t + 1);
      toast.success(
        action === "approve"
          ? `Approved & published "${approval.title}"!`
          : `Rejected publish request for "${approval.title}".`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Action failed.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="min-h-full bg-[#09090b] text-zinc-100">
      <div className="mx-auto max-w-[1160px] space-y-6 px-4 py-7 sm:px-8">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800/80 pb-5">
          <div>
            <p className="text-[11px] font-semibold tracking-wider text-emerald-400 uppercase">
              Notification Center
            </p>
            <h1 className="mt-1 flex items-center gap-2.5 text-2xl font-semibold tracking-tight text-white">
              <Bell className="h-5 w-5 text-zinc-300" />
              Notifications
            </h1>
            <p className="mt-1 text-[13px] text-zinc-400">
              Review team invitations for shared Uptime Cron Job monitoring workspaces. Personal deployments, logs, and projects always remain private.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              setRefreshTick((t) => t + 1);
            }}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-zinc-800 bg-[#11131a] px-3.5 text-[13px] font-medium text-zinc-200 transition hover:bg-[#191d28]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>

        {/* Pending Invitations */}
        <section className="rounded-xl border border-zinc-800 bg-[#0d0f14] p-5">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <h2 className="text-[14px] font-semibold text-white">Pending Team Invitations</h2>
              <span className="rounded-full bg-zinc-800 px-2 py-0.5 text-[11px] font-medium text-zinc-300">
                {pendingInvites.length}
              </span>
            </div>
            <span className="text-[11px] text-zinc-500">Scoped strictly to Uptime Cron Job</span>
          </div>

          {loading ? (
            <div className="py-10 text-center text-[13px] text-zinc-500">Checking invitations...</div>
          ) : pendingInvites.length === 0 ? (
            <div className="rounded-lg border border-dashed border-zinc-800/90 bg-[#090b10] px-4 py-8 text-center">
              <Bell className="mx-auto mb-2 h-5 w-5 text-zinc-600" />
              <p className="text-[13px] font-medium text-zinc-300">No pending team invitations</p>
              <p className="mt-1 text-[12px] text-zinc-500">
                When a workspace owner invites your email address to a monitoring team, it will appear right here.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {pendingInvites.map((inv) => {
                const isBusy = busyId === inv.id;
                return (
                  <div
                    key={inv.id}
                    className="flex flex-col justify-between gap-4 rounded-xl border border-zinc-800 bg-[#12151d] p-4 sm:flex-row sm:items-center"
                  >
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-md bg-emerald-500/10 px-2.5 py-0.5 text-[12px] font-semibold text-emerald-400">
                          <Users className="h-3.5 w-3.5" />
                          Uptime Cron Job ({inv.team_name})
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-md border border-zinc-700 bg-zinc-800/80 px-2 py-0.5 text-[11px] font-medium text-zinc-200 capitalize">
                          <Shield className="h-3 w-3 text-zinc-400" />
                          {inv.role}
                        </span>
                      </div>
                      <p className="text-[13px] text-zinc-200">
                        <span className="font-semibold text-white">{inv.owner_name}</span>
                        {inv.owner_email ? (
                          <span className="text-zinc-400"> ({inv.owner_email})</span>
                        ) : null}{" "}
                        invited you to collaborate on their Uptime Cron Job workspace.
                      </p>
                      <p className="text-[12px] text-zinc-400">
                        {ROLE_DESCRIPTION[inv.role] || ROLE_DESCRIPTION.editor}
                      </p>
                      <p className="flex items-center gap-1.5 text-[11px] text-zinc-500">
                        <Clock className="h-3 w-3" />
                        Invited {new Date(inv.invited_at).toLocaleString()}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleRespond(inv, "decline")}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3.5 text-[13px] font-medium text-zinc-300 transition hover:bg-zinc-800 disabled:opacity-50"
                      >
                        <X className="h-3.5 w-3.5" />
                        Decline
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleRespond(inv, "accept")}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white px-4 text-[13px] font-semibold text-black transition hover:bg-zinc-200 disabled:opacity-50"
                      >
                        <Check className="h-3.5 w-3.5" />
                        {isBusy ? "Joining..." : "Accept & Join"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Status Page Publish Approvals (Admin / Owner only) */}
        {pendingApprovals.length > 0 && (
          <section className="rounded-xl border border-amber-500/25 bg-[#0d0f14] p-5">
            <div className="mb-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <h2 className="text-[14px] font-semibold text-white">Status Page Publish Requests</h2>
                <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[11px] font-medium text-amber-300">
                  {pendingApprovals.length}
                </span>
              </div>
              <span className="text-[11px] text-zinc-500">Admin / Owner approval required to go public</span>
            </div>

            <div className="space-y-3">
              {pendingApprovals.map((ap) => {
                const isBusy = busyId === ap.id;
                const editUrl = appendWorkspaceQuery(
                  `/dashboard/uptime-cron/status-pages/${ap.id}`,
                  ap.is_personal ? null : ap.workspace_owner_id
                );
                return (
                  <div
                    key={ap.id}
                    className="flex flex-col justify-between gap-4 rounded-xl border border-zinc-800 bg-[#12151d] p-4 sm:flex-row sm:items-center"
                  >
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-md bg-amber-500/15 px-2.5 py-0.5 text-[12px] font-semibold text-amber-300">
                          Publish Request · {ap.team_name}
                        </span>
                        <span className="font-mono text-[11.5px] text-zinc-400">
                          /status-page/{ap.slug}
                        </span>
                      </div>
                      <p className="text-[13px] text-zinc-200">
                        <span className="font-semibold text-white">{ap.requester_name}</span>
                        {ap.requester_email ? (
                          <span className="text-zinc-400"> ({ap.requester_email})</span>
                        ) : null}{" "}
                        created status page <strong className="text-white">{ap.title}</strong> and requested public publishing.
                      </p>
                      <div className="flex items-center gap-3 text-[11.5px] text-zinc-500">
                        {ap.requested_at && (
                          <span className="flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            {new Date(ap.requested_at).toLocaleString()}
                          </span>
                        )}
                        <Link href={editUrl} className="text-zinc-300 underline underline-offset-4 hover:text-white">
                          Inspect page
                        </Link>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleStatusPageDecision(ap, "reject")}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3.5 text-[13px] font-medium text-zinc-300 transition hover:bg-zinc-800 disabled:opacity-50"
                      >
                        <X className="h-3.5 w-3.5" />
                        Reject
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleStatusPageDecision(ap, "approve")}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-[13px] font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-50"
                      >
                        <Check className="h-3.5 w-3.5" />
                        {isBusy ? "Publishing..." : "Approve & Publish"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Accepted Team Workspaces */}
        <section className="rounded-xl border border-zinc-800 bg-[#0d0f14] p-5">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="text-[14px] font-semibold text-white">Joined Uptime Cron Job Teams</h2>
            <span className="text-[11px] text-zinc-500">
              Each joined team appears separately in your sidebar below Uptime Cron Job
            </span>
          </div>

          {workspaces.length === 0 ? (
            <p className="py-4 text-[13px] text-zinc-500">
              You have not joined any external Uptime Cron Job team workspaces yet.
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {workspaces.map((ws) => (
                <div
                  key={ws.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-zinc-800 bg-[#12151d] p-4"
                >
                  <div className="min-w-0 space-y-1">
                    <p className="truncate text-[13px] font-semibold text-white">
                      Uptime Cron Job ({ws.team_name})
                    </p>
                    <p className="truncate text-[12px] text-zinc-400">
                      Owner: {ws.owner_name} · Role:{" "}
                      <span className="capitalize text-zinc-200">{ws.role}</span>
                    </p>
                  </div>
                  <Link
                    href={`/dashboard/uptime-cron?workspace=${encodeURIComponent(ws.owner_user_id)}`}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-[12px] font-medium text-zinc-200 transition hover:bg-zinc-800"
                  >
                    Open
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Recent History */}
        {historyInvites.length > 0 && (
          <section className="rounded-xl border border-zinc-800/70 bg-[#0d0f14] p-5">
            <h2 className="mb-3 text-[13px] font-semibold text-zinc-300">Past Invitations</h2>
            <div className="space-y-2">
              {historyInvites.map((inv) => (
                <div
                  key={inv.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-800/60 bg-[#0a0c10] px-3.5 py-2.5 text-[12px]"
                >
                  <span className="text-zinc-300">
                    Uptime Cron Job ({inv.team_name}) — from {inv.owner_name}
                  </span>
                  <span className="rounded bg-zinc-800 px-2 py-0.5 text-[11px] capitalize text-zinc-400">
                    {inv.status}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
