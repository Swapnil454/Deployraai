"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { io, Socket } from "socket.io-client";
import {
  ArrowRight,
  Bot,
  Box,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Code2,
  Copy,
  Cpu,
  ExternalLink,
  FileCode2,
  Folder,
  FolderOpen,
  GitBranch,
  Globe,
  Layers,
  Loader2,
  Lock,
  Play,
  Plus,
  RefreshCw,
  Save,
  Send,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Square,
  Terminal,
  WifiOff,
  Wrench,
  X,
} from "lucide-react";

type WorkloadType = "coding-agent" | "my-code" | "ai-code";

interface AgentStep {
  tool: string;
  argsSummary: string;
  resultSummary: string;
  ranAt?: string;
}

interface AgentRun {
  prompt: string;
  agentMode: "deployai" | "claude" | "codex" | "opencode";
  status: "completed" | "failed";
  summary: string;
  filesChanged: string[];
  steps: AgentStep[];
  tokensUsed: number;
  durationMs: number;
  ranAt: string;
}

interface SandboxRecord {
  _id: string;
  name: string;
  workloadType: WorkloadType;
  agentTool: string;
  template: string;
  baseImage: string;
  modalSandboxId: string;
  runtime: "gvisor" | "vm";
  cpu: number;
  memoryMiB: number;
  blockNetwork: boolean;
  exposedPorts: number[];
  tunnels: { port: number; url: string }[];
  workdir: string;
  repoFullName?: string;
  branch?: string;
  status: "creating" | "running" | "terminated" | "failed";
  terminationReason?: string;
  errorMessage?: string;
  lastActivityAt: string;
  expiresAt: string;
  createdAt: string;
  projectId?: { _id: string; repoName: string; repoFullName: string } | null;
  sourceSnapshotId?: { _id: string; name: string; modalImageId: string } | null;
  execLogs?: {
    command: string;
    cwd: string;
    exitCode: number;
    stdout: string;
    stderr: string;
    durationMs: number;
    ranAt: string;
  }[];
  agentRuns?: AgentRun[];
}

interface SnapshotRecord {
  _id: string;
  name: string;
  modalImageId: string;
  baseTemplate: string;
  workloadType: WorkloadType;
  runtime: "gvisor" | "vm";
  repoFullName?: string;
  branch?: string;
  createdAt: string;
}

interface FileEntry {
  name: string;
  path: string;
  type: "file" | "directory" | "symlink";
  size: number;
  permissions: string;
}

const API_ORIGIN = process.env.NEXT_PUBLIC_API_URL || "";
const SOCKET_ORIGIN = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";
const API_BASE = `${API_ORIGIN}/api/sandboxes`;

