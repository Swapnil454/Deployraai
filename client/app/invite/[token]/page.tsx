"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { CheckCircle2, Loader2, Shield, UserCheck, XCircle } from "lucide-react";

interface InviteDetails {
  id: string;
  owner_user_id?: string;
  team_name?: string | null;
  email: string;
  name: string | null;
  role: string;
  seat_type: string;
  status: string;
  workspace_owner: string;
}

const API = `${process.env.NEXT_PUBLIC_API_URL || ""}/api`;

export default function AcceptTeamInvitePage() {
  const params = useParams();
  const router = useRouter();
  const token = params.token as string;

  const [invite, setInvite] = useState<InviteDetails | null>(null);
  const [loggedInEmail, setLoggedInEmail] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [accepting, setAccepting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [accepted, setAccepted] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch(`${API}/uptime-cron/invites/${token}`).then(async (r) => {
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.error || "Invitation not found.");
        return d.invite as InviteDetails;
      }),
      fetch(`${API}/auth/me`, { credentials: "include" })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
    ])
      .then(([inv, user]) => {
        if (!active) return;
        setInvite(inv);
        setAccepted(inv.status === "active");
        setLoggedInEmail(user?.email || null);
      })
      .catch((e) => {
        if (!active) return;
        setError(e instanceof Error ? e.message : "Could not load invitation.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [token]);

  const handleAccept = async () => {
    setAccepting(true);
    setError(null);
    try {
      const res = await fetch(`${API}/uptime-cron/invites/${token}/accept`, {
        method: "POST",
        credentials: "include",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not accept invitation.");
      setAccepted(true);
      if (typeof window !== "undefined") {
        window.dispatchEvent(new Event("uptime-workspaces-updated"));
      }
      const targetWorkspace = data.member?.owner_user_id || invite?.owner_user_id || "";
      const targetUrl = targetWorkspace
        ? `/dashboard/uptime-cron?workspace=${encodeURIComponent(targetWorkspace)}`
        : "/dashboard/uptime-cron";
      setTimeout(() => router.push(targetUrl), 900);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Accept failed.");
      setAccepting(false);
    }
  };

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#09090b] text-white">
        <Loader2 className="h-6 w-6 animate-spin text-zinc-500" />
      </main>
    );
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#09090b] px-4 py-12 text-zinc-100">
      <div className="w-full max-w-md rounded-xl border border-[#232630] bg-[#0e1015] p-6 shadow-2xl">
        {error && !invite ? (
          <div className="text-center">
            <XCircle className="mx-auto mb-3 h-9 w-9 text-red-400" />
            <h1 className="text-lg font-semibold text-white">Invalid Invitation</h1>
            <p className="mt-1.5 text-[13px] text-zinc-400">{error}</p>
            <Link
              href="/"
              className="mt-5 inline-flex h-9 items-center rounded-lg bg-white px-4 text-[13px] font-semibold text-black hover:bg-zinc-200"
            >
              Return home
            </Link>
          </div>
        ) : invite && accepted ? (
          <div className="text-center">
            <CheckCircle2 className="mx-auto mb-3 h-9 w-9 text-emerald-400" />
            <h1 className="text-lg font-semibold text-white">Invitation Accepted</h1>
            <p className="mt-1.5 text-[13px] text-zinc-400">
              You have joined{" "}
              <strong className="text-white">
                {invite.team_name ? `Uptime Cron Job (${invite.team_name})` : `${invite.workspace_owner}'s Uptime Monitoring team`}
              </strong>{" "}
              as <span className="capitalize text-zinc-200">{invite.role}</span>.
            </p>
            <Link
              href={
                invite.owner_user_id
                  ? `/dashboard/uptime-cron?workspace=${encodeURIComponent(invite.owner_user_id)}`
                  : "/dashboard/uptime-cron"
              }
              className="mt-5 inline-flex h-9 items-center rounded-lg bg-white px-4 text-[13px] font-semibold text-black hover:bg-zinc-200"
            >
              Go to Workspace
            </Link>
          </div>
        ) : invite ? (
          <div>
            <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-lg bg-[#1c1f28] text-white">
              <UserCheck className="h-5 w-5" />
            </div>
            <h1 className="text-xl font-semibold text-white">You&apos;re invited to collaborate</h1>
            <p className="mt-1.5 text-[13.5px] text-zinc-400">
              <strong className="text-white">{invite.workspace_owner}</strong> invited{" "}
              <span className="font-mono text-zinc-200">{invite.email}</span> to join Uptime Monitoring.
            </p>

            <div className="mt-5 space-y-2 rounded-lg border border-[#222530] bg-[#14161c] p-3.5 text-[12.5px]">
              {invite.team_name && (
                <div className="flex items-center justify-between">
                  <span className="text-zinc-400">Team Name</span>
                  <span className="font-semibold text-white">Uptime Cron Job ({invite.team_name})</span>
                </div>
              )}
              <div className="flex items-center justify-between">
                <span className="text-zinc-400">Seat Type</span>
                <span className="font-medium text-white">Full Team Member</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-zinc-400">Assigned Role</span>
                <span className="inline-flex items-center gap-1 font-medium capitalize text-emerald-400">
                  <Shield className="h-3.5 w-3.5" />
                  {invite.role}
                </span>
              </div>
            </div>

            {error && (
              <div className="mt-4 rounded-lg border border-[#361b1e] bg-[#180e10] px-3.5 py-2.5 text-[12.5px] text-red-300">
                {error}
              </div>
            )}

            {loggedInEmail ? (
              <div className="mt-6 space-y-3">
                <p className="text-[12px] text-zinc-400">
                  Signed in as <span className="font-mono text-zinc-200">{loggedInEmail}</span>
                </p>
                <button
                  type="button"
                  onClick={handleAccept}
                  disabled={accepting}
                  className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-white text-[13.5px] font-semibold text-black hover:bg-zinc-200 disabled:opacity-50"
                >
                  {accepting && <Loader2 className="h-4 w-4 animate-spin" />}
                  Accept Invitation
                </button>
              </div>
            ) : (
              <div className="mt-6 flex flex-col gap-2.5">
                <Link
                  href={`/login?next=${encodeURIComponent(`/invite/${token}`)}`}
                  className="flex h-10 w-full items-center justify-center rounded-lg bg-white text-[13.5px] font-semibold text-black hover:bg-zinc-200"
                >
                  Sign in to accept
                </Link>
                <Link
                  href={`/register?next=${encodeURIComponent(`/invite/${token}`)}`}
                  className="flex h-10 w-full items-center justify-center rounded-lg border border-[#272a34] bg-[#14161c] text-[13px] font-medium text-zinc-200 hover:bg-[#1c1f28]"
                >
                  Create an account
                </Link>
              </div>
            )}
          </div>
        ) : null}
      </div>
    </main>
  );
}
