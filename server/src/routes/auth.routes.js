import express from "express";
import {
  githubLogin,
  githubCallback,
  me,
  logout,
  firebaseLogin,
  sendRegisterOtp,
  verifyRegisterOtp,
} from "../controllers/auth.controller.js";
import { requireAuth } from "../middleware/auth.middleware.js";
import {
  authLoginLimiter,
  authLoginCeilingLimiter,
  oauthInitLimiter,
  otpSendLimiter,
  otpVerifyLimiter,
  sessionActionLimiter,
} from "../middleware/rateLimit.middleware.js";

const oauthRouter = express.Router();
oauthRouter.get("/github", oauthInitLimiter, githubLogin);
oauthRouter.get("/github/callback", oauthInitLimiter, githubCallback);

const apiAuthRouter = express.Router();
apiAuthRouter.post("/firebase-login", authLoginCeilingLimiter, authLoginLimiter, firebaseLogin);
apiAuthRouter.post("/register/send-otp", otpSendLimiter, sendRegisterOtp);
apiAuthRouter.post("/register/verify-otp", otpVerifyLimiter, verifyRegisterOtp);
apiAuthRouter.get("/me", requireAuth, me);
apiAuthRouter.post("/logout", sessionActionLimiter, logout);

export { oauthRouter, apiAuthRouter };