export function SandboxesOverview({ projectId }: { projectId?: string }) {
  const [meta, setMeta] = useState<any>(null);
  const [sandboxes, setSandboxes] = useState<SandboxRecord[]>([]);
  const [snapshots, setSnapshots] = useState<SnapshotRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Launcher state
  const [showBuilder, setShowBuilder] = useState(true);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [workloadType, setWorkloadType] = useState<WorkloadType>("coding-agent");
  const [agentTool, setAgentTool] = useState<"claude" | "codex" | "opencode" | "none">("claude");
  const [template, setTemplate] = useState<"node22" | "python312" | "fullstack-agent">("node22");
  const [selectedSnapshotId, setSelectedSnapshotId] = useState("");
  const [selectedProjectId, setSelectedProjectId] = useState(projectId || "");
  const [sandboxName, setSandboxName] = useState("");
  const [runtime, setRuntime] = useState<"gvisor" | "vm">("gvisor");
  const [computeTier, setComputeTier] = useState<"eco" | "std" | "pro">("std");
  const [timeoutMinutes, setTimeoutMinutes] = useState(10);
  const [portsInput, setPortsInput] = useState("3000, 5173");
  const [blockNetwork, setBlockNetwork] = useState(false);
  const [initialCommand, setInitialCommand] = useState("");
  const [ephemeralEnvText, setEphemeralEnvText] = useState("");
  const [launching, setLaunching] = useState(false);

  // Active Studio state
  const [activeSandboxId, setActiveSandboxId] = useState<string | null>(null);
  const [workspaceTab, setWorkspaceTab] = useState<
    "agent" | "code" | "terminal" | "files" | "tunnels" | "diff"
  >("agent");
  const [cmdInput, setCmdInput] = useState("");
  const [ptyEnabled, setPtyEnabled] = useState(false);
  const [runningCmd, setRunningCmd] = useState(false);
  const [liveStreamBuffer, setLiveStreamBuffer] = useState<string>("");
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);

  // AI Agent tab state
  const [agentPrompt, setAgentPrompt] = useState("");
  const [agentRunMode, setAgentRunMode] = useState<"deployai" | "claude" | "codex" | "opencode">(
    "deployai"
  );
  const [runningAgent, setRunningAgent] = useState(false);
  const [liveAgentSteps, setLiveAgentSteps] = useState<AgentStep[]>([]);

  // Multi-language Code Runner tab state
  const [codeLang, setCodeLang] = useState<"javascript" | "python" | "bash">("javascript");
  const [codeInput, setCodeInput] = useState(
    `console.log("Node version:", process.version);\nconsole.log("CWD:", process.cwd());`
  );
  const [runningCode, setRunningCode] = useState(false);
  const [lastCodeResult, setLastCodeResult] = useState<any>(null);

  // Files tab state
  const [currentDir, setCurrentDir] = useState("/workspace");
  const [dirEntries, setDirEntries] = useState<FileEntry[]>([]);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [openFilePath, setOpenFilePath] = useState<string | null>(null);
  const [openFileContent, setOpenFileContent] = useState("");
  const [savingFile, setSavingFile] = useState(false);

  // Git Diff tab state
  const [loadingDiff, setLoadingDiff] = useState(false);
  const [gitDiffData, setGitDiffData] = useState<any>(null);

  // Snapshot modal state
  const [snapshotTarget, setSnapshotTarget] = useState<SandboxRecord | null>(null);
  const [snapshotName, setSnapshotName] = useState("");
  const [snapshotDesc, setSnapshotDesc] = useState("");
  const [takingSnapshot, setTakingSnapshot] = useState(false);

  const socketRef = useRef<Socket | null>(null);
  const terminalEndRef = useRef<HTMLDivElement>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  const fetchAll = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const q = projectId ? `?projectId=${encodeURIComponent(projectId)}` : "";
        const [metaRes, sbRes, snapRes] = await Promise.all([
          fetch(`${API_BASE}/meta`, { credentials: "include" }),
          fetch(`${API_BASE}${q}`, { credentials: "include" }),
          fetch(`${API_BASE}/snapshots/list${q}`, { credentials: "include" }),
        ]);
        const [metaData, sbData, snapData] = await Promise.all([
          metaRes.json(),
          sbRes.json(),
          snapRes.json(),
        ]);

        if (metaRes.ok) setMeta(metaData);
        if (sbRes.ok) {
          const list: SandboxRecord[] = Array.isArray(sbData.sandboxes) ? sbData.sandboxes : [];
          setSandboxes(list);
          if (list.length > 0 && !activeSandboxId) {
            const firstRunning = list.find((s) => s.status === "running") || list[0];
            setActiveSandboxId(firstRunning._id);
            setCurrentDir(firstRunning.workdir || "/workspace");
            if (firstRunning.workloadType === "ai-code") setWorkspaceTab("code");
            else if (firstRunning.workloadType === "my-code") setWorkspaceTab("terminal");
            else setWorkspaceTab("agent");
          }
          if (list.some((s) => s.status === "running")) {
            setShowBuilder(false);
          }
        }
        if (snapRes.ok) {
          setSnapshots(Array.isArray(snapData.snapshots) ? snapData.snapshots : []);
        }
      } catch (err: any) {
        setErrorBanner(err?.message || "Failed to load sandboxes");
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [projectId, activeSandboxId]
  );

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  useEffect(() => {
    if (projectId) setSelectedProjectId(projectId);
  }, [projectId]);

  useEffect(() => {
    if (workloadType === "ai-code") {
      setBlockNetwork(true);
    } else if (workloadType === "coding-agent") {
      setBlockNetwork(false);
    }
  }, [workloadType]);

  const activeSandbox = useMemo(
    () => sandboxes.find((s) => s._id === activeSandboxId) || null,
    [sandboxes, activeSandboxId]
  );

  useEffect(() => {
    if (!activeSandbox || activeSandbox.status !== "running") return;

    const socket = io(SOCKET_ORIGIN, {
      withCredentials: true,
      transports: ["websocket", "polling"],
    });
    socketRef.current = socket;

    socket.on("connect", () => {
      socket.emit("join_sandbox", activeSandbox._id);
    });
    socket.on("sandbox:exec_start", (ev: any) => {
      if (ev.sandboxId === activeSandbox._id) {
        setLiveStreamBuffer(`$ ${ev.command}\n`);
      }
    });
    socket.on("sandbox:output", (ev: any) => {
      if (ev.sandboxId === activeSandbox._id && ev.chunk) {
        setLiveStreamBuffer((prev) => (prev + ev.chunk).slice(-65536));
      }
    });
    socket.on("sandbox:exec_end", (ev: any) => {
      if (ev.sandboxId === activeSandbox._id) {
        setLiveStreamBuffer("");
      }
    });
    socket.on("sandbox:agent_step", (ev: any) => {
      if (ev.sandboxId === activeSandbox._id && ev.step) {
        setLiveAgentSteps((prev) => [...prev, ev.step]);
      }
    });

    return () => {
      socket.emit("leave_sandbox", activeSandbox._id);
      socket.disconnect();
      socketRef.current = null;
    };
  }, [activeSandbox?._id, activeSandbox?.status]);

  useEffect(() => {
    const hasRunning = sandboxes.some((s) => s.status === "running" || s.status === "creating");
    if (!hasRunning) return;
    const t = setInterval(() => {
      if (document.visibilityState === "visible") fetchAll(true);
    }, 15_000);
    return () => clearInterval(t);
  }, [sandboxes, fetchAll]);

  useEffect(() => {
    terminalEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeSandbox?.execLogs?.length, liveStreamBuffer]);

  const handleLaunchSandbox = async (presetSnapshotId?: string) => {
    setLaunching(true);
    setErrorBanner(null);
    try {
      const tierMap = {
        eco: { cpu: 0.5, memoryMiB: 512 },
        std: { cpu: 1, memoryMiB: 1024 },
        pro: { cpu: 2, memoryMiB: 2048 },
      }[computeTier];

      const ports = portsInput
        .split(",")
        .map((p) => Number.parseInt(p.trim(), 10))
        .filter((p) => Number.isInteger(p) && p >= 1024 && p <= 65535);

      const env: Record<string, string> = {};
      if (ephemeralEnvText.trim()) {
        for (const line of ephemeralEnvText.split(/\r?\n/)) {
          const trimmed = line.trim();
          if (!trimmed || trimmed.startsWith("#")) continue;
          const eq = trimmed.indexOf("=");
          if (eq > 0) {
            env[trimmed.slice(0, eq).trim()] = trimmed.slice(eq + 1).trim();
          }
        }
      }

      const snapshotToUse = presetSnapshotId || selectedSnapshotId || undefined;

      const res = await fetch(API_BASE, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          name: sandboxName.trim() || undefined,
          workloadType,
          agentTool: workloadType === "coding-agent" ? agentTool : "none",
          template,
          snapshotId: snapshotToUse,
          projectId: selectedProjectId || undefined,
          runtime,
          cpu: tierMap.cpu,
          memoryMiB: tierMap.memoryMiB,
          timeoutMinutes,
          ports: blockNetwork ? [] : ports,
          blockNetwork,
          env,
          initialCommand: initialCommand.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to start sandbox");

      setSandboxes((prev) => [data.sandbox, ...prev]);
      setActiveSandboxId(data.sandbox._id);
      setCurrentDir(data.sandbox.workdir || "/workspace");
      setLastCodeResult(null);
      setGitDiffData(null);

      if (data.sandbox.workloadType === "coding-agent") {
        setWorkspaceTab("agent");
      } else if (data.sandbox.workloadType === "ai-code") {
        setWorkspaceTab("code");
      } else {
        setWorkspaceTab("terminal");
      }

      setShowBuilder(false);
      showToast(`Workspace "${data.sandbox.name}" started.`);
      fetchAll(true);
    } catch (err: any) {
      setErrorBanner(err?.message || "Failed to launch sandbox");
    } finally {
      setLaunching(false);
    }
  };

  const handleRunAgent = async (overridePrompt?: string) => {
    if (!activeSandbox || activeSandbox.status !== "running") return;
    const promptText = (overridePrompt ?? agentPrompt).trim();
    if (!promptText) return;

    setRunningAgent(true);
    setLiveAgentSteps([]);
    setErrorBanner(null);
    if (!overridePrompt) setAgentPrompt("");

    try {
      const res = await fetch(`${API_BASE}/${activeSandbox._id}/agent-run`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          prompt: promptText,
          agentMode: agentRunMode,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Agent task failed");

      setSandboxes((prev) => prev.map((s) => (s._id === activeSandbox._id ? data.sandbox : s)));
      showToast("AI Agent finished workspace task.");
    } catch (err: any) {
      setErrorBanner(err?.message || "Agent failed");
    } finally {
      setRunningAgent(false);
      setLiveAgentSteps([]);
    }
  };

  const handleRunCodeSnippet = async () => {
    if (!activeSandbox || activeSandbox.status !== "running") return;
    if (!codeInput.trim()) return;

    setRunningCode(true);
    setErrorBanner(null);
    try {
      const res = await fetch(`${API_BASE}/${activeSandbox._id}/run-code`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          language: codeLang,
          code: codeInput,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Code execution failed");

      setLastCodeResult(data.result);
      setSandboxes((prev) => prev.map((s) => (s._id === activeSandbox._id ? data.sandbox : s)));
    } catch (err: any) {
      setErrorBanner(err?.message || "Code execution failed");
    } finally {
      setRunningCode(false);
    }
  };

  const handleExecCommand = async (overrideCmd?: string) => {
    if (!activeSandbox || activeSandbox.status !== "running") return;
    const command = (overrideCmd ?? cmdInput).trim();
    if (!command) return;

    setRunningCmd(true);
    setLiveStreamBuffer(`$ ${command}\n`);
    if (!overrideCmd) setCmdInput("");

    try {
      const res = await fetch(`${API_BASE}/${activeSandbox._id}/exec`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          command,
          cwd: currentDir || activeSandbox.workdir || "/workspace",
          pty: ptyEnabled,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Command execution failed");

      setSandboxes((prev) => prev.map((s) => (s._id === activeSandbox._id ? data.sandbox : s)));
    } catch (err: any) {
      setErrorBanner(err?.message || "Execution error");
    } finally {
      setRunningCmd(false);
      setLiveStreamBuffer("");
    }
  };

  const loadDirectory = async (sb: SandboxRecord, targetDir: string) => {
    if (sb.status !== "running") return;
    setLoadingFiles(true);
    try {
      const res = await fetch(
        `${API_BASE}/${sb._id}/files?path=${encodeURIComponent(targetDir)}`,
        { credentials: "include" }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to list folder");
      setCurrentDir(data.path);
      setDirEntries(Array.isArray(data.entries) ? data.entries : []);
    } catch (err: any) {
      setErrorBanner(err?.message);
    } finally {
      setLoadingFiles(false);
    }
  };

  const loadGitDiff = async (sb: SandboxRecord) => {
    if (sb.status !== "running") return;
    setLoadingDiff(true);
    try {
      const res = await fetch(`${API_BASE}/${sb._id}/git-diff`, { credentials: "include" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load git diff");
      setGitDiffData(data);
    } catch (err: any) {
      setErrorBanner(err?.message);
    } finally {
      setLoadingDiff(false);
    }
  };

  const handleOpenFile = async (entry: FileEntry) => {
    if (!activeSandbox) return;
    if (entry.type === "directory") {
      setOpenFilePath(null);
      await loadDirectory(activeSandbox, entry.path);
      return;
    }
    setLoadingFiles(true);
    try {
      const res = await fetch(
        `${API_BASE}/${activeSandbox._id}/file?path=${encodeURIComponent(entry.path)}`,
        { credentials: "include" }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to open file");
      setOpenFilePath(data.path);
      setOpenFileContent(data.content || "");
    } catch (err: any) {
      setErrorBanner(err?.message);
    } finally {
      setLoadingFiles(false);
    }
  };

  const handleSaveFile = async () => {
    if (!activeSandbox || !openFilePath) return;
    setSavingFile(true);
    try {
      const res = await fetch(`${API_BASE}/${activeSandbox._id}/file`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ path: openFilePath, content: openFileContent }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save file");
      showToast(`Saved ${data.path}`);
    } catch (err: any) {
      setErrorBanner(err?.message);
    } finally {
      setSavingFile(false);
    }
  };

  const handleRefreshTunnels = async () => {
    if (!activeSandbox) return;
    try {
      const res = await fetch(`${API_BASE}/${activeSandbox._id}/ports`, {
        method: "POST",
        credentials: "include",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to refresh preview links");
      setSandboxes((prev) =>
        prev.map((s) => (s._id === activeSandbox._id ? { ...s, tunnels: data.tunnels || [] } : s))
      );
      showToast("Preview links refreshed");
    } catch (err: any) {
      setErrorBanner(err?.message);
    }
  };

  const handleTerminate = async (sb: SandboxRecord) => {
    try {
      const res = await fetch(`${API_BASE}/${sb._id}`, {
        method: "DELETE",
        credentials: "include",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to stop sandbox");
      setSandboxes((prev) => prev.map((s) => (s._id === sb._id ? data.sandbox : s)));
      showToast(`Stopped "${sb.name}".`);
      fetchAll(true);
    } catch (err: any) {
      setErrorBanner(err?.message);
    }
  };

  const handleConfirmSnapshot = async () => {
    if (!snapshotTarget) return;
    setTakingSnapshot(true);
    try {
      const res = await fetch(`${API_BASE}/${snapshotTarget._id}/snapshot`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          name: snapshotName.trim() || `${snapshotTarget.name}-snap`,
          description: snapshotDesc.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Snapshot failed");
      setSnapshots((prev) => [data.snapshot, ...prev]);
      setSnapshotTarget(null);
      setSnapshotName("");
      setSnapshotDesc("");
      showToast(`Snapshot "${data.snapshot.name}" saved.`);
      fetchAll(true);
    } catch (err: any) {
      setErrorBanner(err?.message);
    } finally {
      setTakingSnapshot(false);
    }
  };

  const counts = meta?.counts || { active: 0, total: 0, snapshots: 0 };
  const limits = meta?.limits || { maxActivePerUser: 3, maxSnapshotsPerUser: 20 };

  const workloadStyle = (w: WorkloadType) => {
    if (w === "coding-agent") {
      return {
        label: "AI Agent",
        pillClass: "border-[#2a4270] bg-[#121e33] text-sky-200",
      };
    }
    if (w === "ai-code") {
      return {
        label: "Offline Safe",
        pillClass: "border-[#634419] bg-[#241a0d] text-amber-200",
      };
    }
    return {
      label: "Dev Server",
      pillClass: "border-[#1d543b] bg-[#0e241a] text-emerald-200",
    };
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-5 text-zinc-100 font-sans antialiased">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 xl:gap-4">
        <div className="min-w-0">
          <h1 className="text-[24px] xl:text-[30px] font-semibold tracking-tight text-white leading-tight">
            Sandboxes
          </h1>
          <p className="text-[13.5px] xl:text-[15.5px] text-zinc-300 mt-1">
            Run autonomous coding agents, live dev servers, and untrusted code inside isolated cloud containers.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-nowrap shrink-0">
          <Link
            href={
              projectId
                ? `/dashboard/sandboxes/snapshots?projectId=${encodeURIComponent(projectId)}`
                : "/dashboard/sandboxes/snapshots"
            }
            className="inline-flex items-center gap-1.5 xl:gap-2 rounded-lg border border-zinc-700 bg-[#15151c] hover:bg-[#1e1e28] h-9 xl:h-10 px-3 xl:px-4 text-[13px] xl:text-[14.5px] font-medium text-white whitespace-nowrap transition-colors"
          >
            <Camera className="h-4 w-4 text-violet-300 shrink-0" />
            <span>Snapshots ({counts.snapshots})</span>
          </Link>

          <button
            type="button"
            onClick={() => fetchAll()}
            title="Refresh"
            aria-label="Refresh"
            className="inline-flex items-center justify-center rounded-lg border border-zinc-700 bg-[#15151c] hover:bg-[#1e1e28] h-9 w-9 xl:h-10 xl:w-10 text-white shrink-0 transition-colors"
          >
            <RefreshCw className={`h-4 w-4 text-sky-300 ${loading ? "animate-spin" : ""}`} />
          </button>

          <button
            type="button"
            onClick={() => setShowBuilder((v) => !v)}
            className="inline-flex items-center gap-1.5 xl:gap-2 rounded-lg bg-white hover:bg-zinc-200 text-black h-9 xl:h-10 px-3.5 xl:px-4.5 text-[13px] xl:text-[14.5px] font-semibold whitespace-nowrap transition-colors"
          >
            <Plus className="h-4 w-4 shrink-0" />
            <span>{showBuilder ? "Hide Launcher" : "New Sandbox"}</span>
          </button>
        </div>
      </div>

      {/* Error Alert Only */}
      {errorBanner && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-red-800 bg-[#211013] px-4 py-3 text-[14.5px] text-red-100">
          <span>{errorBanner}</span>
          <button type="button" onClick={() => setErrorBanner(null)} className="text-red-300 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {meta && !meta.configured && (
        <div className="rounded-xl border border-amber-700 bg-[#21180c] px-4 py-3 text-[14.5px] text-amber-100">
          Cloud sandbox runtime is not configured on the server yet. Enable sandbox credentials to launch workspaces.
        </div>
      )}

      {/* Compact Short Colorful KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 xl:gap-3">
        <div className="rounded-xl border border-zinc-800 bg-[#111116] px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="h-7 w-7 rounded-lg border border-[#24436b] bg-[#112036] flex items-center justify-center shrink-0">
              <Box className="h-4 w-4 text-sky-300" />
            </span>
            <span className="text-[14px] font-medium text-zinc-200 truncate">Active Workspaces</span>
          </div>
          <span className="text-[20px] font-semibold text-white tabular-nums shrink-0">
            {counts.active}
            <span className="text-[13.5px] font-normal text-zinc-400"> / {limits.maxActivePerUser}</span>
          </span>
        </div>

        <div className="rounded-xl border border-zinc-800 bg-[#111116] px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="h-7 w-7 rounded-lg border border-[#3c2d6b] bg-[#1c1633] flex items-center justify-center shrink-0">
              <Camera className="h-4 w-4 text-violet-300" />
            </span>
            <span className="text-[14px] font-medium text-zinc-200 truncate">Saved Snapshots</span>
          </div>
          <span className="text-[20px] font-semibold text-white tabular-nums shrink-0">
            {counts.snapshots}
            <span className="text-[13.5px] font-normal text-zinc-400"> / {limits.maxSnapshotsPerUser}</span>
          </span>
        </div>

        <div className="rounded-xl border border-zinc-800 bg-[#111116] px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="h-7 w-7 rounded-lg border border-[#2b3b6e] bg-[#141c38] flex items-center justify-center shrink-0">
              <Layers className="h-4 w-4 text-indigo-300" />
            </span>
            <span className="text-[14px] font-medium text-zinc-200 truncate">Total Created</span>
          </div>
          <span className="text-[20px] font-semibold text-white tabular-nums shrink-0">{counts.total}</span>
        </div>

        <div className="rounded-xl border border-zinc-800 bg-[#111116] px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="h-7 w-7 rounded-lg border border-[#1d543b] bg-[#0f261c] flex items-center justify-center shrink-0">
              <Shield className="h-4 w-4 text-emerald-300" />
            </span>
            <span className="text-[14px] font-medium text-zinc-200 truncate">Runtime Status</span>
          </div>
          <span
            className={`inline-flex items-center gap-2 rounded-md border px-2.5 py-1 text-[13.5px] font-semibold shrink-0 ${
              meta?.configured
                ? "border-[#1f593f] bg-[#10291e] text-emerald-200"
                : "border-[#6e4e1c] bg-[#261c0c] text-amber-200"
            }`}
          >
            <span className={`h-2 w-2 rounded-full ${meta?.configured ? "bg-emerald-400" : "bg-amber-400"}`} />
            {meta?.configured ? "Ready" : "Offline"}
          </span>
        </div>
      </div>

      {/* Launcher Card */}
      {showBuilder && (
        <div className="rounded-2xl border border-zinc-800 bg-[#0e0e13] overflow-hidden">
          <div className="p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left: 3 Colorful Workload Presets */}
            <div className="lg:col-span-6 space-y-3.5">
              <div>
                <h2 className="text-[22px] font-semibold text-white">Create a New Sandbox</h2>
                <p className="text-[15px] text-zinc-300 mt-1">
                  Choose what kind of workspace you want to spin up.
                </p>
              </div>

              <div className="space-y-3">
                {[
                  {
                    id: "coding-agent" as WorkloadType,
                    title: "Run a Coding Agent",
                    desc: "Run DeployAI Autonomous Agent, Claude Code, Codex, or OpenCode with optional repo clone.",
                    badge: "AI Agent",
                    icon: Sparkles,
                    activeWrap: "border-sky-500 bg-[#111927]",
                    iconWrap: "border-[#2a4570] bg-[#13223b] text-sky-300",
                    badgeWrap: "border-[#2a4570] bg-[#13223b] text-sky-200",
                    dotBg: "bg-sky-400 border-sky-400",
                  },
                  {
                    id: "my-code" as WorkloadType,
                    title: "Run My Code",
                    desc: "Build and run Node.js or Python apps with public HTTPS links on your exposed ports.",
                    badge: "Dev Server",
                    icon: Globe,
                    activeWrap: "border-emerald-500 bg-[#0f1f19]",
                    iconWrap: "border-[#1f543d] bg-[#10291f] text-emerald-300",
                    badgeWrap: "border-[#1f543d] bg-[#10291f] text-emerald-200",
                    dotBg: "bg-emerald-400 border-emerald-400",
                  },
                  {
                    id: "ai-code" as WorkloadType,
                    title: "Test Untrusted Code",
                    desc: "Execute scripts inside a locked-down sandbox with all outbound internet access disabled.",
                    badge: "Offline Safe",
                    icon: Lock,
                    activeWrap: "border-amber-500 bg-[#21190d]",
                    iconWrap: "border-[#634419] bg-[#291e0f] text-amber-300",
                    badgeWrap: "border-[#634419] bg-[#291e0f] text-amber-200",
                    dotBg: "bg-amber-400 border-amber-400",
                  },
                ].map((card) => {
                  const selected = workloadType === card.id;
                  const CardIcon = card.icon;
                  return (
                    <button
                      key={card.id}
                      type="button"
                      onClick={() => setWorkloadType(card.id)}
                      className={`w-full text-left rounded-xl border p-4.5 transition-colors flex items-start justify-between gap-4 ${
                        selected ? card.activeWrap : "border-zinc-800 bg-[#131319] hover:border-zinc-700"
                      }`}
                    >
                      <div className="flex items-start gap-3.5">
                        <span
                          className={`mt-0.5 h-9 w-9 rounded-lg border flex items-center justify-center shrink-0 ${card.iconWrap}`}
                        >
                          <CardIcon className="h-4.5 w-4.5" />
                        </span>
                        <div>
                          <div className="flex items-center gap-2.5 flex-wrap">
                            <span className="text-[16.5px] font-semibold text-white">{card.title}</span>
                            <span className={`rounded-md border px-2.5 py-0.5 text-[12.5px] font-medium ${card.badgeWrap}`}>
                              {card.badge}
                            </span>
                          </div>
                          <p className="text-[14px] text-zinc-300 mt-1.5 leading-relaxed">{card.desc}</p>
                        </div>
                      </div>
                      <div
                        className={`mt-1.5 h-5 w-5 rounded-full border flex items-center justify-center shrink-0 ${
                          selected ? card.dotBg : "border-zinc-600"
                        }`}
                      >
                        {selected && <div className="h-2 w-2 rounded-full bg-black" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right: Setup Form */}
            <div className="lg:col-span-6 rounded-xl border border-zinc-800 bg-[#131319] p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-zinc-800 pb-3.5">
                <span className="text-[17px] font-semibold text-white">Workspace Setup</span>
                <span className="rounded-md border border-zinc-700 bg-[#1c1c24] px-2.5 py-1 text-[12.5px] font-medium text-zinc-200">
                  Auto-stops when idle
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[14px] font-medium text-zinc-200 mb-1.5">
                    Project Repository
                  </label>
                  <select
                    value={selectedProjectId}
                    onChange={(e) => setSelectedProjectId(e.target.value)}
                    disabled={workloadType === "ai-code"}
                    className="w-full rounded-lg border border-zinc-700 bg-[#09090b] px-3.5 py-2.5 text-[14.5px] text-white focus:border-zinc-500 focus:outline-none disabled:opacity-50"
                  >
                    <option value="">Empty workspace</option>
                    {(meta?.projects || []).map((p: any) => (
                      <option key={p._id} value={p._id}>
                        {p.repoFullName || p.repoName} ({p.selectedBranch || "main"})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[14px] font-medium text-zinc-200 mb-1.5">
                    Environment
                  </label>
                  <select
                    value={selectedSnapshotId ? `snap:${selectedSnapshotId}` : template}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val.startsWith("snap:")) {
                        setSelectedSnapshotId(val.slice(5));
                      } else {
                        setSelectedSnapshotId("");
                        setTemplate(val as any);
                      }
                    }}
                    className="w-full rounded-lg border border-zinc-700 bg-[#09090b] px-3.5 py-2.5 text-[14.5px] text-white focus:border-zinc-500 focus:outline-none"
                  >
                    <option value="node22">Node.js 22</option>
                    <option value="python312">Python 3.12</option>
                    <option value="fullstack-agent">Full-Stack (Node + Tools)</option>
                    {snapshots.length > 0 && (
                      <optgroup label="Saved Snapshots">
                        {snapshots.map((sn) => (
                          <option key={sn._id} value={`snap:${sn._id}`}>
                            Snapshot: {sn.name}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                </div>

                {workloadType === "coding-agent" && (
                  <div>
                    <label className="block text-[14px] font-medium text-zinc-200 mb-1.5">
                      Pre-Install CLI Tool
                    </label>
                    <select
                      value={agentTool}
                      onChange={(e) => setAgentTool(e.target.value as any)}
                      className="w-full rounded-lg border border-zinc-700 bg-[#09090b] px-3.5 py-2.5 text-[14.5px] text-white focus:border-zinc-500 focus:outline-none"
                    >
                      <option value="claude">DeployAI + Claude Code</option>
                      <option value="codex">DeployAI + OpenAI Codex</option>
                      <option value="opencode">DeployAI + OpenCode</option>
                      <option value="none">DeployAI Built-in Agent Only</option>
                    </select>
                  </div>
                )}

                <div>
                  <label className="block text-[14px] font-medium text-zinc-200 mb-1.5">
                    Auto-Stop Timer
                  </label>
                  <select
                    value={timeoutMinutes}
                    onChange={(e) => setTimeoutMinutes(Number(e.target.value))}
                    className="w-full rounded-lg border border-zinc-700 bg-[#09090b] px-3.5 py-2.5 text-[14.5px] text-white focus:border-zinc-500 focus:outline-none"
                  >
                    <option value={5}>5 minutes</option>
                    <option value={10}>10 minutes</option>
                    <option value={20}>20 minutes</option>
                    <option value={30}>30 minutes</option>
                  </select>
                </div>

                <div className={workloadType === "coding-agent" ? "sm:col-span-2" : ""}>
                  <label className="block text-[14px] font-medium text-zinc-200 mb-1.5">
                    Workspace Name (Optional)
                  </label>
                  <input
                    type="text"
                    value={sandboxName}
                    onChange={(e) => setSandboxName(e.target.value)}
                    placeholder="e.g. api-feature-workspace"
                    className="w-full rounded-lg border border-zinc-700 bg-[#09090b] px-3.5 py-2.5 text-[14.5px] text-white placeholder:text-zinc-500 focus:border-zinc-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="border-t border-zinc-800 pt-3">
                <button
                  type="button"
                  onClick={() => setShowAdvanced((v) => !v)}
                  className="inline-flex items-center gap-2 text-[14px] font-medium text-zinc-200 hover:text-white transition-colors"
                >
                  <SlidersHorizontal className="h-4 w-4 text-sky-300" />
                  <span>Advanced Options (CPU, Memory, Ports &amp; Env Vars)</span>
                  {showAdvanced ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                </button>

                {showAdvanced && (
                  <div className="mt-4 space-y-4 pt-2">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-[14px] font-medium text-zinc-200 mb-1.5">
                          Isolation Mode
                        </label>
                        <select
                          value={runtime}
                          onChange={(e) => setRuntime(e.target.value as any)}
                          className="w-full rounded-lg border border-zinc-700 bg-[#09090b] px-3.5 py-2.5 text-[14.5px] text-white focus:border-zinc-500 focus:outline-none"
                        >
                          <option value="gvisor">Standard (Fast Sandbox)</option>
                          <option value="vm">Dedicated VM (MicroVM)</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[14px] font-medium text-zinc-200 mb-1.5">
                          Compute Size
                        </label>
                        <select
                          value={computeTier}
                          onChange={(e) => setComputeTier(e.target.value as any)}
                          className="w-full rounded-lg border border-zinc-700 bg-[#09090b] px-3.5 py-2.5 text-[14.5px] text-white focus:border-zinc-500 focus:outline-none"
                        >
                          <option value="eco">Small · 0.5 vCPU · 512 MB</option>
                          <option value="std">Standard · 1 vCPU · 1 GB</option>
                          <option value="pro">Large · 2 vCPU · 2 GB</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[14px] font-medium text-zinc-200 mb-1.5">
                        Preview Ports (comma separated)
                      </label>
                      <input
                        type="text"
                        value={blockNetwork ? "Disabled in Offline Safe mode" : portsInput}
                        onChange={(e) => setPortsInput(e.target.value)}
                        disabled={blockNetwork}
                        placeholder="3000, 5173"
                        className="w-full rounded-lg border border-zinc-700 bg-[#09090b] px-3.5 py-2.5 text-[14.5px] text-white placeholder:text-zinc-500 focus:border-zinc-500 focus:outline-none disabled:opacity-50"
                      />
                    </div>

                    <div>
                      <label className="block text-[14px] font-medium text-zinc-200 mb-1.5">
                        Startup Command (Optional)
                      </label>
                      <input
                        type="text"
                        value={initialCommand}
                        onChange={(e) => setInitialCommand(e.target.value)}
                        placeholder={
                          workloadType === "ai-code"
                            ? "python3 -c 'print(2 + 2)'"
                            : "npm install && npm test"
                        }
                        className="w-full rounded-lg border border-zinc-700 bg-[#09090b] px-3.5 py-2.5 text-[14.5px] text-white placeholder:text-zinc-500 focus:border-zinc-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[14px] font-medium text-zinc-200 mb-1.5">
                        Temporary Environment Variables (One KEY=VALUE per line)
                      </label>
                      <textarea
                        rows={2}
                        value={ephemeralEnvText}
                        onChange={(e) => setEphemeralEnvText(e.target.value)}
                        placeholder="ANTHROPIC_API_KEY=sk-ant-... or NODE_ENV=development"
                        className="w-full rounded-lg border border-zinc-700 bg-[#09090b] px-3.5 py-2.5 text-[14px] text-white placeholder:text-zinc-500 focus:border-zinc-500 focus:outline-none"
                      />
                    </div>

                    <label className="flex items-center gap-2.5 text-[14.5px] text-zinc-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={blockNetwork}
                        disabled={workloadType === "ai-code"}
                        onChange={(e) => setBlockNetwork(e.target.checked)}
                        className="h-4 w-4 rounded border-zinc-700 bg-zinc-900"
                      />
                      <span>Turn off all outbound internet access</span>
                    </label>
                  </div>
                )}
              </div>

              <div className="pt-1 flex justify-end">
                <button
                  type="button"
                  disabled={launching || !meta?.configured}
                  onClick={() => handleLaunchSandbox()}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-lg bg-white hover:bg-zinc-200 disabled:opacity-50 text-black px-6 py-2.5 text-[15px] font-semibold transition-colors"
                >
                  {launching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
                  <span>{launching ? "Starting Workspace..." : "Launch Sandbox"}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Full-Width Interactive Studio */}
      <div className="rounded-xl border border-zinc-800 bg-[#111116] overflow-hidden flex flex-col">
        {!activeSandbox ? (
          <div className="p-10 text-center space-y-2">
            <Box className="h-11 w-11 text-sky-300 mx-auto" />
            <p className="text-[17px] font-semibold text-white">No workspace selected</p>
            <p className="text-[14.5px] text-zinc-300">
              Click <span className="font-semibold text-white">New Sandbox</span> above or select a workspace from history below.
            </p>
          </div>
        ) : (
          <>
            {/* Studio Header */}
            <div className="px-5 py-4 border-b border-zinc-800 bg-[#15151c] flex flex-col md:flex-row md:items-center md:justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h2 className="text-[20px] font-semibold text-white truncate">{activeSandbox.name}</h2>

                  <span
                    className={`inline-flex items-center gap-2 rounded-md border px-2.5 py-0.5 text-[13px] font-semibold ${
                      activeSandbox.status === "running"
                        ? "border-[#1f593f] bg-[#10291e] text-emerald-200"
                        : "border-zinc-700 bg-[#1e1e26] text-zinc-200"
                    }`}
                  >
                    <span
                      className={`h-2 w-2 rounded-full ${
                        activeSandbox.status === "running" ? "bg-emerald-400" : "bg-zinc-400"
                      }`}
                    />
                    {activeSandbox.status === "running"
                      ? "Running"
                      : activeSandbox.status === "terminated"
                      ? "Stopped"
                      : activeSandbox.status}
                  </span>

                  <span
                    className={`rounded-md border px-2.5 py-0.5 text-[12.5px] font-medium ${
                      workloadStyle(activeSandbox.workloadType).pillClass
                    }`}
                  >
                    {workloadStyle(activeSandbox.workloadType).label}
                  </span>

                  {activeSandbox.blockNetwork && (
                    <span className="inline-flex items-center gap-1.5 rounded-md border border-[#634419] bg-[#241a0d] px-2.5 py-0.5 text-[12.5px] font-medium text-amber-200">
                      <WifiOff className="h-3.5 w-3.5" />
                      Offline
                    </span>
                  )}
                </div>

                <div className="mt-2 flex items-center gap-4 flex-wrap text-[14px] text-zinc-300">
                  <span className="inline-flex items-center gap-1.5">
                    <Shield className="h-4 w-4 text-sky-300" />
                    {activeSandbox.runtime === "vm" ? "MicroVM" : "Standard Sandbox"}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Cpu className="h-4 w-4 text-violet-300" />
                    {activeSandbox.cpu} vCPU ·{" "}
                    {activeSandbox.memoryMiB >= 1024
                      ? `${activeSandbox.memoryMiB / 1024} GB`
                      : `${activeSandbox.memoryMiB} MB`}
                  </span>
                  {activeSandbox.repoFullName && (
                    <span className="inline-flex items-center gap-1.5">
                      <GitBranch className="h-4 w-4 text-emerald-300" />
                      {activeSandbox.repoFullName} ({activeSandbox.branch})
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="h-4 w-4 text-zinc-300" />
                    {activeSandbox.status === "running"
                      ? `Auto-stops at ${new Date(activeSandbox.expiresAt).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}`
                      : activeSandbox.terminationReason || "Stopped"}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                {activeSandbox.status === "running" && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setSnapshotTarget(activeSandbox);
                        setSnapshotName(`${activeSandbox.name}-snap`);
                      }}
                      className="inline-flex items-center gap-2 rounded-lg border border-[#3c2d6b] bg-[#1c1633] hover:bg-[#261e45] px-4 py-2 text-[14px] font-medium text-violet-100 transition-colors"
                    >
                      <Camera className="h-4 w-4 text-violet-300" />
                      <span>Save Snapshot</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTerminate(activeSandbox)}
                      className="inline-flex items-center gap-2 rounded-lg border border-red-800 bg-[#2b1216] hover:bg-[#3b191e] px-4 py-2 text-[14px] font-medium text-red-100 transition-colors"
                    >
                      <Square className="h-4 w-4 text-red-300" />
                      <span>Stop</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Colorful Solid Tabs */}
            <div className="px-5 border-b border-zinc-800 bg-[#121218] flex items-center gap-1 overflow-x-auto">
              {[
                { id: "agent" as const, label: "AI Agent", icon: Sparkles, accent: "text-sky-300" },
                { id: "code" as const, label: "Code Runner", icon: Code2, accent: "text-amber-300" },
                { id: "terminal" as const, label: "Terminal", icon: Terminal, accent: "text-emerald-300" },
                { id: "files" as const, label: "Files", icon: FolderOpen, accent: "text-violet-300" },
                {
                  id: "tunnels" as const,
                  label:
                    activeSandbox.status === "running"
                      ? `Preview Links (${activeSandbox.tunnels?.length || 0})`
                      : "Preview Links",
                  icon: Globe,
                  accent: "text-sky-300",
                },
                { id: "diff" as const, label: "Git Changes", icon: GitBranch, accent: "text-emerald-300" },
              ].map((tab) => {
                const Icon = tab.icon;
                const active = workspaceTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setWorkspaceTab(tab.id);
                      if (tab.id === "files" && activeSandbox.status === "running") {
                        loadDirectory(activeSandbox, currentDir || activeSandbox.workdir || "/workspace");
                      } else if (tab.id === "diff" && activeSandbox.status === "running") {
                        loadGitDiff(activeSandbox);
                      }
                    }}
                    className={`inline-flex items-center gap-2 px-4 py-3 text-[14.5px] font-medium border-b-2 whitespace-nowrap transition-colors ${
                      active
                        ? "border-white text-white"
                        : "border-transparent text-zinc-400 hover:text-zinc-100"
                    }`}
                  >
                    <Icon className={`h-4 w-4 ${active ? tab.accent : "text-zinc-400"}`} />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* TAB 1: AUTONOMOUS AI AGENT */}
            {workspaceTab === "agent" && (
              <div className="p-5 space-y-5 bg-[#0e0e13]">
                {/* Agent Control Bar */}
                {activeSandbox.status === "running" && (
                  <div className="rounded-xl border border-[#24395c] bg-[#111722] p-4 sm:p-5 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <span className="h-8 w-8 rounded-lg border border-[#2c4a7a] bg-[#162640] flex items-center justify-center">
                          <Bot className="h-4.5 w-4.5 text-sky-300" />
                        </span>
                        <div>
                          <h3 className="text-[16px] font-semibold text-white">Autonomous Sandbox Agent</h3>
                          <p className="text-[13.5px] text-zinc-300">
                            Inspects files, edits code directly in the container, installs packages, and verifies tests automatically.
                          </p>
                        </div>
                      </div>

                      <select
                        value={agentRunMode}
                        onChange={(e) => setAgentRunMode(e.target.value as any)}
                        className="rounded-lg border border-zinc-700 bg-[#09090b] px-3.5 py-2 text-[14px] font-medium text-white focus:outline-none"
                      >
                        <option value="deployai">DeployAI Built-in Agent</option>
                        <option value="claude">Claude Code CLI (claude -p)</option>
                        <option value="codex">OpenAI Codex CLI (codex exec)</option>
                        <option value="opencode">OpenCode CLI (opencode run)</option>
                      </select>
                    </div>

                    {/* Quick Agent Prompts */}
                    <div className="flex items-center gap-2 flex-wrap">
                      {[
                        "Inspect the workspace, summarize the project files, and check dependencies",
                        "Create an Express server on port 3000 with /health endpoint, start it, and verify it responds 200",
                        "Find and fix any bugs or missing error handling, then run tests to verify",
                      ].map((sample, idx) => (
                        <button
                          key={idx}
                          type="button"
                          disabled={runningAgent}
                          onClick={() => setAgentPrompt(sample)}
                          className="rounded-lg border border-zinc-700 bg-[#161a24] hover:bg-[#1e2433] px-3 py-1.5 text-[13px] font-medium text-zinc-200 transition-colors text-left"
                        >
                          {sample.slice(0, 56)}...
                        </button>
                      ))}
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2.5">
                      <textarea
                        rows={2}
                        value={agentPrompt}
                        onChange={(e) => setAgentPrompt(e.target.value)}
                        placeholder="Describe what the coding agent should build, debug, refactor, or test inside this workspace..."
                        className="flex-1 rounded-lg border border-zinc-700 bg-[#09090b] px-4 py-2.5 text-[14.5px] text-white placeholder:text-zinc-500 focus:border-sky-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={runningAgent || !agentPrompt.trim()}
                        onClick={() => handleRunAgent()}
                        className="inline-flex items-center justify-center gap-2 rounded-lg bg-white hover:bg-zinc-200 disabled:opacity-50 text-black px-5 py-2.5 text-[14.5px] font-semibold transition-colors shrink-0"
                      >
                        {runningAgent ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                        <span>{runningAgent ? "Agent Working..." : "Run Agent Task"}</span>
                      </button>
                    </div>

                    {/* Live Running Steps */}
                    {runningAgent && (
                      <div className="rounded-lg border border-zinc-800 bg-[#0b0d12] p-3.5 space-y-2">
                        <div className="flex items-center gap-2 text-[13.5px] font-semibold text-sky-300">
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>Live Agent Execution Steps</span>
                        </div>
                        {liveAgentSteps.length === 0 ? (
                          <div className="text-[13.5px] text-zinc-400">Analyzing workspace...</div>
                        ) : (
                          <div className="space-y-1.5">
                            {liveAgentSteps.map((st, i) => (
                              <div key={i} className="flex items-center justify-between gap-3 text-[13.5px] text-zinc-200">
                                <span className="inline-flex items-center gap-2 min-w-0">
                                  <Wrench className="h-3.5 w-3.5 text-sky-300 shrink-0" />
                                  <span className="font-semibold text-white">{st.tool}</span>
                                  <span className="text-zinc-400 truncate">{st.argsSummary}</span>
                                </span>
                                <span className="text-[12.5px] text-emerald-300 shrink-0">{st.resultSummary}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Past Agent Runs */}
                {(!activeSandbox.agentRuns || activeSandbox.agentRuns.length === 0) ? (
                  <div className="rounded-xl border border-zinc-800 bg-[#131319] p-8 text-center space-y-1.5">
                    <Sparkles className="h-8 w-8 text-sky-300 mx-auto" />
                    <p className="text-[15.5px] font-semibold text-white">No agent tasks run yet</p>
                    <p className="text-[14px] text-zinc-300">
                      Give the agent a task above to inspect files, write code, run tests, and start previews automatically.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {[...activeSandbox.agentRuns].reverse().map((run, idx) => (
                      <div key={idx} className="rounded-xl border border-zinc-800 bg-[#131319] p-5 space-y-3.5">
                        <div className="flex items-start justify-between gap-3 flex-wrap">
                          <div className="space-y-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="rounded-md border border-[#2a4570] bg-[#13223b] px-2.5 py-0.5 text-[12.5px] font-semibold text-sky-200">
                                {run.agentMode === "deployai" ? "DeployAI Agent" : run.agentMode}
                              </span>
                              <span
                                className={`rounded-md border px-2.5 py-0.5 text-[12.5px] font-semibold ${
                                  run.status === "completed"
                                    ? "border-[#1f593f] bg-[#10291e] text-emerald-200"
                                    : "border-red-800 bg-[#2b1216] text-red-200"
                                }`}
                              >
                                {run.status}
                              </span>
                              <span className="text-[13px] text-zinc-400">
                                {(run.durationMs / 1000).toFixed(1)}s · {run.steps?.length || 0} steps
                              </span>
                            </div>
                            <div className="text-[15.5px] font-semibold text-white pt-1">{run.prompt}</div>
                          </div>
                        </div>

                        {run.filesChanged && run.filesChanged.length > 0 && (
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-[13px] font-medium text-zinc-300">Modified Files:</span>
                            {run.filesChanged.map((fp) => (
                              <span
                                key={fp}
                                className="rounded-md border border-[#3c2d6b] bg-[#1c1633] px-2.5 py-0.5 text-[12.5px] font-medium text-violet-200"
                              >
                                {fp}
                              </span>
                            ))}
                          </div>
                        )}

                        {run.steps && run.steps.length > 0 && (
                          <div className="rounded-lg border border-zinc-800 bg-[#0c0c10] p-3 space-y-1.5 max-h-48 overflow-y-auto">
                            {run.steps.map((st, sIdx) => (
                              <div key={sIdx} className="flex items-center justify-between gap-3 text-[13px]">
                                <span className="text-zinc-200 truncate">
                                  <span className="font-semibold text-sky-300">{st.tool}</span>{" "}
                                  <span className="text-zinc-400">{st.argsSummary}</span>
                                </span>
                                <span className="text-zinc-300 shrink-0">{st.resultSummary}</span>
                              </div>
                            ))}
                          </div>
                        )}

                        <div className="rounded-lg border border-zinc-800 bg-[#0d0e13] p-4 text-[14.5px] text-zinc-100 whitespace-pre-wrap leading-relaxed">
                          {run.summary}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: MULTI-LANGUAGE CODE RUNNER */}
            {workspaceTab === "code" && (
              <div className="p-5 space-y-4 bg-[#0e0e13]">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-[16.5px] font-semibold text-white">Isolated Code Runner</h3>
                    <p className="text-[14px] text-zinc-300 mt-0.5">
                      Run multi-line JavaScript, Python, or Bash scripts directly inside the container without shell escaping issues.
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    {[
                      {
                        id: "javascript" as const,
                        label: "JavaScript",
                        sample: `console.log("Node version:", process.version);\nconsole.log("Network test:", typeof fetch);`,
                      },
                      {
                        id: "python" as const,
                        label: "Python",
                        sample: `import sys, os\nprint("Python:", sys.version.split()[0])\nprint("Files:", os.listdir("/workspace"))`,
                      },
                      {
                        id: "bash" as const,
                        label: "Bash",
                        sample: `uname -a\nls -la /workspace`,
                      },
                    ].map((lang) => (
                      <button
                        key={lang.id}
                        type="button"
                        onClick={() => {
                          setCodeLang(lang.id);
                          setCodeInput(lang.sample);
                        }}
                        className={`rounded-lg px-3.5 py-2 text-[13.5px] font-medium transition-colors ${
                          codeLang === lang.id
                            ? "bg-white text-black font-semibold"
                            : "border border-zinc-700 bg-[#17171f] text-zinc-200 hover:bg-[#20202b]"
                        }`}
                      >
                        {lang.label}
                      </button>
                    ))}
                  </div>
                </div>

                <textarea
                  rows={8}
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value)}
                  spellCheck={false}
                  disabled={activeSandbox.status !== "running"}
                  className="w-full rounded-xl border border-zinc-700 bg-[#09090b] p-4 font-mono text-[14px] text-white focus:border-amber-500 focus:outline-none disabled:opacity-60"
                />

                <div className="flex items-center justify-between gap-3">
                  <span className="text-[13.5px] text-zinc-400">
                    {activeSandbox.blockNetwork
                      ? "Air-gapped container: outbound internet blocked."
                      : "Runs inside isolated container."}
                  </span>
                  {activeSandbox.status === "running" && (
                    <button
                      type="button"
                      disabled={runningCode || !codeInput.trim()}
                      onClick={handleRunCodeSnippet}
                      className="inline-flex items-center gap-2 rounded-lg bg-white hover:bg-zinc-200 disabled:opacity-50 text-black px-5 py-2.5 text-[14.5px] font-semibold transition-colors"
                    >
                      {runningCode ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
                      <span>{runningCode ? "Executing..." : `Run ${codeLang}`}</span>
                    </button>
                  )}
                </div>

                {lastCodeResult && (
                  <div className="rounded-xl border border-zinc-800 bg-[#09090b] p-4 space-y-2">
                    <div className="flex items-center justify-between border-b border-zinc-800 pb-2">
                      <span className="text-[14px] font-semibold text-white">Execution Result</span>
                      <span
                        className={`rounded-md border px-2.5 py-0.5 text-[12.5px] font-semibold ${
                          lastCodeResult.exitCode === 0
                            ? "border-[#1f593f] bg-[#10291e] text-emerald-200"
                            : "border-red-800 bg-[#2b1216] text-red-200"
                        }`}
                      >
                        Exit {lastCodeResult.exitCode} · {lastCodeResult.durationMs}ms
                      </span>
                    </div>
                    {lastCodeResult.stdout && (
                      <pre className="font-mono text-[13.5px] text-zinc-100 whitespace-pre-wrap leading-relaxed">
                        {lastCodeResult.stdout}
                      </pre>
                    )}
                    {lastCodeResult.stderr && (
                      <pre className="font-mono text-[13.5px] text-red-300 whitespace-pre-wrap leading-relaxed">
                        {lastCodeResult.stderr}
                      </pre>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: TERMINAL */}
            {workspaceTab === "terminal" && (
              <div className="flex flex-col">
                <div className="p-5 bg-[#09090b] font-mono text-[14px] overflow-y-auto max-h-[400px] min-h-[240px] space-y-4">
                  {(!activeSandbox.execLogs || activeSandbox.execLogs.length === 0) && !liveStreamBuffer && (
                    <div className="font-sans text-[14.5px] text-zinc-300">
                      Workspace directory: <span className="font-semibold text-white">{activeSandbox.workdir}</span>
                    </div>
                  )}

                  {(activeSandbox.execLogs || []).map((log, i) => (
                    <div key={i} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 border-b border-zinc-900 pb-1.5">
                        <span className="text-sky-300 font-semibold">$ {log.command}</span>
                        <span
                          className={`font-sans rounded border px-2.5 py-0.5 text-[12.5px] font-semibold shrink-0 ${
                            log.exitCode === 0
                              ? "border-[#1f593f] bg-[#10291e] text-emerald-200"
                              : "border-red-800 bg-[#2b1216] text-red-200"
                          }`}
                        >
                          exit {log.exitCode} · {log.durationMs}ms
                        </span>
                      </div>
                      {log.stdout && (
                        <pre className="whitespace-pre-wrap break-words text-zinc-100 leading-relaxed">
                          {log.stdout}
                        </pre>
                      )}
                      {log.stderr && (
                        <pre className="whitespace-pre-wrap break-words text-red-300 leading-relaxed">
                          {log.stderr}
                        </pre>
                      )}
                    </div>
                  ))}

                  {liveStreamBuffer && (
                    <div className="space-y-1">
                      <div className="font-sans text-amber-300 text-[13px] font-medium">Running command...</div>
                      <pre className="whitespace-pre-wrap break-words text-zinc-100 leading-relaxed">
                        {liveStreamBuffer}
                      </pre>
                    </div>
                  )}
                  <div ref={terminalEndRef} />
                </div>

                {activeSandbox.status === "running" && (
                  <div className="p-4 border-t border-zinc-800 bg-[#131319] space-y-3">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2 flex-wrap">
                        {["ls -la", "pwd", "node -v", "python3 --version", "git status"].map((qCmd) => (
                          <button
                            key={qCmd}
                            type="button"
                            disabled={runningCmd}
                            onClick={() => handleExecCommand(qCmd)}
                            className="rounded-lg border border-zinc-700 bg-[#1b1b24] hover:bg-[#252532] px-3 py-1.5 text-[13.5px] font-medium text-zinc-100 transition-colors"
                          >
                            {qCmd}
                          </button>
                        ))}
                      </div>
                      <label className="flex items-center gap-2 text-[14px] text-zinc-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={ptyEnabled}
                          onChange={(e) => setPtyEnabled(e.target.checked)}
                          className="h-4 w-4 rounded border-zinc-700 bg-zinc-900"
                        />
                        <span>Interactive PTY mode</span>
                      </label>
                    </div>

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleExecCommand();
                      }}
                      className="flex items-center gap-2.5"
                    >
                      <span className="text-[14px] font-medium text-sky-300 shrink-0">{currentDir} $</span>
                      <input
                        type="text"
                        value={cmdInput}
                        onChange={(e) => setCmdInput(e.target.value)}
                        placeholder="Enter command (e.g. npm test, python3 app.py)"
                        className="flex-1 rounded-lg border border-zinc-700 bg-[#09090b] px-4 py-2.5 font-mono text-[14px] text-white placeholder:text-zinc-500 focus:border-zinc-500 focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={runningCmd || !cmdInput.trim()}
                        className="inline-flex items-center gap-2 rounded-lg bg-white hover:bg-zinc-200 disabled:opacity-50 text-black px-5 py-2.5 text-[14.5px] font-semibold transition-colors"
                      >
                        {runningCmd ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
                        <span>Run</span>
                      </button>
                    </form>
                  </div>
                )}
              </div>
            )}

            {/* TAB 4: FILES */}
            {workspaceTab === "files" && (
              <div className="grid grid-cols-1 md:grid-cols-12 min-h-[380px]">
                {activeSandbox.status !== "running" ? (
                  <div className="md:col-span-12 p-10 text-center text-[15px] text-zinc-300">
                    Workspace is stopped. Start a running sandbox or launch a snapshot to browse files.
                  </div>
                ) : (
                  <>
                    <div className="md:col-span-5 border-r border-zinc-800 p-4 space-y-2.5 max-h-[460px] overflow-y-auto bg-[#0e0e13]">
                      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-zinc-800">
                        <span className="text-[14px] font-semibold text-white truncate">{currentDir}</span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {currentDir !== "/" && (
                            <button
                              type="button"
                              onClick={() => {
                                const parent = currentDir.split("/").slice(0, -1).join("/") || "/";
                                loadDirectory(activeSandbox, parent);
                              }}
                              className="rounded-lg border border-zinc-700 bg-[#1a1a22] px-3 py-1 text-[13px] font-medium text-white hover:bg-[#24242f]"
                            >
                              Up
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => loadDirectory(activeSandbox, currentDir)}
                            className="rounded-lg border border-zinc-700 bg-[#1a1a22] px-3 py-1 text-[13px] font-medium text-white hover:bg-[#24242f]"
                          >
                            Reload
                          </button>
                        </div>
                      </div>

                      {loadingFiles ? (
                        <div className="py-8 flex justify-center text-zinc-300">
                          <Loader2 className="h-5 w-5 animate-spin" />
                        </div>
                      ) : dirEntries.length === 0 ? (
                        <div className="py-8 text-center text-[14.5px] text-zinc-400">Folder is empty.</div>
                      ) : (
                        <div className="space-y-1">
                          {dirEntries.map((entry) => (
                            <button
                              key={entry.path}
                              type="button"
                              onClick={() => handleOpenFile(entry)}
                              className={`w-full flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-[14px] transition-colors ${
                                openFilePath === entry.path
                                  ? "bg-[#1f212b] text-white font-semibold"
                                  : "text-zinc-200 hover:bg-[#171720]"
                              }`}
                            >
                              <span className="flex items-center gap-2.5 min-w-0">
                                {entry.type === "directory" ? (
                                  <Folder className="h-4 w-4 text-sky-300 shrink-0" />
                                ) : (
                                  <FileCode2 className="h-4 w-4 text-violet-300 shrink-0" />
                                )}
                                <span className="truncate">{entry.name}</span>
                              </span>
                              {entry.type === "file" && (
                                <span className="text-[12.5px] text-zinc-400 shrink-0">
                                  {entry.size < 1024 ? `${entry.size} B` : `${(entry.size / 1024).toFixed(1)} KB`}
                                </span>
                              )}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="md:col-span-7 flex flex-col p-4 bg-[#09090b]">
                      {!openFilePath ? (
                        <div className="flex-1 flex items-center justify-center text-[14.5px] text-zinc-400">
                          Select a file on the left to inspect or edit it.
                        </div>
                      ) : (
                        <>
                          <div className="flex items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-zinc-800">
                            <span className="text-[14px] font-semibold text-white truncate">{openFilePath}</span>
                            <button
                              type="button"
                              disabled={savingFile}
                              onClick={handleSaveFile}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-white hover:bg-zinc-200 text-black px-3.5 py-1.5 text-[13.5px] font-semibold"
                            >
                              {savingFile ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                              <span>Save</span>
                            </button>
                          </div>
                          <textarea
                            value={openFileContent}
                            onChange={(e) => setOpenFileContent(e.target.value)}
                            spellCheck={false}
                            className="flex-1 w-full bg-[#111116] border border-zinc-800 rounded-lg p-3.5 font-mono text-[13.5px] text-white focus:outline-none focus:border-zinc-600 resize-none min-h-[340px]"
                          />
                        </>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}

            {/* TAB 5: PREVIEW LINKS */}
            {workspaceTab === "tunnels" && (
              <div className="p-5 space-y-4 bg-[#0e0e13]">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <h4 className="text-[16.5px] font-semibold text-white">Live Preview Links</h4>
                    <p className="text-[14px] text-zinc-300 mt-0.5">
                      Servers listening on <code className="text-white">0.0.0.0</code> inside this workspace get HTTPS preview links.
                    </p>
                  </div>
                  {activeSandbox.status === "running" && (
                    <button
                      type="button"
                      onClick={handleRefreshTunnels}
                      className="inline-flex items-center gap-2 rounded-lg border border-zinc-700 bg-[#1a1a22] hover:bg-[#24242f] px-4 py-2 text-[14px] font-medium text-white"
                    >
                      <RefreshCw className="h-4 w-4 text-sky-300" />
                      <span>Refresh Links</span>
                    </button>
                  )}
                </div>

                {activeSandbox.status !== "running" ? (
                  <div className="rounded-xl border border-zinc-800 bg-[#131319] p-5 text-[14.5px] text-zinc-300">
                    This workspace is stopped. Start a running sandbox to open live preview links.
                  </div>
                ) : activeSandbox.blockNetwork ? (
                  <div className="rounded-xl border border-zinc-800 bg-[#131319] p-5 text-[14.5px] text-zinc-300 flex items-center gap-2.5">
                    <Lock className="h-4 w-4 shrink-0 text-amber-300" />
                    <span>Network access is turned off for this sandbox, so preview links are disabled.</span>
                  </div>
                ) : !activeSandbox.tunnels || activeSandbox.tunnels.length === 0 ? (
                  <div className="rounded-xl border border-zinc-800 bg-[#131319] p-6 text-center text-[14.5px] text-zinc-300">
                    No open preview links found yet (configured ports:{" "}
                    {activeSandbox.exposedPorts?.join(", ") || "none"}).
                  </div>
                ) : (
                  <div className="space-y-3">
                    {activeSandbox.tunnels.map((t) => (
                      <div
                        key={t.port}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-[#14141b] px-4 py-3.5"
                      >
                        <div className="min-w-0">
                          <div className="text-[14.5px] font-semibold text-white">Port {t.port}</div>
                          <div className="text-[14px] text-sky-300 truncate mt-0.5">{t.url}</div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(t.url);
                              setCopiedUrl(t.url);
                              setTimeout(() => setCopiedUrl(null), 1500);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-[#1c1c24] hover:bg-[#252530] px-3.5 py-2 text-[13.5px] font-medium text-white"
                          >
                            {copiedUrl === t.url ? <Check className="h-4 w-4 text-emerald-300" /> : <Copy className="h-4 w-4" />}
                            <span>Copy</span>
                          </button>
                          <a
                            href={t.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-2 rounded-lg bg-white hover:bg-zinc-200 px-4 py-2 text-[13.5px] font-semibold text-black"
                          >
                            <span>Open Preview</span>
                            <ExternalLink className="h-4 w-4" />
                          </a>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* TAB 6: GIT CHANGES DIFF */}
            {workspaceTab === "diff" && (
              <div className="p-5 space-y-4 bg-[#0e0e13]">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <h4 className="text-[16.5px] font-semibold text-white">Workspace Git Changes</h4>
                    <p className="text-[14px] text-zinc-300 mt-0.5">
                      Inspect every modification made inside a cloned Git repository before snapshotting or pushing.
                    </p>
                  </div>
                  {activeSandbox.status === "running" && (
                    <button
                      type="button"
                      onClick={() => loadGitDiff(activeSandbox)}
                      className="inline-flex items-center gap-2 rounded-lg border border-zinc-700 bg-[#1a1a22] hover:bg-[#24242f] px-4 py-2 text-[14px] font-medium text-white"
                    >
                      <RefreshCw className={`h-4 w-4 text-emerald-300 ${loadingDiff ? "animate-spin" : ""}`} />
                      <span>Refresh Diff</span>
                    </button>
                  )}
                </div>

                {activeSandbox.status !== "running" ? (
                  <div className="rounded-xl border border-zinc-800 bg-[#131319] p-5 text-[14.5px] text-zinc-300">
                    Start a running sandbox to inspect live Git diffs.
                  </div>
                ) : loadingDiff ? (
                  <div className="p-8 flex justify-center">
                    <Loader2 className="h-6 w-6 animate-spin text-zinc-300" />
                  </div>
                ) : !gitDiffData || !gitDiffData.hasGitRepo ? (
                  <div className="rounded-xl border border-zinc-800 bg-[#131319] p-6 text-[14.5px] text-zinc-300">
                    No Git repository found in <span className="font-semibold text-white">{activeSandbox.workdir}</span>. Select a Project Repository when creating a sandbox to track diffs.
                  </div>
                ) : !gitDiffData.statusText && !gitDiffData.patch ? (
                  <div className="rounded-xl border border-zinc-800 bg-[#131319] p-6 text-[14.5px] text-zinc-300">
                    Working tree is clean — no uncommitted edits yet.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {gitDiffData.statusText && (
                      <pre className="rounded-xl border border-zinc-800 bg-[#09090b] p-4 font-mono text-[13.5px] text-zinc-100 whitespace-pre-wrap">
                        {gitDiffData.statusText}
                      </pre>
                    )}
                    {gitDiffData.patch && (
                      <pre className="rounded-xl border border-zinc-800 bg-[#09090b] p-4 font-mono text-[13.5px] text-zinc-100 whitespace-pre-wrap max-h-[380px] overflow-y-auto">
                        {gitDiffData.patch}
                      </pre>
                    )}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {/* Saved Snapshots Section */}
      <div className="rounded-xl border border-zinc-800 bg-[#111116] overflow-hidden">
        <div className="px-5 py-4 border-b border-zinc-800 bg-[#15151c] flex items-center justify-between gap-4">
          <div>
            <h3 className="text-[17px] font-semibold text-white">Saved Snapshots ({snapshots.length})</h3>
            <p className="text-[14px] text-zinc-300 mt-0.5">
              Launch pre-configured workspaces directly from your saved images.
            </p>
          </div>
          <Link
            href={
              projectId
                ? `/dashboard/sandboxes/snapshots?projectId=${encodeURIComponent(projectId)}`
                : "/dashboard/sandboxes/snapshots"
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-[#1c1c24] hover:bg-[#252530] px-4 py-2 text-[14px] font-medium text-white transition-colors"
          >
            <span>Manage All</span>
            <ArrowRight className="h-4 w-4 text-violet-300" />
          </Link>
        </div>

        {snapshots.length === 0 ? (
          <div className="p-5 text-[14.5px] text-zinc-300">
            No snapshots saved yet. Start a sandbox and click <span className="font-semibold text-white">Save Snapshot</span> to store a reusable image.
          </div>
        ) : (
          <div className="p-4 grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {snapshots.slice(0, 6).map((sn) => (
              <div
                key={sn._id}
                className="rounded-xl border border-zinc-800 bg-[#15151c] p-4 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-[15.5px] font-semibold text-white truncate">{sn.name}</div>
                  <div className="text-[13.5px] text-zinc-300 mt-0.5 truncate">
                    {sn.runtime === "vm" ? "MicroVM" : "Standard"} ·{" "}
                    {new Date(sn.createdAt).toLocaleDateString()}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={launching}
                  onClick={() => handleLaunchSandbox(sn._id)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-white hover:bg-zinc-200 text-black px-3.5 py-2 text-[13.5px] font-semibold shrink-0"
                >
                  <Play className="h-3.5 w-3.5" />
                  <span>Launch</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Workspace History Below Snapshots */}
      <div className="rounded-xl border border-zinc-800 bg-[#111116] overflow-hidden">
        <div className="px-5 py-4 border-b border-zinc-800 bg-[#15151c] flex items-center justify-between gap-4">
          <div>
            <h3 className="text-[17px] font-semibold text-white">Workspace History ({sandboxes.length})</h3>
            <p className="text-[14px] text-zinc-300 mt-0.5">
              Select any workspace to view its AI Agent sessions, terminal logs, files, or stop a running instance.
            </p>
          </div>
          <span className="rounded-md border border-zinc-700 bg-[#1c1c24] px-3 py-1 text-[13px] font-medium text-zinc-200">
            Latest {sandboxes.length}
          </span>
        </div>

        {sandboxes.length === 0 ? (
          <div className="p-8 text-center text-[14.5px] text-zinc-300">
            No workspace runs recorded yet. Launch your first sandbox above.
          </div>
        ) : (
          <div className="divide-y divide-zinc-800">
            {sandboxes.map((sb) => {
              const selected = sb._id === activeSandboxId;
              const isRunning = sb.status === "running";
              const wStyle = workloadStyle(sb.workloadType);
              return (
                <div
                  key={sb._id}
                  onClick={() => {
                    setActiveSandboxId(sb._id);
                    setCurrentDir(sb.workdir || "/workspace");
                    setOpenFilePath(null);
                    setGitDiffData(null);
                    if (workspaceTab === "files" && sb.status === "running") {
                      loadDirectory(sb, sb.workdir || "/workspace");
                    }
                  }}
                  className={`px-5 py-4 cursor-pointer transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    selected ? "bg-[#191c26]" : "hover:bg-[#15161d]"
                  }`}
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className="text-[16px] font-semibold text-white truncate">{sb.name}</span>
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-0.5 text-[12.5px] font-semibold ${
                          isRunning
                            ? "border-[#1f593f] bg-[#10291e] text-emerald-200"
                            : "border-zinc-700 bg-[#1c1c24] text-zinc-200"
                        }`}
                      >
                        <span
                          className={`h-2 w-2 rounded-full ${
                            isRunning
                              ? "bg-emerald-400"
                              : sb.status === "creating"
                              ? "bg-amber-400"
                              : "bg-zinc-400"
                          }`}
                        />
                        {isRunning ? "Running" : sb.status === "terminated" ? "Stopped" : sb.status}
                      </span>
                      <span className={`rounded-md border px-2.5 py-0.5 text-[12.5px] font-medium ${wStyle.pillClass}`}>
                        {wStyle.label}
                      </span>
                      <span className="rounded-md border border-zinc-700 bg-[#18181f] px-2.5 py-0.5 text-[12.5px] font-medium text-zinc-200">
                        {sb.runtime === "vm" ? "MicroVM" : "Standard"}
                      </span>
                      <span className="text-[13.5px] text-zinc-300">
                        {sb.cpu} vCPU ·{" "}
                        {sb.memoryMiB >= 1024 ? `${sb.memoryMiB / 1024} GB` : `${sb.memoryMiB} MB`}
                      </span>
                    </div>

                    <div className="text-[13.5px] text-zinc-400 flex items-center gap-3 flex-wrap">
                      <span>Created {new Date(sb.createdAt).toLocaleString()}</span>
                      {sb.repoFullName && (
                        <span>
                          · {sb.repoFullName} ({sb.branch})
                        </span>
                      )}
                      {sb.terminationReason && <span>· {sb.terminationReason}</span>}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {isRunning && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleTerminate(sb);
                        }}
                        className="rounded-lg border border-red-800 bg-[#2b1216] hover:bg-[#3b191e] px-3.5 py-1.5 text-[13.5px] font-medium text-red-100"
                      >
                        Stop
                      </button>
                    )}
                    <span
                      className={`rounded-lg border px-4 py-1.5 text-[13.5px] font-medium ${
                        selected
                          ? "border-sky-500 bg-[#13223b] text-sky-100"
                          : "border-zinc-700 bg-[#1c1c24] text-white"
                      }`}
                    >
                      {selected ? "Selected" : "Inspect"}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Create Snapshot Modal */}
      {snapshotTarget && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-[#111116] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-[19px] font-semibold text-white">Save Workspace Snapshot</h3>
              <button
                type="button"
                onClick={() => setSnapshotTarget(null)}
                className="text-zinc-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-[14.5px] text-zinc-300 leading-relaxed">
              Save all files and installed tools in{" "}
              <span className="text-white font-semibold">{snapshotTarget.name}</span> so you can launch new workspaces from this state later.
            </p>
            <div className="space-y-3.5">
              <div>
                <label className="block text-[14px] font-medium text-zinc-200 mb-1.5">Snapshot Name</label>
                <input
                  type="text"
                  value={snapshotName}
                  onChange={(e) => setSnapshotName(e.target.value)}
                  className="w-full rounded-lg border border-zinc-700 bg-[#09090b] px-3.5 py-2.5 text-[14.5px] text-white focus:outline-none focus:border-zinc-500"
                />
              </div>
              <div>
                <label className="block text-[14px] font-medium text-zinc-200 mb-1.5">Notes (Optional)</label>
                <textarea
                  rows={2}
                  value={snapshotDesc}
                  onChange={(e) => setSnapshotDesc(e.target.value)}
                  placeholder="Installed packages & tools..."
                  className="w-full rounded-lg border border-zinc-700 bg-[#09090b] px-3.5 py-2.5 text-[14.5px] text-white focus:outline-none focus:border-zinc-500"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setSnapshotTarget(null)}
                className="rounded-lg border border-zinc-700 bg-[#18181f] px-4 py-2 text-[14px] font-medium text-zinc-200 hover:bg-[#22222c]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={takingSnapshot}
                onClick={handleConfirmSnapshot}
                className="inline-flex items-center gap-2 rounded-lg bg-white hover:bg-zinc-200 text-black px-4.5 py-2 text-[14px] font-semibold"
              >
                {takingSnapshot ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
                <span>{takingSnapshot ? "Saving..." : "Save Snapshot"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Subtle Neutral Toast */}
      {toastMsg && (
        <div className="fixed bottom-5 right-5 z-50 rounded-xl border border-zinc-700 bg-[#18181f] px-4 py-3 text-[14.5px] font-medium text-white shadow-xl flex items-center gap-3">
          <span>{toastMsg}</span>
          <button type="button" onClick={() => setToastMsg(null)} className="text-zinc-400 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}
