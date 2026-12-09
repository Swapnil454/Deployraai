"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createUserWithEmailAndPassword, sendEmailVerification } from "firebase/auth";
import { Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";
import AuthShell from "../components/AuthShell";
import { getFirebaseAuth } from "../lib/firebase";
import {
  completeOAuthRedirectIfAny,
  formatOAuthError,
  GithubGlyph,
  GoogleGlyph,
  signInWithOAuthProvider,
} from "../lib/authClient";

export default function RegisterPage() {
  const router = useRouter();
  const passwordInputRef = useRef<HTMLInputElement>(null);

  const [email, setEmail] = useState("");
  const [emailActivated, setEmailActivated] = useState(false);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const showPasswordField = emailActivated || email.length > 0;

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = email.trim();

    if (!showPasswordField) {
      setEmailActivated(true);
      if (trimmedEmail) {
        setTimeout(() => passwordInputRef.current?.focus(), 0);
      }
      return;
    }

    if (!trimmedEmail || !password) {
      toast.error("Please enter your email and password.");
      return;
    }

    if (password.length < 8) {
      toast.error("Password must be at least 8 characters.");
      return;
    }

    try {
      setLoading(true);
      const auth = getFirebaseAuth();
      const userCredential = await createUserWithEmailAndPassword(
        auth,
        trimmedEmail,
        password
      );
      await sendEmailVerification(userCredential.user);
      await auth.signOut();

      toast.success(
        "Account created! Please check your email to verify your account before signing in."
      );
      const nextParam =
        typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("next") : null;
      const loginTarget =
        nextParam && nextParam.startsWith("/") && !nextParam.startsWith("//")
          ? `/login?next=${encodeURIComponent(nextParam)}`
          : "/login";
      router.push(loginTarget);
    } catch (err: unknown) {
      const firebaseErr = err as { code?: string; message?: string };
      if (firebaseErr?.code === "auth/email-already-in-use") {
        toast.error("An account with this email already exists.");
      } else if (firebaseErr?.code === "auth/invalid-email") {
        toast.error("Please enter a valid email address.");
      } else if (firebaseErr?.code === "auth/too-many-requests") {
        toast.error("Too many attempts. Please try again later.");
      } else {
        toast.error(firebaseErr?.message || "Failed to create account.");
      }
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Start building on Deployra"
      cornerVariant="register"
      legalPrefix="By signing up, you agree to our"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Email Field */}
        <div>
          <label
            htmlFor="register-email"
            className="block text-[12.5px] font-medium text-zinc-200 mb-1.5"
          >
            Email
          </label>
          <input
            id="register-email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onFocus={() => setEmailActivated(true)}
            onChange={(e) => {
              setEmail(e.target.value);
              if (!emailActivated) setEmailActivated(true);
            }}
            className="w-full rounded-[4px] border border-white/[0.14] bg-[#141417] px-3 py-2.5 text-[13.5px] text-white placeholder-zinc-500 outline-none transition-colors focus:border-[#38bdf8]"
          />
        </div>

        {/* Password Field (revealed once Email input is active) */}
        {showPasswordField && (
          <div className="animate-slide-down">
            <label
              htmlFor="register-password"
              className="block text-[12.5px] font-medium text-zinc-200 mb-1.5"
            >
              Password
            </label>
            <div className="relative">
              <input
                ref={passwordInputRef}
                id="register-password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                placeholder="At least 8 characters"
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
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-[4px] bg-white px-4 py-2.5 text-[13.5px] font-medium text-black transition-colors hover:bg-zinc-200 active:bg-zinc-300 disabled:opacity-50 cursor-pointer"
        >
          {loading ? "Creating account..." : "Create account"}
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

      {/* OAuth Providers */}
      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => handleOAuth("github")}
          disabled={loading}
          className="flex items-center justify-center gap-2 rounded-[4px] border border-white/[0.14] bg-transparent px-3 py-2.5 text-[13px] font-medium text-white transition-colors hover:bg-white/[0.04] hover:border-white/[0.24] disabled:opacity-50 cursor-pointer"
        >
          <GithubGlyph className="h-4 w-4" />
          <span>GitHub</span>
        </button>

        <button
          type="button"
          onClick={() => handleOAuth("google")}
          disabled={loading}
          className="flex items-center justify-center gap-2 rounded-[4px] border border-white/[0.14] bg-transparent px-3 py-2.5 text-[13px] font-medium text-white transition-colors hover:bg-white/[0.04] hover:border-white/[0.24] disabled:opacity-50 cursor-pointer"
        >
          <GoogleGlyph className="h-4 w-4" />
          <span>Google</span>
        </button>
      </div>

      {/* Switch to Login */}
      <div className="mt-7 text-center">
        <Link
          href="/login"
          className="text-[12.5px] font-medium text-[#a78bfa] hover:text-[#c4b5fd] hover:underline underline-offset-2 transition-colors"
        >
          Already have an account?
        </Link>
      </div>
    </AuthShell>
  );
}
