import rateLimit, { ipKeyGenerator } from "express-rate-limit";

function keyByUserOrIp(req) {
  const ipKey = ipKeyGenerator(req.ip || "0.0.0.0");
  const userId = req.user?.userId || req.user?._id;
  return userId ? `u:${String(userId)}` : `ip:${ipKey}`;
}

function keyByIpAndEmail(req) {
  const ipKey = ipKeyGenerator(req.ip || "0.0.0.0");
  const email = typeof req.body?.email === "string"
    ? req.body.email.trim().toLowerCase().slice(0, 120)
    : "";
  return email ? `${ipKey}:${email}` : ipKey;
}

function createJsonLimiter({
  windowMs,
  max,
  message,
  keyGenerator,
  skipSuccessfulRequests = false,
}) {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    skipSuccessfulRequests,
    keyGenerator: keyGenerator || ((req) => ipKeyGenerator(req.ip || "0.0.0.0")),
    handler: (req, res, _next, options) => {
      const resetTime = req.rateLimit?.resetTime;
      const retryAfterSeconds = resetTime
        ? Math.max(1, Math.ceil((new Date(resetTime).getTime() - Date.now()) / 1000))
        : Math.ceil(windowMs / 1000);
      res.set("Retry-After", String(retryAfterSeconds));
      res.status(options.statusCode || 429).json({
        error: message,
        retryAfterSeconds,
      });
    },
  });
}

// Strict brute-force protection for failed logins (skipSuccessfulRequests skips 2xx responses)
export const authLoginLimiter = createJsonLimiter({
  windowMs: 15 * 60 * 1000,
  max: 12,
  skipSuccessfulRequests: true,
  keyGenerator: keyByIpAndEmail,
  message: "Too many failed login attempts. Please wait 15 minutes before trying again.",
});

// Overall request ceiling on login endpoints regardless of outcome
export const authLoginCeilingLimiter = createJsonLimiter({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: "Too many authentication requests from this IP. Please try again later.",
});

// OAuth initiation / callback protection
export const oauthInitLimiter = createJsonLimiter({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: "Too many OAuth login requests. Please wait a few minutes.",
});

// Resend OTP email request limiter (per IP)
export const otpSendLimiter = createJsonLimiter({
  windowMs: 15 * 60 * 1000,
  max: 6,
  keyGenerator: keyByIpAndEmail,
  message: "Too many OTP email requests. Please wait before requesting another code.",
});

// OTP verification attempt limiter (prevents guessing codes across IPs/emails)
export const otpVerifyLimiter = createJsonLimiter({
  windowMs: 15 * 60 * 1000,
  max: 12,
  keyGenerator: keyByIpAndEmail,
  message: "Too many OTP verification attempts. Please request a new verification code later.",
});

// Logout / session cleanup
export const sessionActionLimiter = createJsonLimiter({
  windowMs: 5 * 60 * 1000,
  max: 30,
  message: "Too many session requests. Please try again shortly.",
});

// AI, Gemini LLM analysis, auto-fix PRs, code reviews, security scans
export const aiActionLimiter = createJsonLimiter({
  windowMs: 5 * 60 * 1000,
  max: 25,
  keyGenerator: keyByUserOrIp,
  message: "AI request limit reached. Please wait a couple of minutes before running another AI action.",
});

// Build & deployment triggers (Vercel / Render / Railway)
export const deployTriggerLimiter = createJsonLimiter({
  windowMs: 5 * 60 * 1000,
  max: 20,
  keyGenerator: keyByUserOrIp,
  message: "Too many deployment or project trigger requests. Please wait a few minutes.",
});

// Sensitive secret decrypt / export operations & provider credential mutations
export const secretRevealLimiter = createJsonLimiter({
  windowMs: 5 * 60 * 1000,
  max: 30,
  keyGenerator: keyByUserOrIp,
  message: "Too many credential or secret access requests. Please wait a few minutes.",
});

// Provider API key connect / disconnect & destructive operations
export const sensitiveIntegrationLimiter = createJsonLimiter({
  windowMs: 10 * 60 * 1000,
  max: 25,
  keyGenerator: keyByUserOrIp,
  message: "Too many provider credential changes. Please wait before trying again.",
});

// File uploads (30MB) & SSRF-guarded health proxy
export const uploadAndProxyLimiter = createJsonLimiter({
  windowMs: 5 * 60 * 1000,
  max: 35,
  keyGenerator: keyByUserOrIp,
  message: "Too many upload or proxy requests. Please slow down.",
});

// Public unauthenticated endpoints (status pages, invite previews, system status)
export const publicReadLimiter = createJsonLimiter({
  windowMs: 60 * 1000,
  max: 120,
  message: "Too many requests to public status endpoint. Please retry in a minute.",
});

// Heartbeat ingestion pings
export const heartbeatPingLimiter = createJsonLimiter({
  windowMs: 60 * 1000,
  max: 300,
  message: "Heartbeat ping rate limit exceeded.",
});

// External REST/MCP Uptime API & analytics tracking
export const externalApiLimiter = createJsonLimiter({
  windowMs: 60 * 1000,
  max: 120,
  message: "API rate limit exceeded. Please reduce request frequency.",
});

// GitHub repository / branch listing
export const githubReadLimiter = createJsonLimiter({
  windowMs: 60 * 1000,
  max: 60,
  keyGenerator: keyByUserOrIp,
  message: "Too many GitHub API proxy requests. Please retry in a minute.",
});

// Admin panel endpoints
export const adminApiLimiter = createJsonLimiter({
  windowMs: 5 * 60 * 1000,
  max: 100,
  keyGenerator: keyByUserOrIp,
  message: "Too many admin requests. Please slow down.",
});
