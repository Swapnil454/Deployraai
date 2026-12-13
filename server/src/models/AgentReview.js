import mongoose from "mongoose";

const ReviewFindingSchema = new mongoose.Schema(
  {
    findingId: { type: String, required: true },
    filePath: { type: String, required: true },
    startLine: { type: Number, required: true },
    endLine: { type: Number, required: true },
    severity: {
      type: String,
      enum: ["critical", "high", "medium", "low"],
      default: "medium",
    },
    category: {
      type: String,
      enum: ["security", "bug", "framework", "performance", "env"],
      default: "bug",
    },
    title: { type: String, required: true },
    explanation: { type: String, required: true },
    originalCode: { type: String, default: "" },
    suggestedCode: { type: String, default: "" },
    diffPreview: { type: String, default: "" },
    validationStatus: {
      type: String,
      enum: ["verified", "unverified", "rejected"],
      default: "unverified",
    },
    validationChecks: [{ type: String }],
    validationDetails: { type: String, default: "" },
    postedToGithub: { type: Boolean, default: false },
    appliedPrUrl: { type: String, default: null },
  },
  { _id: false }
);

const FileWalkthroughSchema = new mongoose.Schema(
  {
    filePath: { type: String, required: true },
    changeType: { type: String, default: "modified" },
    status: { type: String, enum: ["clean", "note", "warning", "risk"], default: "clean" },
    summary: { type: String, default: "" },
    keyChanges: [{ type: String }],
    riskNotes: { type: String, default: "" },
  },
  { _id: false }
);

const AuditCheckSchema = new mongoose.Schema(
  {
    category: { type: String, required: true },
    status: { type: String, enum: ["pass", "warning", "fail"], default: "pass" },
    detail: { type: String, default: "" },
  },
  { _id: false }
);

const AgentReviewSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: "Project", required: true },
    repoFullName: { type: String, required: true },
    prNumber: { type: Number, required: true },
    prTitle: { type: String, required: true },
    prUrl: { type: String, required: true },
    prState: { type: String, enum: ["open", "closed", "merged"], default: "open" },
    authorLogin: { type: String, default: "unknown" },
    authorAvatarUrl: { type: String, default: "" },
    headBranch: { type: String, default: "" },
    baseBranch: { type: String, default: "" },
    headSha: { type: String, required: true },
    triggerSource: { type: String, enum: ["webhook", "manual"], default: "manual" },
    status: {
      type: String,
      enum: ["queued", "analyzing", "completed", "failed"],
      default: "queued",
    },
    frameworkDetected: { type: String, default: "Unknown" },
    verdict: {
      type: String,
      enum: ["safe_to_merge", "needs_attention", "changes_requested"],
      default: "safe_to_merge",
    },
    summary: { type: String, default: "" },
    architectureImpact: { type: String, default: "" },
    riskScore: { type: Number, min: 0, max: 100, default: 0 },
    riskBreakdown: {
      security: { type: Number, min: 0, max: 100, default: 0 },
      reliability: { type: Number, min: 0, max: 100, default: 0 },
      performance: { type: Number, min: 0, max: 100, default: 0 },
      maintainability: { type: Number, min: 0, max: 100, default: 0 },
    },
    auditChecks: [AuditCheckSchema],
    fileWalkthrough: [FileWalkthroughSchema],
    testingRecommendations: [{ type: String }],
    filesAnalyzedCount: { type: Number, default: 0 },
    findings: [ReviewFindingSchema],
    rejectedFindingsCount: { type: Number, default: 0 },
    postedReviewUrl: { type: String, default: null },
    postedToGithubAt: { type: Date, default: null },
    tokensUsed: { type: Number, default: 0 },
    modelUsed: { type: String, default: null },
    durationMs: { type: Number, default: 0 },
    errorMessage: { type: String, default: null },
  },
  { timestamps: true }
);

AgentReviewSchema.index({ projectId: 1, prNumber: 1, headSha: 1 }, { unique: true });
AgentReviewSchema.index({ userId: 1, createdAt: -1 });
AgentReviewSchema.index({ projectId: 1, createdAt: -1 });

export default mongoose.models.AgentReview || mongoose.model("AgentReview", AgentReviewSchema);
