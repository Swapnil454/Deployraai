import express from "express";
import { requireAuth } from "../middleware/auth.middleware.js";
import {
  listAgentCodeReviews,
  triggerPrCodeReview,
  postAgentReviewToGithub,
  applyReviewFindingFixPr,
  getAgentProjectConfig,
  updateAgentProjectConfig,
  getAgentUsageStats,
  listAgentChatThreads,
  getAgentChatThread,
  deleteAgentChatThread,
  streamAgentChat,
} from "../controllers/agent.controller.js";

const router = express.Router();

router.use(requireAuth);

router.get("/reviews", listAgentCodeReviews);
router.post("/reviews/:projectId", triggerPrCodeReview);
router.post("/reviews/:projectId/:reviewId/post-github", postAgentReviewToGithub);
router.post("/reviews/:projectId/:reviewId/apply-fix", applyReviewFindingFixPr);

router.get("/config/:projectId", getAgentProjectConfig);
router.put("/config/:projectId", updateAgentProjectConfig);

router.get("/usage", getAgentUsageStats);

router.get("/chat/threads", listAgentChatThreads);
router.get("/chat/threads/:threadId", getAgentChatThread);
router.delete("/chat/threads/:threadId", deleteAgentChatThread);
router.post("/chat", streamAgentChat);

export default router;
