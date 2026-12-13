import crypto from "crypto";
import path from "path";
import pLimit from "p-limit";
import { ModalClient } from "modal";
import Project from "../models/Project.js";
import SandboxInstance from "../models/SandboxInstance.js";
import SandboxSnapshot from "../models/SandboxSnapshot.js";
import { resolveGithubTokenForUser, extractOwnerAndRepo } from "./agentReviewEngine.service.js";
import { decryptSecret } from "../utils/encryption.js";

export const SANDBOX_LIMITS = {
  MAX_ACTIVE_PER_USER: 3,
  MAX_SNAPSHOTS_PER_USER: 20,
  MIN_CPU: 0.25,
  MAX_CPU: 2,
  MIN_MEMORY_MIB: 256,
  MAX_MEMORY_MIB: 2048,
  MIN_TIMEOUT_MS: 60_000,
  DEFAULT_TIMEOUT_MS: 600_000,
  MAX_TIMEOUT_MS: 1_800_000,
  DEFAULT_IDLE_TIMEOUT_MS: 300_000,
  MAX_EXEC_TIMEOUT_MS: 180_000,
  MAX_OUTPUT_CHARS: 65_536,
  MAX_FILE_BYTES: 524_288,
  MAX_PORTS: 5,
  MAX_EXEC_LOGS_STORED: 30,
};

export const SANDBOX_TEMPLATES = {
  node22: {
    id: "node22",
    label: "Node.js 22 (Debian Bookworm)",
    image: "node:22-bookworm",
    description: "Node.js 22 LTS, npm, npx, git, curl, bash",
  },
  python312: {
    id: "python312",
    label: "Python 3.12 (Debian Bookworm)",
    image: "python:3.12-bookworm",
    description: "Python 3.12, pip, venv, git, curl, bash",
  },
  "fullstack-agent": {
    id: "fullstack-agent",
    label: "Coding Agent Workspace (Node 22 + CLI Tools)",
    image: "node:22-bookworm",
    description: "Ready for Claude Code, OpenAI Codex CLI, or OpenCode CLI",
  },
};

const AGENT_CLI_PACKAGES = {
  claude: { pkg: "@anthropic-ai/claude-code", bin: "claude", label: "Claude Code" },
  codex: { pkg: "@openai/codex", bin: "codex", label: "OpenAI Codex CLI" },
  opencode: { pkg: "opencode-ai", bin: "opencode", label: "OpenCode" },
};

const MODAL_APP_NAME = process.env.MODAL_SANDBOX_APP_NAME || "deployai-sandboxes";
const statusSyncLimit = pLimit(3);

let cachedModalState = {
  client: null,
  fingerprint: "",
  app: null,
};

let cachedStats = {
  fetchedAt: 0,
  data: null,
};

export function isModalConfigured() {
  return Boolean(
    process.env.MODAL_TOKEN_ID &&
      process.env.MODAL_TOKEN_ID.trim() &&
      process.env.MODAL_TOKEN_SECRET &&
      process.env.MODAL_TOKEN_SECRET.trim()
  );
}

export function getModalClient() {
  if (!isModalConfigured()) {
    throw new Error(
      "Modal Sandbox runtime is not configured. Add MODAL_TOKEN_ID and MODAL_TOKEN_SECRET to server environment."
    );
  }
  const tokenId = process.env.MODAL_TOKEN_ID.trim();
  const tokenSecret = process.env.MODAL_TOKEN_SECRET.trim();
  const fingerprint = crypto
    .createHash("sha256")
    .update(`${tokenId}:${tokenSecret}`)
    .digest("hex");

  if (!cachedModalState.client || cachedModalState.fingerprint !== fingerprint) {
    cachedModalState = {
      client: new ModalClient({
        tokenId,
        tokenSecret,
        timeoutMs: 25_000,
        maxRetries: 2,
      }),
      fingerprint,
      app: null,
    };
  }
  return cachedModalState.client;
}

export async function getSandboxApp() {
  const modal = getModalClient();
  if (!cachedModalState.app) {
    cachedModalState.app = await modal.apps.fromName(MODAL_APP_NAME, {
      createIfMissing: true,
    });
  }
  return cachedModalState.app;
}

export function sanitizePosixPath(inputPath, defaultPath = "/workspace") {
  const raw = String(inputPath || "").replace(/\0/g, "").trim();
  if (!raw) return defaultPath;
  const normalized = path.posix.resolve("/workspace", raw.replace(/\\/g, "/"));
  return normalized;
}

export function clampNumber(value, min, max, fallback) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

