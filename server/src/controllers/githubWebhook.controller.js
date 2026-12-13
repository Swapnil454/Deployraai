import crypto from "crypto";
import Project from "../models/Project.js";
import AgentConfig from "../models/AgentConfig.js";
import { decryptSecret } from "../utils/encryption.js";
import { executePrCodeReview } from "../services/agentReviewEngine.service.js";

function verifyGithubSignature(rawBodyBuffer, signatureHeader, secret) {
  if (!rawBodyBuffer || !signatureHeader || !secret) return false;
  if (!String(signatureHeader).startsWith("sha256=")) return false;

  const expected =
    "sha256=" +
    crypto.createHmac("sha256", secret).update(rawBodyBuffer).digest("hex");

  const a = Buffer.from(signatureHeader, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export const handleGithubWebhook = async (req, res) => {
  try {
    const event = req.headers["x-github-event"];
    const signature = req.headers["x-hub-signature-256"];
    const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from(JSON.stringify(req.body || {}));

    let payload;
    try {
      payload = JSON.parse(rawBody.toString("utf8"));
    } catch {
      return res.status(400).json({ error: "Invalid JSON payload" });
    }

    if (event === "ping") {
      return res.json({ ok: true, msg: "DeployAI Agent webhook active" });
    }

    if (event !== "pull_request") {
      return res.json({ ok: true, ignored: `Unsupported event: ${event}` });
    }

    const action = payload?.action;
    if (!["opened", "synchronize", "reopened"].includes(action)) {
      return res.json({ ok: true, ignored: `Action ${action} skipped` });
    }

    const repoFullName = payload?.repository?.full_name;
    const prNumber = payload?.pull_request?.number;
    if (!repoFullName || !prNumber) {
      return res.status(400).json({ error: "Missing repository or PR number" });
    }

    const projects = await Project.find({ repoFullName }).select("_id userId").lean();
    if (projects.length === 0) {
      return res.json({ ok: true, ignored: "No matching project configured" });
    }

    let matchedProject = null;
    let matchedConfig = null;

    for (const proj of projects) {
      const cfg = await AgentConfig.findOne({ projectId: proj._id }).lean();
      if (!cfg?.autoReviewEnabled || !cfg?.webhookSecretEncrypted) continue;
      const secret = decryptSecret(cfg.webhookSecretEncrypted);
      if (secret && verifyGithubSignature(rawBody, signature, secret)) {
        matchedProject = proj;
        matchedConfig = cfg;
        break;
      }
    }

    if (!matchedProject || !matchedConfig) {
      return res.status(401).json({ error: "Invalid webhook signature or auto-review disabled" });
    }

    await AgentConfig.updateOne(
      { _id: matchedConfig._id },
      { $set: { lastWebhookEventAt: new Date() } }
    );

    res.status(202).json({
      accepted: true,
      projectId: matchedProject._id,
      prNumber,
    });

    executePrCodeReview({
      userId: matchedProject.userId,
      projectId: matchedProject._id,
      prNumber,
      triggerSource: "webhook",
      force: false,
      autoPostToGithub: Boolean(matchedConfig.autoPostToGithub),
    }).catch((err) => {
      console.error(`[GitHub Webhook] PR #${prNumber} review error:`, err.message);
    });
  } catch (error) {
    console.error("[GitHub Webhook] Handler error:", error.message);
    if (!res.headersSent) {
      res.status(500).json({ error: "Webhook processing error" });
    }
  }
};
