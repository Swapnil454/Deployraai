import mongoose from "mongoose";
import Project from "../models/Project.js";
import Deployment from "../models/Deployment.js";
import { encryptSecret, decryptSecret } from "../utils/encryption.js";
import {
  getVercelToken,
  updateVercelEnvVars,
  getVercelEnvVars,
  deleteVercelEnvVar,
} from "../services/providers/vercel.service.js";
import {
  getRenderToken,
  updateRenderEnvVars,
} from "../services/providers/render.service.js";
import {
  getRailwayToken,
  getProjectEnvironments as getRailwayProjectEnvironments,
  getRailwayProjectServices,
  setRailwayVariables,
} from "../services/providers/railway.service.js";
import {
  triggerFrontendDeployment,
  triggerBackendDeployment,
  triggerFullDeployment,
} from "./deployment.controller.js";

const VALID_SCOPES = new Set(["frontend", "backend", "shared"]);
const VALID_ENVIRONMENTS = new Set(["production", "preview", "development"]);
const KEY_REGEX = /^[A-Za-z_][A-Za-z0-9_]{0,127}$/;
const MAX_VALUE_LEN = 32768;
const MAX_BULK_VARS = 100;

function normalizeScope(raw) {
  const s = String(raw || "").trim().toLowerCase();
  return VALID_SCOPES.has(s) ? s : null;
}

function normalizeEnvironments(raw) {
  if (!Array.isArray(raw) || raw.length === 0) return ["production"];
  const filtered = [...new Set(raw.map((e) => String(e || "").trim().toLowerCase()).filter((e) => VALID_ENVIRONMENTS.has(e)))];
  return filtered.length > 0 ? filtered : ["production"];
}

function validateEnvKey(raw) {
  const key = String(raw || "").trim();
  if (!key || !KEY_REGEX.test(key)) {
    return null;
  }
  return key;
}

function serializeEnvMeta(env, scope, latestServiceDeployAt, projectUpdatedAt) {
  const updatedAt = env.updatedAt || projectUpdatedAt || null;
  const createdAt = env.createdAt || updatedAt || null;
  // Track pending redeploy only when this specific variable was added/edited from now on
  const explicitUpdatedAt = env.updatedAt ? new Date(env.updatedAt).getTime() : 0;
  const latestDeployMs = latestServiceDeployAt ? new Date(latestServiceDeployAt).getTime() : 0;
  const needsRedeploy = Boolean(explicitUpdatedAt > 0 && latestDeployMs > 0 && explicitUpdatedAt > latestDeployMs);

  return {
    key: env.key,
    scope,
    isSecret: env.isSecret !== false,
    environments: normalizeEnvironments(env.environments),
    isBackendUrlTarget: Boolean(env.isBackendUrlTarget),
    isFrontendUrlTarget: Boolean(env.isFrontendUrlTarget),
    hasValue: Boolean(env.valueEncrypted),
    createdAt,
    updatedAt,
    needsRedeploy,
  };
}

function buildProjectCapabilities(project) {
  const cfg = project?.configuration || {};
  const frontendPlatform = cfg.frontendPlatform || "none";
  const backendPlatform = cfg.backendPlatform || "none";

  return {
    frontendPlatform,
    backendPlatform,
    hasFrontendService: frontendPlatform !== "none",
    hasBackendService: backendPlatform !== "none",
    canSyncFrontend: frontendPlatform === "vercel" && Boolean(cfg.vercelProjectId),
    canSyncBackend:
      (backendPlatform === "render" && Boolean(cfg.renderServiceId)) ||
      (backendPlatform === "railway" && Boolean(cfg.railwayProjectId)),
    vercelProjectId: cfg.vercelProjectId || null,
    renderServiceId: cfg.renderServiceId || null,
    railwayProjectId: cfg.railwayProjectId || null,
  };
}

