import mongoose from "mongoose";

const SandboxSnapshotSchema = new mongoose.Schema(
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
    sourceSandboxId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "SandboxInstance",
      required: false,
    },
    sourceModalSandboxId: { type: String, default: "" },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: "", trim: true },
    modalImageId: { type: String, required: true },
    baseTemplate: { type: String, default: "node22" },
    workloadType: {
      type: String,
      enum: ["coding-agent", "my-code", "ai-code"],
      default: "my-code",
    },
    runtime: {
      type: String,
      enum: ["gvisor", "vm"],
      default: "gvisor",
    },
    workdir: { type: String, default: "/workspace" },
    repoFullName: { type: String, default: "" },
    branch: { type: String, default: "" },
    status: {
      type: String,
      enum: ["ready", "deleted"],
      default: "ready",
    },
    expiresAt: {
      type: Date,
      default: () => new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    },
  },
  { timestamps: true }
);

SandboxSnapshotSchema.index({ userId: 1, status: 1, createdAt: -1 });
// Auto-expire Modal 30-day TTL snapshot records cleanly
SandboxSnapshotSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.models.SandboxSnapshot ||
  mongoose.model("SandboxSnapshot", SandboxSnapshotSchema);
