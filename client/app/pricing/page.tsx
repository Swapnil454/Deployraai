"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Check, ArrowRight } from "lucide-react";
import MarketingPageShell from "../components/MarketingPageShell";
import { useTheme } from "../components/ThemeContext";

interface Plan {
  name: string;
  monthlyPrice: string;
  annualPrice: string;
  period: string;
  tagline: string;
  highlighted?: boolean;
  ctaLabel: string;
  ctaHref: string;
  features: string[];
}

const PLANS: Plan[] = [
  {
    name: "Starter",
    monthlyPrice: "$0",
    annualPrice: "$0",
    period: "/month",
    tagline: "For side projects, prototypes, and personal monitors.",
    ctaLabel: "Start for free",
    ctaHref: "/register",
    features: [
      "Up to 3 active cloud services",
      "5 uptime & cron monitors (60s interval)",
      "1 public status page",
      "7-day telemetry & log retention",
      "GitHub & Google OAuth",
    ],
  },
  {
    name: "Pro",
    monthlyPrice: "$29",
    annualPrice: "$24",
    period: "/month",
    tagline: "For growing production apps and small engineering teams.",
    highlighted: true,
    ctaLabel: "Start Pro trial",
    ctaHref: "/register",
    features: [
      "Unlimited deployments & preview branches",
      "50 uptime monitors (sub-30s global checks)",
      "Zero-code TracePilot & Web Vitals",
      "AI Auto-Fix Pull Requests (25/mo)",
      "30-day ClickHouse log & trace retention",
      "99.9% uptime SLA",
    ],
  },
  {
    name: "Team",
    monthlyPrice: "$99",
    annualPrice: "$79",
    period: "/month",
    tagline: "For collaborative teams scaling multi-service architectures.",
    ctaLabel: "Get started",
    ctaHref: "/register",
    features: [
      "Up to 10 team seats with RBAC",
      "250 monitors + custom maintenance windows",
      "Unlimited AI Auto-Fix root-cause PRs",
      "Slack, Discord & PagerDuty escalations",
      "90-day log, trace & SLO history",
      "Custom domain status pages",
    ],
  },
  {
    name: "Enterprise",
    monthlyPrice: "Custom",
    annualPrice: "Custom",
    period: "",
    tagline: "Dedicated private clusters, SSO, and migration credits.",
    ctaLabel: "Contact sales",
    ctaHref: "/contact",
    features: [
      "Dedicated VPC mesh & custom regions",
      "SAML SSO & audit log exports",
      "99.99% contractual uptime SLA",
      "Up to $10K in migration credits",
      "24/7 priority engineering support",
    ],
  },
];

