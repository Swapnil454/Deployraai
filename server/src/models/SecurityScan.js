import mongoose from "mongoose";

const SecurityScanSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: "Project", required: true },
    repoFullName: { type: String, required: true },
    branch: { type: String, required: true },
    commitSha: { type: String, required: true },
    environment: { type: String, enum: ["production", "preview"], default: "production" },
    triggerType: { type: String, enum: ["manual"], default: "manual" },
    status: {
      type: String,
      enum: ["queued", "running", "completed", "failed"],
      default: "queued",
    },
    currentPhase: { type: String, default: "Initializing scan..." },
    filesScannedCount: { type: Number, default: 0 },
    dependenciesCheckedCount: { type: Number, default: 0 },
    bundlesAnalyzedCount: { type: Number, default: 0 },
    severityCounts: {
      critical: { type: Number, default: 0 },
      high: { type: Number, default: 0 },
      medium: { type: Number, default: 0 },
      low: { type: Number, default: 0 },
    },
    newFindingsCount: { type: Number, default: 0 },
    existingOpenCount: { type: Number, default: 0 },
    resolvedFindingsCount: { type: Number, default: 0 },
    securityScore: { type: Number, min: 0, max: 100, default: 100 },
    executiveSummary: { type: String, default: "" },
    reportPublishedToGithub: { type: Boolean, default: false },
    githubCommitUrl: { type: String, default: null },
    tokensUsed: { type: Number, default: 0 },
    modelUsed: { type: String, default: null },
    durationMs: { type: Number, default: 0 },
    errorMessage: { type: String, default: null },
  },
  { timestamps: true }
);

SecurityScanSchema.index({ projectId: 1, createdAt: -1 });
SecurityScanSchema.index({ userId: 1, createdAt: -1 });
SecurityScanSchema.index({ status: 1, createdAt: -1 });

export default mongoose.models.SecurityScan || mongoose.model("SecurityScan", SecurityScanSchema);
