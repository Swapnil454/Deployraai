import axios from "axios";
import crypto from "crypto";
import jwt from "jsonwebtoken";
import { Resend } from "resend";
import User from "../models/User.js";
import EmailOtp from "../models/EmailOtp.js";
import { getAuth } from "../config/firebaseAdmin.js";
import { encryptSecret } from "../utils/encryption.js";
import Stripe from "stripe";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || 'sk_test_mock');

const FRONTEND_URL = process.env.FRONTEND_URL || "http://localhost:3000";
const COOKIE_NAME = process.env.COOKIE_NAME || "deployai_token";
const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_RESEND_COOLDOWN_MS = 45 * 1000;
const OTP_MAX_SENDS_PER_HOUR = 5;
const OTP_MAX_ATTEMPTS = 5;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const resendClient = process.env.RESEND_API_KEY
  ? new Resend(process.env.RESEND_API_KEY)
  : null;
const FROM_EMAIL =
  process.env.NOTIFICATION_FROM_EMAIL || "Deployra <onboarding@resend.dev>";

function hashOtpCode(email, code) {
  const secret =
    process.env.SERVER_SECRET_KEY ||
    process.env.JWT_SECRET ||
    "fallback_otp_hmac_secret";
  return crypto
    .createHmac("sha256", secret)
    .update(`${email.toLowerCase()}:${code}`)
    .digest("hex");
}

function issueSessionCookie(res, user) {
  const jwtPayload = { userId: user._id, role: user.role };
  const jwtSecret = process.env.JWT_SECRET || 'fallback_secret_do_not_use_in_prod';
  const jwtToken = jwt.sign(jwtPayload, jwtSecret, { expiresIn: process.env.JWT_EXPIRES_IN || '7d' });

  const isProd = process.env.NODE_ENV === "production";
  res.cookie(COOKIE_NAME, jwtToken, {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? "none" : "lax",
    maxAge: 7 * 24 * 60 * 60 * 1000
  });
}

export const firebaseLogin = async (req, res) => {
  const { idToken } = req.body;
  if (!idToken) return res.status(400).json({ error: "Missing idToken" });

  try {
    // 1. Verify token with Firebase Admin
    const decodedToken = await getAuth().verifyIdToken(idToken);
    const { uid, email, name, picture, firebase } = decodedToken;
    
    if (!email) {
       return res.status(400).json({ error: "Email is required from identity provider." });
    }

    // Determine specific sub-provider if possible
    const signInProvider = firebase?.sign_in_provider;
    let providerName = 'firebase_email';
    if (signInProvider === 'google.com') providerName = 'firebase_google';
    if (signInProvider === 'github.com') providerName = 'github';

    if (providerName === 'firebase_email' && !decodedToken.email_verified) {
      return res.status(403).json({ error: "Email not verified. Please verify your email before logging in." });
    }

    // 2. Email-first lookup
    let user = await User.findOne({ email });

    if (user) {
      // 3. User exists, preserve role and update providers array safely
      if (!user.authProviders) {
        user.authProviders = [];
      }
      
      const existingProviderIndex = user.authProviders.findIndex(
        p => p.providerUserId === uid && p.provider === providerName
      );

      if (existingProviderIndex !== -1) {
        user.authProviders[existingProviderIndex].connectedAt = new Date();
        user.authProviders[existingProviderIndex].email = email;
      } else {
        user.authProviders.push({
          provider: providerName,
          providerUserId: uid,
          email: email
        });
      }
      
      if (!user.avatar && picture) user.avatar = picture;
      if (!user.name && name) user.name = name;
      
      await user.save();
    } else {
      // 4. Create new user with role="user"
      user = await User.create({
        name: name || email.split('@')[0],
        email: email,
        avatar: picture,
        role: "user",
        authProviders: [{
          provider: providerName,
          providerUserId: uid,
          email: email
        }]
      });
      
      try {
        const customer = await stripe.customers.create({
          email: user.email,
          name: user.name,
          metadata: { userId: user._id.toString() },
        });
        user.stripeCustomerId = customer.id;
        await user.save();
      } catch (err) {
        console.error("Stripe customer creation failed:", err);
      }
    }

    // 5. Issue the standard DeployAI JWT
    const jwtPayload = { userId: user._id, role: user.role };
    const jwtSecret = process.env.JWT_SECRET || 'fallback_secret_do_not_use_in_prod';
    const jwtToken = jwt.sign(jwtPayload, jwtSecret, { expiresIn: process.env.JWT_EXPIRES_IN || '7d' });

    const isProd = process.env.NODE_ENV === "production";
    res.cookie(COOKIE_NAME, jwtToken, {
      httpOnly: true,
      secure: isProd,
      sameSite: isProd ? "none" : "lax",
      maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
    });

    res.json({
      success: true,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        avatar: user.avatar
      }
    });
  } catch (error) {
    console.error("Firebase Login Error:", error);
    res.status(401).json({ error: error.message || "Invalid Firebase token" });
  }
};