export function sanitizePorts(portsInput) {
  if (!Array.isArray(portsInput)) return [];
  const valid = [];
  const seen = new Set();
  for (const p of portsInput) {
    const port = Number.parseInt(String(p), 10);
    if (Number.isInteger(port) && port >= 1024 && port <= 65535 && !seen.has(port)) {
      seen.add(port);
      valid.push(port);
      if (valid.length >= SANDBOX_LIMITS.MAX_PORTS) break;
    }
  }
  return valid;
}

function redactSecrets(text, secretValues = []) {
  let out = String(text || "");
  for (const secret of secretValues) {
    if (secret && typeof secret === "string" && secret.length >= 8) {
      out = out.split(secret).join("[REDACTED]");
    }
  }
  if (process.env.MODAL_TOKEN_SECRET) {
    out = out.split(process.env.MODAL_TOKEN_SECRET).join("[REDACTED]");
  }
  return out;
}

async function consumeTextStream(readable, maxChars, onChunk, secretsToRedact = []) {
  if (!readable) return "";
  const reader = readable.getReader();
  let collected = "";
  let truncated = false;

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value === undefined || value === null) continue;
      const chunkStr = redactSecrets(
        typeof value === "string" ? value : Buffer.from(value).toString("utf8"),
        secretsToRedact
      );
      if (onChunk) {
        try {
          onChunk(chunkStr);
        } catch {}
      }
      if (!truncated) {
        if (collected.length + chunkStr.length > maxChars) {
          const remaining = Math.max(0, maxChars - collected.length);
          collected += chunkStr.slice(0, remaining) + "\n...[output truncated at 64 KB limit]";
          truncated = true;
          // Cancel upstream stream early so runaway commands cannot exhaust server memory
          await reader.cancel().catch(() => {});
          break;
        } else {
          collected += chunkStr;
        }
      }
    }
  } catch (err) {
    const msg = err?.message || "Stream read error";
    if (!collected.includes(msg)) {
      collected += `\n[stream notice: ${msg}]`;
    }
  } finally {
    try {
      reader.releaseLock();
    } catch {}
  }

  return collected;
}

function formatTunnelRecord(tunnelsMap) {
  if (!tunnelsMap || typeof tunnelsMap !== "object") return [];
  const entries = [];
  for (const [portKey, tunnelObj] of Object.entries(tunnelsMap)) {
    const port = Number(portKey);
    const url = tunnelObj?.url || (tunnelObj?.host ? `https://${tunnelObj.host}` : "");
    if (Number.isInteger(port) && url && url.startsWith("https://")) {
      entries.push({ port, url });
    }
  }
  return entries.sort((a, b) => a.port - b.port);
}

const RESERVED_ENV_KEYS = new Set([
  "MODAL_TOKEN_ID",
  "MODAL_TOKEN_SECRET",
  "JWT_SECRET",
  "MONGO_URI",
  "DATABASE_URL",
  "UPTIMER_DB",
  "CLICKHOUSE_URL",
  "INGESTOR_JWT_SECRET",
  "SERVER_SECRET_KEY",
  "CREDENTIAL_ENCRYPTION_KEY",
  "ADMIN_SECRET",
]);

function sanitizeUserEnvMap(envObj) {
  if (!envObj || typeof envObj !== "object" || Array.isArray(envObj)) return {};
  const clean = {};
  let count = 0;
  for (const [rawKey, rawVal] of Object.entries(envObj)) {
    const key = String(rawKey || "").trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(key)) continue;
    if (RESERVED_ENV_KEYS.has(key.toUpperCase())) continue;
    const val = String(rawVal ?? "");
    if (val.length > 8192) continue;
    clean[key] = val;
    count += 1;
    if (count >= 40) break;
  }
  return clean;
}

