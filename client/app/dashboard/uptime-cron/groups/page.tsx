"use client";

import { FormEvent, Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Folder, FolderPlus, Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { appendWorkspaceQuery, hasWorkspacePermission } from "../workspaceApi";
import ConfirmModal from "../ConfirmModal";

type UptimeGroup = { id: string; name: string; monitor_count?: number };
const uptimeApi = `${process.env.NEXT_PUBLIC_API_URL || ""}/api/uptime-cron`;

function UptimeGroupsPageInner() {
  const searchParams = useSearchParams();
  const workspaceId = searchParams?.get("workspace") || null;

  const [groups, setGroups] = useState<UptimeGroup[]>([]);
  const [workspaceRole, setWorkspaceRole] = useState<string>("owner");
  const [workspaceTeamName, setWorkspaceTeamName] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [confirmDeleteGroup, setConfirmDeleteGroup] = useState<UptimeGroup | null>(null);
  const [deletingGroup, setDeletingGroup] = useState(false);

  const canAdmin = hasWorkspacePermission(workspaceRole, "admin");

  useEffect(() => {
    let active = true;
    void fetch(appendWorkspaceQuery(`${uptimeApi}/groups`, workspaceId), { credentials: "include" })
      .then(async (response) => response.ok ? response.json() : Promise.reject(new Error("Could not load monitor groups.")))
      .then((data: { groups: UptimeGroup[]; workspace_role?: string; workspace_team_name?: string | null }) => {
        if (!active) return;
        setGroups(data.groups);
        if (data.workspace_role) setWorkspaceRole(data.workspace_role);
        setWorkspaceTeamName(data.workspace_team_name || null);
      })
      .catch((loadError: Error) => active && setError(loadError.message))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [workspaceId]);

  async function createGroup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim() || !canAdmin) return;
    setSaving(true);
    setError("");
    try {
      const response = await fetch(appendWorkspaceQuery(`${uptimeApi}/groups`, workspaceId), {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim() }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not create group.");
      setGroups((current) =>
        current.some((group) => group.id === data.group.id) ? current : [...current, data.group]
      );
      setName("");
      toast.success(`Created group "${data.group.name}"`);
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : "Could not create group.");
    } finally {
      setSaving(false);
    }
  }

  async function executeDeleteGroup() {
    if (!confirmDeleteGroup || !canAdmin || deletingGroup) return;
    setDeletingGroup(true);
    setError("");
    try {
      const res = await fetch(
        appendWorkspaceQuery(`${uptimeApi}/groups/${confirmDeleteGroup.id}`, workspaceId),
        { method: "DELETE", credentials: "include" }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not delete group.");
      setGroups((prev) => prev.filter((g) => g.id !== confirmDeleteGroup.id));
      toast.success(`Deleted group "${confirmDeleteGroup.name}"`);
      setConfirmDeleteGroup(null);
    } catch (delErr) {
      const msg = delErr instanceof Error ? delErr.message : "Could not delete group.";
      setError(msg);
      toast.error(msg);
    } finally {
      setDeletingGroup(false);
    }
  }

  return (
    <main className="w-full flex-auto shrink-0 bg-black px-6 py-7 text-zinc-100 lg:px-10">
      <div className="mx-auto w-full max-w-7xl">
        <header className="border-b border-zinc-800 pb-6">
          <p className="mb-1.5 text-[11px] font-medium uppercase tracking-[0.16em] text-zinc-400">
            {workspaceTeamName ? `Uptime Cron Job (${workspaceTeamName}) · ${workspaceRole}` : "Uptime Monitoring"}
          </p>
          <h1 className="flex items-center gap-3 text-2xl font-semibold tracking-tight text-white">
            <span className="grid h-9 w-9 place-items-center rounded-lg border border-zinc-700/80 bg-[#18181b] text-zinc-100 shadow-sm">
              <FolderPlus className="h-4 w-4" />
            </span>
            <span>Monitor groups</span>
            {loading && <Loader2 className="h-4 w-4 animate-spin text-zinc-400" />}
          </h1>
          <p className="mt-2 text-[13.5px] text-zinc-400">
            Organise monitors into logical folders and assign checks to the right group.
          </p>
        </header>

        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          <section className="overflow-hidden rounded-xl border border-zinc-700/75 bg-[#161619] shadow-sm">
            <div className="flex items-center justify-between border-b border-zinc-700/75 bg-[#202025] px-5 py-3.5 text-[13px] font-semibold text-zinc-100">
              <span>Your groups</span>
              <span className="font-mono text-[11.5px] font-normal text-zinc-400">
                {groups.length} total
              </span>
            </div>
            <div className="divide-y divide-zinc-800/90">
              {groups.map((group) => {
                const isDefault = group.name === "Monitors (default)";
                const count = group.monitor_count ?? 0;
                return (
                  <div
                    key={group.id}
                    className="flex items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-[#1f1f24]"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-zinc-700/80 bg-[#202025] text-emerald-400">
                        <Folder className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate text-[13.5px] font-medium text-zinc-100">
                            {group.name}
                          </span>
                          {isDefault && (
                            <span className="rounded bg-[#242429] px-1.5 py-0.5 font-mono text-[10px] uppercase text-zinc-300">
                              Default
                            </span>
                          )}
                        </div>
                        <p className="text-[11.5px] text-zinc-400">
                          {count} monitor{count === 1 ? "" : "s"}
                        </p>
                      </div>
                    </div>

                    {canAdmin && !isDefault && (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteGroup(group)}
                        className="inline-flex h-7.5 shrink-0 items-center gap-1.5 rounded-md bg-red-600 px-2.5 text-[11.5px] font-semibold text-white transition-colors hover:bg-red-500"
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>Delete</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {canAdmin && (
            <form
              onSubmit={createGroup}
              className="self-start rounded-xl border border-zinc-700/75 bg-[#18181b] p-5 shadow-sm"
            >
              <h2 className="text-[15px] font-semibold text-white">Add group</h2>
              <p className="mt-1.5 text-[12.5px] leading-relaxed text-zinc-400">
                Groups are stored in your Uptime workspace and appear in the Create &amp; Edit Monitor forms.
              </p>
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="e.g. Production APIs"
                className="mt-4 h-10 w-full rounded-lg border border-zinc-700 bg-[#111114] px-3 text-[13px] text-white outline-none placeholder:text-zinc-500 focus:border-zinc-500"
              />
              {error && <p className="mt-2.5 text-[12px] text-rose-400">{error}</p>}
              <button
                disabled={saving || !name.trim()}
                className="mt-3.5 inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg bg-white text-[13px] font-semibold text-black transition-colors hover:bg-zinc-200 disabled:opacity-50"
              >
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                <span>{saving ? "Creating…" : "Create group"}</span>
              </button>
            </form>
          )}
        </div>
      </div>

      <ConfirmModal
        open={Boolean(confirmDeleteGroup)}
        title={confirmDeleteGroup ? `Delete "${confirmDeleteGroup.name}"?` : "Delete group?"}
        description={
          confirmDeleteGroup && (confirmDeleteGroup.monitor_count ?? 0) > 0
            ? `This deletes the group "${confirmDeleteGroup.name}". Its ${confirmDeleteGroup.monitor_count} monitor(s) will not be deleted and will move to Ungrouped.`
            : "This deletes the group permanently. You can recreate a group with the same name anytime."
        }
        confirmLabel="Delete group"
        loading={deletingGroup}
        onCancel={() => setConfirmDeleteGroup(null)}
        onConfirm={executeDeleteGroup}
      />
    </main>
  );
}

export default function UptimeGroupsPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-black" />}>
      <UptimeGroupsPageInner />
    </Suspense>
  );
}
