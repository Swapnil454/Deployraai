import mongoose from "mongoose";

const AgentConfigSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: "Project", required: true, unique: true },
    autoReviewEnabled: { type: Boolean, default: false },
    autoPostToGithub: { type: Boolean, default: false },
    reviewFocus: {
      type: [String],
      default: ["security", "bug", "framework", "env"],
    },
    githubWebhookId: { type: Number, default: null },
    webhookSecretEncrypted: { type: String, default: null },
    lastWebhookEventAt: { type: Date, default: null },
  },
  { timestamps: true }
);

AgentConfigSchema.index({ userId: 1, projectId: 1 });

export default mongoose.models.AgentConfig || mongoose.model("AgentConfig", AgentConfigSchema);
