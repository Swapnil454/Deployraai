export type EnvScope = "frontend" | "backend" | "shared";
export type EnvTargetEnvironment = "production" | "preview" | "development";

export interface EnvVariableItem {
  key: string;
  scope: EnvScope;
  isSecret: boolean;
  environments: EnvTargetEnvironment[];
  isBackendUrlTarget?: boolean;
  isFrontendUrlTarget?: boolean;
  hasValue?: boolean;
  createdAt?: string | null;
  updatedAt?: string | null;
  needsRedeploy?: boolean;
}

export interface ProjectCapabilities {
  frontendPlatform: string;
  backendPlatform: string;
  hasFrontendService: boolean;
  hasBackendService: boolean;
  canSyncFrontend: boolean;
  canSyncBackend: boolean;
  vercelProjectId?: string | null;
  renderServiceId?: string | null;
  railwayProjectId?: string | null;
}

export interface LatestDeploySummary {
  _id: string;
  status: string;
  deploymentUrl?: string | null;
  createdAt?: string | null;
  platform?: string;
}

export interface ProjectEnvGroup {
  _id: string;
  repoName: string;
  repoOwner?: string;
  repoFullName?: string;
  status: string;
  selectedBranch?: string;
  updatedAt?: string;
  capabilities: ProjectCapabilities;
  latestDeployments?: Record<string, LatestDeploySummary>;
  pendingSyncCount?: number;
  variables: EnvVariableItem[];
}

export function formatEnvironmentsLabel(envs?: string[]): string {
  const list = Array.isArray(envs) && envs.length > 0 ? envs : ["production"];
  const labelMap: Record<string, string> = {
    production: "Production",
    preview: "Preview",
    development: "Development",
  };
  const labels = list.map((e) => labelMap[e] || e);
  if (labels.length === 1) return labels[0];
  if (labels.length === 2) return `${labels[0]} and ${labels[1]}`;
  return `${labels.slice(0, -1).join(", ")}, and ${labels[labels.length - 1]}`;
}

export function formatEnvTimestamp(updatedAt?: string | null, createdAt?: string | null, prefix = true): string {
  const target = updatedAt || createdAt;
  if (!target) return "—";
  const d = new Date(target);
  if (Number.isNaN(d.getTime())) return "—";
  const formatted = d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  if (!prefix) return formatted;
  const createdMs = createdAt ? new Date(createdAt).getTime() : 0;
  const updatedMs = updatedAt ? new Date(updatedAt).getTime() : 0;
  const isUpdated = createdMs > 0 && updatedMs - createdMs > 5000;
  return `${isUpdated ? "Updated" : "Added"} ${formatted}`;
}

export function parseDotEnvText(raw: string): { key: string; value: string }[] {
  const results: { key: string; value: string }[] = [];
  const lines = String(raw || "").split(/\r?\n/);

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    const cleaned = trimmed.startsWith("export ") ? trimmed.slice(7).trim() : trimmed;
    const eqIdx = cleaned.indexOf("=");
    if (eqIdx <= 0) continue;

    const key = cleaned.slice(0, eqIdx).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;

    let val = cleaned.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"') && val.length >= 2) ||
      (val.startsWith("'") && val.endsWith("'") && val.length >= 2)
    ) {
      val = val.slice(1, -1);
    }

    if (val.length > 0) {
      results.push({ key, value: val });
    }
  }

  return results;
}