export default function PricingPage() {
  const { isLight } = useTheme();
  const [annual, setAnnual] = useState(true);

  const cardCls = isLight
    ? "bg-white border-slate-200/90"
    : "bg-[#0d0e12] border-white/[0.1]";

  return (
    <MarketingPageShell
      eyebrow="Transparent Pricing"
      title="Simple pricing that scales"
      accentWord="with you."
      description="Start free on Hobby workloads and upgrade only when your production footprint, retention, or team collaboration grows."
    >
      {/* Billing Toggle */}
      <div className="flex items-center justify-start gap-3 mb-9">
        <div
          className={`inline-flex items-center p-1 rounded-lg border ${
            isLight
              ? "bg-slate-100 border-slate-200"
              : "bg-[#111216] border-white/[0.1]"
          }`}
        >
          <button
            type="button"
            onClick={() => setAnnual(false)}
            className={`px-4 py-1.5 rounded-md text-[13px] font-medium transition-colors cursor-pointer ${
              !annual
                ? isLight
                  ? "bg-white text-slate-950 shadow-xs"
                  : "bg-white text-black"
                : isLight
                  ? "text-slate-600 hover:text-slate-900"
                  : "text-zinc-400 hover:text-white"
            }`}
          >
            Monthly
          </button>
          <button
            type="button"
            onClick={() => setAnnual(true)}
            className={`px-4 py-1.5 rounded-md text-[13px] font-medium transition-colors cursor-pointer flex items-center gap-2 ${
              annual
                ? isLight
                  ? "bg-white text-slate-950 shadow-xs"
                  : "bg-white text-black"
                : isLight
                  ? "text-slate-600 hover:text-slate-900"
                  : "text-zinc-400 hover:text-white"
            }`}
          >
            <span>Annual</span>
            <span
              className={`text-[10.5px] px-1.5 py-0.5 rounded font-semibold text-white ${
                isLight ? "bg-slate-900" : "bg-emerald-600"
              }`}
            >
              Save 20%
            </span>
          </button>
        </div>
      </div>

      {/* Pricing Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 mb-12">
        {PLANS.map((plan) => {
          const price = annual ? plan.annualPrice : plan.monthlyPrice;
          return (
            <div
              key={plan.name}
              className={`rounded-lg p-6 flex flex-col justify-between border ${
                plan.highlighted
                  ? isLight
                    ? "bg-white border-slate-950 ring-1 ring-slate-950/15"
                    : "bg-[#0d0e12] border-[#00e599]/60"
                  : cardCls
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <h2 className={`text-[18px] font-semibold ${isLight ? "text-slate-950" : "text-white"}`}>
                    {plan.name}
                  </h2>
                  {plan.highlighted && (
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold text-white ${
                        isLight ? "bg-slate-950" : "bg-emerald-600"
                      }`}
                    >
                      Popular
                    </span>
                  )}
                </div>

                <p className={`text-[13px] min-h-[40px] leading-relaxed ${isLight ? "text-slate-600" : "text-zinc-400"}`}>
                  {plan.tagline}
                </p>

                <div className="mt-5 mb-6 flex items-baseline gap-1">
                  <span className={`text-[34px] font-bold tracking-tight ${isLight ? "text-slate-950" : "text-white"}`}>
                    {price}
                  </span>
                  {plan.period && (
                    <span className={`text-[13px] ${isLight ? "text-slate-500" : "text-zinc-400"}`}>
                      {plan.period}
                    </span>
                  )}
                </div>

                <ul className="space-y-2.5 mb-7">
                  {plan.features.map((feat) => (
                    <li
                      key={feat}
                      className={`flex items-start gap-2.5 text-[13px] ${
                        isLight ? "text-slate-700" : "text-zinc-300"
                      }`}
                    >
                      <Check className={`w-4 h-4 shrink-0 mt-0.5 ${isLight ? "text-slate-900" : "text-[#00e599]"}`} />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <Link
                href={plan.ctaHref}
                className={`w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg text-[13.5px] font-medium transition-colors ${
                  plan.highlighted
                    ? isLight
                      ? "bg-slate-950 text-white hover:bg-slate-800"
                      : "bg-white text-black hover:bg-zinc-200"
                    : isLight
                      ? "border border-slate-300 text-slate-900 hover:bg-slate-50"
                      : "border border-white/[0.14] text-white hover:bg-white/[0.05]"
                }`}
              >
                <span>{plan.ctaLabel}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          );
        })}
      </div>

      {/* Migration Banner */}
      <div
        className={`rounded-lg border p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5 ${cardCls}`}
      >
        <div>
          <h3 className={`text-[18px] font-semibold ${isLight ? "text-slate-950" : "text-white"}`}>
            Migrating from Render, Vercel, or Railway?
          </h3>
          <p className={`text-[14px] mt-1 ${isLight ? "text-slate-600" : "text-zinc-400"}`}>
            Eligible production workloads receive up to $10,000 in migration credits and guided onboarding.
          </p>
        </div>
        <Link
          href="/contact"
          className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-white font-medium text-[13.5px] transition-colors whitespace-nowrap ${
            isLight
              ? "bg-slate-950 hover:bg-slate-800"
              : "bg-emerald-600 hover:bg-emerald-500"
          }`}
        >
          <span>Apply for credits</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    </MarketingPageShell>
  );
}