function collectProjectVariables(project, deployByType = {}) {
  const envs = project?.configuration?.envVariables || {};
  const feDeployAt = deployByType.frontend?.createdAt || deployByType.full?.createdAt || null;
  const beDeployAt = deployByType.backend?.createdAt || deployByType.full?.createdAt || null;
  const anyDeployAt =
    feDeployAt && beDeployAt
      ? new Date(Math.min(new Date(feDeployAt).getTime(), new Date(beDeployAt).getTime()))
      : feDeployAt || beDeployAt || null;

  const list = [];
  for (const item of envs.frontend || []) {
    list.push(serializeEnvMeta(item, "frontend", feDeployAt, project.updatedAt));
  }
  for (const item of envs.backend || []) {
    list.push(serializeEnvMeta(item, "backend", beDeployAt, project.updatedAt));
  }
  for (const item of envs.shared || []) {
    list.push(serializeEnvMeta(item, "shared", anyDeployAt, project.updatedAt));
  }

  return list.sort((a, b) => {
    const ta = a.updatedAt ? new Date(a.updatedAt).getTime() : 0;
    const tb = b.updatedAt ? new Date(b.updatedAt).getTime() : 0;
    return tb - ta;
  });
}

function buildMergedVarsForService(project, targetService) {
  const envs = project?.configuration?.envVariables || {};
  const map = new Map();

  for (const item of envs.shared || []) {
    if (!item?.key || !item?.valueEncrypted) continue;
    const val = decryptSecret(item.valueEncrypted);
    if (val === null) continue;
    map.set(item.key, {
      key: item.key,
      value: val,
      isSecret: item.isSecret !== false,
      environments: normalizeEnvironments(item.environments),
    });
  }

  const scoped = targetService === "frontend" ? envs.frontend || [] : envs.backend || [];
  for (const item of scoped) {
    if (!item?.key || !item?.valueEncrypted) continue;
    const val = decryptSecret(item.valueEncrypted);
    if (val === null) continue;
    map.set(item.key, {
      key: item.key,
      value: val,
      isSecret: item.isSecret !== false,
      environments: normalizeEnvironments(item.environments),
    });
  }

  return Array.from(map.values());
}

async function syncProjectScopesToProviders(project, userId, target = "all", keysToDeleteOnFrontend = []) {
  const cfg = project?.configuration || {};
  const results = {};

  const doFrontend = target === "all" || target === "frontend";
  const doBackend = target === "all" || target === "backend";

  if (doFrontend) {
    const fePlatform = cfg.frontendPlatform || "none";
    if (fePlatform === "vercel" && cfg.vercelProjectId) {
      try {
        const token = await getVercelToken(userId);
        if (!token) {
          results.frontend = { status: "skipped", reason: "Vercel account not connected" };
        } else {
          if (keysToDeleteOnFrontend.length > 0) {
            try {
              const existing = await getVercelEnvVars(token, cfg.vercelProjectId);
              const deleteSet = new Set(keysToDeleteOnFrontend);
              for (const remote of existing?.envs || []) {
                if (deleteSet.has(remote.key) && remote.id) {
                  await deleteVercelEnvVar(token, cfg.vercelProjectId, remote.id);
                }
              }
            } catch (delErr) {
              console.warn("[envSync] Vercel env cleanup warning:", delErr.message);
            }
          }
          const feVars = buildMergedVarsForService(project, "frontend");
          if (feVars.length > 0) {
            await updateVercelEnvVars(token, cfg.vercelProjectId, feVars);
          }
          results.frontend = { status: "synced", platform: "vercel", count: feVars.length };
        }
      } catch (err) {
        results.frontend = { status: "error", platform: "vercel", error: err.message };
      }
    } else if (fePlatform !== "none") {
      results.frontend = { status: "skipped", platform: fePlatform, reason: "Service not provisioned on provider yet" };
    }
  }

  if (doBackend) {
    const bePlatform = cfg.backendPlatform || "none";
    if (bePlatform === "render" && cfg.renderServiceId) {
      try {
        const token = await getRenderToken(userId);
        if (!token) {
          results.backend = { status: "skipped", reason: "Render account not connected" };
        } else {
          const beVars = buildMergedVarsForService(project, "backend").map((v) => ({
            key: v.key,
            value: v.value,
          }));
          await updateRenderEnvVars(token, cfg.renderServiceId, beVars);
          results.backend = { status: "synced", platform: "render", count: beVars.length };
        }
      } catch (err) {
        results.backend = { status: "error", platform: "render", error: err.message };
      }
    } else if (bePlatform === "railway" && cfg.railwayProjectId) {
      try {
        const token = await getRailwayToken(userId);
        if (!token) {
          results.backend = { status: "skipped", reason: "Railway account not connected" };
        } else {
          const beVars = buildMergedVarsForService(project, "backend");
          const varsMap = {};
          for (const v of beVars) varsMap[v.key] = v.value;
          const envsRes = await getRailwayProjectEnvironments(token, cfg.railwayProjectId);
          const environmentId = envsRes?.environments?.edges?.[0]?.node?.id;
          const svcsRes = await getRailwayProjectServices(token, cfg.railwayProjectId);
          const serviceId = svcsRes?.project?.services?.edges?.[0]?.node?.id;
          if (!environmentId || !serviceId) {
            results.backend = { status: "skipped", platform: "railway", reason: "No Railway environment/service found" };
          } else {
            await setRailwayVariables(token, cfg.railwayProjectId, environmentId, serviceId, varsMap);
            results.backend = { status: "synced", platform: "railway", count: beVars.length };
          }
        }
      } catch (err) {
        results.backend = { status: "error", platform: "railway", error: err.message };
      }
    } else if (bePlatform !== "none") {
      results.backend = { status: "skipped", platform: bePlatform, reason: "Service not provisioned on provider yet" };
    }
  }

  return results;
}

