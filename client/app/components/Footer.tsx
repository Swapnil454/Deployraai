"use client";

import React from "react";
import Link from "next/link";
import { Moon, Sun } from "lucide-react";
import DeployraLogo from "./DeployraLogo";
import { useTheme } from "./ThemeContext";

interface FooterLink {
  label: string;
  href: string;
  external?: boolean;
}

interface FooterGroup {
  title: string;
  colClass?: string;
  links: FooterLink[];
}

// 6 columns in Row 1, followed by Compare & Socials aligned below Row 1 in Row 2 (Cols 5 & 6)
const FOOTER_GROUPS: FooterGroup[] = [
  {
    title: "Platform",
    links: [
      { label: "Cloud Deployments", href: "/dashboard/deployments/fullstack" },
      { label: "Deployra Workflows", href: "/dashboard/workflows" },
      { label: "Uptime & Cron Jobs", href: "/dashboard/uptime-cron" },
      { label: "Synthetic Monitoring", href: "/dashboard/monitoring" },
      { label: "Status Pages", href: "/dashboard/status-pages" },
      { label: "Incident Management", href: "/dashboard/incidents" },
      { label: "Custom Domains", href: "/dashboard/domains" },
      { label: "Infrastructure", href: "/dashboard/infrastructure" },
      { label: "AI Auto-Fix", href: "/dashboard/issues" },
    ],
  },
  {
    title: "Features",
    links: [
      { label: "Zero-Code Observability", href: "/dashboard/observability/dashboards" },
      { label: "Real-Time Log Rules", href: "/dashboard/log-rules" },
      { label: "Alert Response Center", href: "/dashboard/alerts" },
      { label: "SLO Tracking", href: "/dashboard/slos" },
      { label: "Multi-Location Checks", href: "/dashboard/uptime-cron" },
      { label: "Backend & Frontend Usage", href: "/dashboard/usages" },
      { label: "Maintenance Windows", href: "/dashboard/uptime-cron/maintenance" },
      { label: "Analytics & Telemetry", href: "/dashboard/analytics" },
    ],
  },
  {
    title: "Developers",
    links: [
      { label: "Documentation", href: "/docs" },
      { label: "Quick Start Guide", href: "/docs/quick-start" },
      { label: "Observability & SDK", href: "/docs/observability" },
      { label: "Firewall & Security Docs", href: "/docs/firewall" },
      { label: "Sandboxes & Agent Docs", href: "/docs/sandboxes" },
      { label: "Provider Integrations", href: "/docs/integrations" },
      { label: "Uptime API Reference", href: "/docs/uptime-api" },
    ],
  },
  {
    title: "Resources",
    links: [
      { label: "Get Started", href: "/register" },
      { label: "Dashboard", href: "/dashboard" },
      { label: "New Deployment", href: "/dashboard/new-deployment" },
      { label: "Support Center", href: "/dashboard/support" },
      { label: "Billing & Usage", href: "/dashboard/billing" },
      { label: "Account Settings", href: "/dashboard/settings" },
    ],
  },
  {
    title: "Company",
    links: [
      { label: "About", href: "/about" },
      { label: "Product", href: "/product" },
      { label: "Pricing", href: "/pricing" },
      { label: "Contact", href: "/contact" },
    ],
  },
  {
    title: "Legal",
    links: [
      { label: "Privacy Policy", href: "/privacy" },
      { label: "Security", href: "/security" },
      { label: "Terms of Use", href: "/terms" },
      { label: "SLA Policy", href: "/sla" },
      { label: "Acceptable Use", href: "/aup" },
    ],
  },
  {
    title: "Compare",
    colClass: "lg:col-start-5",
    links: [
      { label: "Vercel", href: "/docs/integrations/vercel" },
      { label: "Railway", href: "/docs/integrations/railway" },
      { label: "Render", href: "/docs/integrations/render" },
      { label: "Netlify", href: "/docs/integrations/netlify" },
    ],
  },
  {
    title: "Socials",
    colClass: "lg:col-start-6",
    links: [
      { label: "X", href: "https://x.com", external: true },
      { label: "LinkedIn", href: "https://linkedin.com", external: true },
      { label: "GitHub", href: "https://github.com", external: true },
      { label: "YouTube", href: "https://youtube.com", external: true },
      { label: "Discord", href: "https://discord.com", external: true },
    ],
  },
];

