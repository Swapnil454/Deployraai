"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Eye, EyeOff, KeyRound, MailCheck } from "lucide-react";
import { toast } from "sonner";
import AuthShell from "../components/AuthShell";
import {
  completeOAuthRedirectIfAny,
  formatOAuthError,
  GithubGlyph,
  GoogleGlyph,
  saveLastLoginMethod,
  signInWithOAuthProvider,
} from "../lib/authClient";

export default function RegisterPage() {
  const router = useRouter();
  const passwordInputRef = useRef<HTMLInputElement>(null);
  const otpInputRef = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState<"details" | "otp">("details");
  const [email, setEmail] = useState("");
  const [emailActivated, setEmailActivated] = useState(false);
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [resendCooldown, setResendCooldown] = useState(0);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const showPasswordField = emailActivated || email.length > 0;

  useEffect(() => {
    void completeOAuthRedirectIfAny(router);
  }, [router]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const id = setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [resendCooldown]);

  const handleOAuth = async (provider: "google" | "github") => {
    try {
      setLoading(true);
      await signInWithOAuthProvider(provider, router);
    } catch (err: unknown) {
      toast.error(formatOAuthError(err, provider === "google" ? "Google" : "GitHub"));
      setLoading(false);
    }
  };

  const requestOtp = async (isResend = false) => {
    const trimmedEmail = email.trim().toLowerCase();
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
      const res = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL || ""}/api/auth/register/send-otp`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ email: trimmedEmail, password }),
        }
      );
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        if (typeof data.retryAfterSeconds === "number" && data.retryAfterSeconds > 0) {
          setResendCooldown(Math.min(120, Math.ceil(data.retryAfterSeconds)));
        }
        toast.error(data.error || "Could not send verification code.");
        return;
      }

      setResendCooldown(Number(data.cooldownSeconds) || 45);
      setStep("otp");
      if (isResend) setOtp("");
      toast.success(
        isResend
          ? `A new verification code was sent to ${trimmedEmail}.`
          : `Verification code sent to ${trimmedEmail}.`
      );
      setTimeout(() => otpInputRef.current?.focus(), 50);
    } catch {
      toast.error("Network error while sending verification code.");
    } finally {
      setLoading(false);
    }
  };

  const verifyOtpAndCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = email.trim().toLowerCase();
    const cleanOtp = otp.replace(/\D/g, "");

    if (cleanOtp.length !== 6) {
      toast.error("Please enter the 6-digit verification code from your email.");
      otpInputRef.current?.focus();
      return;
    }

    try {
      setLoading(true);
      const res = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL || ""}/api/auth/register/verify-otp`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            email: trimmedEmail,
            password,
            otp: cleanOtp,
          }),
        }
      );
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        toast.error(data.error || "Verification failed. Please check the code.");
        setLoading(false);
        return;
      }

      saveLastLoginMethod("email", trimmedEmail);
      toast.success("Email verified! Account created successfully.");

      const nextParam =
        typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("next") : null;
      const target =
        nextParam && nextParam.startsWith("/") && !nextParam.startsWith("//")
          ? nextParam
          : "/dashboard";
      router.push(target);
    } catch {
      toast.error("Network error while verifying code.");
      setLoading(false);
    }
  };

  const handleDetailsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = email.trim();

    if (!showPasswordField) {
      setEmailActivated(true);
      if (trimmedEmail) {
        setTimeout(() => passwordInputRef.current?.focus(), 0);
      }
      return;
    }

    await requestOtp(false);
  };

  return (
    <AuthShell
      title={step === "otp" ? "Verify your email" : "Start building on Deployra"}
      cornerVariant="register"
      legalPrefix="By signing up, you agree to our"
    >
      {step === "details" ? (
        <form onSubmit={handleDetailsSubmit} className="space-y-4">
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
            {loading ? "Sending verification code..." : "Continue"}
          </button>
        </form>
      ) : (
        <form onSubmit={verifyOtpAndCreateAccount} className="space-y-4">
          <div className="rounded-[6px] border border-white/[0.12] bg-[#141417] px-3.5 py-3 flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <MailCheck className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-[12.5px] text-zinc-300 leading-snug">
                  Enter the 6-digit code sent to{" "}
                  <span className="font-semibold text-white break-all">{email.trim().toLowerCase()}</span>
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setStep("details");
                setOtp("");
              }}
              className="text-[11.5px] font-medium text-[#a78bfa] hover:text-[#c4b5fd] shrink-0 cursor-pointer"
            >
              Change
            </button>
          </div>

          <div>
            <label
              htmlFor="register-otp"
              className="block text-[12.5px] font-medium text-zinc-200 mb-1.5"
            >
              Verification Code (OTP)
            </label>
            <div className="relative">
              <KeyRound className="h-4 w-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={otpInputRef}
                id="register-otp"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="000000"
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                className="w-full rounded-[4px] border border-white/[0.14] bg-[#141417] pl-9 pr-3 py-2.5 font-mono text-[16px] tracking-[0.35em] text-center text-white placeholder-zinc-600 outline-none transition-colors focus:border-[#38bdf8]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading || otp.length !== 6}
            className="w-full rounded-[4px] bg-white px-4 py-2.5 text-[13.5px] font-medium text-black transition-colors hover:bg-zinc-200 active:bg-zinc-300 disabled:opacity-50 cursor-pointer"
          >
            {loading ? "Verifying & Creating account..." : "Verify & Create Account"}
          </button>

          <div className="flex items-center justify-between pt-1 text-[12.5px]">
            <button
              type="button"
              onClick={() => setStep("details")}
              disabled={loading}
              className="inline-flex items-center gap-1.5 text-zinc-400 hover:text-white transition-colors cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back
            </button>

            <button
              type="button"
              disabled={loading || resendCooldown > 0}
              onClick={() => void requestOtp(true)}
              className="font-medium text-[#a78bfa] hover:text-[#c4b5fd] disabled:text-zinc-500 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              {resendCooldown > 0 ? `Resend code in ${resendCooldown}s` : "Resend code"}
            </button>
          </div>
        </form>
      )}

      {step === "details" && (
        <>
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
        </>
      )}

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
