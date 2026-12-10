"use client";

import React, { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
} from "firebase/auth";
import { Building2, Eye, EyeOff, Mail } from "lucide-react";
import { toast } from "sonner";
import AuthShell from "../components/AuthShell";
import { getFirebaseAuth } from "../lib/firebase";
import {
  completeOAuthRedirectIfAny,
  exchangeFirebaseToken,
  formatOAuthError,
  getLastLoginEmailSnapshot,
  getLastLoginMethodSnapshot,
  getNullServerSnapshot,
  GithubGlyph,
  GoogleGlyph,
  linkPendingCredentialIfAny,
  notifySsoUnavailable,
  signInWithOAuthProvider,
  subscribeLastLogin,
} from "../lib/authClient";

export default function LoginPage() {
  const router = useRouter();
  const emailInputRef = useRef<HTMLInputElement>(null);
  const passwordInputRef = useRef<HTMLInputElement>(null);

  const lastMethod = useSyncExternalStore(
    subscribeLastLogin,
    getLastLoginMethodSnapshot,
    getNullServerSnapshot
  );
  const savedEmail = useSyncExternalStore(
    subscribeLastLogin,
    getLastLoginEmailSnapshot,
    getNullServerSnapshot
  );

  const [showAllMethods, setShowAllMethods] = useState(false);
  const [emailDraft, setEmailDraft] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const email = emailDraft ?? (lastMethod === "email" ? savedEmail ?? "" : "");

  useEffect(() => {
    void completeOAuthRedirectIfAny(router);
  }, [router]);

  const handleOAuth = async (provider: "google" | "github") => {
    try {
      setLoading(true);
      await signInWithOAuthProvider(provider, router);
    } catch (err: unknown) {
      toast.error(formatOAuthError(err, provider === "google" ? "Google" : "GitHub"));
      setLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      toast.info("Enter your email address above, then click Forgot password.");
      emailInputRef.current?.focus();
      return;
    }

    try {
      setLoading(true);
      const auth = getFirebaseAuth();
      await sendPasswordResetEmail(auth, trimmedEmail);
      toast.success("Password reset email sent. Please check your inbox.");
    } catch (err: unknown) {
      const firebaseErr = err as { code?: string; message?: string };
      if (firebaseErr?.code === "auth/invalid-email") {
        toast.error("Please enter a valid email address.");
      } else if (firebaseErr?.code === "auth/user-not-found") {
        toast.error("No account found for that email address.");
      } else {
        toast.error(firebaseErr?.message || "Could not send password reset email.");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = email.trim();

    if (!trimmedEmail || !password) {
      toast.error("Please enter your email and password.");
      return;
    }

    try {
      setLoading(true);
      const auth = getFirebaseAuth();
      const userCredential = await signInWithEmailAndPassword(
        auth,
        trimmedEmail,
        password
      );

      if (!userCredential.user.emailVerified) {
        await sendEmailVerification(userCredential.user);
        await auth.signOut();
        toast.error(
          "Please verify your email address before signing in. A new verification email has been sent."
        );
        setLoading(false);
        return;
      }

      await linkPendingCredentialIfAny(userCredential.user);
      const idToken = await userCredential.user.getIdToken();
      await exchangeFirebaseToken(idToken, router, "email", trimmedEmail);
    } catch (err: unknown) {
      const firebaseErr = err as { code?: string; message?: string };
      if (
        firebaseErr?.code === "auth/user-not-found" ||
        firebaseErr?.code === "auth/invalid-credential" ||
        firebaseErr?.code === "auth/wrong-password"
      ) {
        toast.error("Invalid email or password.");
      } else if (firebaseErr?.code === "auth/too-many-requests") {
        toast.error(
          "Too many attempts. Please wait a moment or check your spam folder for your verification email."
        );
      } else {
        toast.error(firebaseErr?.message || "Failed to sign in.");
      }
      setLoading(false);
    }
  };

  const handleContinueLastMethod = () => {
    if (lastMethod === "github") {
      handleOAuth("github");
    } else if (lastMethod === "google") {
      handleOAuth("google");
    } else if (lastMethod === "email") {
      setShowAllMethods(true);
      setTimeout(() => {
        if (email.trim()) {
          passwordInputRef.current?.focus();
        } else {
          emailInputRef.current?.focus();
        }
      }, 0);
    }
  };

  const showLastMethodPrompt = lastMethod !== null && !showAllMethods;

  return (
    <AuthShell
      title="Keep building on Deployra"
      cornerVariant="login"
      legalPrefix="By signing in, you agree to our"
    >
      {showLastMethodPrompt ? (
        <div className="flex flex-col items-center">
          <div className="relative w-full">
            {/* Floating "Used last" pill badge */}
            <span className="pointer-events-none absolute -top-2.5 right-2.5 z-10 rounded-full bg-[#5b4fc7] px-2.5 py-[2px] text-[10.5px] font-medium text-white shadow-sm">
              Used last
            </span>

            <button
              type="button"
              onClick={handleContinueLastMethod}
              disabled={loading}
              className="w-full flex items-center justify-center gap-2.5 rounded-[4px] border border-white/[0.16] bg-[#141417]/60 px-4 py-3 text-[13.5px] font-medium text-white transition-colors hover:bg-white/[0.05] hover:border-white/[0.28] disabled:opacity-50 cursor-pointer"
            >
              {lastMethod === "github" && (
                <>
                  <GithubGlyph className="h-4 w-4 shrink-0" />
                  <span>{loading ? "Signing in..." : "Continue with GitHub"}</span>
                </>
              )}
              {lastMethod === "google" && (
                <>
                  <GoogleGlyph className="h-4 w-4 shrink-0" />
                  <span>{loading ? "Signing in..." : "Continue with Google"}</span>
                </>
              )}
              {lastMethod === "email" && (
                <>
                  <Mail className="h-4 w-4 text-zinc-300 shrink-0" />
                  <span>
                    {email.trim()
                      ? `Continue as ${email.trim()}`
                      : "Continue with Email"}
                  </span>
                </>
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowAllMethods(true)}
            disabled={loading}
            className="mt-5 text-[12.5px] font-normal text-zinc-300 hover:text-white transition-colors cursor-pointer disabled:opacity-50"
          >
            Sign in with another method
          </button>
        </div>
      ) : (
        <>
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Email Field */}
            <div>
              <label
                htmlFor="login-email"
                className="block text-[12.5px] font-medium text-zinc-200 mb-1.5"
              >
                Email
              </label>
              <input
                ref={emailInputRef}
                id="login-email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmailDraft(e.target.value)}
                className="w-full rounded-[4px] border border-white/[0.14] bg-[#141417] px-3 py-2.5 text-[13.5px] text-white placeholder-zinc-500 outline-none transition-colors focus:border-[#38bdf8]"
              />
            </div>

            {/* Password Field */}
            <div>
              <label
                htmlFor="login-password"
                className="block text-[12.5px] font-medium text-zinc-200 mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <input
                  ref={passwordInputRef}
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-[4px] border border-white/[0.14] bg-[#141417] px-3 py-2.5 pr-10 text-[13.5px] text-white placeholder-zinc-500 outline-none transition-colors focus:border-[#38bdf8]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-200 transition-colors cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            {/* Forgot Password */}
            <div className="-mt-1">
              <button
                type="button"
                onClick={handleForgotPassword}
                disabled={loading}
                className="text-[12px] text-zinc-400 hover:text-zinc-200 transition-colors cursor-pointer disabled:opacity-50"
              >
                Forgot password?
              </button>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-[4px] bg-white px-4 py-2.5 text-[13.5px] font-medium text-black transition-colors hover:bg-zinc-200 active:bg-zinc-300 disabled:opacity-50 cursor-pointer"
            >
              {loading ? "Signing in..." : "Sign in"}
            </button>
          </form>

          {/* Divider */}
          <div className="relative flex items-center my-5">
            <div className="flex-grow border-t border-white/[0.1]" />
            <span className="shrink-0 px-3 text-[12px] text-zinc-400">
              Or continue with
            </span>
            <div className="flex-grow border-t border-white/[0.1]" />
          </div>

          {/* OAuth & SSO Providers */}
          <div className="grid grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={() => handleOAuth("github")}
              disabled={loading}
              className="relative flex items-center justify-center gap-2 rounded-[4px] border border-white/[0.14] bg-transparent px-2.5 py-2.5 text-[13px] font-medium text-white transition-colors hover:bg-white/[0.04] hover:border-white/[0.24] disabled:opacity-50 cursor-pointer"
            >
              {lastMethod === "github" && (
                <span className="pointer-events-none absolute -top-2 right-1.5 rounded-full bg-[#5b4fc7] px-1.5 py-[1px] text-[9px] font-medium text-white">
                  Used last
                </span>
              )}
              <GithubGlyph className="h-4 w-4 shrink-0" />
              <span>GitHub</span>
            </button>

            <button
              type="button"
              onClick={() => handleOAuth("google")}
              disabled={loading}
              className="relative flex items-center justify-center gap-2 rounded-[4px] border border-white/[0.14] bg-transparent px-2.5 py-2.5 text-[13px] font-medium text-white transition-colors hover:bg-white/[0.04] hover:border-white/[0.24] disabled:opacity-50 cursor-pointer"
            >
              {lastMethod === "google" && (
                <span className="pointer-events-none absolute -top-2 right-1.5 rounded-full bg-[#5b4fc7] px-1.5 py-[1px] text-[9px] font-medium text-white">
                  Used last
                </span>
              )}
              <GoogleGlyph className="h-4 w-4 shrink-0" />
              <span>Google</span>
            </button>

            <button
              type="button"
              onClick={notifySsoUnavailable}
              disabled={loading}
              className="flex items-center justify-center gap-2 rounded-[4px] border border-white/[0.14] bg-transparent px-2.5 py-2.5 text-[13px] font-medium text-white transition-colors hover:bg-white/[0.04] hover:border-white/[0.24] disabled:opacity-50 cursor-pointer"
            >
              <Building2 className="h-4 w-4 text-zinc-300 shrink-0" />
              <span>SSO</span>
            </button>
          </div>

          {/* Switch to Register */}
          <div className="mt-7 text-center">
            <Link
              href="/register"
              className="text-[12.5px] font-medium text-[#a78bfa] hover:text-[#c4b5fd] hover:underline underline-offset-2 transition-colors"
            >
              Don&apos;t have an account?
            </Link>
          </div>
        </>
      )}
    </AuthShell>
  );
}