export async function getModalOverviewStats() {
  if (!isModalConfigured()) {
    return {
      configured: false,
      appName: MODAL_APP_NAME,
      stats24h: null,
    };
  }
  const now = Date.now();
  if (cachedStats.data && now - cachedStats.fetchedAt < 30_000) {
    return cachedStats.data;
  }
  try {
    const app = await getSandboxApp();
    const until = new Date();
    const since = new Date(until.getTime() - 24 * 60 * 60 * 1000);
    const appStats = await app.stats({ since, until });

    let costUsd = 0;
    const costByResource = {};
    try {
      for await (const group of app.sandboxes.stats({ since, until })) {
        costUsd += Number.parseFloat(group.cost || "0") || 0;
        if (group.costByResource) {
          for (const [k, v] of Object.entries(group.costByResource)) {
            costByResource[k] = (costByResource[k] || 0) + (Number.parseFloat(v) || 0);
          }
        }
      }
    } catch {
      // Optional cost breakdown API may lag on brand-new apps
    }

    const result = {
      configured: true,
      appName: MODAL_APP_NAME,
      stats24h: {
        totalSandboxes: appStats?.sandboxes?.total ?? 0,
        liveSandboxes: appStats?.sandboxes?.live ?? 0,
        finishedSandboxes: appStats?.sandboxes?.finished ?? 0,
        estimatedCostUsd: Number(costUsd.toFixed(6)),
        costByResource,
      },
    };
    cachedStats = { fetchedAt: now, data: result };
    return result;
  } catch (err) {
    return {
      configured: true,
      appName: MODAL_APP_NAME,
      stats24h: null,
      warning: err?.message || "Unable to fetch Modal stats",
    };
  }
}

