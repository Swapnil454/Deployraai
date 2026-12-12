"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useSearchParams } from "next/navigation";
import { appendWorkspaceQuery, hasWorkspacePermission } from "../workspaceApi";
import ConfirmModal from "../ConfirmModal";
import {
  Bell,
  Check,
  ChevronDown,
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

const ROLE_OPTIONS: { value: Exclude<MemberRole, "notify_only">; label: string; description: string }[] = [
  { value: "admin", label: "Admin", description: "Full control: create/delete monitors, publish pages & team" },
  { value: "editor", label: "Editor", description: "Edit & pause monitors, maintenance, draft status pages" },
  { value: "viewer", label: "Viewer", description: "Read-only access across Uptime Cron Job" },
];

function formatScheduleSummary(delaySec: number, repeatSec: number) {
  const delayText = DELAY_OPTIONS.find((o) => o.value === delaySec)?.label || `Wait ${Math.round(delaySec / 60)}m`;
  const repeatText = REPEAT_OPTIONS.find((o) => o.value === repeatSec)?.label || `Every ${Math.round(repeatSec / 60)}m`;
  return `${delayText}, ${repeatText.toLowerCase()}`;
}

interface CustomSelectOption {
  value: string;
  label: string;
  description?: string;
}

function CustomSelect({
  ariaLabel,
  value,
  options,
  disabled,
  prefix,
  onChange,
  buttonClassName = "",
  minMenuWidth = 170,
}: {
  ariaLabel?: string;
  value: string;
  options: CustomSelectOption[];
  disabled?: boolean;
  prefix?: string;
  onChange: (val: string) => void;
  buttonClassName?: string;
  minMenuWidth?: number;
}) {
  const [open, setOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number; width: number; placeAbove: boolean } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const selected = options.find((o) => o.value === value);

  const updatePosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const width = Math.max(rect.width, minMenuWidth);
    const left = Math.max(12, Math.min(rect.left, window.innerWidth - width - 12));
    const spaceBelow = window.innerHeight - rect.bottom;
    const placeAbove = spaceBelow < 220 && rect.top > 220;
    setMenuPos({
      top: placeAbove ? rect.top - 6 : rect.bottom + 6,
      left,
      width,
      placeAbove,
    });
  }, [minMenuWidth]);

  useEffect(() => {
    if (!open) return;
    updatePosition();
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const handleScrollOrResize = () => updatePosition();

    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    window.addEventListener("resize", handleScrollOrResize);
    window.addEventListener("scroll", handleScrollOrResize, true);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
      window.removeEventListener("resize", handleScrollOrResize);
      window.removeEventListener("scroll", handleScrollOrResize, true);
    };
  }, [open, updatePosition]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => !disabled && setOpen((o) => !o)}
        className={`inline-flex h-9 items-center justify-between gap-2.5 rounded-lg border border-zinc-600/85 bg-[#23232a] px-3 text-[13.5px] font-medium text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] transition-colors hover:border-zinc-500 hover:bg-[#2a2a33] focus:border-zinc-400 focus:outline-none disabled:cursor-not-allowed disabled:opacity-55 ${buttonClassName}`}
      >
        <span className="truncate">
          {prefix ? <span className="text-zinc-400">{prefix} </span> : null}
          {selected?.label ?? value}
        </span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-zinc-400 transition-transform duration-150 ${open ? "rotate-180 text-white" : ""}`} />
      </button>

      {open &&
        menuPos &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={menuRef}
            role="listbox"
            aria-label={ariaLabel}
            style={{
              position: "fixed",
              top: menuPos.top,
              left: menuPos.left,
              minWidth: menuPos.width,
              maxWidth: "min(340px, calc(100vw - 24px))",
              transform: menuPos.placeAbove ? "translateY(-100%)" : undefined,
            }}
            className="z-[120] overflow-hidden rounded-xl border border-zinc-700 bg-[#1c1c22] p-1.5 shadow-[0_20px_48px_rgba(0,0,0,0.88)]"
          >
            <div className="max-h-64 space-y-0.5 overflow-y-auto">
              {options.map((opt) => {
                const active = opt.value === value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    aria-selected={active}
                    onClick={() => {
                      setOpen(false);
                      if (opt.value !== value) onChange(opt.value);
                    }}
                    className={`flex w-full items-start justify-between gap-3 rounded-lg px-3 py-2 text-left transition-colors ${
                      active ? "bg-[#2c2c36] text-white" : "text-zinc-300 hover:bg-[#25252e] hover:text-white"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className={`text-[13.5px] ${active ? "font-semibold text-white" : "font-medium"}`}>
                        {opt.label}
                      </div>
                      {opt.description && (
                        <p className="mt-0.5 text-xs leading-snug text-zinc-400">{opt.description}</p>
                      )}
                    </div>
                    {active && <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />}
                  </button>
                );
              })}
            </div>
          </div>,
          document.body
        )}
    </>
  );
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
      <main className="w-full flex-auto shrink-0 bg-black px-6 py-7 pb-16 text-zinc-100 lg:px-10">
        <div className="mx-auto w-full max-w-7xl space-y-6">
          {/* Header */}
          <header className="flex flex-col justify-between gap-4 border-b border-zinc-800 pb-6 md:flex-row md:items-end">
            <div>
              <p className="mb-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-zinc-400">
                {workspaceTeamName ? `Uptime Cron Job (${workspaceTeamName}) · ${workspaceRole}` : "Uptime Monitoring"}
              </p>
              <h1 className="flex items-center gap-3 text-[28px] font-bold tracking-tight text-white sm:text-3xl">
                <span className="grid h-10 w-10 place-items-center rounded-xl border border-zinc-700/80 bg-gradient-to-b from-[#232329] to-[#16161a] text-zinc-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]">
                  <Users className="h-5 w-5" />
                </span>
                <span>Team members</span>
                {loading && <Loader2 className="h-5 w-5 animate-spin text-zinc-400" />}
              </h1>
              <p className="mt-2.5 text-[15px] leading-relaxed text-zinc-400">
                Invite teammates with role-based login access or add notify-only seats with custom alert routing &amp; escalation.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={loadTeam}
                title="Refresh"
                className="grid h-10 w-10 place-items-center rounded-lg border border-zinc-600/80 bg-[#23232a] text-zinc-200 transition-colors hover:border-zinc-500 hover:bg-[#2c2c35] hover:text-white"
              >
                <RefreshCw className="h-4 w-4" />
              </button>
              {canManageTeam && (
                <button
                  type="button"
                  onClick={() => {
                    setInviteError(null);
                    setInviteOpen(true);
                  }}
                  className="inline-flex h-10 items-center gap-2 rounded-lg bg-white px-4 text-sm font-semibold text-black transition-colors hover:bg-zinc-200"
                >
                  <UserPlus className="h-4 w-4" />
                  <span>Invite team member</span>
                </button>
              )}
            </div>
          </header>

          {/* Notice Banner (Invite Link / Feedback) */}
          {bannerNotice && (
            <div className="flex flex-col justify-between gap-3 rounded-xl border border-zinc-700/80 border-l-2 border-l-emerald-500 bg-[#151817] px-4 py-3.5 sm:flex-row sm:items-center">
              <div className="min-w-0">
                <p className="text-sm font-medium text-emerald-300">{bannerNotice.text}</p>
                {bannerNotice.inviteUrl && (
                  <p className="mt-1 truncate text-[13px] text-zinc-300">{bannerNotice.inviteUrl}</p>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {bannerNotice.inviteUrl && (
                  <button
                    type="button"
                    onClick={() => handleCopyInvite(bannerNotice.inviteUrl!, "banner")}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-600 bg-[#272730] px-3.5 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#32323d]"
                  >
                    {copiedId === "banner" ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
                    {copiedId === "banner" ? "Copied link" : "Copy invite link"}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setBannerNotice(null)}
                  className="rounded p-1.5 text-zinc-400 hover:text-white"
                  aria-label="Dismiss notice"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-zinc-700/80 border-l-2 border-l-red-500 bg-[#191314] px-4 py-3.5 text-sm text-red-300">
              {error}
            </div>
          )}

          {/* Solid KPI Boxes */}
          <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4">
            {[
              { label: "Total Seats", value: members.length + 1, color: "text-white", dot: "bg-zinc-400" },
              { label: "Full Members", value: fullCount + 1, color: "text-emerald-400", dot: "bg-emerald-500" },
              { label: "Notify-Only Seats", value: notifyOnlyCount, color: "text-white", dot: "bg-zinc-300" },
              { label: "Pending Invites", value: pendingCount, color: pendingCount > 0 ? "text-amber-400" : "text-zinc-300", dot: pendingCount > 0 ? "bg-amber-400" : "bg-zinc-600" },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-xl border border-zinc-700/75 bg-gradient-to-b from-[#202026] via-[#18181c] to-[#131317] px-5 py-4 shadow-[0_10px_24px_-12px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.08)] transition-colors hover:border-zinc-600"
              >
                <div className="flex items-center gap-2 text-[13px] font-medium text-zinc-300">
                  <span className={`h-2 w-2 rounded-full ${stat.dot}`} />
                  <span>{stat.label}</span>
                </div>
                <div className={`mt-2.5 text-3xl font-bold tracking-tight tabular-nums ${stat.color}`}>{stat.value}</div>
              </div>
            ))}
          </div>

          {/* Search & Seat Filter Toolbar */}
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <label className="flex h-10 w-full max-w-md items-center gap-2.5 rounded-lg border border-zinc-700/80 bg-[#18181b] px-3.5 focus-within:border-zinc-500">
              <Search className="h-4 w-4 shrink-0 text-zinc-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search teammates by email or name…"
                className="w-full bg-transparent text-sm text-white placeholder-zinc-500 outline-none"
              />
            </label>

            <div className="inline-flex h-10 items-center rounded-lg border border-zinc-700/80 bg-[#1a1a20] p-1 text-[13.5px]">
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
                  className={`rounded-md px-3.5 py-1.5 font-medium transition-colors ${
                    seatFilter === tab.key
                      ? "bg-[#2d2d37] text-white shadow-sm"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Panel 1: Team Directory & Seat Access */}
          <section className="overflow-hidden rounded-xl border border-zinc-700/75 bg-[#161619] shadow-[0_12px_28px_-14px_rgba(0,0,0,0.9),inset_0_1px_0_rgba(255,255,255,0.06)]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-700/75 bg-[#202026] px-6 py-4">
              <div>
                <h2 className="text-base font-semibold text-white">Team directory &amp; access roles</h2>
                <p className="mt-1 text-[13.5px] text-zinc-400">
                  Full members get their own login credentials. Notify-only seats receive alerts without dashboard login.
                </p>
              </div>
              <span className="rounded-lg border border-zinc-600/80 bg-[#282832] px-3 py-1 text-xs font-semibold text-zinc-100">
                {members.length + 1} seats
              </span>
            </div>

            <div className="overflow-x-auto">
              <div className="min-w-[840px] divide-y divide-zinc-800/90">
                {/* Column header */}
                <div className="grid grid-cols-[minmax(240px,1.4fr)_150px_155px_155px_190px] items-center gap-4 bg-[#1a1a1f] px-6 py-3 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  <span>Member</span>
                  <span>Seat Type</span>
                  <span>Role</span>
                  <span>Status</span>
                  <span className="text-right">Actions</span>
                </div>

                {/* Workspace Owner Row */}
                {ownerInfo && (
                  <div className="grid grid-cols-[minmax(240px,1.4fr)_150px_155px_155px_190px] items-center gap-4 px-6 py-4 text-sm">
                    <div className="flex min-w-0 items-center gap-3.5">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-zinc-600/80 bg-[#282832] text-sm font-semibold text-white">
                        {(ownerInfo.name || "W").charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-[15px] font-semibold text-white">{ownerInfo.name}</p>
                        <p className="truncate text-[13px] text-zinc-400">{ownerInfo.email || "Primary account"}</p>
                      </div>
                    </div>
                    <div>
                      <span className="inline-flex items-center rounded-lg border border-zinc-600/80 bg-[#272730] px-3 py-1 text-[13px] font-medium text-zinc-100">
                        Full member
                      </span>
                    </div>
                    <div>
                      <span className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-600/80 bg-[#23232a] px-3 py-1.5 text-[13.5px] font-medium text-white">
                        <Shield className="h-4 w-4 text-emerald-400" />
                        Owner
                      </span>
                    </div>
                    <div>
                      <span className="inline-flex items-center gap-2 rounded-lg border border-[#24593c] bg-[#153624] px-3 py-1 text-[13px] font-semibold text-emerald-300">
                        <span className="h-2 w-2 rounded-full bg-emerald-400" />
                        Active
                      </span>
                    </div>
                    <div className="text-right text-[13px] font-medium text-zinc-400">Account owner</div>
                  </div>
                )}

                {filteredMembers.length === 0 && !loading ? (
                  <div className="px-6 py-12 text-center text-sm text-zinc-400">
                    {members.length === 0
                      ? "No teammates invited yet. Click Invite team member above to add Full or Notify-only seats."
                      : "No teammates match the current filter."}
                  </div>
                ) : (
                  filteredMembers.map((m) => (
                    <div
                      key={m.id}
                      className="grid grid-cols-[minmax(240px,1.4fr)_150px_155px_155px_190px] items-center gap-4 px-6 py-4 text-sm transition-colors hover:bg-[#1d1d22]"
                    >
                      <div className="flex min-w-0 items-center gap-3.5">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-zinc-600/80 bg-[#282832] text-sm font-semibold text-white">
                          {(m.name || m.email).charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="truncate text-[15px] font-semibold text-white">{m.name || m.email.split("@")[0]}</p>
                            {m.team_name && (
                              <span className="rounded-md border border-zinc-600/80 bg-[#272730] px-2.5 py-0.5 text-xs font-medium text-zinc-200">
                                {m.team_name}
                              </span>
                            )}
                          </div>
                          <p className="truncate text-[13px] text-zinc-400">{m.email}</p>
                        </div>
                      </div>

                      <div>
                        <span
                          className={`inline-flex items-center rounded-lg border px-3 py-1 text-[13px] font-medium ${
                            m.seat_type === "full"
                              ? "border-zinc-600/80 bg-[#272730] text-zinc-100"
                              : "border-zinc-600/80 bg-[#202028] text-zinc-200"
                          }`}
                        >
                          {m.seat_type === "full" ? "Full member" : "Notify-only"}
                        </span>
                      </div>

                      <div>
                        {m.seat_type === "full" ? (
                          <CustomSelect
                            ariaLabel={`Role for ${m.email}`}
                            value={m.role}
                            disabled={!canManageTeam || savingMemberId === m.id}
                            options={ROLE_OPTIONS.map((r) => ({ value: r.value, label: r.label }))}
                            onChange={(val) => patchMember(m.id, { role: val as MemberRole })}
                            buttonClassName="min-w-[116px]"
                            minMenuWidth={150}
                          />
                        ) : (
                          <span className="inline-flex items-center rounded-lg border border-zinc-700 bg-[#1e1e24] px-3 py-1 text-[13px] font-medium text-zinc-300">
                            Alerts only
                          </span>
                        )}
                      </div>

                      <div>
                        {m.status === "active" ? (
                          <span className="inline-flex items-center gap-2 rounded-lg border border-[#24593c] bg-[#153624] px-3 py-1 text-[13px] font-semibold text-emerald-300">
                            <span className="h-2 w-2 rounded-full bg-emerald-400" />
                            Active
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-2 rounded-lg border border-[#5c431d] bg-[#362812] px-3 py-1 text-[13px] font-semibold text-amber-300">
                            <span className="h-2 w-2 rounded-full bg-amber-400" />
                            Pending invite
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-end gap-2">
                        {canManageTeam ? (
                          <>
                            {m.status === "pending" && m.invite_url && (
                              <button
                                type="button"
                                onClick={() => handleCopyInvite(m.invite_url!, m.id)}
                                title="Copy invite link"
                                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-600/80 bg-[#272730] px-3 text-[13px] font-medium text-white hover:bg-[#32323d]"
                              >
                                {copiedId === m.id ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                                {copiedId === m.id ? "Copied" : "Copy"}
                              </button>
                            )}
                            {m.status === "pending" && m.seat_type === "full" && (
                              <button
                                type="button"
                                onClick={() => handleResendInvite(m.id)}
                                disabled={savingMemberId === m.id}
                                title="Resend invite"
                                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-600/80 bg-[#272730] px-3 text-[13px] font-medium text-white hover:bg-[#32323d] disabled:opacity-50"
                              >
                                <Send className="h-3.5 w-3.5" />
                                Resend
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleRemoveMember(m)}
                              disabled={savingMemberId === m.id}
                              title="Remove member"
                              aria-label={`Remove ${m.email}`}
                              className="grid h-9 w-9 place-items-center rounded-lg border border-red-500 bg-red-600 text-white transition-colors hover:bg-red-500 disabled:opacity-50"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </>
                        ) : (
                          <span className="text-[13px] text-zinc-500">Admin only</span>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </section>

          {/* Panel 2: Notify Team Members (Per-Person Alert Routing & Escalation) */}
          <section className="overflow-hidden rounded-xl border border-zinc-700/75 bg-[#161619] shadow-[0_12px_28px_-14px_rgba(0,0,0,0.9),inset_0_1px_0_rgba(255,255,255,0.06)]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-700/75 bg-[#202026] px-6 py-4">
              <div>
                <h2 className="flex items-center gap-2 text-base font-semibold text-white">
                  <Bell className="h-4 w-4 text-zinc-300" />
                  <span>Notify team members (Alert routing &amp; escalation)</span>
                </h2>
                <p className="mt-1 text-[13.5px] text-zinc-400">
                  Configure per-person alert channels (Email, SMS, Voice call, Push) plus escalation delay &amp; repeat intervals.
                </p>
              </div>
              <span className="rounded-lg border border-zinc-600/80 bg-[#282832] px-3 py-1 text-xs font-semibold text-zinc-100">
                Per-person escalation
              </span>
            </div>

            {filteredMembers.length === 0 ? (
              <div className="px-6 py-12 text-center text-sm text-zinc-400">
                Invite a team member or add a notify-only seat to configure per-person alert channels and escalation delays.
              </div>
            ) : (
              <div className="divide-y divide-zinc-800/90">
                {filteredMembers.map((m) => (
                  <div key={m.id} className="space-y-4 px-6 py-5 transition-colors hover:bg-[#1a1a1f]">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3.5">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-zinc-600/80 bg-[#282832] text-sm font-semibold text-white">
                          {(m.name || m.email).charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="truncate text-[15px] font-semibold text-white">
                              {m.name || m.email.split("@")[0]}
                            </span>
                            <span className="rounded-md border border-zinc-600/80 bg-[#272730] px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide text-zinc-100">
                              {m.seat_type === "full" ? m.role : "notify-only"}
                            </span>
                          </div>
                          <p className="truncate text-[13px] text-zinc-400">{m.email}</p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="rounded-lg border border-zinc-600/80 bg-[#272730] px-3 py-1.5 text-[13px] font-medium text-zinc-100">
                          {formatScheduleSummary(m.delay_seconds, m.repeat_interval_seconds)}
                        </span>
                        <CustomSelect
                          ariaLabel={`Alert delay for ${m.email}`}
                          prefix="Delay:"
                          value={String(m.delay_seconds)}
                          disabled={!canManageTeam || savingMemberId === m.id}
                          options={DELAY_OPTIONS.map((opt) => ({ value: String(opt.value), label: opt.label }))}
                          onChange={(val) => patchMember(m.id, { delay_seconds: Number(val) })}
                          minMenuWidth={165}
                        />
                        <CustomSelect
                          ariaLabel={`Repeat interval for ${m.email}`}
                          prefix="Repeat:"
                          value={String(m.repeat_interval_seconds)}
                          disabled={!canManageTeam || savingMemberId === m.id}
                          options={REPEAT_OPTIONS.map((opt) => ({ value: String(opt.value), label: opt.label }))}
                          onChange={(val) => patchMember(m.id, { repeat_interval_seconds: Number(val) })}
                          minMenuWidth={165}
                        />
                      </div>
                    </div>

                    {/* 4 Channel Controls */}
                    <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
                      {/* Email */}
                      <label
                        className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors ${
                          m.email_enabled
                            ? "border-zinc-600/85 bg-[#202026]"
                            : "border-zinc-700/75 bg-[#1b1b20] hover:border-zinc-600"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={m.email_enabled}
                          disabled={!canManageTeam || savingMemberId === m.id}
                          onChange={(e) => patchMember(m.id, { email_enabled: e.target.checked })}
                          className="mt-0.5 h-4 w-4 accent-white"
                        />
                        <div className="min-w-0">
                          <span className="flex items-center gap-2 text-sm font-semibold text-white">
                            <Mail className="h-4 w-4 text-zinc-400" />
                            E-mail
                          </span>
                          <span className="mt-1.5 block truncate text-[13px] text-zinc-300">{m.email}</span>
                        </div>
                      </label>

                      {/* SMS */}
                      <div
                        className={`rounded-xl border p-4 transition-colors ${
                          m.sms_enabled
                            ? "border-zinc-600/85 bg-[#202026]"
                            : "border-zinc-700/75 bg-[#1b1b20]"
                        }`}
                      >
                        <label className="flex cursor-pointer items-center justify-between gap-2">
                          <span className="flex items-center gap-2 text-sm font-semibold text-white">
                            <Phone className="h-4 w-4 text-zinc-400" />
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
                          className="mt-2.5 h-9 w-full rounded-lg border border-zinc-700 bg-[#111114] px-3 text-[13px] text-white placeholder-zinc-500 outline-none focus:border-zinc-500"
                        />
                      </div>

                      {/* Voice Call */}
                      <div
                        className={`rounded-xl border p-4 transition-colors ${
                          m.voice_enabled
                            ? "border-zinc-600/85 bg-[#202026]"
                            : "border-zinc-700/75 bg-[#1b1b20]"
                        }`}
                      >
                        <label className="flex cursor-pointer items-center justify-between gap-2">
                          <span className="flex items-center gap-2 text-sm font-semibold text-white">
                            <PhoneCall className="h-4 w-4 text-zinc-400" />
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
                        <p className="mt-2.5 text-[13px] text-zinc-300">
                          {m.phone ? `Calls ${m.phone}` : <span className="text-zinc-500">Add phone in SMS field</span>}
                        </p>
                      </div>

                      {/* Push / Webhook */}
                      <div
                        className={`rounded-xl border p-4 transition-colors ${
                          m.push_enabled
                            ? "border-zinc-600/85 bg-[#202026]"
                            : "border-zinc-700/75 bg-[#1b1b20]"
                        }`}
                      >
                        <label className="flex cursor-pointer items-center justify-between gap-2">
                          <span className="flex items-center gap-2 text-sm font-semibold text-white">
                            <Smartphone className="h-4 w-4 text-zinc-400" />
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
                          className="mt-2.5 h-9 w-full rounded-lg border border-zinc-700 bg-[#111114] px-3 text-[13px] text-white placeholder-zinc-500 outline-none focus:border-zinc-500"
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
            <section className="overflow-hidden rounded-xl border border-zinc-700/75 bg-[#161619] shadow-[0_12px_28px_-14px_rgba(0,0,0,0.9),inset_0_1px_0_rgba(255,255,255,0.06)]">
              <div className="border-b border-zinc-700/75 bg-[#202026] px-6 py-4">
                <h2 className="text-base font-semibold text-white">Workspaces you joined</h2>
              </div>
              <div className="divide-y divide-zinc-800/90">
                {joinedWorkspaces.map((jw) => (
                  <div key={jw.id} className="flex items-center justify-between px-6 py-4 text-sm">
                    <div>
                      <p className="text-[15px] font-semibold text-white">Workspace {jw.owner_user_id}</p>
                      <p className="mt-0.5 text-[13px] text-zinc-400">
                        Role: <span className="capitalize text-zinc-200">{jw.role}</span> &middot; Member email: {jw.email}
                      </p>
                    </div>
                    <span className="rounded-lg border border-[#24593c] bg-[#153624] px-3 py-1 text-[13px] font-semibold text-emerald-300">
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-xl overflow-hidden rounded-xl border border-zinc-700/80 bg-[#18181b] shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-700/80 bg-[#202026] px-6 py-4">
              <div>
                <h2 className="text-lg font-semibold text-white">Invite team member</h2>
                <p className="mt-0.5 text-[13px] text-zinc-400">
                  Add a teammate with workspace login or create a notify-only alert recipient.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInviteOpen(false)}
                className="grid h-9 w-9 place-items-center rounded-lg bg-[#2a2a32] text-zinc-300 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleInviteSubmit} className="max-h-[80vh] space-y-5 overflow-y-auto p-6">
              {inviteError && (
                <div className="rounded-lg border border-[#361b1e] bg-[#180e10] px-4 py-3 text-[13.5px] text-red-300">
                  {inviteError}
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1.5 block text-[13.5px] font-medium text-zinc-300">
                    Email address <span className="text-red-400">*</span>
                  </span>
                  <input
                    required
                    type="email"
                    value={inviteForm.email}
                    onChange={(e) => setInviteForm((f) => ({ ...f, email: e.target.value }))}
                    placeholder="teammate@company.com"
                    className="h-10 w-full rounded-lg border border-zinc-700 bg-[#111114] px-3.5 text-sm text-white placeholder-zinc-500 outline-none focus:border-zinc-500"
                  />
                </label>

                <label className="block">
                  <span className="mb-1.5 block text-[13.5px] font-medium text-zinc-300">
                    Name / Label
                  </span>
                  <input
                    type="text"
                    value={inviteForm.name}
                    onChange={(e) => setInviteForm((f) => ({ ...f, name: e.target.value }))}
                    placeholder="e.g. Sarah Chen (SRE)"
                    className="h-10 w-full rounded-lg border border-zinc-700 bg-[#111114] px-3.5 text-sm text-white placeholder-zinc-500 outline-none focus:border-zinc-500"
                  />
                </label>
              </div>

              {/* Seat Type Selector */}
              <div>
                <span className="mb-2 block text-[13.5px] font-medium text-zinc-300">Access Type</span>
                <div className="grid gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setInviteForm((f) => ({ ...f, seat_type: "full" }))}
                    className={`rounded-lg border p-4 text-left transition-colors ${
                      inviteForm.seat_type === "full"
                        ? "border-white bg-[#25252c]"
                        : "border-zinc-700/80 bg-[#141417] hover:border-zinc-600"
                    }`}
                  >
                    <div className="text-sm font-semibold text-white">Full team member</div>
                    <p className="mt-1 text-[13px] leading-snug text-zinc-400">
                      Gets own login via invite link to view or manage monitors &amp; incidents.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setInviteForm((f) => ({ ...f, seat_type: "notify_only" }))}
                    className={`rounded-lg border p-4 text-left transition-colors ${
                      inviteForm.seat_type === "notify_only"
                        ? "border-white bg-[#25252c]"
                        : "border-zinc-700/80 bg-[#141417] hover:border-zinc-600"
                    }`}
                  >
                    <div className="text-sm font-semibold text-white">Notify-only seat</div>
                    <p className="mt-1 text-[13px] leading-snug text-zinc-400">
                      Receives downtime &amp; recovery alerts without account login access.
                    </p>
                  </button>
                </div>
              </div>

              {/* Team Name & Role selector when Full */}
              {inviteForm.seat_type === "full" && (
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block">
                    <span className="mb-1.5 block text-[13.5px] font-medium text-zinc-300">
                      Team Name <span className="text-red-400">*</span>
                    </span>
                    <input
                      required
                      type="text"
                      maxLength={60}
                      value={inviteForm.team_name}
                      onChange={(e) => setInviteForm((f) => ({ ...f, team_name: e.target.value }))}
                      placeholder="e.g. Core SRE, Production Ops"
                      className="h-10 w-full rounded-lg border border-zinc-700 bg-[#111114] px-3.5 text-sm text-white placeholder-zinc-500 outline-none focus:border-zinc-500"
                    />
                    <span className="mt-1.5 block text-xs text-zinc-400">
                      Shown in their sidebar as Uptime Cron Job ({inviteForm.team_name.trim() || "Team Name"})
                    </span>
                  </label>

                  <div className="block">
                    <span className="mb-1.5 block text-[13.5px] font-medium text-zinc-300">Workspace Role</span>
                    <CustomSelect
                      ariaLabel="Workspace Role"
                      value={inviteForm.role}
                      options={ROLE_OPTIONS}
                      onChange={(val) =>
                        setInviteForm((f) => ({
                          ...f,
                          role: val as Exclude<MemberRole, "notify_only">,
                        }))
                      }
                      buttonClassName="h-10 w-full px-3.5 text-sm"
                      minMenuWidth={280}
                    />
                  </div>
                </div>
              )}

              {/* Alert Routing Defaults */}
              <div className="space-y-3 rounded-lg border border-zinc-700/80 bg-[#202026] p-4">
                <p className="text-[13.5px] font-semibold text-zinc-200">Alert channels &amp; escalation schedule</p>
                <div className="grid grid-cols-2 gap-2.5 text-[13.5px]">
                  {[
                    { key: "email_enabled" as const, label: "E-mail alerts" },
                    { key: "sms_enabled" as const, label: "SMS message" },
                    { key: "voice_enabled" as const, label: "Voice call" },
                    { key: "push_enabled" as const, label: "Push / Webhook" },
                  ].map((ch) => (
                    <label key={ch.key} className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-zinc-700 bg-[#18181b] px-3 py-2.5 text-zinc-200">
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
                    <span className="mb-1.5 block text-[13px] font-medium text-zinc-300">
                      Phone Number (for SMS / Voice) <span className="text-red-400">*</span>
                    </span>
                    <input
                      type="tel"
                      required
                      value={inviteForm.phone}
                      onChange={(e) => setInviteForm((f) => ({ ...f, phone: e.target.value }))}
                      placeholder="+1 555 010 9988"
                      className="h-10 w-full rounded-lg border border-zinc-700 bg-[#111114] px-3.5 text-sm text-white placeholder-zinc-500 outline-none focus:border-zinc-500"
                    />
                  </label>
                )}

                {inviteForm.push_enabled && (
                  <label className="block">
                    <span className="mb-1.5 block text-[13px] font-medium text-zinc-300">
                      Push / Webhook URL
                    </span>
                    <input
                      type="url"
                      value={inviteForm.push_webhook_url}
                      onChange={(e) => setInviteForm((f) => ({ ...f, push_webhook_url: e.target.value }))}
                      placeholder="https://hooks.slack.com/services/..."
                      className="h-10 w-full rounded-lg border border-zinc-700 bg-[#111114] px-3.5 text-sm text-white placeholder-zinc-500 outline-none focus:border-zinc-500"
                    />
                  </label>
                )}

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="block">
                    <span className="mb-1.5 block text-[13px] font-medium text-zinc-300">Escalation delay</span>
                    <CustomSelect
                      ariaLabel="Escalation delay"
                      value={String(inviteForm.delay_seconds)}
                      options={DELAY_OPTIONS.map((o) => ({ value: String(o.value), label: o.label }))}
                      onChange={(val) => setInviteForm((f) => ({ ...f, delay_seconds: Number(val) }))}
                      buttonClassName="h-10 w-full px-3.5 text-sm"
                      minMenuWidth={200}
                    />
                  </div>

                  <div className="block">
                    <span className="mb-1.5 block text-[13px] font-medium text-zinc-300">Repeat interval</span>
                    <CustomSelect
                      ariaLabel="Repeat interval"
                      value={String(inviteForm.repeat_interval_seconds)}
                      options={REPEAT_OPTIONS.map((o) => ({ value: String(o.value), label: o.label }))}
                      onChange={(val) => setInviteForm((f) => ({ ...f, repeat_interval_seconds: Number(val) }))}
                      buttonClassName="h-10 w-full px-3.5 text-sm"
                      minMenuWidth={200}
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-zinc-700/80 pt-4">
                <button
                  type="button"
                  onClick={() => setInviteOpen(false)}
                  className="inline-flex h-10 items-center rounded-lg border border-zinc-600/80 bg-[#272730] px-4 text-sm font-semibold text-white hover:bg-[#32323d]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingInvite || !inviteForm.email.trim() || (inviteForm.seat_type === "full" && !inviteForm.team_name.trim())}
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-white px-4 text-sm font-semibold text-black hover:bg-zinc-200 disabled:opacity-50"
                >
                  {submittingInvite ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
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
    <Suspense fallback={<div className="min-h-screen bg-black" />}>
      <TeamMembersPageInner />
    </Suspense>
  );
}
