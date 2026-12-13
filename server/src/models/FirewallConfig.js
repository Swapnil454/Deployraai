import mongoose from "mongoose";

const FirewallRuleSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    name: { type: String, required: true, maxlength: 80 },
    enabled: { type: Boolean, default: true },
    priority: { type: Number, default: 100 },
    action: {
      type: String,
      enum: ["allow", "deny", "challenge", "log", "rate_limit"],
      required: true,
    },
    conditionField: {
      type: String,
      enum: ["path", "ip", "country", "user_agent", "method", "query"],
      required: true,
    },
    operator: {
      type: String,
      enum: ["eq", "neq", "contains", "starts_with"],
      default: "starts_with",
    },
    value: { type: String, required: true, maxlength: 256 },
    rateLimitMax: { type: Number, default: 60 },
    rateLimitWindowSec: { type: Number, default: 60 },
  },
  { _id: false }
);

const FirewallIpEntrySchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    ipOrCidr: { type: String, required: true, maxlength: 64 },
    action: { type: String, enum: ["deny", "bypass"], default: "deny" },
    notes: { type: String, maxlength: 140, default: "" },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const FirewallConfigSchema = new mongoose.Schema(
  {
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: "Project", required: true, unique: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    firewallEnabled: { type: Boolean, default: true },
    attackModeEnabled: { type: Boolean, default: false },
    systemMitigationsEnabled: { type: Boolean, default: true },
    aiBotsMode: {
      type: String,
      enum: ["allow", "log", "block"],
      default: "allow",
    },
    botProtectionMode: {
      type: String,
      enum: ["off", "log", "challenge", "block"],
      default: "off",
    },
    rules: { type: [FirewallRuleSchema], default: [] },
    ipBlocks: { type: [FirewallIpEntrySchema], default: [] },
    sdkVerification: {
      verified: { type: Boolean, default: false },
      lastVerifiedAt: { type: Date, default: null },
      lastCommitSha: { type: String, default: null },
      filePath: { type: String, default: null },
      reason: { type: String, default: null },
    },
    vercelSync: {
      synced: { type: Boolean, default: false },
      lastSyncedAt: { type: Date, default: null },
      error: { type: String, default: null },
    },
  },
  { timestamps: true }
);

FirewallConfigSchema.index({ userId: 1, projectId: 1 });

const FirewallAuditLogSchema = new mongoose.Schema(
  {
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: "Project", required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    actor: { type: String, default: "workspace-user" },
    actionType: { type: String, required: true },
    summary: { type: String, required: true },
    details: { type: mongoose.Schema.Types.Mixed },
    createdAt: { type: Date, default: Date.now, expires: 60 * 60 * 24 * 90 }, // 90-day TTL bounds storage
  },
  { versionKey: false }
);

FirewallAuditLogSchema.index({ projectId: 1, createdAt: -1 });

export const FirewallConfig = mongoose.model("FirewallConfig", FirewallConfigSchema);
export const FirewallAuditLog = mongoose.model("FirewallAuditLog", FirewallAuditLogSchema);