export const githubLogin = (req, res) => {
  // Generate random state to protect against CSRF
  const state = Math.random().toString(36).substring(7);
  
  // Store state in a short-lived cookie
  res.cookie('oauth_state', state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 1000 * 60 * 10 // 10 minutes
  });

  const githubAuthUrl = `https://github.com/login/oauth/authorize?client_id=${process.env.GITHUB_CLIENT_ID}&redirect_uri=${process.env.GITHUB_CALLBACK_URL}&scope=read:user user:email public_repo&state=${state}`;
  
  res.redirect(githubAuthUrl);
};

export const githubCallback = async (req, res) => {
  const { code, state } = req.query;
  
  // 1. Check if this is an INTEGRATION connection (new flow)
  if (req.cookies.oauth_state_github && state === req.cookies.oauth_state_github) {
    req.params.provider = 'github';
    const { requireAuth } = await import('../middleware/auth.middleware.js');
    return requireAuth(req, res, async () => {
      const { callbackProvider } = await import('./integration.controller.js');
      return callbackProvider(req, res);
    });
  }

  // 2. Otherwise, treat as LEGACY login flow
  const storedState = req.cookies.oauth_state;

  if (!state || state !== storedState) {
    return res.redirect(`${FRONTEND_URL}/login?error=invalid_state`);
  }

  res.clearCookie('oauth_state');

  try {
    const tokenResponse = await axios.post(
      'https://github.com/login/oauth/access_token',
      {
        client_id: process.env.GITHUB_CLIENT_ID,
        client_secret: process.env.GITHUB_CLIENT_SECRET,
        code,
        redirect_uri: process.env.GITHUB_CALLBACK_URL,
      },
      { headers: { Accept: 'application/json' } }
    );

    const accessToken = tokenResponse.data.access_token;
    const scope = tokenResponse.data.scope; // e.g. "public_repo,read:user,user:email"
    if (!accessToken) {
      return res.redirect(`${FRONTEND_URL}/login?error=github_auth_failed`);
    }

    const userResponse = await axios.get('https://api.github.com/user', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    
    const githubUser = userResponse.data;
    let email = githubUser.email;

    if (!email) {
      const emailResponse = await axios.get('https://api.github.com/user/emails', {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const emails = emailResponse.data;
      const primaryEmail = emails.find(e => e.primary && e.verified);
      email = primaryEmail ? primaryEmail.email : `github_${githubUser.login}@github.local`;
    }

    const encryptedToken = encryptSecret(accessToken);
    const scopesArray = scope ? scope.split(',') : [];

    let user = await User.findOne({ githubId: githubUser.id.toString() });
    
    if (user) {
      user.name = githubUser.name || githubUser.login;
      user.email = email;
      user.avatar = githubUser.avatar_url;
      user.githubUsername = githubUser.login;
      user.githubAccessTokenEncrypted = encryptedToken;
      user.githubScopes = scopesArray;
      user.githubTokenLastUpdatedAt = new Date();
      user.githubConnected = true;
      await user.save();
    } else {
      user = await User.create({
        name: githubUser.name || githubUser.login,
        email: email,
        avatar: githubUser.avatar_url,
        githubId: githubUser.id.toString(),
        githubUsername: githubUser.login,
        provider: 'github',
        githubAccessTokenEncrypted: encryptedToken,
        githubScopes: scopesArray,
        githubTokenLastUpdatedAt: new Date(),
        githubConnected: true
      });
      
      try {
        const customer = await stripe.customers.create({
          email: user.email,
          name: user.name,
          metadata: { userId: user._id.toString() },
        });
        user.stripeCustomerId = customer.id;
        await user.save();
      } catch (err) {
        console.error("Stripe customer creation failed:", err);
      }
    }

    const jwtPayload = { userId: user._id, role: user.role };
    const jwtSecret = process.env.JWT_SECRET || 'fallback_secret_do_not_use_in_prod';
    const jwtToken = jwt.sign(jwtPayload, jwtSecret, { expiresIn: process.env.JWT_EXPIRES_IN || '7d' });

    const isProd = process.env.NODE_ENV === "production";
    res.cookie(COOKIE_NAME, jwtToken, {
      httpOnly: true,
      secure: isProd,
      sameSite: isProd ? "none" : "lax",
      maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
    });

    res.redirect(`${FRONTEND_URL}/dashboard`);

  } catch (error) {
    console.error("GitHub Auth Error:", error.response?.data || error.message);
    res.redirect(`${FRONTEND_URL}/login?error=github_auth_failed`);
  }
};

export const me = async (req, res) => {
  try {
    const user = await User.findById(req.user.userId);
    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }
    
    // Check ConnectedAccount for all providers in addition to legacy fields
    const { default: ConnectedAccount } = await import("../models/ConnectedAccount.js");
    const connectedAccounts = await ConnectedAccount.find({ userId: req.user.userId, status: 'connected' });
    
    const isConnected = (provider) => {
      return connectedAccounts.some(acc => acc.provider === provider) || !!user[`${provider}Connected`];
    };

    res.json({
      id: user._id,
      name: user.name,
      email: user.email,
      avatar: user.avatar,
      githubUsername: user.githubUsername,
      role: user.role,
      githubConnected: isConnected('github'),
      vercelConnected: isConnected('vercel'),
      renderConnected: isConnected('render'),
      railwayConnected: isConnected('railway'),
      netlifyConnected: isConnected('netlify'),
      cloudflareConnected: isConnected('cloudflare')
    });
  } catch (error) {
    res.status(500).json({ error: "Server error" });
  }
};

export const logout = (req, res) => {
  const isProd = process.env.NODE_ENV === "production";
  res.clearCookie(COOKIE_NAME, {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? "none" : "lax"
  });
  res.json({ success: true });
};

export const sendRegisterOtp = async (req, res) => {
  try {
    const rawEmail = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const password = typeof req.body?.password === "string" ? req.body.password : "";

    if (!rawEmail || !EMAIL_REGEX.test(rawEmail) || rawEmail.length > 254) {
      return res.status(400).json({ error: "Please enter a valid email address." });
    }
    if (!password || password.length < 8 || password.length > 128) {
      return res.status(400).json({ error: "Password must be between 8 and 128 characters." });
    }

    if (!resendClient) {
      return res.status(503).json({
        error: "Email OTP service (Resend) is not configured on the server.",
      });
    }

    // Check if an already-verified email account exists
    const existingMongoUser = await User.findOne({ email: rawEmail });
    if (existingMongoUser?.authProviders?.some((p) => p.provider === "firebase_email")) {
      return res.status(409).json({
        error: "An account with this email already exists. Please sign in.",
      });
    }

    try {
      const fbUser = await getAuth().getUserByEmail(rawEmail);
      if (fbUser && fbUser.emailVerified) {
        return res.status(409).json({
          error: "An account with this email already exists. Please sign in.",
        });
      }
    } catch (fbLookupErr) {
      if (fbLookupErr?.code !== "auth/user-not-found") {
        console.warn("[OTP Send] Firebase lookup warning:", fbLookupErr?.message);
      }
    }

    const now = Date.now();
    const existingOtp = await EmailOtp.findOne({ email: rawEmail, purpose: "register" });
    if (existingOtp) {
      const elapsedSinceLast = now - new Date(existingOtp.lastSentAt).getTime();
      if (elapsedSinceLast < OTP_RESEND_COOLDOWN_MS) {
        const waitSec = Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsedSinceLast) / 1000);
        return res.status(429).json({
          error: `Please wait ${waitSec}s before requesting another verification code.`,
          retryAfterSeconds: waitSec,
        });
      }

      const windowElapsed = now - new Date(existingOtp.windowStartedAt || existingOtp.createdAt).getTime();
      if (windowElapsed < 60 * 60 * 1000 && existingOtp.sendCountWindow >= OTP_MAX_SENDS_PER_HOUR) {
        const waitMins = Math.ceil((60 * 60 * 1000 - windowElapsed) / 60000);
        return res.status(429).json({
          error: `Hourly verification email limit reached. Try again in ${waitMins} minute(s).`,
          retryAfterSeconds: waitMins * 60,
        });
      }
    }

    const otpCode = String(crypto.randomInt(100000, 1000000));
    const codeHash = hashOtpCode(rawEmail, otpCode);
    const expiresAt = new Date(now + OTP_TTL_MS);

    const windowExpired =
      !existingOtp ||
      now - new Date(existingOtp.windowStartedAt || existingOtp.createdAt).getTime() >= 60 * 60 * 1000;

    await EmailOtp.findOneAndUpdate(
      { email: rawEmail, purpose: "register" },
      {
        $set: {
          codeHash,
          attempts: 0,
          lastSentAt: new Date(now),
          expiresAt,
          windowStartedAt: windowExpired ? new Date(now) : existingOtp.windowStartedAt,
          sendCountWindow: windowExpired ? 1 : (existingOtp.sendCountWindow || 0) + 1,
        },
      },
      { upsert: true, new: true }
    );

    const { error: sendError } = await resendClient.emails.send({
      from: FROM_EMAIL,
      to: rawEmail,
      subject: `${otpCode} is your Deployra verification code`,
      html: `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 480px; margin: 0 auto; background: #0d0d10; color: #f4f4f5; padding: 32px; border-radius: 12px; border: 1px solid #27272a;">
          <h2 style="margin: 0 0 12px; font-size: 20px; font-weight: 600; color: #ffffff;">Verify your email address</h2>
          <p style="margin: 0 0 24px; font-size: 14px; line-height: 1.6; color: #a1a1aa;">
            Enter the following 6-digit verification code to finish creating your Deployra account. This code expires in 10 minutes.
          </p>
          <div style="background: #18181b; border: 1px solid #3f3f46; border-radius: 8px; padding: 18px; text-align: center; margin-bottom: 24px;">
            <span style="font-family: 'Courier New', monospace; font-size: 32px; font-weight: 700; letter-spacing: 8px; color: #ffffff;">${otpCode}</span>
          </div>
          <p style="margin: 0; font-size: 12px; color: #71717a;">
            If you didn't request this code, you can safely ignore this email.
          </p>
        </div>
      `,
    });

    if (sendError) {
      console.error("[Resend OTP] Failed to send email:", sendError);
      return res.status(502).json({
        error: sendError.message || "Failed to deliver verification email via Resend.",
      });
    }

    return res.json({
      success: true,
      message: "Verification code sent to your email.",
      cooldownSeconds: Math.round(OTP_RESEND_COOLDOWN_MS / 1000),
      expiresInSeconds: Math.round(OTP_TTL_MS / 1000),
    });
  } catch (error) {
    console.error("[sendRegisterOtp] Error:", error);
    return res.status(500).json({ error: error.message || "Failed to send verification code." });
  }
};

