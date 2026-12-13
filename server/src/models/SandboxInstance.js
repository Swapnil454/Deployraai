import mongoose from "mongoose";

const SandboxExecLogSchema = new mongoose.Schema(
  {
    command: { type: String, required: true },
    cwd: { type: String, default: "/workspace" },
    exitCode: { type: Number, default: 0 },
    stdout: { type: String, default: "" },
    stderr: { type: String, default: "" },
    durationMs: { type: Number, default: 0 },
    ranAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const SandboxTunnelSchema = new mongoose.Schema(
  {
    port: { type: Number, required: true },
    url: { type: String, required: true },
  },
  { _id: false }
);

const SandboxAgentStepSchema = new mongoose.Schema(
  {
    tool: { type: String, required: true },
    argsSummary: { type: String, default: "" },
    resultSummary: { type: String, default: "" },
    ranAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const SandboxAgentRunSchema = new mongoose.Schema(
  {
    prompt: { type: String, required: true },
    agentMode: { type: String, enum: ["deployai", "claude", "codex", "opencode"], default: "deployai" },
    status: { type: String, enum: ["completed", "failed"], default: "completed" },
    summary: { type: String, default: "" },
    filesChanged: { type: [String], default: [] },
    steps: { type: [SandboxAgentStepSchema], default: [] },
    tokensUsed: { type: Number, default: 0 },
    durationMs: { type: Number, default: 0 },
    ranAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const SandboxInstanceSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Project",
      required: false,
      index: true,
    },
    name: { type: String, required: true, trim: true },
    workloadType: {
      type: String,
      enum: ["coding-agent", "my-code", "ai-code"],
      default: "my-code",
    },
    agentTool: {
      type: String,
      enum: ["none", "claude", "codex", "opencode"],
      default: "none",
    },
    template: {
      type: String,
      enum: ["node22", "python312", "fullstack-agent", "custom-snapshot"],
      default: "node22",
    },
    baseImage: { type: String, required: true },
    sourceSnapshotId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "SandboxSnapshot",
      required: false,
    },
    provider: {
      type: String,
      enum: ["modal"],
      default: "modal",
    },
    modalSandboxId: {
      type: String,
      required: true,
      index: true,
    },
    modalAppName: {
      type: String,
      default: "deployai-sandboxes",
    },
    runtime: {
      type: String,
      enum: ["gvisor", "vm"],
      default: "gvisor",
    },
    cpu: { type: Number, default: 1 },
    memoryMiB: { type: Number, default: 1024 },
    blockNetwork: { type: Boolean, default: false },
    exposedPorts: { type: [Number], default: [] },
    tunnels: { type: [SandboxTunnelSchema], default: [] },
    workdir: { type: String, default: "/workspace" },
    repoFullName: { type: String, default: "" },
    branch: { type: String, default: "" },
    status: {
      type: String,
      enum: ["creating", "running", "terminated", "failed"],
      default: "creating",
      index: true,
    },
    terminationReason: { type: String, default: "" },
    errorMessage: { type: String, default: "" },
    idleTimeoutMs: { type: Number, default: 300_000 },
    lastActivityAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, required: true },
    terminatedAt: { type: Date },
    purgeAt: { type: Date },
    execLogs: { type: [SandboxExecLogSchema], default: [] },
    agentRuns: { type: [SandboxAgentRunSchema], default: [] },
  },
  { timestamps: true }
);

SandboxInstanceSchema.index({ userId: 1, status: 1, createdAt: -1 });
// Purge terminated sandbox metadata after 30 days (set only upon termination/failure)
SandboxInstanceSchema.index({ purgeAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.models.SandboxInstance ||
  mongoose.model("SandboxInstance", SandboxInstanceSchema);
