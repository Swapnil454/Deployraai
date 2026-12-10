"use client";

import React from "react";
import Link from "next/link";
import { Activity, Cpu, Globe, ShieldCheck, ArrowRight } from "lucide-react";
import MarketingPageShell from "../components/MarketingPageShell";
import { useTheme } from "../components/ThemeContext";

const PILLARS = [
  {
    icon: Cpu,
    title: "Autonomous by Design",
    body: "Deployra inspects your codebase, provisions containers and private networking automatically, and repairs production regressions with verified Pull Requests.",
  },
  {
    icon: Activity,
    title: "Unified Telemetry & Uptime",
    body: "Instead of stitching together five observability vendors, Deployra unifies builds, distributed traces, Web Vitals, log alerts, and global uptime checks in one control plane.",
  },
  {
    icon: Globe,
    title: "Multi-Region Edge Reach",
    body: "Synthetic probes and edge SSL termination operate across Americas, Europe, and Asia-Pacific with sub-30s confirmation before triggering alerts.",
  },
  {
    icon: ShieldCheck,
    title: "Built for Production Trust",
    body: "Encrypted environment vaults, isolated build sandboxes, RBAC controls, and deterministic rollbacks keep every deployment auditable and reversible.",
  },
];

const METRICS = [
  { value: "< 30s", label: "Global probe verification" },
  { value: "99.99%", label: "Enterprise uptime SLA" },
  { value: "Zero-Config", label: "SDK & telemetry injection" },
  { value: "$10K", label: "Migration credits available" },
];

export default function AboutPage() {
  const { isLight } = useTheme();
  const cardCls = isLight
    ? "bg-white border-slate-200/90"
    : "bg-[#0d0e12] border-white/[0.1]";

  return (
    <MarketingPageShell
      eyebrow="About Deployra"
      title="Infrastructure that heals"
      accentWord="itself."
      description="Deployra is building the autonomous cloud platform where deployments, real-time observability, and AI incident resolution work together out of the box."
    >
      {/* Metrics Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-12">
        {METRICS.map((item) => (
          <div key={item.label} className={`rounded-lg border p-5 ${cardCls}`}>
            <div
              className={`text-[24px] sm:text-[28px] font-semibold tracking-tight ${
                isLight ? "text-slate-950" : "text-[#00e599]"
              }`}
            >
              {item.value}
            </div>
            <div className={`text-[13px] mt-1 ${isLight ? "text-slate-600" : "text-zinc-400"}`}>
              {item.label}
            </div>
          </div>
        ))}
      </div>

      {/* Story + Mission */}
      <div
        className={`rounded-lg border p-6 sm:p-10 mb-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start ${cardCls}`}
      >
        <div className="lg:col-span-5">
          <h2
            className={`text-[24px] sm:text-[28px] font-medium tracking-[-0.02em] leading-tight ${
              isLight ? "text-slate-950" : "text-white"
            }`}
          >
            Why we started Deployra
          </h2>
        </div>
        <div
          className={`lg:col-span-7 space-y-4 text-[14.5px] leading-[1.75] ${
            isLight ? "text-slate-700" : "text-zinc-300"
          }`}
        >
          <p>
            Modern engineering teams ship faster than ever, yet diagnosing a production incident
            still means jumping between deployment logs, APM traces, uptime monitors, and status
            pages at 2 a.m.
          </p>
          <p>
            We built Deployra to close that loop. Every service deployed on Deployra automatically
            receives zero-code observability, multi-region synthetic monitoring, and an AI
            remediation agent that traces root causes back to exact commits and opens tested fixes.
          </p>
        </div>
      </div>

      {/* Core Pillars */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-12">
        {PILLARS.map((pillar) => {
          const Icon = pillar.icon;
          return (
            <div key={pillar.title} className={`rounded-lg border p-6 space-y-3 ${cardCls}`}>
              <div
                className={`w-9 h-9 rounded-lg border flex items-center justify-center ${
                  isLight
                    ? "bg-slate-100 border-slate-200 text-slate-900"
                    : "bg-white/[0.04] border-white/[0.1] text-[#00e599]"
                }`}
              >
                <Icon className="w-4.5 h-4.5" />
              </div>
              <h3 className={`text-[16.5px] font-semibold ${isLight ? "text-slate-950" : "text-white"}`}>
                {pillar.title}
              </h3>
              <p className={`text-[14px] leading-relaxed ${isLight ? "text-slate-600" : "text-zinc-400"}`}>
                {pillar.body}
              </p>
            </div>
          );
        })}
      </div>

      {/* Bottom CTA */}
      <div
        className={`rounded-lg border p-6 sm:p-9 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 ${cardCls}`}
      >
        <div>
          <h3 className={`text-[19px] font-semibold ${isLight ? "text-slate-950" : "text-white"}`}>
            Ready to ship with autonomous reliability?
          </h3>
          <p className={`text-[14px] mt-1 ${isLight ? "text-slate-600" : "text-zinc-400"}`}>
            Deploy your first service in minutes or talk with our team about migrating workloads.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/register"
            className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-lg font-medium text-[14px] transition-colors ${
              isLight
                ? "bg-slate-950 text-white hover:bg-slate-800"
                : "bg-white text-black hover:bg-zinc-200"
            }`}
          >
            <span>Get started</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
          <Link
            href="/contact"
            className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border font-medium text-[14px] transition-colors ${
              isLight
                ? "border-slate-300 text-slate-900 hover:bg-slate-50"
                : "border-white/[0.14] text-white hover:bg-white/[0.05]"
            }`}
          >
            <span>Contact us</span>
          </Link>
        </div>
      </div>
    </MarketingPageShell>
  );
}