export const verifyRegisterOtp = async (req, res) => {
  try {
    const rawEmail = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    const otp = typeof req.body?.otp === "string" ? req.body.otp.trim() : "";

    if (!rawEmail || !EMAIL_REGEX.test(rawEmail)) {
      return res.status(400).json({ error: "Invalid email address." });
    }
    if (!/^\d{6}$/.test(otp)) {
      return res.status(400).json({ error: "Please enter the 6-digit verification code." });
    }
    if (!password || password.length < 8 || password.length > 128) {
      return res.status(400).json({ error: "Password must be between 8 and 128 characters." });
    }

    const record = await EmailOtp.findOne({ email: rawEmail, purpose: "register" });
    if (!record || new Date(record.expiresAt).getTime() <= Date.now()) {
      return res.status(400).json({
        error: "Verification code expired or not found. Please request a new code.",
      });
    }

    if (record.attempts >= OTP_MAX_ATTEMPTS) {
      return res.status(429).json({
        error: "Too many incorrect attempts for this code. Please request a new verification code.",
      });
    }

    const candidateHash = hashOtpCode(rawEmail, otp);
    const a = Buffer.from(candidateHash, "hex");
    const b = Buffer.from(record.codeHash, "hex");
    const isMatch = a.length === b.length && crypto.timingSafeEqual(a, b);

    if (!isMatch) {
      const updated = await EmailOtp.findOneAndUpdate(
        { _id: record._id },
        { $inc: { attempts: 1 } },
        { new: true }
      );
      const remaining = Math.max(0, OTP_MAX_ATTEMPTS - (updated?.attempts || record.attempts + 1));
      return res.status(400).json({
        error:
          remaining > 0
            ? `Invalid verification code. ${remaining} attempt${remaining === 1 ? "" : "s"} remaining.`
            : "Too many incorrect attempts. Please request a new verification code.",
      });
    }

    // Consume OTP before account provisioning (single-use guarantee)
    await EmailOtp.deleteOne({ _id: record._id });

    // Provision / verify Firebase user via Admin SDK so password login (/login) also works immediately
    const fbAuth = getAuth();
    let fbUser = null;
    try {
      fbUser = await fbAuth.getUserByEmail(rawEmail);
      if (fbUser.emailVerified) {
        return res.status(409).json({
          error: "An account with this email already exists. Please sign in.",
        });
      }
      fbUser = await fbAuth.updateUser(fbUser.uid, {
        password,
        emailVerified: true,
        displayName: fbUser.displayName || rawEmail.split("@")[0],
      });
    } catch (fbErr) {
      if (fbErr?.code === "auth/user-not-found") {
        fbUser = await fbAuth.createUser({
          email: rawEmail,
          password,
          emailVerified: true,
          displayName: rawEmail.split("@")[0],
        });
      } else {
        throw fbErr;
      }
    }

    let user = await User.findOne({ email: rawEmail });
    if (user) {
      if (!user.authProviders) user.authProviders = [];
      const idx = user.authProviders.findIndex(
        (p) => p.provider === "firebase_email" && p.providerUserId === fbUser.uid
      );
      if (idx >= 0) {
        user.authProviders[idx].connectedAt = new Date();
      } else {
        user.authProviders.push({
          provider: "firebase_email",
          providerUserId: fbUser.uid,
          email: rawEmail,
        });
      }
      if (!user.name) user.name = fbUser.displayName || rawEmail.split("@")[0];
      await user.save();
    } else {
      user = await User.create({
        name: fbUser.displayName || rawEmail.split("@")[0],
        email: rawEmail,
        role: "user",
        githubConnected: false,
        authProviders: [
          {
            provider: "firebase_email",
            providerUserId: fbUser.uid,
            email: rawEmail,
          },
        ],
      });

      try {
        const customer = await stripe.customers.create({
          email: user.email,
          name: user.name,
          metadata: { userId: user._id.toString() },
        });
        user.stripeCustomerId = customer.id;
        await user.save();
      } catch (err) {
        console.error("Stripe customer creation failed:", err);
      }
    }

    issueSessionCookie(res, user);

    return res.json({
      success: true,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        avatar: user.avatar,
      },
    });
  } catch (error) {
    console.error("[verifyRegisterOtp] Error:", error);
    return res.status(500).json({ error: error.message || "Failed to verify OTP and create account." });
  }
};
