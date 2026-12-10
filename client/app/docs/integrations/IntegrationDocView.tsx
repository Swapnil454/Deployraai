"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronRight,
  ExternalLink,
  ShieldCheck,
} from "lucide-react";
import { useTheme } from "../../components/ThemeContext";

export interface DocStep {
  title: string;
  description: React.ReactNode;
  bullets?: React.ReactNode[];
  actionLabel?: string;
  actionHref?: string;
  isFinal?: boolean;
}

export interface IntegrationDocProps {
  providerName: string;
  category: string;
  authType: string;
  tokenPrefix?: string;
  recommendedScope: string;
  logoSrc: string;
  logoAlt: string;
  logoMode?: "white-monochrome" | "netlify-sparks" | "full-color";
  logoWidthClass?: string;
  summary: string;
  calloutTone?: "emerald" | "blue" | "purple" | "teal" | "amber" | "orange";
  calloutTitle: string;
  calloutBody: string;
  stepsHeading: string;
  steps: DocStep[];
  previous?: { label: string; href: string };
  next?: { label: string; href: string };
}

export function InlineCode({ children }: { children: React.ReactNode }) {
  const { isLight } = useTheme();
  return (
    <code
      className={`px-1.5 py-0.5 rounded text-[12px] font-mono border ${
        isLight
          ? "bg-slate-100 text-slate-800 border-slate-200"
          : "bg-white/[0.08] text-zinc-200 border-white/[0.1]"
      }`}
    >
      {children}
    </code>
  );
}

export function ProviderLogoImg({
  src,
  alt,
  mode = "white-monochrome",
  className = "h-8 w-8 object-contain",
}: {
  src: string;
  alt: string;
  mode?: "white-monochrome" | "netlify-sparks" | "full-color";
  className?: string;
}) {
  const { isLight } = useTheme();

  if (mode === "white-monochrome") {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src={src}
        alt={alt}
        className={`${className} ${isLight ? "brightness-0" : ""}`}
      />
    );
  }

  if (mode === "netlify-sparks") {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src={src}
        alt={alt}
        style={isLight ? { filter: "invert(1) hue-rotate(180deg)" } : undefined}
        className={className}
      />
    );
  }

  return (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img src={src} alt={alt} className={className} />
  );
}