async function getOwnedProject(projectId, userId) {
  if (!mongoose.Types.ObjectId.isValid(projectId)) {
    return { error: { status: 400, message: "Invalid projectId" } };
  }
  const project = await Project.findOne({ _id: projectId, userId });
  if (!project) {
    return { error: { status: 404, message: "Project not found or access denied" } };
  }
  if (!project.configuration) project.configuration = {};
  if (!project.configuration.envVariables) {
    project.configuration.envVariables = { frontend: [], backend: [], shared: [] };
  }
  for (const s of ["frontend", "backend", "shared"]) {
    if (!Array.isArray(project.configuration.envVariables[s])) {
      project.configuration.envVariables[s] = [];
    }
  }
  return { project };
}

async function fetchLatestDeploymentsMap(projectIds) {
  if (!projectIds || projectIds.length === 0) return new Map();
  const rows = await Deployment.aggregate([
    { $match: { projectId: { $in: projectIds } } },
    { $sort: { createdAt: -1 } },
    {
      $group: {
        _id: { projectId: "$projectId", type: "$type" },
        latestId: { $first: "$_id" },
        status: { $first: "$status" },
        deploymentUrl: { $first: "$deploymentUrl" },
        createdAt: { $first: "$createdAt" },
        platform: { $first: "$platform" },
      },
    },
  ]);

  const map = new Map();
  for (const row of rows) {
    const pid = String(row._id.projectId);
    if (!map.has(pid)) map.set(pid, {});
    map.get(pid)[row._id.type] = {
      _id: row.latestId,
      status: row.status,
      deploymentUrl: row.deploymentUrl || null,
      createdAt: row.createdAt,
      platform: row.platform,
    };
  }
  return map;
}

