"use client";

import React from "react";
import type { AppRouterInstance } from "next/dist/shared/lib/app-router-context.shared-runtime";
import {
  type AuthCredential,
  getRedirectResult,
  GithubAuthProvider,
  GoogleAuthProvider,
  linkWithCredential,
  OAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  type User,
} from "firebase/auth";
import { toast } from "sonner";
import { getFirebaseAuth } from "./firebase";

export type LoginMethod = "github" | "google" | "email";

const LAST_METHOD_KEY = "deployra-last-login-method";
const LAST_EMAIL_KEY = "deployra-last-login-email";
const REDIRECT_METHOD_KEY = "deployra-pending-redirect-method";
const LAST_LOGIN_CHANGE_EVENT = "deployra-last-login-change";

let pendingLinkCredential: AuthCredential | null = null;

export function saveLastLoginMethod(method: LoginMethod, email?: string) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(LAST_METHOD_KEY, method);
    if (method === "email" && email) {
      localStorage.setItem(LAST_EMAIL_KEY, email);
    }
    window.dispatchEvent(new Event(LAST_LOGIN_CHANGE_EVENT));
  } catch {
    // Ignore storage errors in restricted environments
  }
}

export function subscribeLastLogin(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key === LAST_METHOD_KEY || e.key === LAST_EMAIL_KEY) callback();
  };
  const onCustom = () => callback();
  window.addEventListener("storage", onStorage);
  window.addEventListener(LAST_LOGIN_CHANGE_EVENT, onCustom);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(LAST_LOGIN_CHANGE_EVENT, onCustom);
  };
}

export function getLastLoginMethodSnapshot(): LoginMethod | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(LAST_METHOD_KEY);
    return raw === "github" || raw === "google" || raw === "email" ? raw : null;
  } catch {
    return null;
  }
}

export function getLastLoginEmailSnapshot(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return localStorage.getItem(LAST_EMAIL_KEY);
  } catch {
    return null;
  }
}

export function getNullServerSnapshot(): null {
  return null;
}

export async function linkPendingCredentialIfAny(user: User) {
  if (!pendingLinkCredential) return;
  const credToLink = pendingLinkCredential;
  pendingLinkCredential = null;
  try {
    await linkWithCredential(user, credToLink);
    toast.success("Your sign-in methods have been linked.");
  } catch (err) {
    console.warn("[OAuth Link Warning]", err);
  }
}

export async function exchangeFirebaseToken(
  idToken: string,
  router: AppRouterInstance,
  method?: LoginMethod,
  email?: string
) {
  const res = await fetch(
    `${process.env.NEXT_PUBLIC_API_URL || ""}/api/auth/firebase-login`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ idToken }),
    }
  );

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || "Failed to authenticate");
  }

  if (method) {
    saveLastLoginMethod(method, email);
  }

  let nextPath: string | null = null;
  if (typeof window !== "undefined") {
    const qpNext = new URLSearchParams(window.location.search).get("next");
    const ssNext = sessionStorage.getItem("deployra_post_login_next");
    if (ssNext) sessionStorage.removeItem("deployra_post_login_next");
    const candidate = qpNext || ssNext;
    if (candidate && candidate.startsWith("/") && !candidate.startsWith("//")) {
      nextPath = candidate;
    }
  }

  if (nextPath) {
    router.push(nextPath);
  } else if (data.user?.role === "admin") {
    router.push("/admin");
  } else {
    router.push("/dashboard");
  }
}

function buildProvider(providerName: "google" | "github") {
  if (providerName === "google") {
    return new GoogleAuthProvider();
  }
  const gh = new GithubAuthProvider();
  gh.addScope("read:user");
  gh.addScope("user:email");
  return gh;
}