export async function createIsolatedSandbox(userId, options = {}) {
  if (!isModalConfigured()) {
    throw new Error("Modal Sandbox runtime is not configured on the server.");
  }

  const activeCount = await SandboxInstance.countDocuments({
    userId,
    status: { $in: ["creating", "running"] },
  });
  if (activeCount >= SANDBOX_LIMITS.MAX_ACTIVE_PER_USER) {
    throw new Error(
      `Concurrent sandbox limit reached (${SANDBOX_LIMITS.MAX_ACTIVE_PER_USER} active max). Terminate an active sandbox before starting another.`
    );
  }

  const workloadType = ["coding-agent", "my-code", "ai-code"].includes(options.workloadType)
    ? options.workloadType
    : "my-code";
  const agentTool =
    workloadType === "coding-agent" && ["claude", "codex", "opencode"].includes(options.agentTool)
      ? options.agentTool
      : "none";

  const runtime = options.runtime === "vm" ? "vm" : "gvisor";
  const cpu = clampNumber(options.cpu, SANDBOX_LIMITS.MIN_CPU, SANDBOX_LIMITS.MAX_CPU, 1);
  const memoryMiB = Math.round(
    clampNumber(options.memoryMiB, SANDBOX_LIMITS.MIN_MEMORY_MIB, SANDBOX_LIMITS.MAX_MEMORY_MIB, 1024)
  );
  const timeoutMs = Math.round(
    clampNumber(
      Number(options.timeoutMinutes || 10) * 60_000,
      SANDBOX_LIMITS.MIN_TIMEOUT_MS,
      SANDBOX_LIMITS.MAX_TIMEOUT_MS,
      SANDBOX_LIMITS.DEFAULT_TIMEOUT_MS
    )
  );
  const idleTimeoutMs = SANDBOX_LIMITS.DEFAULT_IDLE_TIMEOUT_MS;

  // Enforce network isolation strictly for "ai-code" preset by default
  const blockNetwork =
    workloadType === "ai-code" ? true : Boolean(options.blockNetwork);

  const exposedPorts = blockNetwork ? [] : sanitizePorts(options.ports);

  let templateKey = SANDBOX_TEMPLATES[options.template] ? options.template : "node22";

  let snapshotDoc = null;
  if (options.snapshotId) {
    snapshotDoc = await SandboxSnapshot.findOne({
      _id: options.snapshotId,
      userId,
      status: "ready",
    });
    if (!snapshotDoc) {
      throw new Error("Selected snapshot not found or no longer available.");
    }
    templateKey = "custom-snapshot";
  }

  let projectDoc = null;
  let repoOwner = "";
  let repoName = "";
  let repoFullName = "";
  let branch = "";

  if (options.projectId) {
    projectDoc = await Project.findOne({ _id: options.projectId, userId });
    if (!projectDoc) {
      throw new Error("Project not found or access denied.");
    }
    const extracted = extractOwnerAndRepo(projectDoc);
    repoOwner = extracted.owner || "";
    repoName = extracted.repo || "";
    repoFullName =
      repoOwner && repoName ? `${repoOwner}/${repoName}` : projectDoc.repoFullName || "";
    branch = String(options.branch || projectDoc.selectedBranch || projectDoc.defaultBranch || "main").trim();
    if (!/^[a-zA-Z0-9_./-]{1,120}$/.test(branch)) {
      throw new Error("Invalid branch name format.");
    }
  }

  const customEnv = sanitizeUserEnvMap(options.env);
  if (options.injectProjectEnv && projectDoc && !blockNetwork) {
    const scopeVars = [
      ...(projectDoc.configuration?.envVariables?.shared || []),
      ...(projectDoc.configuration?.envVariables?.backend || []),
      ...(projectDoc.configuration?.envVariables?.frontend || []),
    ];
    for (const v of scopeVars) {
      if (!v?.key || RESERVED_ENV_KEYS.has(v.key.toUpperCase())) continue;
      if (Array.isArray(v.environments) && !v.environments.includes("development") && !v.environments.includes("preview")) {
        continue;
      }
      const decrypted = v.valueEncrypted ? decryptSecret(v.valueEncrypted) : "";
      if (decrypted && Object.keys(customEnv).length < 40) {
        customEnv[v.key] = decrypted;
      }
    }
  }

  const modal = getModalClient();
  const app = await getSandboxApp();

  let image;
  let baseImageLabel;
  if (snapshotDoc) {
    image = await modal.images.fromId(snapshotDoc.modalImageId);
    baseImageLabel = `snapshot:${snapshotDoc.modalImageId}`;
  } else {
    baseImageLabel = SANDBOX_TEMPLATES[templateKey].image;
    image = modal.images.fromRegistry(baseImageLabel);
  }

  const displayName =
    String(options.name || "").trim().slice(0, 64) ||
    (projectDoc
      ? `${projectDoc.repoName}-${workloadType}`
      : `sandbox-${crypto.randomBytes(3).toString("hex")}`);

  let modalSandbox;
  try {
    modalSandbox = await modal.sandboxes.create(app, image, {
      cpu,
      memoryMiB,
      runtime,
      timeoutMs,
      idleTimeoutMs,
      workdir: "/workspace",
      blockNetwork,
      ...(exposedPorts.length > 0 ? { encryptedPorts: exposedPorts } : {}),
      ...(Object.keys(customEnv).length > 0 ? { env: customEnv } : {}),
      tags: {
        deployai_user: String(userId),
        workload: workloadType,
        ...(projectDoc ? { project: String(projectDoc._id) } : {}),
      },
    });
  } catch (err) {
    throw new Error(`Modal provisioning failed: ${err?.message || "Unknown error"}`);
  }

  const now = new Date();
  const doc = await SandboxInstance.create({
    userId,
    projectId: projectDoc ? projectDoc._id : undefined,
    name: displayName,
    workloadType,
    agentTool,
    template: templateKey,
    baseImage: baseImageLabel,
    sourceSnapshotId: snapshotDoc ? snapshotDoc._id : undefined,
    provider: "modal",
    modalSandboxId: modalSandbox.sandboxId,
    modalAppName: MODAL_APP_NAME,
    runtime,
    cpu,
    memoryMiB,
    blockNetwork,
    exposedPorts,
    workdir: "/workspace",
    repoFullName,
    branch,
    status: "running",
    idleTimeoutMs,
    lastActivityAt: now,
    expiresAt: new Date(now.getTime() + timeoutMs),
  });

  try {
    // Wait until container is ready
    await modalSandbox.waitUntilReady(45_000);

    // Ensure workspace directory exists
    await runSetupCommand(modalSandbox, "mkdir -p /workspace", doc);

    // Clone project repository if selected & outbound network permitted
    if (projectDoc && repoOwner && repoName && !blockNetwork) {
      let ghToken = "";
      try {
        ghToken = await resolveGithubTokenForUser(userId);
      } catch {}

      const cleanUrl = `https://github.com/${repoOwner}/${repoName}.git`;
      const cloneCmd = ghToken
        ? `rm -rf /workspace/repo && GIT_TERMINAL_PROMPT=0 git clone --depth 1 --branch '${branch}' "https://x-access-token:\${GH_CLONE_TOKEN}@github.com/${repoOwner}/${repoName}.git" /workspace/repo && git -C /workspace/repo remote set-url origin "${cleanUrl}"`
        : `rm -rf /workspace/repo && GIT_TERMINAL_PROMPT=0 git clone --depth 1 --branch '${branch}' "${cleanUrl}" /workspace/repo`;

      await runSetupCommand(
        modalSandbox,
        cloneCmd,
        doc,
        ghToken ? { env: { GH_CLONE_TOKEN: ghToken }, secretsToRedact: [ghToken] } : {}
      );
      doc.workdir = "/workspace/repo";
    }

    // Install selected coding agent CLI globally if Node/npm is present in the image
    if (workloadType === "coding-agent" && agentTool !== "none" && !blockNetwork && !snapshotDoc) {
      const cliSpec = AGENT_CLI_PACKAGES[agentTool];
      if (cliSpec) {
        await runSetupCommand(
          modalSandbox,
          `if command -v npm >/dev/null 2>&1; then command -v ${cliSpec.bin} >/dev/null 2>&1 || npm install -g --no-audit --no-fund ${cliSpec.pkg}; else echo "DeployAI Built-in Agent ready (npm CLI unavailable in base Python image)"; fi`,
          doc
        );
      }
    }

    // Capture TLS tunnels if ports were exposed
    if (exposedPorts.length > 0) {
      try {
        const tunnelsMap = await modalSandbox.tunnels(8_000);
        doc.tunnels = formatTunnelRecord(tunnelsMap);
      } catch {
        // Tunnel resolves when listener binds or lazily on refresh
      }
    }

    // Run optional initial command
    if (options.initialCommand && String(options.initialCommand).trim()) {
      await runSetupCommand(
        modalSandbox,
        String(options.initialCommand).trim().slice(0, 2000),
        doc
      );
    }

    await doc.save();
    return doc;
  } catch (err) {
    doc.errorMessage = err?.message || "Setup command failed";
    await doc.save();
    return doc;
  } finally {
    try {
      modalSandbox.detach();
    } catch {}
  }
}