export const listAllProjectsEnvironments = async (req, res) => {
  try {
    const userId = req.user.userId;
    const projects = await Project.find({ userId })
      .select(
        "repoName repoOwner repoFullName status selectedBranch configuration.frontendPlatform configuration.backendPlatform configuration.vercelProjectId configuration.renderServiceId configuration.railwayProjectId configuration.envVariables updatedAt createdAt"
      )
      .sort({ updatedAt: -1 })
      .lean();

    const deployMap = await fetchLatestDeploymentsMap(projects.map((p) => p._id));

    let totalVariables = 0;
    let totalSecrets = 0;
    let totalConfig = 0;
    let projectsWithPendingSync = 0;

    const projectEntries = projects.map((project) => {
      const deployByType = deployMap.get(String(project._id)) || {};
      const variables = collectProjectVariables(project, deployByType);
      const pendingSyncCount = variables.filter((v) => v.needsRedeploy).length;

      totalVariables += variables.length;
      for (const v of variables) {
        if (v.isSecret) totalSecrets += 1;
        else totalConfig += 1;
      }
      if (pendingSyncCount > 0) projectsWithPendingSync += 1;

      return {
        _id: project._id,
        repoName: project.repoName,
        repoOwner: project.repoOwner,
        repoFullName: project.repoFullName,
        status: project.status,
        selectedBranch: project.selectedBranch,
        updatedAt: project.updatedAt,
        capabilities: buildProjectCapabilities(project),
        latestDeployments: deployByType,
        pendingSyncCount,
        variables,
      };
    });

    res.set("Cache-Control", "no-store");
    res.json({
      summary: {
        totalProjects: projectEntries.length,
        totalVariables,
        totalSecrets,
        totalConfig,
        projectsWithPendingSync,
      },
      projects: projectEntries,
    });
  } catch (error) {
    console.error("[Environments] listAll error:", error.message);
    res.status(500).json({ error: "Failed to load environment variables" });
  }
};

export const getProjectEnvironments = async (req, res) => {
  try {
    const { projectId } = req.params;
    const userId = req.user.userId;
    if (!mongoose.Types.ObjectId.isValid(projectId)) {
      return res.status(400).json({ error: "Invalid projectId" });
    }

    const project = await Project.findOne({ _id: projectId, userId })
      .select(
        "repoName repoOwner repoFullName status selectedBranch configuration.frontendPlatform configuration.backendPlatform configuration.vercelProjectId configuration.renderServiceId configuration.railwayProjectId configuration.envVariables updatedAt createdAt"
      )
      .lean();

    if (!project) {
      return res.status(404).json({ error: "Project not found or access denied" });
    }

    const deployMap = await fetchLatestDeploymentsMap([project._id]);
    const deployByType = deployMap.get(String(project._id)) || {};
    const variables = collectProjectVariables(project, deployByType);

    res.set("Cache-Control", "no-store");
    res.json({
      project: {
        _id: project._id,
        repoName: project.repoName,
        repoOwner: project.repoOwner,
        repoFullName: project.repoFullName,
        status: project.status,
        selectedBranch: project.selectedBranch,
        updatedAt: project.updatedAt,
        capabilities: buildProjectCapabilities(project),
        latestDeployments: deployByType,
      },
      variables,
    });
  } catch (error) {
    console.error("[Environments] getProject error:", error.message);
    res.status(500).json({ error: "Failed to load project environment variables" });
  }
};

export const revealEnvironmentVariable = async (req, res) => {
  try {
    const { projectId } = req.params;
    const scope = normalizeScope(req.body?.scope);
    const key = validateEnvKey(req.body?.key);
    if (!scope || !key) {
      return res.status(400).json({ error: "Valid key and scope are required" });
    }

    const owned = await getOwnedProject(projectId, req.user.userId);
    if (owned.error) return res.status(owned.error.status).json({ error: owned.error.message });
    const { project } = owned;

    const item = project.configuration.envVariables[scope].find((e) => e.key === key);
    if (!item) {
      return res.status(404).json({ error: `Variable ${key} not found in ${scope}` });
    }

    const decrypted = decryptSecret(item.valueEncrypted);
    if (decrypted === null) {
      return res.status(422).json({ error: "Unable to decrypt variable value (key mismatch or corrupted)" });
    }

    res.set("Cache-Control", "no-store");
    res.json({
      key: item.key,
      scope,
      value: decrypted,
      isSecret: item.isSecret !== false,
      environments: normalizeEnvironments(item.environments),
    });
  } catch (error) {
    console.error("[Environments] reveal error:", error.message);
    res.status(500).json({ error: "Failed to reveal environment variable" });
  }
};