export default function IntegrationDocView({
  providerName,
  category,
  authType,
  tokenPrefix,
  recommendedScope,
  logoSrc,
  logoAlt,
  logoMode = "white-monochrome",
  logoWidthClass = "h-8 w-auto max-w-[96px] object-contain",
  summary,
  calloutTitle,
  calloutBody,
  stepsHeading,
  steps,
  previous,
  next,
}: IntegrationDocProps) {
  const { isLight } = useTheme();

  return (
    <div className="max-w-3xl">
      {/* Breadcrumb */}
      <nav
        aria-label="Breadcrumb"
        className={`flex items-center gap-1.5 text-[12.5px] mb-6 ${
          isLight ? "text-slate-500" : "text-zinc-500"
        }`}
      >
        <Link
          href="/docs/integrations"
          className={isLight ? "hover:text-slate-900" : "hover:text-zinc-200"}
        >
          Integrations
        </Link>
        <ChevronRight className="w-3.5 h-3.5" />
        <span className={isLight ? "text-slate-900 font-medium" : "text-zinc-200 font-medium"}>
          {providerName}
        </span>
      </nav>

      {/* Hero Title + Unboxed Logo */}
      <div className="flex items-center gap-3.5 mb-3">
        <div className="h-8 flex items-center shrink-0">
          <ProviderLogoImg
            src={logoSrc}
            alt={logoAlt}
            mode={logoMode}
            className={logoWidthClass}
          />
        </div>
        <span className={isLight ? "text-slate-300" : "text-zinc-700"}>/</span>
        <span
          className={`text-[12.5px] font-medium ${
            isLight ? "text-slate-500" : "text-zinc-400"
          }`}
        >
          {category}
        </span>
      </div>

      <h1
        className={`text-[30px] sm:text-[36px] font-semibold tracking-tight leading-tight mb-3 ${
          isLight ? "text-slate-950" : "text-white"
        }`}
      >
        Connect {providerName}
      </h1>

      <p
        className={`text-[15.5px] leading-[1.65] mb-7 ${
          isLight ? "text-slate-600" : "text-zinc-400"
        }`}
      >
        {summary}
      </p>

      {/* Unified 4-Column Specification Strip */}
      <div
        className={`rounded-xl border grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x mb-8 ${
          isLight
            ? "border-slate-200 divide-slate-200 bg-slate-50/50"
            : "border-white/[0.08] divide-white/[0.08] bg-white/[0.02]"
        }`}
      >
        <div className="p-3.5">
          <div className={`text-[11px] font-medium mb-1 ${isLight ? "text-slate-500" : "text-zinc-500"}`}>
            Auth Method
          </div>
          <div className={`text-[13px] font-semibold ${isLight ? "text-slate-900" : "text-white"}`}>
            {authType}
          </div>
        </div>

        <div className="p-3.5">
          <div className={`text-[11px] font-medium mb-1 ${isLight ? "text-slate-500" : "text-zinc-500"}`}>
            Credential Format
          </div>
          <div className={`text-[13px] font-mono font-semibold ${isLight ? "text-slate-900" : "text-white"}`}>
            {tokenPrefix || "OAuth Session"}
          </div>
        </div>

        <div className="p-3.5">
          <div className={`text-[11px] font-medium mb-1 ${isLight ? "text-slate-500" : "text-zinc-500"}`}>
            Required Scope
          </div>
          <div className={`text-[13px] font-semibold ${isLight ? "text-slate-900" : "text-white"}`}>
            {recommendedScope}
          </div>
        </div>

        <div className="p-3.5">
          <div className={`text-[11px] font-medium mb-1 ${isLight ? "text-slate-500" : "text-zinc-500"}`}>
            Vault Encryption
          </div>
          <div className={`text-[13px] font-semibold ${isLight ? "text-slate-900" : "text-white"}`}>
            AES-256-GCM
          </div>
        </div>
      </div>

      {/* Restraint Callout Note */}
      <div
        className={`border-l-2 pl-4 py-0.5 mb-9 ${
          isLight ? "border-slate-900" : "border-zinc-200"
        }`}
      >
        <div className="flex items-center gap-2 mb-1">
          <ShieldCheck
            className={`h-4 w-4 ${isLight ? "text-slate-900" : "text-zinc-200"}`}
          />
          <h2
            className={`text-[14px] font-semibold ${
              isLight ? "text-slate-900" : "text-white"
            }`}
          >
            {calloutTitle}
          </h2>
        </div>
        <p
          className={`text-[13.5px] leading-relaxed ${
            isLight ? "text-slate-600" : "text-zinc-400"
          }`}
        >
          {calloutBody}
        </p>
      </div>

      {/* Step-by-Step Guide (Editorial Timeline) */}
      <h2
        className={`text-[20px] sm:text-[22px] font-semibold tracking-tight mb-6 ${
          isLight ? "text-slate-950" : "text-white"
        }`}
      >
        {stepsHeading}
      </h2>

      <div className="relative space-y-7 mb-10">
        {steps.map((step, idx) => (
          <div key={step.title} className="relative flex items-start gap-4">
            {/* Vertical Timeline Connector */}
            {idx < steps.length - 1 && (
              <div
                aria-hidden="true"
                className={`absolute left-[13px] top-8 bottom-[-28px] w-px ${
                  isLight ? "bg-slate-200" : "bg-white/[0.08]"
                }`}
              />
            )}

            {step.isFinal ? (
              <div
                className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 relative z-10 ${
                  isLight
                    ? "bg-slate-900 text-white"
                    : "bg-white text-black"
                }`}
              >
                <Check className="h-3.5 w-3.5 stroke-[2.5]" />
              </div>
            ) : (
              <div
                className={`w-7 h-7 rounded-full font-semibold text-[12px] flex items-center justify-center shrink-0 border relative z-10 ${
                  isLight
                    ? "bg-white border-slate-300 text-slate-900"
                    : "bg-[#0a0b0f] border-white/[0.18] text-white"
                }`}
              >
                {idx + 1}
              </div>
            )}

            <div className="flex-1 min-w-0 pt-0.5">
              <h3
                className={`text-[15px] font-semibold mb-1.5 ${
                  isLight ? "text-slate-950" : "text-white"
                }`}
              >
                {step.title}
              </h3>

              <div
                className={`text-[14px] leading-relaxed ${
                  isLight ? "text-slate-600" : "text-zinc-400"
                }`}
              >
                {step.description}
              </div>

              {step.bullets && step.bullets.length > 0 && (
                <ul
                  className={`list-disc pl-5 mt-3 space-y-1.5 text-[13.5px] leading-relaxed ${
                    isLight ? "text-slate-600" : "text-zinc-400"
                  }`}
                >
                  {step.bullets.map((bullet, bIdx) => (
                    <li key={bIdx}>{bullet}</li>
                  ))}
                </ul>
              )}

              {step.actionHref && step.actionLabel && (
                <a
                  href={step.actionHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`mt-3.5 inline-flex items-center gap-2 text-[13px] font-medium px-3.5 py-2 rounded-lg border transition-colors ${
                    isLight
                      ? "bg-white border-slate-300 text-slate-900 hover:bg-slate-50 shadow-2xs"
                      : "bg-white/[0.05] border-white/[0.14] text-white hover:bg-white/[0.1]"
                  }`}
                >
                  <span>{step.actionLabel}</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Ready to Connect Footer Strip */}
      <div
        className={`pt-6 border-t mb-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 ${
          isLight ? "border-slate-200" : "border-white/[0.08]"
        }`}
      >
        <div>
          <h4
            className={`text-[14.5px] font-semibold ${
              isLight ? "text-slate-950" : "text-white"
            }`}
          >
            Ready to connect {providerName}?
          </h4>
          <p
            className={`text-[13px] mt-0.5 ${
              isLight ? "text-slate-500" : "text-zinc-400"
            }`}
          >
            Link your credential inside Workspace Settings.
          </p>
        </div>
        <Link
          href="/dashboard/settings"
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-[13px] font-semibold shrink-0 transition-colors ${
            isLight
              ? "bg-slate-900 text-white hover:bg-slate-800"
              : "bg-white text-black hover:bg-zinc-200"
          }`}
        >
          <span>Open Settings</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {/* Quiet Previous / Next Links */}
      <div
        className={`pt-6 border-t flex items-center justify-between gap-4 ${
          isLight ? "border-slate-200" : "border-white/[0.08]"
        }`}
      >
        {previous ? (
          <Link
            href={previous.href}
            className={`group flex items-center gap-2.5 text-[13.5px] transition-colors ${
              isLight
                ? "text-slate-600 hover:text-slate-950"
                : "text-zinc-400 hover:text-white"
            }`}
          >
            <ArrowLeft className="w-4 h-4 transition-transform group-hover:-translate-x-0.5" />
            <span>{previous.label}</span>
          </Link>
        ) : (
          <div />
        )}

        {next ? (
          <Link
            href={next.href}
            className={`group flex items-center gap-2.5 text-[13.5px] font-medium transition-colors ${
              isLight
                ? "text-slate-900 hover:text-slate-950"
                : "text-zinc-200 hover:text-white"
            }`}
          >
            <span>{next.label}</span>
            <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
          </Link>
        ) : (
          <div />
        )}
      </div>
    </div>
  );
}