export async function signInWithOAuthProvider(
  providerName: "google" | "github",
  router: AppRouterInstance
) {
  if (typeof window !== "undefined") {
    const qpNext = new URLSearchParams(window.location.search).get("next");
    if (qpNext && qpNext.startsWith("/") && !qpNext.startsWith("//")) {
      sessionStorage.setItem("deployra_post_login_next", qpNext);
    }
  }
  const auth = getFirebaseAuth();
  const provider = buildProvider(providerName);

  try {
    const result = await signInWithPopup(auth, provider);
    await linkPendingCredentialIfAny(result.user);
    const idToken = await result.user.getIdToken();
    await exchangeFirebaseToken(idToken, router, providerName);
  } catch (err: unknown) {
    const firebaseErr = err as { code?: string };
    // In browsers/modes where popups are blocked (e.g. strict Edge settings), fall back to redirect flow
    if (
      firebaseErr?.code === "auth/popup-blocked" ||
      firebaseErr?.code === "auth/operation-not-supported-in-this-environment"
    ) {
      try {
        sessionStorage.setItem(REDIRECT_METHOD_KEY, providerName);
      } catch {
        // Ignore storage errors
      }
      await signInWithRedirect(auth, provider);
      return;
    }

    if (firebaseErr?.code === "auth/account-exists-with-different-credential") {
      try {
        pendingLinkCredential = OAuthProvider.credentialFromError(
          err as Parameters<typeof OAuthProvider.credentialFromError>[0]
        );
      } catch {
        pendingLinkCredential = null;
      }
    }

    throw err;
  }
}

export async function completeOAuthRedirectIfAny(router: AppRouterInstance) {
  let auth;
  try {
    auth = getFirebaseAuth();
  } catch {
    return;
  }

  try {
    const result = await getRedirectResult(auth);
    if (!result) return;

    let method: LoginMethod | undefined;
    try {
      const saved = sessionStorage.getItem(REDIRECT_METHOD_KEY);
      sessionStorage.removeItem(REDIRECT_METHOD_KEY);
      if (saved === "github" || saved === "google") {
        method = saved;
      }
    } catch {
      // Ignore storage errors
    }

    if (!method) {
      const pid = result.providerId;
      if (pid === "github.com") method = "github";
      else if (pid === "google.com") method = "google";
    }

    await linkPendingCredentialIfAny(result.user);
    const idToken = await result.user.getIdToken();
    await exchangeFirebaseToken(idToken, router, method);
  } catch (err: unknown) {
    console.error("[OAuth Redirect Error]", err);
    toast.error(formatOAuthError(err, "GitHub"));
  }
}

export function formatOAuthError(
  err: unknown,
  providerLabel: "Google" | "GitHub"
): string {
  console.error(`[${providerLabel} OAuth Error]`, err);
  const firebaseErr = err as {
    code?: string;
    message?: string;
    customData?: { email?: string };
  };
  const code = firebaseErr?.code;

  if (code === "auth/popup-closed-by-user") {
    return "Sign-in was cancelled before completing. Please try again.";
  }
  if (code === "auth/cancelled-popup-request") {
    return "Another sign-in window is already open or was interrupted. Please try again.";
  }
  if (code === "auth/popup-blocked") {
    return "Your browser blocked the sign-in pop-up. Please allow pop-ups for this site and try again.";
  }
  if (code === "auth/account-exists-with-different-credential") {
    const email = firebaseErr?.customData?.email;
    return email
      ? `An account for ${email} already exists using another sign-in method (such as Google or Email). Sign in with that method to link ${providerLabel}.`
      : `An account with this email already exists using another sign-in method (such as Google or Email). Sign in with that method to link ${providerLabel}.`;
  }
  if (code === "auth/unauthorized-domain") {
    return "This domain is not authorized for OAuth sign-in in Firebase.";
  }
  if (code === "auth/network-request-failed") {
    return "Network error during sign-in. Check your connection or browser tracking prevention settings.";
  }
  if (firebaseErr?.message && !firebaseErr.message.startsWith("Firebase:")) {
    return firebaseErr.message;
  }
  if (code) {
    return `${providerLabel} sign-in failed (${code}).`;
  }
  return `${providerLabel} sign-in failed. Please try again later.`;
}

export function GithubGlyph({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 0C5.374 0 0 5.373 0 12c0 5.302 3.438 9.8 8.207 11.387.6.113.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23A11.509 11.509 0 0112 5.803c1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576C20.566 21.797 24 17.3 24 12c0-6.627-5.373-12-12-12z" />
    </svg>
  );
}

export function GoogleGlyph({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
    </svg>
  );
}

export function notifySsoUnavailable() {
  toast.info("Enterprise SSO is not configured for this workspace yet. Please sign in with Email, GitHub, or Google.");
}