export const exportProjectEnvFile = async (req, res) => {
  try {
    const { projectId } = req.params;
    const scopeFilter = req.body?.scope && req.body.scope !== "all" ? normalizeScope(req.body.scope) : null;
    if (req.body?.scope && req.body.scope !== "all" && !scopeFilter) {
      return res.status(400).json({ error: "Invalid scope filter" });
    }

    const owned = await getOwnedProject(projectId, req.user.userId);
    if (owned.error) return res.status(owned.error.status).json({ error: owned.error.message });
    const { project } = owned;

    const scopesToRead = scopeFilter ? [scopeFilter] : ["shared", "frontend", "backend"];
    const lines = [`# Environment variables for ${project.repoFullName || project.repoName}`];

    for (const scope of scopesToRead) {
      const items = project.configuration.envVariables[scope] || [];
      if (items.length === 0) continue;
      lines.push(`\n# [${scope.toUpperCase()}]`);
      for (const item of items) {
        const val = decryptSecret(item.valueEncrypted);
        if (val === null) continue;
        const needsQuotes = /[\s"'#]/.test(val);
        const formatted = needsQuotes ? JSON.stringify(val) : val;
        lines.push(`${item.key}=${formatted}`);
      }
    }

    res.set("Cache-Control", "no-store");
    res.json({
      filename: `${project.repoName || "project"}.env`,
      content: lines.join("\n") + "\n",
    });
  } catch (error) {
    console.error("[Environments] export error:", error.message);
    res.status(500).json({ error: "Failed to export .env file" });
  }
};

export const createOrImportEnvironmentVariables = async (req, res) => {
  try {
    const { projectId } = req.params;
    const owned = await getOwnedProject(projectId, req.user.userId);
    if (owned.error) return res.status(owned.error.status).json({ error: owned.error.message });
    const { project } = owned;

    const overwriteExisting = Boolean(req.body?.overwriteExisting);
    const syncToProvider = Boolean(req.body?.syncToProvider);

    const rawItems = Array.isArray(req.body?.variables) ? req.body.variables : [req.body];
    if (rawItems.length === 0 || rawItems.length > MAX_BULK_VARS) {
      return res.status(400).json({ error: `Provide between 1 and ${MAX_BULK_VARS} variables` });
    }

    const now = new Date();
    const touchedScopes = new Set();
    let addedCount = 0;
    let updatedCount = 0;

    for (const raw of rawItems) {
      const key = validateEnvKey(raw?.key);
      if (!key) {
        return res.status(400).json({ error: `Invalid variable key "${raw?.key || ""}". Use letters, numbers, and underscores only.` });
      }
      const scope = normalizeScope(raw?.scope || req.body?.defaultScope || "frontend");
      if (!scope) {
        return res.status(400).json({ error: `Invalid scope "${raw?.scope}". Must be frontend, backend, or shared.` });
      }
      if (typeof raw?.value !== "string" || raw.value.length === 0) {
        return res.status(400).json({ error: `Value is required for ${key}` });
      }
      if (raw.value.length > MAX_VALUE_LEN) {
        return res.status(400).json({ error: `Value for ${key} exceeds ${MAX_VALUE_LEN} characters` });
      }

      const list = project.configuration.envVariables[scope];
      const existingIdx = list.findIndex((e) => e.key === key);
      if (existingIdx !== -1 && !overwriteExisting && Array.isArray(req.body?.variables) === false) {
        return res.status(409).json({ error: `Variable ${key} already exists in ${scope}` });
      }

      const encrypted = encryptSecret(raw.value);
      const entry = {
        key,
        valueEncrypted: encrypted,
        isSecret: raw?.isSecret !== undefined ? Boolean(raw.isSecret) : true,
        environments: normalizeEnvironments(raw?.environments || req.body?.defaultEnvironments),
        isBackendUrlTarget: Boolean(raw?.isBackendUrlTarget),
        isFrontendUrlTarget: Boolean(raw?.isFrontendUrlTarget),
        createdAt: existingIdx !== -1 ? (list[existingIdx].createdAt || now) : now,
        updatedAt: now,
      };

      if (existingIdx !== -1) {
        if (overwriteExisting) {
          list[existingIdx] = entry;
          updatedCount += 1;
          touchedScopes.add(scope);
        }
      } else {
        list.push(entry);
        addedCount += 1;
        touchedScopes.add(scope);
      }
    }

    project.markModified("configuration.envVariables");
    await project.save();

    let syncResult = null;
    if (syncToProvider && touchedScopes.size > 0) {
      const target =
        touchedScopes.has("shared") || (touchedScopes.has("frontend") && touchedScopes.has("backend"))
          ? "all"
          : touchedScopes.has("frontend")
            ? "frontend"
            : "backend";
      syncResult = await syncProjectScopesToProviders(project, req.user.userId, target);
    }

    res.status(201).json({
      success: true,
      addedCount,
      updatedCount,
      syncResult,
    });
  } catch (error) {
    console.error("[Environments] create error:", error.message);
    res.status(500).json({ error: "Failed to save environment variable(s)" });
  }
};

export const updateEnvironmentVariable = async (req, res) => {
  try {
    const { projectId } = req.params;
    const originalScope = normalizeScope(req.body?.originalScope || req.body?.scope);
    const originalKey = validateEnvKey(req.body?.originalKey || req.body?.key);
    const nextScope = normalizeScope(req.body?.scope || originalScope);
    const nextKey = validateEnvKey(req.body?.key || originalKey);

    if (!originalScope || !originalKey || !nextScope || !nextKey) {
      return res.status(400).json({ error: "Valid key and scope are required" });
    }

    const owned = await getOwnedProject(projectId, req.user.userId);
    if (owned.error) return res.status(owned.error.status).json({ error: owned.error.message });
    const { project } = owned;

    const sourceList = project.configuration.envVariables[originalScope];
    const sourceIdx = sourceList.findIndex((e) => e.key === originalKey);
    if (sourceIdx === -1) {
      return res.status(404).json({ error: `Variable ${originalKey} not found in ${originalScope}` });
    }

    const existing = sourceList[sourceIdx];
    let nextEncrypted = existing.valueEncrypted;
    if (typeof req.body?.value === "string" && req.body.value.length > 0) {
      if (req.body.value.length > MAX_VALUE_LEN) {
        return res.status(400).json({ error: `Value exceeds ${MAX_VALUE_LEN} characters` });
      }
      nextEncrypted = encryptSecret(req.body.value);
    }

    const destList = project.configuration.envVariables[nextScope];
    if (originalScope !== nextScope || originalKey !== nextKey) {
      const collision = destList.find((e) => e.key === nextKey);
      if (collision) {
        return res.status(409).json({ error: `Variable ${nextKey} already exists in ${nextScope}` });
      }
    }

    const updatedEntry = {
      key: nextKey,
      valueEncrypted: nextEncrypted,
      isSecret: req.body?.isSecret !== undefined ? Boolean(req.body.isSecret) : existing.isSecret !== false,
      environments:
        req.body?.environments !== undefined
          ? normalizeEnvironments(req.body.environments)
          : normalizeEnvironments(existing.environments),
      isBackendUrlTarget:
        req.body?.isBackendUrlTarget !== undefined ? Boolean(req.body.isBackendUrlTarget) : Boolean(existing.isBackendUrlTarget),
      isFrontendUrlTarget:
        req.body?.isFrontendUrlTarget !== undefined ? Boolean(req.body.isFrontendUrlTarget) : Boolean(existing.isFrontendUrlTarget),
      createdAt: existing.createdAt || new Date(),
      updatedAt: new Date(),
    };

    if (originalScope === nextScope) {
      sourceList[sourceIdx] = updatedEntry;
    } else {
      sourceList.splice(sourceIdx, 1);
      destList.push(updatedEntry);
    }

    project.markModified("configuration.envVariables");
    await project.save();

    let syncResult = null;
    if (req.body?.syncToProvider) {
      const keysToDeleteOnFrontend = [];
      if ((originalScope === "frontend" || originalScope === "shared") && (originalKey !== nextKey || nextScope === "backend")) {
        keysToDeleteOnFrontend.push(originalKey);
      }
      const target =
        originalScope === "shared" || nextScope === "shared" || originalScope !== nextScope
          ? "all"
          : nextScope;
      syncResult = await syncProjectScopesToProviders(project, req.user.userId, target, keysToDeleteOnFrontend);
    }

    res.json({ success: true, syncResult });
  } catch (error) {
    console.error("[Environments] update error:", error.message);
    res.status(500).json({ error: "Failed to update environment variable" });
  }
};

export const deleteEnvironmentVariable = async (req, res) => {
  try {
    const { projectId } = req.params;
    const scope = normalizeScope(req.body?.scope || req.query?.scope);
    const key = validateEnvKey(req.body?.key || req.query?.key);
    const syncToProvider = req.body?.syncToProvider !== undefined ? Boolean(req.body.syncToProvider) : req.query?.syncToProvider === "true";

    if (!scope || !key) {
      return res.status(400).json({ error: "Valid key and scope are required" });
    }

    const owned = await getOwnedProject(projectId, req.user.userId);
    if (owned.error) return res.status(owned.error.status).json({ error: owned.error.message });
    const { project } = owned;

    const list = project.configuration.envVariables[scope];
    const idx = list.findIndex((e) => e.key === key);
    if (idx === -1) {
      return res.status(404).json({ error: `Variable ${key} not found in ${scope}` });
    }

    list.splice(idx, 1);
    project.markModified("configuration.envVariables");
    await project.save();

    let syncResult = null;
    if (syncToProvider) {
      const keysToDeleteOnFrontend = scope === "frontend" || scope === "shared" ? [key] : [];
      const target = scope === "shared" ? "all" : scope;
      syncResult = await syncProjectScopesToProviders(project, req.user.userId, target, keysToDeleteOnFrontend);
    }

    res.json({ success: true, syncResult });
  } catch (error) {
    console.error("[Environments] delete error:", error.message);
    res.status(500).json({ error: "Failed to delete environment variable" });
  }
};

export const syncEnvironmentVariablesToProvider = async (req, res) => {
  try {
    const { projectId } = req.params;
    const target = ["frontend", "backend", "all"].includes(req.body?.target) ? req.body.target : "all";
    const owned = await getOwnedProject(projectId, req.user.userId);
    if (owned.error) return res.status(owned.error.status).json({ error: owned.error.message });

    const syncResult = await syncProjectScopesToProviders(owned.project, req.user.userId, target);
    res.json({ success: true, syncResult });
  } catch (error) {
    console.error("[Environments] sync error:", error.message);
    res.status(500).json({ error: "Failed to sync environment variables to provider" });
  }
};

export const redeployWithEnvironmentVariables = async (req, res) => {
  try {
    const { projectId } = req.params;
    const requestedTarget = ["frontend", "backend", "all", "auto"].includes(req.body?.target) ? req.body.target : "auto";

    const owned = await getOwnedProject(projectId, req.user.userId);
    if (owned.error) return res.status(owned.error.status).json({ error: owned.error.message });
    const { project } = owned;

    if (project.status !== "configured") {
      return res.status(400).json({ error: "Project is not fully configured yet. Configure deployment settings first." });
    }

    const hasFe = project.configuration.frontendPlatform && project.configuration.frontendPlatform !== "none";
    const hasBe = project.configuration.backendPlatform && project.configuration.backendPlatform !== "none";

    let resolvedTarget = requestedTarget;
    if (requestedTarget === "auto" || requestedTarget === "all") {
      if (hasFe && hasBe) resolvedTarget = "all";
      else if (hasFe) resolvedTarget = "frontend";
      else if (hasBe) resolvedTarget = "backend";
      else {
        return res.status(400).json({ error: "No frontend or backend deployment platform configured on this project." });
      }
    }

    req.body = { ...(req.body || {}), triggerReason: "env_update" };

    if (resolvedTarget === "all") {
      return triggerFullDeployment(req, res);
    }
    if (resolvedTarget === "frontend") {
      return triggerFrontendDeployment(req, res);
    }
    return triggerBackendDeployment(req, res);
  } catch (error) {
    console.error("[Environments] redeploy error:", error.message);
    res.status(500).json({ error: "Failed to trigger redeployment" });
  }
};
