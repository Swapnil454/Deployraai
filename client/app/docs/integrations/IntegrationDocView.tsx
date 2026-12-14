"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  ExternalLink,
  ShieldCheck,
  TriangleAlert,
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
  whatItUnlocks?: { capability: string; detail: string }[];
  settingsFormExample?: {
    field: string;
    whatToEnter: string;
    example: string;
  }[];
  troubleshooting?: { issue: string; solution: string }[];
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
  whatItUnlocks,
  settingsFormExample,
  troubleshooting,
  previous,
  next,
}: IntegrationDocProps) {
  const { isLight } = useTheme();

  return (
    <div className="max-w-4xl">
      {/* Breadcrumb */}
      <nav
        aria-label="Breadcrumb"
        className={`flex items-center gap-1.5 text-[13.5px] font-bold uppercase tracking-wider mb-6 ${
          isLight ? "text-sky-700" : "text-sky-400"
        }`}
      >
        <Link
          href="/docs/integrations"
          className={isLight ? "hover:underline" : "hover:underline"}
        >
          Integrations
        </Link>
        <ChevronRight className="w-4 h-4" />
        <span>{providerName}</span>
      </nav>

      {/* Hero Title + Unboxed Logo */}
      <div className="flex items-center gap-3.5 mb-3">
        <div className="h-9 flex items-center shrink-0">
          <ProviderLogoImg
            src={logoSrc}
            alt={logoAlt}
            mode={logoMode}
            className={logoWidthClass}
          />
        </div>
        <span className={isLight ? "text-slate-300" : "text-zinc-600"}>/</span>
        <span
          className={`text-[14.5px] font-medium ${
            isLight ? "text-slate-600" : "text-zinc-300"
          }`}
        >
          {category}
        </span>
      </div>

      <h1
        className={`text-[36px] sm:text-[44px] font-bold tracking-tight leading-tight mb-4 ${
          isLight ? "text-[#23272f]" : "text-white"
        }`}
      >
        Connect {providerName}
      </h1>

      <p
        className={`text-[18.5px] sm:text-[19.5px] leading-[1.7] mb-8 ${
          isLight ? "text-slate-700" : "text-[#ebecf0]"
        }`}
      >
        {summary}
      </p>

      {/* Unified 4-Column Specification Strip */}
      <div
        className={`rounded-2xl border grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x mb-9 ${
          isLight
            ? "border-slate-200 divide-slate-200 bg-slate-50"
            : "border-zinc-800 divide-zinc-800 bg-[#0e0e12]"
        }`}
      >
        <div className="p-4">
          <div className={`text-[12.5px] font-medium mb-1 ${isLight ? "text-slate-500" : "text-zinc-400"}`}>
            Auth Method
          </div>
          <div className={`text-[15px] font-semibold leading-snug ${isLight ? "text-slate-900" : "text-white"}`}>
            {authType}
          </div>
        </div>

        <div className="p-4">
          <div className={`text-[12.5px] font-medium mb-1 ${isLight ? "text-slate-500" : "text-zinc-400"}`}>
            Credential Format
          </div>
          <div className={`text-[15px] font-semibold leading-snug break-words ${isLight ? "text-slate-900" : "text-white"}`}>
            {tokenPrefix || "OAuth Session"}
          </div>
        </div>

        <div className="p-4">
          <div className={`text-[12.5px] font-medium mb-1 ${isLight ? "text-slate-500" : "text-zinc-400"}`}>
            Required Scope
          </div>
          <div className={`text-[14.5px] font-semibold leading-snug ${isLight ? "text-slate-900" : "text-white"}`}>
            {recommendedScope}
          </div>
        </div>

        <div className="p-4">
          <div className={`text-[12.5px] font-medium mb-1 ${isLight ? "text-slate-500" : "text-zinc-400"}`}>
            Vault Encryption
          </div>
          <div className={`text-[15px] font-semibold leading-snug ${isLight ? "text-slate-900" : "text-white"}`}>
            AES-256-GCM
          </div>
        </div>
      </div>

      {/* Callout Note */}
      <div
        className={`rounded-2xl border p-5 mb-9 ${
          isLight
            ? "bg-slate-50 border-slate-200 text-slate-900"
            : "bg-[#0e0e12] border-zinc-800 text-zinc-100"
        }`}
      >
        <div className="flex items-center gap-2.5 mb-1.5">
          <ShieldCheck className="h-5 w-5 text-sky-400 shrink-0" />
          <h2 className="text-[16.5px] font-semibold">
            {calloutTitle}
          </h2>
        </div>
        <p className="text-[15.5px] leading-relaxed opacity-95">
          {calloutBody}
        </p>
      </div>

      {/* Step-by-Step Guide (Editorial Timeline) */}
      <section id="setup-steps" data-toc-heading={stepsHeading} className="scroll-mt-24">
        <h2
          className={`text-[24px] sm:text-[28px] font-bold tracking-tight mb-6 ${
            isLight ? "text-slate-950" : "text-white"
          }`}
        >
          {stepsHeading}
        </h2>

      <div className="relative space-y-8 mb-10">
        {steps.map((step, idx) => (
          <div key={step.title} className="relative flex items-start gap-4">
            {/* Vertical Timeline Connector */}
            {idx < steps.length - 1 && (
              <div
                aria-hidden="true"
                className={`absolute left-[15px] top-9 bottom-[-32px] w-px ${
                  isLight ? "bg-slate-200" : "bg-white/[0.12]"
                }`}
              />
            )}

            {step.isFinal ? (
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 relative z-10 ${
                  isLight
                    ? "bg-slate-900 text-white"
                    : "bg-white text-black"
                }`}
              >
                <Check className="h-4 w-4 stroke-[2.5]" />
              </div>
            ) : (
              <div
                className={`w-8 h-8 rounded-full font-semibold text-[14px] flex items-center justify-center shrink-0 border relative z-10 ${
                  isLight
                    ? "bg-white border-slate-300 text-slate-900"
                    : "bg-[#1c2026] border-white/[0.2] text-white"
                }`}
              >
                {idx + 1}
              </div>
            )}

            <div className="flex-1 min-w-0 pt-0.5">
              <h3
                className={`text-[18px] font-semibold mb-2 ${
                  isLight ? "text-[#23272f]" : "text-white"
                }`}
              >
                {step.title}
              </h3>

              <div
                className={`text-[16.5px] leading-[1.75] ${
                  isLight ? "text-slate-700" : "text-[#ebecf0]"
                }`}
              >
                {step.description}
              </div>

              {step.bullets && step.bullets.length > 0 && (
                <ul
                  className={`list-disc pl-5 mt-3 space-y-2 text-[16px] leading-[1.7] ${
                    isLight ? "text-slate-700" : "text-[#ebecf0]"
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
                  className={`mt-4 inline-flex items-center gap-2 text-[14.5px] font-medium px-4 py-2.5 rounded-lg border transition-colors ${
                    isLight
                      ? "bg-white border-slate-300 text-slate-900 hover:bg-slate-50 shadow-2xs"
                      : "bg-[#121216] border-zinc-800 text-white hover:bg-[#1a1a22]"
                  }`}
                >
                  <span>{step.actionLabel}</span>
                  <ExternalLink className="h-4 w-4" />
                </a>
              )}
            </div>
          </div>
        ))}
      </div>
      </section>

      {/* What Connecting Unlocks */}
      {whatItUnlocks && whatItUnlocks.length > 0 && (
        <section id="what-it-unlocks" data-toc-heading={`What ${providerName} Unlocks`} className="scroll-mt-24 mb-10 space-y-4">
          <h2 className={`text-[24px] sm:text-[28px] font-bold tracking-tight ${isLight ? "text-slate-950" : "text-white"}`}>
            What Connecting {providerName} Unlocks
          </h2>
          <div className={`rounded-2xl border overflow-hidden ${isLight ? "border-slate-200 bg-slate-50" : "border-zinc-800 bg-[#0e0e12]"}`}>
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className={`border-b ${isLight ? "border-slate-200 bg-slate-100 text-slate-900" : "border-zinc-800 bg-[#141419] text-white"}`}>
                  <th className="px-4 py-3 text-[12.5px] font-semibold uppercase tracking-wider">Feature</th>
                  <th className="px-4 py-3 text-[12.5px] font-semibold uppercase tracking-wider">How DeployAI Uses This Integration</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${isLight ? "divide-slate-200" : "divide-zinc-800"}`}>
                {whatItUnlocks.map((u) => (
                  <tr key={u.capability} className={isLight ? "hover:bg-slate-100/60" : "hover:bg-[#14141a]"}>
                    <td className={`px-4 py-3 text-[14.5px] font-semibold ${isLight ? "text-slate-900" : "text-white"}`}>{u.capability}</td>
                    <td className={`px-4 py-3 text-[14.5px] leading-relaxed ${isLight ? "text-slate-700" : "text-zinc-300"}`}>{u.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Exact Settings Form Example */}
      {settingsFormExample && settingsFormExample.length > 0 && (
        <section id="settings-form-example" data-toc-heading="Settings Form Example" className="scroll-mt-24 mb-10 space-y-4">
          <h2 className={`text-[24px] sm:text-[28px] font-bold tracking-tight ${isLight ? "text-slate-950" : "text-white"}`}>
            Filling the {providerName} Form Inside Settings
          </h2>
          <div className={`rounded-2xl border overflow-hidden ${isLight ? "border-slate-200 bg-slate-50" : "border-zinc-800 bg-[#0e0e12]"}`}>
            <div className={`px-4 py-3 border-b flex items-center justify-between gap-2 ${isLight ? "bg-slate-100 border-slate-200" : "bg-[#131319] border-zinc-800"}`}>
              <div className="flex items-center gap-2">
                <ClipboardList className="h-4 w-4 text-emerald-400" />
                <span className={`font-semibold text-[15px] ${isLight ? "text-slate-950" : "text-white"}`}>
                  Settings -&gt; Connected Accounts -&gt; {providerName}
                </span>
              </div>
              <span className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${isLight ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-emerald-800/70 bg-[#0c1a14] text-emerald-300"}`}>
                Exact Form Example
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className={`border-b ${isLight ? "border-slate-200 bg-slate-100/70 text-slate-900" : "border-zinc-800 bg-[#121217] text-zinc-200"}`}>
                    <th className="px-4 py-2.5 text-[12px] font-semibold uppercase tracking-wider">Field Label</th>
                    <th className="px-4 py-2.5 text-[12px] font-semibold uppercase tracking-wider">What to Enter</th>
                    <th className="px-4 py-2.5 text-[12px] font-semibold uppercase tracking-wider">Example Value</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${isLight ? "divide-slate-200" : "divide-zinc-800"}`}>
                  {settingsFormExample.map((r) => (
                    <tr key={r.field}>
                      <td className={`px-4 py-3 text-[14px] font-semibold ${isLight ? "text-slate-900" : "text-white"}`}>{r.field}</td>
                      <td className={`px-4 py-3 text-[14px] ${isLight ? "text-slate-700" : "text-zinc-300"}`}>{r.whatToEnter}</td>
                      <td className={`px-4 py-3 text-[13.5px] font-mono ${isLight ? "text-sky-800" : "text-emerald-300"}`}>{r.example}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className={`px-4 py-3 border-t flex items-center gap-2 ${isLight ? "bg-slate-100/80 border-slate-200 text-slate-800" : "bg-[#111116] border-zinc-800 text-zinc-200"}`}>
              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
              <span className="text-[14px]">After connecting, the status pill updates to Connected and encrypts your credential via AES-256-GCM.</span>
            </div>
          </div>
        </section>
      )}

      {/* Common Troubleshooting */}
      {troubleshooting && troubleshooting.length > 0 && (
        <section id="troubleshooting" data-toc-heading="Common Fixes" className="scroll-mt-24 mb-10 space-y-4">
          <h2 className={`text-[24px] sm:text-[28px] font-bold tracking-tight flex items-center gap-2.5 ${isLight ? "text-slate-950" : "text-white"}`}>
            <TriangleAlert className="h-5 w-5 text-amber-400" />
            <span>Troubleshooting {providerName} Connection Issues</span>
          </h2>
          <div className={`rounded-2xl border divide-y ${isLight ? "border-slate-200 divide-slate-200 bg-slate-50" : "border-zinc-800 divide-zinc-800 bg-[#0e0e12]"}`}>
            {troubleshooting.map((item) => (
              <div key={item.issue} className="p-4 sm:p-5 space-y-1">
                <div className={`text-[15.5px] font-semibold ${isLight ? "text-slate-900" : "text-white"}`}>{item.issue}</div>
                <div className={`text-[14.5px] leading-relaxed ${isLight ? "text-slate-600" : "text-zinc-300"}`}>{item.solution}</div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Ready to Connect Footer Strip */}
      <div
        className={`pt-6 border-t mb-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 ${
          isLight ? "border-slate-200" : "border-white/[0.1]"
        }`}
      >
        <div>
          <h4
            className={`text-[17px] font-semibold ${
              isLight ? "text-slate-950" : "text-white"
            }`}
          >
            Ready to connect {providerName}?
          </h4>
          <p
            className={`text-[15px] mt-0.5 ${
              isLight ? "text-slate-600" : "text-zinc-300"
            }`}
          >
            Link your credential inside Workspace Settings.
          </p>
        </div>
        <Link
          href="/dashboard/settings"
          className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-[14.5px] font-semibold shrink-0 transition-colors ${
            isLight
              ? "bg-slate-900 text-white hover:bg-slate-800"
              : "bg-white text-black hover:bg-zinc-200"
          }`}
        >
          <span>Open Settings</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>

      {/* Quiet Previous / Next Links */}
      <div
        className={`pt-6 border-t flex items-center justify-between gap-4 ${
          isLight ? "border-slate-200" : "border-white/[0.1]"
        }`}
      >
        {previous ? (
          <Link
            href={previous.href}
            className={`group flex items-center gap-2.5 text-[15.5px] transition-colors ${
              isLight
                ? "text-slate-600 hover:text-slate-950"
                : "text-zinc-300 hover:text-white"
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
            className={`group flex items-center gap-2.5 text-[15.5px] font-semibold transition-colors ${
              isLight
                ? "text-sky-700 hover:underline"
                : "text-white hover:underline"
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