async function runSetupCommand(modalSandbox, command, doc, opts = {}) {
  const started = Date.now();
  const proc = await modalSandbox.exec(["bash", "-lc", command], {
    workdir: doc.workdir || "/workspace",
    timeoutMs: 120_000,
    mode: "text",
    ...(opts.env ? { env: opts.env } : {}),
  });
  const [stdout, stderr, exitCode] = await Promise.all([
    consumeTextStream(proc.stdout, SANDBOX_LIMITS.MAX_OUTPUT_CHARS, null, opts.secretsToRedact),
    consumeTextStream(proc.stderr, SANDBOX_LIMITS.MAX_OUTPUT_CHARS, null, opts.secretsToRedact),
    proc.wait(),
  ]);
  doc.execLogs.push({
    command: redactSecrets(command, opts.secretsToRedact),
    cwd: doc.workdir || "/workspace",
    exitCode,
    stdout,
    stderr,
    durationMs: Date.now() - started,
    ranAt: new Date(),
  });
  if (doc.execLogs.length > SANDBOX_LIMITS.MAX_EXEC_LOGS_STORED) {
    doc.execLogs = doc.execLogs.slice(-SANDBOX_LIMITS.MAX_EXEC_LOGS_STORED);
  }
}

export async function execInSandbox(sandboxDoc, commandInput, opts = {}) {
  if (sandboxDoc.status !== "running") {
    throw new Error(`Sandbox is ${sandboxDoc.status}. Start a new sandbox or restore from snapshot.`);
  }
  const command = String(commandInput || "").trim();
  if (!command) throw new Error("Command is required");
  if (command.length > 4000) throw new Error("Command exceeds 4000 characters");

  const modal = getModalClient();
  const sb = await modal.sandboxes.fromId(sandboxDoc.modalSandboxId);

  const cwd = sanitizePosixPath(opts.cwd || sandboxDoc.workdir || "/workspace");
  const execTimeoutMs = clampNumber(
    opts.timeoutMs,
    5_000,
    SANDBOX_LIMITS.MAX_EXEC_TIMEOUT_MS,
    60_000
  );
  const execId = crypto.randomBytes(6).toString("hex");
  const io = opts.io || null;
  const room = `sandbox:${sandboxDoc._id}`;

  const started = Date.now();
  try {
    const proc = await sb.exec(["bash", "-lc", command], {
      workdir: cwd,
      timeoutMs: execTimeoutMs,
      pty: Boolean(opts.pty),
      mode: "text",
    });

    if (io) {
      io.to(room).emit("sandbox:exec_start", {
        sandboxId: String(sandboxDoc._id),
        execId,
        command,
        cwd,
      });
    }

    const [stdout, stderr, exitCode] = await Promise.all([
      consumeTextStream(proc.stdout, SANDBOX_LIMITS.MAX_OUTPUT_CHARS, (chunk) => {
        if (io) {
          io.to(room).emit("sandbox:output", {
            sandboxId: String(sandboxDoc._id),
            execId,
            stream: "stdout",
            chunk,
          });
        }
      }),
      consumeTextStream(proc.stderr, SANDBOX_LIMITS.MAX_OUTPUT_CHARS, (chunk) => {
        if (io) {
          io.to(room).emit("sandbox:output", {
            sandboxId: String(sandboxDoc._id),
            execId,
            stream: "stderr",
            chunk,
          });
        }
      }),
      proc.wait(),
    ]);

    const durationMs = Date.now() - started;

    if (io) {
      io.to(room).emit("sandbox:exec_end", {
        sandboxId: String(sandboxDoc._id),
        execId,
        exitCode,
        durationMs,
      });
    }

    const logEntry = {
      command,
      cwd,
      exitCode,
      stdout,
      stderr,
      durationMs,
      ranAt: new Date(),
    };

    sandboxDoc.lastActivityAt = new Date();
    sandboxDoc.execLogs.push(logEntry);
    if (sandboxDoc.execLogs.length > SANDBOX_LIMITS.MAX_EXEC_LOGS_STORED) {
      sandboxDoc.execLogs = sandboxDoc.execLogs.slice(-SANDBOX_LIMITS.MAX_EXEC_LOGS_STORED);
    }

    // Refresh tunnels if needed
    if (sandboxDoc.exposedPorts?.length > 0 && (!sandboxDoc.tunnels || sandboxDoc.tunnels.length === 0)) {
      try {
        const tunnelsMap = await sb.tunnels(3_000);
        sandboxDoc.tunnels = formatTunnelRecord(tunnelsMap);
      } catch {}
    }

    await sandboxDoc.save();
    return { execId, ...logEntry, tunnels: sandboxDoc.tunnels };
  } catch (err) {
    // Check if container terminated on Modal due to TTL / OOM
    try {
      const polled = await sb.poll();
      if (polled !== null) {
        sandboxDoc.status = "terminated";
        sandboxDoc.terminatedAt = new Date();
        sandboxDoc.purgeAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
        sandboxDoc.terminationReason = `Exited with code ${polled}`;
        await sandboxDoc.save();
      }
    } catch {}
    throw new Error(`Execution failed: ${err?.message || "Unknown sandbox error"}`);
  } finally {
    try {
      sb.detach();
    } catch {}
  }
}

