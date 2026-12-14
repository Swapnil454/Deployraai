"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, Bell, CheckCircle2, ClipboardList, ExternalLink, ShieldCheck, TriangleAlert, Zap } from "lucide-react";
import { useTheme } from "../../components/ThemeContext";
import { ProviderLogoImg } from "./IntegrationDocView";

interface ProviderEntry {
  id: string;
  name: string;
  category: string;
  description: string;
  href: string;
  authBadge: string;
}

const PROVIDERS: ProviderEntry[] = [
  {
    id: "github",
    name: "GitHub",
    category: "Source Control & PR Automation",
    description:
      "Connect via 1-click OAuth to import repositories, detect project stacks, open automated SDK PRs, and review Pull Requests with AI.",
    href: "/docs/integrations/github",
    authBadge: "OAuth 2.0",
  },
  {
    id: "vercel",
    name: "Vercel",
    category: "Frontend Hosting",
    description:
      "Provision Next.js & Vite frontends, sync encrypted Frontend/Shared environment variables, and verify live Open Graph meta tags.",
    href: "/docs/integrations/vercel",
    authBadge: "Access Token",
  },
  {
    id: "render",
    name: "Render",
    category: "Backend & APIs",
    description:
      "Deploy Node.js, Express, Python FastAPI, Go backends, and background services directly using a Render Account API Key.",
    href: "/docs/integrations/render",
    authBadge: "API Key",
  },
  {
    id: "netlify",
    name: "Netlify",
    category: "Frontend Hosting",
    description:
      "Automate static sites, React/Astro/Vue SPAs, build settings, and preview rollouts on Netlify with a Personal Access Token.",
    href: "/docs/integrations/netlify",
    authBadge: "Personal Token",
  },
  {
    id: "railway",
    name: "Railway",
    category: "Backend & Containers",
    description:
      "Orchestrate containerized backends, start commands, and runtime variables through a Railway Account API Token.",
    href: "/docs/integrations/railway",
    authBadge: "API Token",
  },
  {
    id: "cloudflare",
    name: "Cloudflare",
    category: "DNS & Edge SSL",
    description:
      "Automate custom domain A, CNAME, and TXT DNS provisioning safely with a least-privilege Scoped API Token.",
    href: "/docs/integrations/cloudflare",
    authBadge: "Scoped Token",
  },
];

function ProviderMark({ id, isLight }: { id: string; isLight: boolean }) {
  const cls = isLight ? "text-slate-800" : "text-zinc-100";

  if (id === "github") {
    return (
      <ProviderLogoImg
        src="/github-logo.svg"
        alt="GitHub"
        mode="white-monochrome"
        className="h-4.5 w-4.5 object-contain"
      />
    );
  }
  if (id === "vercel") {
    return (
      <ProviderLogoImg
        src="/vercel.svg"
        alt="Vercel"
        mode="white-monochrome"
        className="h-4 w-4 object-contain"
      />
    );
  }
  if (id === "render") {
    return (
      <svg viewBox="0 0 21 21" className={`h-4 w-4 ${cls}`} fill="currentColor" aria-hidden="true">
        <path d="M15.6491 0.00582604C12.9679 -0.120371 10.7133 1.81847 10.3286 4.373C10.3134 4.49154 10.2905 4.60627 10.2715 4.72099C9.67356 7.90268 6.88955 10.3119 3.5457 10.3119C2.35364 10.3119 1.23395 10.006 0.258977 9.47058C0.140914 9.40557 0 9.4897 0 9.62354V10.3081V20.6218H10.2677V12.8894C10.2677 11.4668 11.4178 10.3119 12.8346 10.3119H15.4015C18.3074 10.3119 20.6458 7.89121 20.5315 4.94662C20.4287 2.29649 18.2884 0.132023 15.6491 0.00582604Z" />
      </svg>
    );
  }
  if (id === "railway") {
    return (
      <svg viewBox="67 15 144 144" className={`h-4.5 w-4.5 ${cls}`} fill="currentColor" aria-hidden="true">
        <path d="M204.443 116.854C193.075 141.7 168.049 158.997 138.924 158.997C90.2988 158.262 73.4029 117.029 73.3311 116.854H204.443Z" />
        <path d="M138.924 15C178.732 15.0003 211.001 47.2522 211 87.0293C210.993 94.7072 209.756 102.334 207.332 109.62H70.835C69.9423 106.835 69.3467 104.312 69.3467 104.312H169.343C175.731 104.311 181.006 101.043 183.458 95.5635C186.122 89.6007 184.994 83.3758 181.076 77.9619C176.838 72.1086 169.728 63.8922 164.805 60.1699C155.733 53.3073 144.205 52.3 134.825 51.9873L132.133 51.8877C127.784 51.7062 126.956 51.6064 104.693 51.6064V51.6152C104.693 51.6152 85.856 51.6272 76.1846 51.6475C88.5599 29.7872 111.994 15 138.924 15Z" />
        <path d="M177.241 91.1748C176.416 94.3667 173.877 96.9404 169.343 96.9404H67.6152C67.3529 95.0449 67.171 93.1222 67.0557 91.1748H177.241Z" />
        <path d="M104.673 58.8369C123.768 58.8369 127.022 58.915 131.819 59.1123C146.208 59.726 156.269 57.6306 174.968 81.7881C175.485 82.4465 175.998 83.122 176.38 83.8682H67C67.1026 81.4421 67.325 79.0211 67.668 76.6172H125.163V69.3164H69.1123C69.77 66.3355 71.1219 62.6702 72.5225 58.8896C83.342 58.8608 94.4528 58.8369 104.673 58.8369Z" />
      </svg>
    );
  }
  if (id === "netlify") {
    return <Zap className={`h-4.5 w-4.5 ${cls}`} strokeWidth={1.8} />;
  }
  return (
    <ProviderLogoImg
      src="/cloudflare.svg"
      alt="Cloudflare"
      mode="full-color"
      className="h-5 w-5 object-contain"
    />
  );
}

