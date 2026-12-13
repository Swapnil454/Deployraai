import mongoose from "mongoose";

const ToolInvocationSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    summary: { type: String, default: "" },
  },
  { _id: false }
);

const ChatMessageSchema = new mongoose.Schema(
  {
    role: { type: String, enum: ["user", "assistant"], required: true },
    content: { type: String, required: true },
    toolCalls: [ToolInvocationSchema],
    tokensUsed: { type: Number, default: 0 },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const AgentChatThreadSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: "Project", required: false, default: null },
    title: { type: String, default: "New Agent Chat" },
    messages: [ChatMessageSchema],
    totalTokens: { type: Number, default: 0 },
    lastMessageAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

AgentChatThreadSchema.index({ userId: 1, lastMessageAt: -1 });
AgentChatThreadSchema.index({ projectId: 1, lastMessageAt: -1 });

export default mongoose.models.AgentChatThread || mongoose.model("AgentChatThread", AgentChatThreadSchema);
