import mongoose from "mongoose";

const aiUsageSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Project",
      required: false,
    },
    feature: {
      type: String,
      enum: [
        "auto_pr_fix",
        "deployment_analysis",
        "analytics_insight",
        "pr_code_review",
        "agent_chat",
        "patch_validation",
        "security_scan",
      ],
      required: true,
    },
    model: {
      type: String,
      required: false,
    },
    tokensUsed: {
      type: Number,
      required: false,
    },
    promptTokens: {
      type: Number,
      required: false,
    },
    completionTokens: {
      type: Number,
      required: false,
    },
    source: {
      type: String,
      enum: ["tracked", "seed"],
      default: "tracked",
    },
  },
  { timestamps: true }
);

aiUsageSchema.index({ projectId: 1, createdAt: -1 });
aiUsageSchema.index({ userId: 1, createdAt: -1 });
// Automatically purge AI usage history older than 30 days
aiUsageSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 30 });


export default mongoose.models.AiUsage || mongoose.model("AiUsage", aiUsageSchema);
