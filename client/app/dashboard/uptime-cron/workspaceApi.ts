"use client";

export function appendWorkspaceQuery(url: string, workspace?: string | null): string {
  const ws = workspace?.trim();
  if (!ws) return url;
  const separator = url.includes("?") ? "&" : "?";
  return `${url}${separator}workspace=${encodeURIComponent(ws)}`;
}

export function getWorkspaceHeaders(workspace?: string | null): Record<string, string> {
  const ws = workspace?.trim();
  return ws ? { "X-Uptime-Workspace": ws } : {};
}

export function notifyWorkspacesUpdated(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("uptime-workspaces-updated"));
  }
}

export const WORKSPACE_ROLE_LEVEL: Record<string, number> = {
  viewer: 1,
  editor: 2,
  admin: 3,
  owner: 4,
};

export function hasWorkspacePermission(
  role: string | null | undefined,
  minRole: "viewer" | "editor" | "admin" | "owner"
): boolean {
  if (!role) return true; // Personal workspace before role metadata arrives
  return (WORKSPACE_ROLE_LEVEL[role] || 0) >= (WORKSPACE_ROLE_LEVEL[minRole] || 1);
}