export default function IntegrationsIntroPage() {
  const { isLight } = useTheme();

  return (
    <div className="space-y-10">
      {/* Header */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-2.5">
          <p
            className={`text-[13.5px] font-bold uppercase tracking-widest ${
              isLight ? "text-sky-700" : "text-sky-400"
            }`}
          >
            Provider &amp; Alerting Integrations
          </p>
          <Link
            href="/dashboard/settings"
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[13.5px] font-medium transition-colors ${
              isLight
                ? "border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100"
                : "border-zinc-800 bg-[#121216] text-zinc-100 hover:bg-[#1a1a20]"
            }`}
          >
            <span>Open Connected Accounts</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
        </div>

        <h1
          className={`text-[36px] sm:text-[44px] font-bold tracking-tight leading-tight mb-3 ${
            isLight ? "text-slate-950" : "text-white"
          }`}
        >
          Integrations Guide
        </h1>
        <p
          className={`text-[18px] sm:text-[19.5px] leading-[1.7] max-w-3xl ${
            isLight ? "text-slate-700" : "text-zinc-200"
          }`}
        >
          Connect your Git repositories, cloud hosting accounts, custom DNS zones, and incident
          notification channels in minutes — while keeping 100% ownership of every provider account.
        </p>
      </div>

      {/* 3-Step Strip */}
      <div
        className={`rounded-2xl border grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x ${
          isLight
            ? "border-slate-200 divide-slate-200 bg-slate-50"
            : "border-zinc-800 divide-zinc-800 bg-[#0e0e12]"
        }`}
      >
        {[
          { step: "01", title: "Pick your stack providers", desc: "Connect GitHub plus your Frontend (Vercel/Netlify) and/or Backend (Render/Railway)." },
          { step: "02", title: "Paste scoped API keys safely", desc: "Tokens encrypt immediately via AES-256-GCM before storage." },
          { step: "03", title: "Wire alerts & automation", desc: "Connect Slack, Discord, PagerDuty, webhooks, or Uptime MCP in seconds." },
        ].map((item) => (
          <div key={item.step} className="p-5">
            <div className={`text-[12px] font-mono mb-1.5 ${isLight ? "text-slate-400" : "text-zinc-500"}`}>
              {item.step}
            </div>
            <div className={`text-[16px] font-semibold mb-1 ${isLight ? "text-slate-950" : "text-white"}`}>
              {item.title}
            </div>
            <div className={`text-[14.5px] leading-relaxed ${isLight ? "text-slate-600" : "text-zinc-300"}`}>
              {item.desc}
            </div>
          </div>
        ))}
      </div>

      {/* Section 1: Cloud & Git Providers */}
      <section id="cloud-providers" data-toc-heading="1. Cloud & Git Providers" className="scroll-mt-24">
        <h2
          className={`text-[24px] sm:text-[28px] font-semibold tracking-tight mb-2 ${
            isLight ? "text-slate-950" : "text-white"
          }`}
        >
          1. Cloud Hosting &amp; Source Control Providers
        </h2>
        <p className={`text-[16px] leading-relaxed mb-5 ${isLight ? "text-slate-600" : "text-zinc-300"}`}>
          Click any provider below to see exact step-by-step token generation instructions, required
          permission scopes, Settings modal examples, and common error fixes.
        </p>

        <div
          className={`rounded-2xl border divide-y overflow-hidden ${
            isLight
              ? "border-slate-200 divide-slate-200 bg-slate-50"
              : "border-zinc-800 divide-zinc-800 bg-[#0e0e12]"
          }`}
        >
          {PROVIDERS.map((provider) => (
            <Link
              key={provider.name}
              href={provider.href}
              className={`group flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-4.5 px-5 transition-colors ${
                isLight ? "hover:bg-slate-100/70" : "hover:bg-[#14141a]"
              }`}
            >
              <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                <div
                  className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 transition-colors ${
                    isLight
                      ? "bg-white border-slate-200 group-hover:border-slate-300"
                      : "bg-[#141418] border-zinc-800 group-hover:border-zinc-700"
                  }`}
                >
                  <ProviderMark id={provider.id} isLight={isLight} />
                </div>

                <div className="min-w-0">
                  <div className="flex flex-wrap items-baseline gap-2.5">
                    <h3 className={`text-[17.5px] font-semibold ${isLight ? "text-slate-950" : "text-white"}`}>
                      {provider.name}
                    </h3>
                    <span className={`text-[13.5px] ${isLight ? "text-slate-500" : "text-zinc-400"}`}>
                      {provider.category}
                    </span>
                  </div>
                  <p className={`text-[15px] leading-relaxed mt-0.5 ${isLight ? "text-slate-600" : "text-zinc-300"}`}>
                    {provider.description}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 pl-13.5 sm:pl-0">
                <span
                  className={`rounded-md border px-2.5 py-1 text-[13px] font-sans font-medium ${
                    isLight
                      ? "border-slate-200 bg-white text-slate-700"
                      : "border-zinc-800 bg-[#141418] text-zinc-200"
                  }`}
                >
                  {provider.authBadge}
                </span>
                <ArrowRight
                  className={`w-4.5 h-4.5 transition-transform group-hover:translate-x-0.5 ${
                    isLight ? "text-slate-400 group-hover:text-slate-950" : "text-zinc-400 group-hover:text-white"
                  }`}
                />
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Section 2: Which Providers Do I Need? */}
      <section id="provider-matrix" data-toc-heading="2. Which Providers You Need" className="scroll-mt-24 space-y-4">
        <h2 className={`text-[24px] sm:text-[28px] font-semibold tracking-tight ${isLight ? "text-slate-950" : "text-white"}`}>
          2. Which Providers Should You Connect?
        </h2>
        <p className={`text-[16.5px] leading-relaxed ${isLight ? "text-slate-700" : "text-zinc-200"}`}>
          You only need to connect providers you actually deploy with. Features like Uptime Cron Jobs,
          AI Code Reviews, Security Scans, and Cloud Sandboxes work as soon as GitHub (or even standalone URLs) are linked.
        </p>

        <div
          className={`rounded-2xl border overflow-x-auto ${
            isLight ? "border-slate-200 bg-slate-50" : "border-zinc-800 bg-[#0e0e12]"
          }`}
        >
          <table className="w-full text-left border-collapse">
            <thead>
              <tr
                className={`border-b ${
                  isLight ? "border-slate-200 bg-slate-100 text-slate-900" : "border-zinc-800 bg-[#141419] text-white"
                }`}
              >
                <th className="px-4 py-3 text-[13px] font-semibold uppercase tracking-wider">What You Are Building</th>
                <th className="px-4 py-3 text-[13px] font-semibold uppercase tracking-wider">Required Providers</th>
                <th className="px-4 py-3 text-[13px] font-semibold uppercase tracking-wider">Where to Connect</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${isLight ? "divide-slate-200" : "divide-zinc-800"}`}>
              {[
                ["Frontend Only (React, Vite, Next.js Static/SSR)", "GitHub + Vercel (or Netlify)", "Settings -> Connected Accounts"],
                ["Backend API Only (Express, FastAPI, Go, Spring)", "GitHub + Render (or Railway)", "Settings -> Connected Accounts"],
                ["Full-Stack Monorepo (/client + /server)", "GitHub + Vercel/Netlify + Render/Railway", "Settings -> Connected Accounts"],
                ["Custom Domains & Auto DNS Records", "Any host above + Cloudflare (optional)", "Domains or Settings"],
                ["Uptime Alerts, PR Reviews, Security & Sandboxes", "GitHub (for PRs/Scans); Alert tools optional", "Uptime Cron -> Integrations & API"],
              ].map((row) => (
                <tr key={row[0]} className={isLight ? "hover:bg-slate-100/60" : "hover:bg-[#14141a]"}>
                  <td className={`px-4 py-3.5 text-[14.5px] font-semibold ${isLight ? "text-slate-900" : "text-white"}`}>{row[0]}</td>
                  <td className={`px-4 py-3.5 text-[14.5px] ${isLight ? "text-slate-700" : "text-zinc-300"}`}>{row[1]}</td>
                  <td className={`px-4 py-3.5 text-[14.5px] ${isLight ? "text-slate-600" : "text-zinc-400"}`}>{row[2]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Section 3: Alert, Chat & Incident Integrations */}
      <section id="alert-integrations" data-toc-heading="3. Slack, Webhooks & Incident Alerts" className="scroll-mt-24 space-y-5">
        <h2 className={`text-[24px] sm:text-[28px] font-semibold tracking-tight ${isLight ? "text-slate-950" : "text-white"}`}>
          3. Alerting, Chat &amp; On-Call Integrations (Slack, Discord, PagerDuty, Webhooks)
        </h2>
        <p className={`text-[16.5px] leading-relaxed ${isLight ? "text-slate-700" : "text-zinc-200"}`}>
          Besides deployment hosts, DeployAI integrates cleanly with team chat, incident escalation,
          push apps, and external webhooks inside{" "}
          <Link href="/dashboard/uptime-cron/integrations" className="text-sky-400 hover:underline font-medium">
            Uptime Cron Job -&gt; Integrations &amp; API
          </Link>{" "}
          and Project Log Alert Settings.
        </p>

        {/* Exact Form Guide Card */}
        <div
          className={`rounded-2xl border overflow-hidden ${
            isLight ? "border-slate-200 bg-slate-50" : "border-zinc-800 bg-[#0e0e12]"
          }`}
        >
          <div
            className={`px-4 py-3.5 border-b flex flex-wrap items-center justify-between gap-2 ${
              isLight ? "bg-slate-100 border-slate-200" : "bg-[#131319] border-zinc-800"
            }`}
          >
            <div>
              <div className="flex items-center gap-2">
                <ClipboardList className="h-4 w-4 text-emerald-400" />
                <span className={`font-semibold text-[15.5px] ${isLight ? "text-slate-950" : "text-white"}`}>
                  Connect Alert Integration Modal — Exact Field Guide
                </span>
              </div>
              <div className={`text-[12.5px] mt-0.5 ${isLight ? "text-slate-600" : "text-zinc-400"}`}>
                Open at: Sidebar -&gt; Uptime Cron Job -&gt; Integrations &amp; API -&gt; Click any integration card
              </div>
            </div>
            <span
              className={`rounded-md border px-2.5 py-0.5 text-[11.5px] font-semibold ${
                isLight ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-emerald-800/70 bg-[#0c1a14] text-emerald-300"
              }`}
            >
              Exact Form Example
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className={`border-b ${isLight ? "border-slate-200 bg-slate-100/70 text-slate-900" : "border-zinc-800 bg-[#121217] text-zinc-200"}`}>
                  <th className="px-4 py-2.5 text-[12px] font-semibold uppercase tracking-wider">Integration Type</th>
                  <th className="px-4 py-2.5 text-[12px] font-semibold uppercase tracking-wider">Exact Fields in Modal</th>
                  <th className="px-4 py-2.5 text-[12px] font-semibold uppercase tracking-wider">Example Filled Values</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${isLight ? "divide-slate-200" : "divide-zinc-800"}`}>
                {[
                  ["Slack / Discord", "Channel Label · Incoming Webhook URL · Notify Down/Recovery", "Label: #prod-alerts · URL: https://hooks.slack.com/services/..."],
                  ["Custom Webhook", "Webhook Endpoint URL · Signing Secret (optional)", "URL: https://api.myapp.com/hooks · Secret: whsec_prod_99"],
                  ["PagerDuty", "Integration Label · PagerDuty Routing Key (Events v2)", "Label: On-Call SRE · Routing Key: 32-char Integration Key"],
                  ["Zapier / Splunk", "Zapier Catch Hook URL / Splunk HEC Endpoint + Token", "Splunk HEC: https://splunk.acme.com:8088/services/collector"],
                  ["Pushover / Pushbullet / ntfy", "API Token + User Key / Access Token / Server URL + Topic", "ntfy Server: https://ntfy.sh · Topic: acme-uptime-alerts"],
                ].map((r) => (
                  <tr key={r[0]} className={isLight ? "hover:bg-slate-100/60" : "hover:bg-[#14141a]"}>
                    <td className={`px-4 py-3 text-[14px] font-semibold ${isLight ? "text-slate-900" : "text-white"}`}>{r[0]}</td>
                    <td className={`px-4 py-3 text-[14px] ${isLight ? "text-slate-700" : "text-zinc-300"}`}>{r[1]}</td>
                    <td className={`px-4 py-3 text-[13.5px] font-mono ${isLight ? "text-sky-800" : "text-emerald-300"}`}>{r[2]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className={`px-4 py-3 border-t flex items-start gap-2 ${isLight ? "bg-slate-100/80 border-slate-200 text-slate-800" : "bg-[#111116] border-zinc-800 text-zinc-200"}`}>
            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
            <span className="text-[14px]">
              Need signed webhooks or Claude/Cursor MCP automation? Open{" "}
              <Link href="/docs/uptime-api" className="text-sky-400 hover:underline font-semibold">
                Uptime API &amp; MCP Reference
              </Link>{" "}
              for HMAC-SHA256 verification and JSON examples.
            </span>
          </div>
        </div>
      </section>

      {/* Section 4: Troubleshooting & Security */}
      <section id="security-troubleshooting" data-toc-heading="4. Security & Troubleshooting" className="scroll-mt-24 space-y-4">
        <h2 className={`text-[24px] sm:text-[28px] font-semibold tracking-tight ${isLight ? "text-slate-950" : "text-white"}`}>
          4. Security &amp; Common Integration Fixes
        </h2>

        <div
          className={`rounded-2xl border p-5 flex items-start gap-3.5 ${
            isLight ? "border-slate-200 bg-slate-50" : "border-zinc-800 bg-[#0e0e12]"
          }`}
        >
          <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
          <div>
            <h4 className={`text-[16px] font-semibold ${isLight ? "text-slate-950" : "text-white"}`}>
              Encrypted at rest with AES-256-GCM &amp; Revocable Anytime
            </h4>
            <p className={`text-[15px] leading-relaxed mt-1 ${isLight ? "text-slate-600" : "text-zinc-300"}`}>
              Every API key and OAuth token is encrypted before writing to storage and decrypted only inside
              active server memory during deployments or repository syncs. You can rotate keys or click Disconnect
              inside Settings anytime.
            </p>
          </div>
        </div>

        <div
          className={`rounded-2xl border p-5 flex items-start gap-3.5 ${
            isLight ? "border-amber-200 bg-amber-50 text-amber-950" : "border-amber-800/60 bg-[#12100d] text-amber-100"
          }`}
        >
          <TriangleAlert className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-1.5 text-[14.5px] leading-relaxed">
            <div className="font-semibold text-[15.5px]">Common Integration Pitfalls</div>
            <p>
              • <strong>Vercel 403 / Missing Projects:</strong> Make sure your token scope covers <strong>Full Account</strong> (or target Team) and has not expired.
            </p>
            <p>
              • <strong>GitHub Missing Private Organization Repo:</strong> During GitHub OAuth, click <strong>Grant</strong> beside your GitHub Organization name before approving.
            </p>
            <p>
              • <strong>Cloudflare SSL Pending:</strong> Keep proxy set to <strong>DNS Only (Grey Cloud)</strong> until Vercel/Render marks SSL Active.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
