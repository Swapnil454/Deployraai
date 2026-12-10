"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { appendWorkspaceQuery, hasWorkspacePermission } from "../workspaceApi";
import ConfirmModal from "../ConfirmModal";
import {
  Bell,
  Check,
  Copy,
  Loader2,
  Mail,
  Phone,
  PhoneCall,
  Plus,
  RefreshCw,
  Search,
  Send,
  Shield,
  Smartphone,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";

type SeatType = "full" | "notify_only";
type MemberRole = "admin" | "editor" | "viewer" | "notify_only";

interface TeamMember {
  id: string;
  team_name?: string | null;
  name: string | null;
  email: string;
  phone: string | null;
  seat_type: SeatType;
  role: MemberRole;
  status: "pending" | "active" | "revoked";
  invite_url: string | null;
  email_enabled: boolean;
  sms_enabled: boolean;
  voice_enabled: boolean;
  push_enabled: boolean;
  push_webhook_url: string | null;
  delay_seconds: number;
  repeat_interval_seconds: number;
  invited_at: string;
  accepted_at: string | null;
}

interface WorkspaceOwner {
  id: string;
  name: string;
  email: string;
  avatar: string | null;
}

interface JoinedWorkspace {
  id: string;
  owner_user_id: string;
  email: string;
  role: MemberRole;
  seat_type: SeatType;
  accepted_at: string | null;
}

const API = `${process.env.NEXT_PUBLIC_API_URL || ""}/api/uptime-cron`;

const DELAY_OPTIONS = [
  { value: 0, label: "No delay" },
  { value: 60, label: "Wait 1m" },
  { value: 180, label: "Wait 3m" },
  { value: 300, label: "Wait 5m" },
  { value: 600, label: "Wait 10m" },
  { value: 900, label: "Wait 15m" },
  { value: 1800, label: "Wait 30m" },
];

const REPEAT_OPTIONS = [
  { value: 0, label: "No repeat" },
  { value: 300, label: "Every 5m" },
  { value: 900, label: "Every 15m" },
  { value: 1800, label: "Every 30m" },
  { value: 3600, label: "Every 1h" },
  { value: 14400, label: "Every 4h" },
];

function formatScheduleSummary(delaySec: number, repeatSec: number) {
  const delayText = DELAY_OPTIONS.find((o) => o.value === delaySec)?.label || `Wait ${Math.round(delaySec / 60)}m`;
  const repeatText = REPEAT_OPTIONS.find((o) => o.value === repeatSec)?.label || `Every ${Math.round(repeatSec / 60)}m`;
  return `${delayText}, ${repeatText.toLowerCase()}`;
}

function TeamMembersPageInner() {
  const searchParams = useSearchParams();
  const workspaceId = searchParams?.get("workspace") || null;

  const [ownerInfo, setOwnerInfo] = useState<WorkspaceOwner | null>(null);
  const [workspaceRole, setWorkspaceRole] = useState<string>("owner");
  const [workspaceTeamName, setWorkspaceTeamName] = useState<string | null>(null);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [joinedWorkspaces, setJoinedWorkspaces] = useState<JoinedWorkspace[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [bannerNotice, setBannerNotice] = useState<{ text: string; inviteUrl?: string | null } | null>(null);

  const canManageTeam = hasWorkspacePermission(workspaceRole, "admin");

  const [search, setSearch] = useState("");
  const [seatFilter, setSeatFilter] = useState<"all" | "full" | "notify_only" | "pending">("all");
  const [savingMemberId, setSavingMemberId] = useState<string | null>(null);
  const [confirmRemoveMember, setConfirmRemoveMember] = useState<TeamMember | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Invite modal state
  const [inviteOpen, setInviteOpen] = useState(false);
  const [submittingInvite, setSubmittingInvite] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [inviteForm, setInviteForm] = useState({
    email: "",
    name: "",
    team_name: "",
    seat_type: "full" as SeatType,
    role: "editor" as Exclude<MemberRole, "notify_only">,
    phone: "",
    push_webhook_url: "",
    email_enabled: true,
    sms_enabled: false,
    voice_enabled: false,
    push_enabled: false,
    delay_seconds: 0,
    repeat_interval_seconds: 0,
  });

  const loadTeam = useCallback(async () => {
    try {
      const res = await fetch(appendWorkspaceQuery(`${API}/team-members`, workspaceId), { credentials: "include" });
      if (!res.ok) throw new Error("Failed to load team members");
      const data = await res.json();
      setOwnerInfo(data.owner || null);
      setWorkspaceRole(data.workspace_role || "owner");
      setWorkspaceTeamName(data.workspace_team_name || null);
      setMembers(data.members || []);
      setJoinedWorkspaces(data.joined_workspaces || []);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load team members.");
    } finally {
      setLoading(false);
    }
  }, [workspaceId]);

  useEffect(() => {
    let active = true;
    fetch(appendWorkspaceQuery(`${API}/team-members`, workspaceId), { credentials: "include" })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("Failed to load team members"))))
      .then((data) => {
        if (!active) return;
        setOwnerInfo(data.owner || null);
        setWorkspaceRole(data.workspace_role || "owner");
        setWorkspaceTeamName(data.workspace_team_name || null);
        setMembers(data.members || []);
        setJoinedWorkspaces(data.joined_workspaces || []);
        setError(null);
      })
      .catch((e) => {
        if (!active) return;
        setError(e instanceof Error ? e.message : "Could not load team members.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [workspaceId]);

  const handleCopyInvite = async (url: string, key: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(key);
      setTimeout(() => setCopiedId((cur) => (cur === key ? null : cur)), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setInviteError(null);
    setSubmittingInvite(true);
    try {
      const res = await fetch(appendWorkspaceQuery(`${API}/team-members/invite`, workspaceId), {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(inviteForm),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to send invite.");

      setMembers((prev) => [...prev, data.member]);
      setInviteOpen(false);
      setInviteForm({
        email: "",
        name: "",
        team_name: "",
        seat_type: "full",
        role: "editor",
        phone: "",
        push_webhook_url: "",
        email_enabled: true,
        sms_enabled: false,
        voice_enabled: false,
        push_enabled: false,
        delay_seconds: 0,
        repeat_interval_seconds: 0,
      });

      if (data.invite_url) {
        setBannerNotice({
          text: data.email_sent
            ? `Invitation emailed to ${data.member.email}.`
            : `Invitation created for ${data.member.email}. Share the invite link below:`,
          inviteUrl: data.invite_url,
        });
      } else {
        setBannerNotice({
          text: `Added notify-only seat for ${data.member.email}.`,
          inviteUrl: null,
        });
      }
    } catch (e) {
      setInviteError(e instanceof Error ? e.message : "Failed to invite team member.");
    } finally {
      setSubmittingInvite(false);
    }
  };

  const patchMember = async (memberId: string, patch: Partial<TeamMember>) => {
    setSavingMemberId(memberId);
    setError(null);
    try {
      const res = await fetch(appendWorkspaceQuery(`${API}/team-members/${memberId}`, workspaceId), {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to update member.");
      setMembers((prev) => prev.map((m) => (m.id === memberId ? { ...m, ...data.member } : m)));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Update failed.");
    } finally {
      setSavingMemberId(null);
    }
  };

  const handleResendInvite = async (memberId: string) => {
    setSavingMemberId(memberId);
    try {
      const res = await fetch(appendWorkspaceQuery(`${API}/team-members/${memberId}/resend`, workspaceId), {
        method: "POST",
        credentials: "include",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to resend invite.");
      setMembers((prev) => prev.map((m) => (m.id === memberId ? { ...m, ...data.member } : m)));
      setBannerNotice({
        text: data.email_sent
          ? `Fresh invitation emailed to ${data.member.email}.`
          : `Fresh invite link generated for ${data.member.email}:`,
        inviteUrl: data.invite_url,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not resend invitation.");
    } finally {
      setSavingMemberId(null);
    }
  };

  const handleRemoveMember = (member: TeamMember) => {
    setConfirmRemoveMember(member);
  };

  const executeRemoveMember = async () => {
    if (!confirmRemoveMember) return;
    setSavingMemberId(confirmRemoveMember.id);
    try {
      const res = await fetch(appendWorkspaceQuery(`${API}/team-members/${confirmRemoveMember.id}`, workspaceId), {
        method: "DELETE",
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to remove member.");
      setMembers((prev) => prev.filter((m) => m.id !== confirmRemoveMember.id));
      setConfirmRemoveMember(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Remove failed.");
    } finally {
      setSavingMemberId(null);
    }
  };

  const fullCount = members.filter((m) => m.seat_type === "full").length;
  const notifyOnlyCount = members.filter((m) => m.seat_type === "notify_only").length;
  const pendingCount = members.filter((m) => m.status === "pending").length;

  const filteredMembers = members.filter((m) => {
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      m.email.toLowerCase().includes(q) ||
      (m.name || "").toLowerCase().includes(q) ||
      m.role.toLowerCase().includes(q);
    const matchesFilter =
      seatFilter === "all" ||
      (seatFilter === "full" && m.seat_type === "full") ||
      (seatFilter === "notify_only" && m.seat_type === "notify_only") ||
      (seatFilter === "pending" && m.status === "pending");
    return matchesSearch && matchesFilter;
  });

  return (
    <>
      <main className="w-full flex-auto shrink-0 bg-[#09090b] px-6 py-7 pb-16 text-zinc-100 lg:px-10">
        <div className="mx-auto w-full max-w-7xl space-y-6">
          {/* Header */}
          <header className="flex flex-col justify-between gap-4 border-b border-[#1f2026] pb-6 md:flex-row md:items-end">
            <div>
              <p className="mb-1.5 text-[11px] font-medium uppercase tracking-[0.16em] text-zinc-400">
                {workspaceTeamName ? `Uptime Cron Job (${workspaceTeamName}) · ${workspaceRole}` : "Uptime Monitoring"}
              </p>
              <h1 className="flex items-center gap-2.5 text-2xl font-semibold tracking-tight text-white">
                <Users className="h-5 w-5 text-zinc-300" />
                <span>Team members</span>
                {loading && <Loader2 className="h-4 w-4 animate-spin text-zinc-500" />}
              </h1>
              <p className="mt-1.5 text-[13.5px] text-zinc-400">
                Invite teammates with role-based login access or add notify-only seats with custom alert routing &amp; escalation.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={loadTeam}
                title="Refresh"
                className="grid h-9 w-9 place-items-center rounded-lg border border-[#23252d] bg-[#111217] text-zinc-400 transition-colors hover:border-[#323540] hover:text-white"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
              {canManageTeam && (
                <button
                  type="button"
                  onClick={() => {
                    setInviteError(null);
                    setInviteOpen(true);
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white px-4 text-[13px] font-semibold text-black transition-colors hover:bg-zinc-200"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  <span>Invite team member</span>
                </button>
              )}
            </div>
          </header>

          {/* Notice Banner (Invite Link / Feedback) */}
          {bannerNotice && (
            <div className="flex flex-col justify-between gap-3 rounded-lg border border-[#1d3326] border-l-2 border-l-emerald-500 bg-[#0d1611] px-4 py-3 sm:flex-row sm:items-center">
              <div className="min-w-0">
                <p className="text-[13px] font-medium text-emerald-300">{bannerNotice.text}</p>
                {bannerNotice.inviteUrl && (
                  <p className="mt-1 truncate font-mono text-[12px] text-zinc-300">{bannerNotice.inviteUrl}</p>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {bannerNotice.inviteUrl && (
                  <button
                    type="button"
                    onClick={() => handleCopyInvite(bannerNotice.inviteUrl!, "banner")}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#2a3f31] bg-[#14231a] px-3 py-1.5 text-[12px] font-medium text-white transition-colors hover:bg-[#1a2e22]"
                  >
                    {copiedId === "banner" ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedId === "banner" ? "Copied link" : "Copy invite link"}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setBannerNotice(null)}
                  className="rounded p-1 text-zinc-400 hover:text-white"
                  aria-label="Dismiss notice"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-[#361b1e] border-l-2 border-l-red-500 bg-[#140e0f] px-4 py-3 text-[13px] text-red-300">
              {error}
            </div>
          )}

          {/* Summary Metric Strip */}
          <div className="grid grid-cols-2 overflow-hidden rounded-lg border border-[#1f2026] bg-[#0d0e12] divide-y sm:grid-cols-4 sm:divide-y-0 sm:divide-x divide-[#1f2026]">
            {[
              { label: "Total Seats", value: members.length + 1, color: "text-white", dot: "bg-zinc-400" },
              { label: "Full Members", value: fullCount + 1, color: "text-emerald-400", dot: "bg-emerald-500" },
              { label: "Notify-Only Seats", value: notifyOnlyCount, color: "text-zinc-200", dot: "bg-sky-400" },
              { label: "Pending Invites", value: pendingCount, color: pendingCount > 0 ? "text-amber-400" : "text-zinc-400", dot: pendingCount > 0 ? "bg-amber-500" : "bg-zinc-600" },
            ].map((stat) => (
              <div key={stat.label} className="px-4 py-3.5">
                <div className="flex items-center gap-1.5 text-[11.5px] font-medium text-zinc-400">
                  <span className={`h-1.5 w-1.5 rounded-full ${stat.dot}`} />
                  <span>{stat.label}</span>
                </div>
                <div className={`mt-1.5 text-xl font-semibold tabular-nums ${stat.color}`}>{stat.value}</div>
              </div>
            ))}
          </div>

          {/* Search & Seat Filter Toolbar */}
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <label className="flex h-9 w-full max-w-sm items-center gap-2 rounded-lg border border-[#23252d] bg-[#14161c] px-3 focus-within:border-zinc-500">
              <Search className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search teammates by email or name…"
                className="w-full bg-transparent text-[13px] text-white placeholder-zinc-500 outline-none"
              />
            </label>

            <div className="inline-flex rounded-lg border border-[#1f2026] bg-[#0d0e12] p-0.5 text-[12px]">
              {[
                { key: "all", label: "All" },
                { key: "full", label: "Full access" },
                { key: "notify_only", label: "Notify-only" },
                { key: "pending", label: "Pending" },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setSeatFilter(tab.key as typeof seatFilter)}
                  className={`rounded-md px-3 py-1.5 font-medium transition-colors ${
                    seatFilter === tab.key
                      ? "bg-[#1d1f27] text-white"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Panel 1: Team Directory & Seat Access */}
          <section className="overflow-hidden rounded-lg border border-[#1f2026] bg-[#0c0d11]">
            <div className="flex items-center justify-between border-b border-[#1f2026] bg-[#111217] px-5 py-3">
              <div>
                <h2 className="text-[13.5px] font-semibold text-white">Team directory &amp; access roles</h2>
                <p className="mt-0.5 text-[12px] text-zinc-500">
                  Full members get their own login credentials. Notify-only seats receive alerts without dashboard login.
                </p>
              </div>
              <span className="rounded-md bg-[#232630] px-2.5 py-1 font-mono text-[11.5px] font-semibold text-white">
                {members.length + 1} seats
              </span>
            </div>

            <div className="overflow-x-auto">
              <div className="min-w-[780px] divide-y divide-[#181920]">
                {/* Column header */}
                <div className="grid grid-cols-[minmax(220px,1.3fr)_150px_140px_130px_170px] items-center gap-4 bg-[#0d0e12] px-5 py-2.5 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                  <span>Member</span>
                  <span>Seat Type</span>
                  <span>Role</span>
                  <span>Status</span>
                  <span className="text-right">Actions</span>
                </div>

                {/* Workspace Owner Row */}
                {ownerInfo && (
                  <div className="grid grid-cols-[minmax(220px,1.3fr)_150px_140px_130px_170px] items-center gap-4 px-5 py-3.5 text-[13px]">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#232630] text-[12px] font-semibold text-white">
                        {(ownerInfo.name || "W").charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate font-medium text-white">{ownerInfo.name}</p>
                        <p className="truncate text-[12px] text-zinc-400">{ownerInfo.email || "Primary account"}</p>
                      </div>
                    </div>
                    <div>
                      <span className="inline-flex items-center rounded-md bg-[#232630] px-2 py-0.5 font-mono text-[11px] font-semibold text-zinc-100">
                        Full member
                      </span>
                    </div>
                    <div>
                      <span className="inline-flex items-center gap-1 text-[12.5px] font-medium text-zinc-200">
                        <Shield className="h-3.5 w-3.5 text-emerald-400" />
                        Owner
                      </span>
                    </div>
                    <div>
                      <span className="inline-flex items-center gap-1.5 rounded-md border border-[#1a3326] bg-[#0e1a14] px-2 py-0.5 text-[11.5px] font-medium text-emerald-400">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                        Active
                      </span>
                    </div>
                    <div className="text-right text-[12px] text-zinc-500">Account owner</div>
                  </div>
                )}

                {filteredMembers.length === 0 && !loading ? (
                  <div className="px-5 py-10 text-center text-[13px] text-zinc-500">
                    {members.length === 0
                      ? "No teammates invited yet. Click Invite team member above to add Full or Notify-only seats."
                      : "No teammates match the current filter."}
                  </div>
                ) : (
                  filteredMembers.map((m) => (
                    <div
                      key={m.id}
                      className="grid grid-cols-[minmax(220px,1.3fr)_150px_140px_130px_170px] items-center gap-4 px-5 py-3.5 text-[13px] hover:bg-[#101217] transition-colors"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#1d2029] text-[12px] font-semibold text-zinc-200">
                          {(m.name || m.email).charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="truncate font-medium text-zinc-100">{m.name || m.email.split("@")[0]}</p>
                            {m.team_name && (
                              <span className="rounded bg-[#1a1d26] px-1.5 py-0.5 text-[10.5px] text-zinc-300">
                                {m.team_name}
                              </span>
                            )}
                          </div>
                          <p className="truncate text-[12px] text-zinc-400">{m.email}</p>
                        </div>
                      </div>

                      <div>
                        <span
                          className={`inline-flex items-center rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold ${
                            m.seat_type === "full"
                              ? "bg-[#232630] text-zinc-100"
                              : "bg-[#1a222c] text-sky-300"
                          }`}
                        >
                          {m.seat_type === "full" ? "Full member" : "Notify-only"}
                        </span>
                      </div>

                      <div>
                        {m.seat_type === "full" ? (
                          <select
                            aria-label={`Role for ${m.email}`}
                            value={m.role}
                            disabled={!canManageTeam || savingMemberId === m.id}
                            onChange={(e) => patchMember(m.id, { role: e.target.value as MemberRole })}
                            className="h-8 rounded-md border border-[#272a34] bg-[#14161c] px-2 text-[12px] font-medium text-zinc-200 outline-none focus:border-zinc-500 disabled:opacity-60"
                          >
                            <option value="admin">Admin</option>
                            <option value="editor">Editor</option>
                            <option value="viewer">Viewer</option>
                          </select>
                        ) : (
                          <span className="text-[12px] text-zinc-500">Alerts only</span>
                        )}
                      </div>

                      <div>
                        {m.status === "active" ? (
                          <span className="inline-flex items-center gap-1.5 rounded-md border border-[#1a3326] bg-[#0e1a14] px-2 py-0.5 text-[11.5px] font-medium text-emerald-400">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                            Active
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 rounded-md border border-[#332917] bg-[#19150d] px-2 py-0.5 text-[11.5px] font-medium text-amber-400">
                            <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                            Pending invite
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-end gap-1.5">
                        {canManageTeam ? (
                          <>
                            {m.status === "pending" && m.invite_url && (
                              <button
                                type="button"
                                onClick={() => handleCopyInvite(m.invite_url!, m.id)}
                                title="Copy invite link"
                                className="inline-flex h-7 items-center gap-1 rounded-md border border-[#272a34] bg-[#14161c] px-2 text-[11px] font-medium text-zinc-300 hover:bg-[#1c1f28] hover:text-white"
                              >
                                {copiedId === m.id ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                                {copiedId === m.id ? "Copied" : "Copy"}
                              </button>
                            )}
                            {m.status === "pending" && m.seat_type === "full" && (
                              <button
                                type="button"
                                onClick={() => handleResendInvite(m.id)}
                                disabled={savingMemberId === m.id}
                                title="Resend invite"
                                className="inline-flex h-7 items-center gap-1 rounded-md border border-[#272a34] bg-[#14161c] px-2 text-[11px] font-medium text-zinc-300 hover:bg-[#1c1f28] hover:text-white disabled:opacity-50"
                              >
                                <Send className="h-3 w-3" />
                                Resend
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleRemoveMember(m)}
                              disabled={savingMemberId === m.id}
                              title="Remove member"
                              aria-label={`Remove ${m.email}`}
                              className="grid h-7 w-7 place-items-center rounded-md bg-red-600/90 text-white transition-colors hover:bg-red-500 disabled:opacity-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        ) : (
                          <span className="text-[11.5px] text-zinc-500">Admin only</span>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </section>

          {/* Panel 2: Notify Team Members (Per-Person Alert Routing & Escalation) */}
          <section className="overflow-hidden rounded-lg border border-[#1f2026] bg-[#0c0d11]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1f2026] bg-[#111217] px-5 py-3">
              <div>
                <h2 className="flex items-center gap-2 text-[13.5px] font-semibold text-white">
                  <Bell className="h-4 w-4 text-zinc-300" />
                  <span>Notify team members (Alert routing &amp; escalation)</span>
                </h2>
                <p className="mt-0.5 text-[12px] text-zinc-500">
                  Configure per-person alert channels (Email, SMS, Voice call, Push) plus escalation delay &amp; repeat intervals.
                </p>
              </div>
              <span className="rounded-md bg-[#232630] px-2.5 py-1 font-mono text-[11px] font-medium text-zinc-200">
                Per-person escalation
              </span>
            </div>

            {filteredMembers.length === 0 ? (
              <div className="px-5 py-10 text-center text-[13px] text-zinc-500">
                Invite a team member or add a notify-only seat to configure per-person alert channels and escalation delays.
              </div>
            ) : (
              <div className="divide-y divide-[#181920]">
                {filteredMembers.map((m) => (
                  <div key={m.id} className="space-y-4 px-5 py-4 hover:bg-[#0f1116] transition-colors">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#1d2029] text-[12px] font-semibold text-white">
                          {(m.name || m.email).charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="truncate text-[13.5px] font-semibold text-white">
                              {m.name || m.email.split("@")[0]}
                            </span>
                            <span className="rounded bg-[#232630] px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-zinc-200">
                              {m.seat_type === "full" ? m.role : "notify-only"}
                            </span>
                          </div>
                          <p className="truncate text-[12px] text-zinc-400">{m.email}</p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md bg-[#161922] px-2.5 py-1 font-mono text-[11px] text-zinc-300">
                          {formatScheduleSummary(m.delay_seconds, m.repeat_interval_seconds)}
                        </span>
                        <select
                          aria-label={`Alert delay for ${m.email}`}
                          value={m.delay_seconds}
                          disabled={!canManageTeam || savingMemberId === m.id}
                          onChange={(e) => patchMember(m.id, { delay_seconds: Number(e.target.value) })}
                          className="h-8 rounded-md border border-[#272a34] bg-[#14161c] px-2 text-[12px] text-zinc-200 outline-none focus:border-zinc-500 disabled:opacity-60"
                        >
                          {DELAY_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              Delay: {opt.label}
                            </option>
                          ))}
                        </select>
                        <select
                          aria-label={`Repeat interval for ${m.email}`}
                          value={m.repeat_interval_seconds}
                          disabled={!canManageTeam || savingMemberId === m.id}
                          onChange={(e) => patchMember(m.id, { repeat_interval_seconds: Number(e.target.value) })}
                          className="h-8 rounded-md border border-[#272a34] bg-[#14161c] px-2 text-[12px] text-zinc-200 outline-none focus:border-zinc-500 disabled:opacity-60"
                        >
                          {REPEAT_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              Repeat: {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {/* 4 Channel Controls */}
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      {/* Email */}
                      <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-[#222530] bg-[#13151c] p-3 hover:border-[#323644]">
                        <input
                          type="checkbox"
                          checked={m.email_enabled}
                          disabled={!canManageTeam || savingMemberId === m.id}
                          onChange={(e) => patchMember(m.id, { email_enabled: e.target.checked })}
                          className="mt-0.5 h-4 w-4 accent-white"
                        />
                        <div className="min-w-0">
                          <span className="flex items-center gap-1.5 text-[12.5px] font-semibold text-white">
                            <Mail className="h-3.5 w-3.5 text-zinc-400" />
                            E-mail
                          </span>
                          <span className="mt-0.5 block truncate text-[11.5px] text-zinc-400">{m.email}</span>
                        </div>
                      </label>

                      {/* SMS */}
                      <div className="rounded-lg border border-[#222530] bg-[#13151c] p-3">
                        <label className="flex cursor-pointer items-center justify-between gap-2">
                          <span className="flex items-center gap-1.5 text-[12.5px] font-semibold text-white">
                            <Phone className="h-3.5 w-3.5 text-zinc-400" />
                            SMS message
                          </span>
                          <input
                            type="checkbox"
                            checked={m.sms_enabled}
                            disabled={!canManageTeam || savingMemberId === m.id || !m.phone}
                            onChange={(e) => patchMember(m.id, { sms_enabled: e.target.checked })}
                            className="h-4 w-4 accent-white disabled:opacity-40"
                          />
                        </label>
                        <input
                          type="tel"
                          disabled={!canManageTeam}
                          defaultValue={m.phone || ""}
                          placeholder="+1 555 010 9988"
                          onBlur={(e) => {
                            const val = e.target.value.trim();
                            if (val !== (m.phone || "")) {
                              patchMember(m.id, {
                                phone: val || null,
                                sms_enabled: val ? m.sms_enabled : false,
                                voice_enabled: val ? m.voice_enabled : false,
                              });
                            }
                          }}
                          className="mt-2 h-7.5 w-full rounded border border-[#272a34] bg-[#0b0d12] px-2 text-[11.5px] text-white placeholder-zinc-600 outline-none focus:border-zinc-500"
                        />
                      </div>

                      {/* Voice Call */}
                      <div className="rounded-lg border border-[#222530] bg-[#13151c] p-3">
                        <label className="flex cursor-pointer items-center justify-between gap-2">
                          <span className="flex items-center gap-1.5 text-[12.5px] font-semibold text-white">
                            <PhoneCall className="h-3.5 w-3.5 text-zinc-400" />
                            Voice call
                          </span>
                          <input
                            type="checkbox"
                            checked={m.voice_enabled}
                            disabled={!canManageTeam || savingMemberId === m.id || !m.phone}
                            onChange={(e) => patchMember(m.id, { voice_enabled: e.target.checked })}
                            className="h-4 w-4 accent-white disabled:opacity-40"
                          />
                        </label>
                        <p className="mt-2 text-[11.5px] text-zinc-400">
                          {m.phone ? `Calls ${m.phone}` : "Add phone in SMS field"}
                        </p>
                      </div>

                      {/* Push / Webhook */}
                      <div className="rounded-lg border border-[#222530] bg-[#13151c] p-3">
                        <label className="flex cursor-pointer items-center justify-between gap-2">
                          <span className="flex items-center gap-1.5 text-[12.5px] font-semibold text-white">
                            <Smartphone className="h-3.5 w-3.5 text-zinc-400" />
                            Push / Webhook
                          </span>
                          <input
                            type="checkbox"
                            checked={m.push_enabled}
                            disabled={savingMemberId === m.id}
                            onChange={(e) => patchMember(m.id, { push_enabled: e.target.checked })}
                            className="h-4 w-4 accent-white"
                          />
                        </label>
                        <input
                          type="url"
                          disabled={!canManageTeam}
                          defaultValue={m.push_webhook_url || ""}
                          placeholder="https://hooks.slack.com/..."
                          onBlur={(e) => {
                            const val = e.target.value.trim();
                            if (val !== (m.push_webhook_url || "")) {
                              patchMember(m.id, { push_webhook_url: val || null });
                            }
                          }}
                          className="mt-2 h-7.5 w-full rounded border border-[#272a34] bg-[#0b0d12] px-2 text-[11.5px] text-white placeholder-zinc-600 outline-none focus:border-zinc-500"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Joined Shared Workspaces (if invited into another team) */}
          {joinedWorkspaces.length > 0 && (
            <section className="overflow-hidden rounded-lg border border-[#1f2026] bg-[#0c0d11]">
              <div className="border-b border-[#1f2026] bg-[#111217] px-5 py-3">
                <h2 className="text-[13.5px] font-semibold text-white">Workspaces you joined</h2>
              </div>
              <div className="divide-y divide-[#181920]">
                {joinedWorkspaces.map((jw) => (
                  <div key={jw.id} className="flex items-center justify-between px-5 py-3 text-[13px]">
                    <div>
                      <p className="font-medium text-white">Workspace {jw.owner_user_id}</p>
                      <p className="text-[12px] text-zinc-400">
                        Role: <span className="capitalize text-zinc-200">{jw.role}</span> &middot; Member email: {jw.email}
                      </p>
                    </div>
                    <span className="rounded-md border border-[#1a3326] bg-[#0e1a14] px-2.5 py-0.5 text-[11.5px] font-medium text-emerald-400">
                      Active
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </main>

      {/* Invite Team Member Modal */}
      {inviteOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-xl overflow-hidden rounded-xl border border-[#232630] bg-[#0e1015] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#1f2026] bg-[#111217] px-6 py-4">
              <div>
                <h2 className="text-[16px] font-semibold text-white">Invite team member</h2>
                <p className="text-[12px] text-zinc-400">
                  Add a teammate with workspace login or create a notify-only alert recipient.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInviteOpen(false)}
                className="grid h-8 w-8 place-items-center rounded-lg bg-[#161820] text-zinc-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleInviteSubmit} className="max-h-[80vh] space-y-4 overflow-y-auto p-6">
              {inviteError && (
                <div className="rounded-lg border border-[#361b1e] bg-[#180e10] px-3.5 py-2.5 text-[12.5px] text-red-300">
                  {inviteError}
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1.5 block text-[12.5px] font-medium text-zinc-300">
                    Email address <span className="text-red-400">*</span>
                  </span>
                  <input
                    required
                    type="email"
                    value={inviteForm.email}
                    onChange={(e) => setInviteForm((f) => ({ ...f, email: e.target.value }))}
                    placeholder="teammate@company.com"
                    className="h-10 w-full rounded-lg border border-[#272a34] bg-[#14161c] px-3 text-[13px] text-white placeholder-zinc-500 outline-none focus:border-zinc-500"
                  />
                </label>

                <label className="block">
                  <span className="mb-1.5 block text-[12.5px] font-medium text-zinc-300">
                    Name / Label
                  </span>
                  <input
                    type="text"
                    value={inviteForm.name}
                    onChange={(e) => setInviteForm((f) => ({ ...f, name: e.target.value }))}
                    placeholder="e.g. Sarah Chen (SRE)"
                    className="h-10 w-full rounded-lg border border-[#272a34] bg-[#14161c] px-3 text-[13px] text-white placeholder-zinc-500 outline-none focus:border-zinc-500"
                  />
                </label>
              </div>

              {/* Seat Type Selector */}
              <div>
                <span className="mb-2 block text-[12.5px] font-medium text-zinc-300">Access Type</span>
                <div className="grid gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setInviteForm((f) => ({ ...f, seat_type: "full" }))}
                    className={`rounded-lg border p-3.5 text-left transition-colors ${
                      inviteForm.seat_type === "full"
                        ? "border-white bg-[#181b24]"
                        : "border-[#272a34] bg-[#12141a] hover:border-[#353946]"
                    }`}
                  >
                    <div className="text-[13px] font-semibold text-white">Full team member</div>
                    <p className="mt-1 text-[11.5px] text-zinc-400">
                      Gets own login via invite link to view or manage monitors &amp; incidents.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setInviteForm((f) => ({ ...f, seat_type: "notify_only" }))}
                    className={`rounded-lg border p-3.5 text-left transition-colors ${
                      inviteForm.seat_type === "notify_only"
                        ? "border-white bg-[#181b24]"
                        : "border-[#272a34] bg-[#12141a] hover:border-[#353946]"
                    }`}
                  >
                    <div className="text-[13px] font-semibold text-white">Notify-only seat</div>
                    <p className="mt-1 text-[11.5px] text-zinc-400">
                      Receives downtime &amp; recovery alerts without account login access.
                    </p>
                  </button>
                </div>
              </div>

              {/* Team Name & Role selector when Full */}
              {inviteForm.seat_type === "full" && (
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block">
                    <span className="mb-1.5 block text-[12.5px] font-medium text-zinc-300">
                      Team Name <span className="text-red-400">*</span>
                    </span>
                    <input
                      required
                      type="text"
                      maxLength={60}
                      value={inviteForm.team_name}
                      onChange={(e) => setInviteForm((f) => ({ ...f, team_name: e.target.value }))}
                      placeholder="e.g. Core SRE, Production Ops"
                      className="h-10 w-full rounded-lg border border-[#272a34] bg-[#14161c] px-3 text-[13px] text-white placeholder-zinc-500 outline-none focus:border-zinc-500"
                    />
                    <span className="mt-1 block text-[11px] text-zinc-500">
                      Shown in their sidebar as Uptime Cron Job ({inviteForm.team_name.trim() || "Team Name"})
                    </span>
                  </label>

                  <label className="block">
                    <span className="mb-1.5 block text-[12.5px] font-medium text-zinc-300">Workspace Role</span>
                    <select
                      value={inviteForm.role}
                      onChange={(e) =>
                        setInviteForm((f) => ({
                          ...f,
                          role: e.target.value as Exclude<MemberRole, "notify_only">,
                        }))
                      }
                      className="h-10 w-full rounded-lg border border-[#272a34] bg-[#14161c] px-3 text-[13px] text-white outline-none focus:border-zinc-500"
                    >
                      <option value="admin">Admin — Full control: create/delete monitors, publish pages &amp; team</option>
                      <option value="editor">Editor — Edit &amp; pause monitors, maintenance, draft status pages</option>
                      <option value="viewer">Viewer — Read-only access across Uptime Cron Job</option>
                    </select>
                  </label>
                </div>
              )}

              {/* Alert Routing Defaults */}
              <div className="rounded-lg border border-[#222530] bg-[#12141a] p-4 space-y-3">
                <p className="text-[12px] font-semibold text-zinc-200">Alert channels &amp; escalation schedule</p>
                <div className="grid grid-cols-2 gap-2.5 text-[12.5px]">
                  {[
                    { key: "email_enabled" as const, label: "E-mail alerts" },
                    { key: "sms_enabled" as const, label: "SMS message" },
                    { key: "voice_enabled" as const, label: "Voice call" },
                    { key: "push_enabled" as const, label: "Push / Webhook" },
                  ].map((ch) => (
                    <label key={ch.key} className="flex cursor-pointer items-center gap-2 rounded-md border border-[#272a34] bg-[#161820] px-3 py-2 text-zinc-200">
                      <input
                        type="checkbox"
                        checked={inviteForm[ch.key]}
                        onChange={(e) => setInviteForm((f) => ({ ...f, [ch.key]: e.target.checked }))}
                        className="h-4 w-4 accent-white"
                      />
                      <span>{ch.label}</span>
                    </label>
                  ))}
                </div>

                {(inviteForm.sms_enabled || inviteForm.voice_enabled) && (
                  <label className="block">
                    <span className="mb-1 block text-[11.5px] font-medium text-zinc-400">
                      Phone Number (for SMS / Voice) <span className="text-red-400">*</span>
                    </span>
                    <input
                      type="tel"
                      required
                      value={inviteForm.phone}
                      onChange={(e) => setInviteForm((f) => ({ ...f, phone: e.target.value }))}
                      placeholder="+1 555 010 9988"
                      className="h-9 w-full rounded-md border border-[#272a34] bg-[#14161c] px-3 text-[12.5px] text-white placeholder-zinc-500 outline-none focus:border-zinc-500"
                    />
                  </label>
                )}

                {inviteForm.push_enabled && (
                  <label className="block">
                    <span className="mb-1 block text-[11.5px] font-medium text-zinc-400">
                      Push / Webhook URL
                    </span>
                    <input
                      type="url"
                      value={inviteForm.push_webhook_url}
                      onChange={(e) => setInviteForm((f) => ({ ...f, push_webhook_url: e.target.value }))}
                      placeholder="https://hooks.slack.com/services/..."
                      className="h-9 w-full rounded-md border border-[#272a34] bg-[#14161c] px-3 text-[12.5px] text-white placeholder-zinc-500 outline-none focus:border-zinc-500"
                    />
                  </label>
                )}

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block">
                    <span className="mb-1 block text-[11.5px] font-medium text-zinc-400">Escalation delay</span>
                    <select
                      value={inviteForm.delay_seconds}
                      onChange={(e) => setInviteForm((f) => ({ ...f, delay_seconds: Number(e.target.value) }))}
                      className="h-9 w-full rounded-md border border-[#272a34] bg-[#14161c] px-2.5 text-[12.5px] text-white outline-none focus:border-zinc-500"
                    >
                      {DELAY_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block">
                    <span className="mb-1 block text-[11.5px] font-medium text-zinc-400">Repeat interval</span>
                    <select
                      value={inviteForm.repeat_interval_seconds}
                      onChange={(e) => setInviteForm((f) => ({ ...f, repeat_interval_seconds: Number(e.target.value) }))}
                      className="h-9 w-full rounded-md border border-[#272a34] bg-[#14161c] px-2.5 text-[12.5px] text-white outline-none focus:border-zinc-500"
                    >
                      {REPEAT_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-[#1f2026] pt-4">
                <button
                  type="button"
                  onClick={() => setInviteOpen(false)}
                  className="inline-flex h-9 items-center rounded-lg border border-[#272a34] bg-[#161820] px-4 text-[13px] font-medium text-zinc-300 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingInvite || !inviteForm.email.trim() || (inviteForm.seat_type === "full" && !inviteForm.team_name.trim())}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white px-4 text-[13px] font-semibold text-black hover:bg-zinc-200 disabled:opacity-50"
                >
                  {submittingInvite ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                  {inviteForm.seat_type === "full" ? "Send invite" : "Add notify-only seat"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(confirmRemoveMember)}
        title={confirmRemoveMember ? `Remove ${confirmRemoveMember.email}?` : "Remove team member?"}
        description="They will lose shared access to this Uptime Cron Job workspace and will be detached from all monitor alert notifications."
        confirmLabel="Remove member"
        loading={Boolean(confirmRemoveMember && savingMemberId === confirmRemoveMember.id)}
        onCancel={() => setConfirmRemoveMember(null)}
        onConfirm={executeRemoveMember}
      />
    </>
  );
}

export default function TeamMembersPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#09090b]" />}>
      <TeamMembersPageInner />
    </Suspense>
  );
}