export default function Footer() {
  const { theme: themeMode, setTheme: handleThemeChange, isLight } = useTheme();

  return (
    <footer
      className={`relative z-10 w-full border-t font-sans transition-colors ${
        isLight
          ? "bg-[#f8fafc] border-slate-200 text-slate-600"
          : "bg-[#0b0b0d] border-white/[0.08] text-zinc-400"
      }`}
    >
      <div className="max-w-[1380px] mx-auto px-6 sm:px-10 lg:px-14 pt-8 pb-5">
        {/* ── 6-Column Navigation Grid (Row 1: Core, Row 2: Compare & Socials after AI Auto-Fix) ── */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-x-6 xl:gap-x-8 gap-y-6 lg:gap-y-6 pb-6">
          {FOOTER_GROUPS.map((group) => (
            <div key={group.title} className={group.colClass}>
              <h3
                className={`text-[13.5px] font-semibold tracking-tight mb-2.5 ${
                  isLight ? "text-slate-900" : "text-white"
                }`}
              >
                {group.title}
              </h3>
              <ul className="space-y-1.5">
                {group.links.map((item) => (
                  <li key={item.label}>
                    {item.external ? (
                      <a
                        href={item.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`text-[13px] transition-colors ${
                          isLight ? "text-slate-600 hover:text-slate-950" : "text-zinc-400 hover:text-white"
                        }`}
                      >
                        {item.label}
                      </a>
                    ) : (
                      <Link
                        href={item.href}
                        className={`text-[13px] transition-colors ${
                          isLight ? "text-slate-600 hover:text-slate-950" : "text-zinc-400 hover:text-white"
                        }`}
                      >
                        {item.label}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {/* ── Bottom Status, Copyright & Mode Switcher Bar ── */}
        <div
          className={`pt-4 border-t flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 ${
            isLight ? "border-slate-200" : "border-white/[0.14]"
          }`}
        >
          <div className="flex flex-wrap items-center gap-4 sm:gap-5">
            <Link
              href="/"
              aria-label="Deployra Home"
              className="flex items-center opacity-95 hover:opacity-100 transition-opacity"
            >
              <DeployraLogo size="sm" />
            </Link>

            <a
              href="https://deployraai.vercel.app/status-page/deployra-ai"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#00e599] hover:text-[#34d399] transition-colors"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-[#00e599]" />
              <span>All Systems Operational</span>
            </a>
          </div>

          <div className="flex flex-wrap items-center gap-3.5">
            <p className="text-[12px] text-zinc-400">
              &copy; {new Date().getFullYear()} Deployra Inc. All rights reserved.
            </p>

            {/* Theme Mode Switcher */}
            <div
              role="group"
              aria-label="Theme mode selector"
              className={`inline-flex items-center gap-0.5 p-[2px] rounded-md border transition-colors ${
                isLight
                  ? "border-slate-300/90 bg-slate-200/85"
                  : "border-white/[0.12] bg-[#090a0d]"
              }`}
            >
              <button
                type="button"
                onClick={() => handleThemeChange("light")}
                aria-label="Light mode"
                aria-pressed={themeMode === "light"}
                className={`px-2 py-1 rounded-[4px] transition-all cursor-pointer ${
                  themeMode === "light"
                    ? "bg-white text-slate-900 shadow-2xs ring-1 ring-slate-900/10"
                    : isLight
                      ? "text-slate-500 hover:text-slate-800"
                      : "text-zinc-500 hover:text-zinc-300"
                }`}
              >
                <Sun className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => handleThemeChange("dark")}
                aria-label="Dark mode"
                aria-pressed={themeMode === "dark"}
                className={`px-2 py-1 rounded-[4px] transition-all cursor-pointer ${
                  themeMode === "dark"
                    ? "bg-[#22252e] text-white shadow-2xs ring-1 ring-white/15"
                    : isLight
                      ? "text-slate-500 hover:text-slate-800"
                      : "text-zinc-500 hover:text-zinc-300"
                }`}
              >
                <Moon className="w-3 h-3" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