export async function listSandboxFiles(sandboxDoc, targetPath = "/workspace") {
  if (sandboxDoc.status !== "running") {
    throw new Error("Sandbox is not running");
  }
  const dirPath = sanitizePosixPath(targetPath || sandboxDoc.workdir || "/workspace");
  const modal = getModalClient();
  const sb = await modal.sandboxes.fromId(sandboxDoc.modalSandboxId);
  try {
    const entries = await sb.filesystem.listFiles(dirPath);
    sandboxDoc.lastActivityAt = new Date();
    await sandboxDoc.save();
    return {
      path: dirPath,
      entries: entries.map((f) => ({
        name: f.name,
        path: f.path,
        type: f.type,
        size: f.size,
        permissions: f.permissions,
        modifiedTime: f.modifiedTime,
      })),
    };
  } finally {
    try {
      sb.detach();
    } catch {}
  }
}

export async function readSandboxFile(sandboxDoc, targetPath) {
  if (sandboxDoc.status !== "running") {
    throw new Error("Sandbox is not running");
  }
  const filePath = sanitizePosixPath(targetPath);
  const modal = getModalClient();
  const sb = await modal.sandboxes.fromId(sandboxDoc.modalSandboxId);
  try {
    const info = await sb.filesystem.stat(filePath);
    if (info.type === "directory") {
      throw new Error("Cannot read a directory as a file.");
    }
    if (info.size > SANDBOX_LIMITS.MAX_FILE_BYTES) {
      throw new Error(`File exceeds 512 KB preview limit (${info.size} bytes).`);
    }
    const content = await sb.filesystem.readText(filePath);
    sandboxDoc.lastActivityAt = new Date();
    await sandboxDoc.save();
    return { path: filePath, size: info.size, content };
  } finally {
    try {
      sb.detach();
    } catch {}
  }
}

export async function writeSandboxFile(sandboxDoc, targetPath, content) {
  if (sandboxDoc.status !== "running") {
    throw new Error("Sandbox is not running");
  }
  const text = String(content ?? "");
  if (Buffer.byteLength(text, "utf8") > SANDBOX_LIMITS.MAX_FILE_BYTES) {
    throw new Error("File content exceeds 512 KB write limit.");
  }
  const filePath = sanitizePosixPath(targetPath);
  const modal = getModalClient();
  const sb = await modal.sandboxes.fromId(sandboxDoc.modalSandboxId);
  try {
    await sb.filesystem.writeText(text, filePath);
    sandboxDoc.lastActivityAt = new Date();
    await sandboxDoc.save();
    return { path: filePath, size: Buffer.byteLength(text, "utf8") };
  } finally {
    try {
      sb.detach();
    } catch {}
  }
}

export async function refreshSandboxTunnels(sandboxDoc) {
  if (sandboxDoc.status !== "running") return sandboxDoc.tunnels || [];
  if (!sandboxDoc.exposedPorts || sandboxDoc.exposedPorts.length === 0) return [];
  const modal = getModalClient();
  const sb = await modal.sandboxes.fromId(sandboxDoc.modalSandboxId);
  try {
    const tunnelsMap = await sb.tunnels(5_000);
    sandboxDoc.tunnels = formatTunnelRecord(tunnelsMap);
    await sandboxDoc.save();
    return sandboxDoc.tunnels;
  } finally {
    try {
      sb.detach();
    } catch {}
  }
}

export async function createSandboxSnapshot(userId, sandboxDoc, { name, description } = {}) {
  if (sandboxDoc.status !== "running") {
    throw new Error("Snapshots can only be captured from a running sandbox.");
  }
  const existingCount = await SandboxSnapshot.countDocuments({
    userId,
    status: "ready",
  });
  if (existingCount >= SANDBOX_LIMITS.MAX_SNAPSHOTS_PER_USER) {
    throw new Error(
      `Snapshot limit reached (${SANDBOX_LIMITS.MAX_SNAPSHOTS_PER_USER} max). Delete older snapshots first.`
    );
  }

  const modal = getModalClient();
  const sb = await modal.sandboxes.fromId(sandboxDoc.modalSandboxId);
  try {
    const img = await sb.snapshotFilesystem({
      timeoutMs: 55_000,
    });
    const snapshot = await SandboxSnapshot.create({
      userId,
      projectId: sandboxDoc.projectId || undefined,
      sourceSandboxId: sandboxDoc._id,
      sourceModalSandboxId: sandboxDoc.modalSandboxId,
      name: String(name || `${sandboxDoc.name}-snapshot`).trim().slice(0, 64),
      description: String(description || "").trim().slice(0, 240),
      modalImageId: img.imageId,
      baseTemplate: sandboxDoc.template,
      workloadType: sandboxDoc.workloadType,
      runtime: sandboxDoc.runtime,
      workdir: sandboxDoc.workdir,
      repoFullName: sandboxDoc.repoFullName,
      branch: sandboxDoc.branch,
      status: "ready",
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    });
    sandboxDoc.lastActivityAt = new Date();
    await sandboxDoc.save();
    return snapshot;
  } finally {
    try {
      sb.detach();
    } catch {}
  }
}

export async function deleteSandboxSnapshot(snapshotDoc) {
  if (isModalConfigured() && snapshotDoc.modalImageId) {
    try {
      const modal = getModalClient();
      await modal.images.delete(snapshotDoc.modalImageId);
    } catch (err) {
      // If image already expired on Modal, still clean DB record cleanly
      console.warn("[Sandboxes] Modal image delete notice:", err?.message);
    }
  }
  await SandboxSnapshot.deleteOne({ _id: snapshotDoc._id });
  return { deleted: true };
}

export async function terminateIsolatedSandbox(sandboxDoc, reason = "Terminated by user") {
  if (isModalConfigured() && sandboxDoc.modalSandboxId && sandboxDoc.status !== "terminated") {
    let sb = null;
    try {
      const modal = getModalClient();
      sb = await modal.sandboxes.fromId(sandboxDoc.modalSandboxId);
      await sb.terminate();
    } catch (err) {
      console.warn("[Sandboxes] Modal terminate notice:", err?.message);
    } finally {
      try {
        sb?.detach();
      } catch {}
    }
  }

  sandboxDoc.status = "terminated";
  sandboxDoc.terminationReason = reason;
  sandboxDoc.terminatedAt = new Date();
  sandboxDoc.purgeAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  await sandboxDoc.save();
  return sandboxDoc;
}

export async function syncActiveSandboxesStatus(sandboxDocs) {
  if (!isModalConfigured() || !Array.isArray(sandboxDocs) || sandboxDocs.length === 0) {
    return;
  }
  const active = sandboxDocs.filter((d) => d.status === "creating" || d.status === "running");
  if (active.length === 0) return;

  const modal = getModalClient();
  await Promise.all(
    active.map((doc) =>
      statusSyncLimit(async () => {
        let sb = null;
        try {
          // Local deadline check first
          if (doc.expiresAt && new Date(doc.expiresAt).getTime() <= Date.now()) {
            await terminateIsolatedSandbox(doc, "Max TTL expired");
            return;
          }
          sb = await modal.sandboxes.fromId(doc.modalSandboxId);
          const exitCode = await sb.poll();
          if (exitCode !== null) {
            doc.status = "terminated";
            doc.terminationReason =
              exitCode === 0 ? "Completed / Idle timeout reached" : `Stopped (exit code ${exitCode})`;
            doc.terminatedAt = new Date();
            doc.purgeAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
            await doc.save();
          }
        } catch (err) {
          if (err?.message?.toLowerCase().includes("not found")) {
            doc.status = "terminated";
            doc.terminationReason = "Expired on runtime provider";
            doc.terminatedAt = new Date();
            doc.purgeAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
            await doc.save();
          }
        } finally {
          try {
            sb?.detach();
          } catch {}
        }
      })
    )
  );
}

export async function reapExpiredSandboxes() {
  const now = Date.now();
  const candidates = await SandboxInstance.find({
    status: { $in: ["creating", "running"] },
  }).limit(30);

  let reaped = 0;
  for (const doc of candidates) {
    const expiredTtl = doc.expiresAt && new Date(doc.expiresAt).getTime() <= now;
    const lastAct = doc.lastActivityAt ? new Date(doc.lastActivityAt).getTime() : doc.createdAt?.getTime() || now;
    const idleExpired = now - lastAct > (doc.idleTimeoutMs || SANDBOX_LIMITS.DEFAULT_IDLE_TIMEOUT_MS) + 60_000;

    if (expiredTtl || idleExpired) {
      await terminateIsolatedSandbox(
        doc,
        expiredTtl ? "Auto-terminated: TTL expired" : "Auto-terminated: Idle timeout"
      );
      reaped += 1;
    }
  }
  return reaped;
}

export async function execCodeSnippet(sandboxDoc, { language = "javascript", code = "", io = null } = {}) {
  if (sandboxDoc.status !== "running") {
    throw new Error(`Sandbox is ${sandboxDoc.status}. Start a running sandbox first.`);
  }
  const source = String(code || "");
  if (!source.trim()) {
    throw new Error("Code snippet cannot be empty.");
  }
  if (Buffer.byteLength(source, "utf8") > SANDBOX_LIMITS.MAX_FILE_BYTES) {
    throw new Error("Code snippet exceeds 512 KB limit.");
  }

  const langMap = {
    javascript: {
      ext: ".mjs",
      runCmd: (file) => `node "${file}"`,
    },
    python: {
      ext: ".py",
      runCmd: (file) => `python3 "${file}"`,
    },
    bash: {
      ext: ".sh",
      runCmd: (file) => `bash "${file}"`,
    },
  };

  const spec = langMap[language] || langMap.javascript;
  const targetFile = `${sandboxDoc.workdir || "/workspace"}/.deployai_run${spec.ext}`;
  await writeSandboxFile(sandboxDoc, targetFile, source);
  return execInSandbox(sandboxDoc, spec.runCmd(targetFile), {
    cwd: sandboxDoc.workdir || "/workspace",
    io,
  });
}

export async function getSandboxGitDiff(sandboxDoc) {
  if (sandboxDoc.status !== "running") {
    throw new Error("Sandbox must be running to inspect Git diff.");
  }
  const modal = getModalClient();
  const sb = await modal.sandboxes.fromId(sandboxDoc.modalSandboxId);
  const workdir = sandboxDoc.workdir || "/workspace";

  try {
    const proc = await sb.exec(
      [
        "bash",
        "-lc",
        `if [ -d .git ]; then git status --short; echo "---DIFF_SPLIT---"; git diff --stat; echo "---PATCH_SPLIT---"; git diff; else echo "NO_GIT_REPO"; fi`,
      ],
      { workdir, timeoutMs: 20_000, mode: "text" }
    );
    const [stdout, stderr, exitCode] = await Promise.all([
      consumeTextStream(proc.stdout, SANDBOX_LIMITS.MAX_OUTPUT_CHARS),
      consumeTextStream(proc.stderr, 8192),
      proc.wait(),
    ]);
    if (stdout.trim() === "NO_GIT_REPO") {
      return { hasGitRepo: false, statusText: "", diffStat: "", patch: "" };
    }
    const [statusPart = "", restPart = ""] = stdout.split("---DIFF_SPLIT---");
    const [statPart = "", patchPart = ""] = restPart.split("---PATCH_SPLIT---");
    return {
      hasGitRepo: true,
      exitCode,
      stderr: stderr.trim(),
      statusText: statusPart.trim(),
      diffStat: statPart.trim(),
      patch: patchPart.trim(),
    };
  } finally {
    try {
      sb.detach();
    } catch {}
  }
}
