"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, ShieldCheck, Zap } from "lucide-react";
import { useTheme } from "../../components/ThemeContext";
import { ProviderLogoImg } from "./IntegrationDocView";

interface ProviderItem {
  id: string;
  name: string;
  href: string;
  authBadge: string;
  category: string;
  description: string;
}

const PROVIDERS: ProviderItem[] = [
  {
    id: "github",
    name: "GitHub",
    href: "/docs/integrations/github",
    authBadge: "OAuth 2.0",
    category: "Source Control",
    description:
      "Connect via 1-click OAuth to import repositories, inspect AST stacks, and trigger builds on push.",
  },
  {
    id: "vercel",
    name: "Vercel",
    href: "/docs/integrations/vercel",
    authBadge: "Access Token",
    category: "Frontend Hosting",
    description:
      "Provision frontend projects, sync encrypted environment variables, and trigger zero-downtime rollouts.",
  },
  {
    id: "render",
    name: "Render",
    href: "/docs/integrations/render",
    authBadge: "API Key",
    category: "Backend & DBs",
    description:
      "Spin up backend web services, managed PostgreSQL databases, and scheduled cron workloads.",
  },
  {
    id: "netlify",
    name: "Netlify",
    href: "/docs/integrations/netlify",
    authBadge: "Personal Token",
    category: "Frontend & Edge",
    description:
      "Deploy static sites, Next.js applications, and edge functions with automated build orchestration.",
  },
  {
    id: "railway",
    name: "Railway",
    href: "/docs/integrations/railway",
    authBadge: "API Token",
    category: "Containers & Cron",
    description:
      "Provision Docker-based backend services, managed databases, and background workers via API.",
  },
  {
    id: "cloudflare",
    name: "Cloudflare",
    href: "/docs/integrations/cloudflare",
    authBadge: "Scoped Token",
    category: "DNS & Edge SSL",
    description:
      "Automate DNS records, custom domain verification, SSL certificates, and global edge routing.",
  },
];

function ProviderMark({ id, isLight }: { id: string; isLight: boolean }) {
  const cls = isLight ? "text-slate-900" : "text-white";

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
      <svg
        viewBox="0 0 21 21"
        className={`h-4 w-4 ${cls}`}
        fill="currentColor"
        aria-hidden="true"
      >
        <path d="M15.6491 0.00582604C12.9679 -0.120371 10.7133 1.81847 10.3286 4.373C10.3134 4.49154 10.2905 4.60627 10.2715 4.72099C9.67356 7.90268 6.88955 10.3119 3.5457 10.3119C2.35364 10.3119 1.23395 10.006 0.258977 9.47058C0.140914 9.40557 0 9.4897 0 9.62354V10.3081V20.6218H10.2677V12.8894C10.2677 11.4668 11.4178 10.3119 12.8346 10.3119H15.4015C18.3074 10.3119 20.6458 7.89121 20.5315 4.94662C20.4287 2.29649 18.2884 0.132023 15.6491 0.00582604Z" />
      </svg>
    );
  }
  if (id === "railway") {
    return (
      <svg
        viewBox="67 15 144 144"
        className={`h-4.5 w-4.5 ${cls}`}
        fill="currentColor"
        aria-hidden="true"
      >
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
    <div>
      {/* Header */}
      <p
        className={`text-[12px] font-medium uppercase tracking-widest mb-2.5 ${
          isLight ? "text-slate-500" : "text-zinc-500"
        }`}
      >
        Documentation
      </p>

      <h1
        className={`text-[30px] sm:text-[36px] font-semibold tracking-tight leading-tight mb-3 ${
          isLight ? "text-slate-950" : "text-white"
        }`}
      >
        Integrations Guide
      </h1>
      <p
        className={`text-[15.5px] leading-[1.65] mb-9 max-w-2xl ${
          isLight ? "text-slate-600" : "text-zinc-400"
        }`}
      >
        Connect your version control and cloud infrastructure providers in minutes to
        enable automated deployments, environment sync, and custom domain routing.
      </p>

      {/* Hairline-divided Workflow Strip */}
      <div
        className={`grid grid-cols-1 sm:grid-cols-3 border-y divide-y sm:divide-y-0 sm:divide-x mb-10 ${
          isLight
            ? "border-slate-200 divide-slate-200"
            : "border-white/[0.08] divide-white/[0.08]"
        }`}
      >
        {[
          { step: "01", title: "Pick a provider", desc: "Select your Git or cloud platform." },
          { step: "02", title: "Create a scoped token", desc: "Follow the least-privilege credential steps." },
          { step: "03", title: "Connect in Settings", desc: "Paste your credential in Workspace Settings." },
        ].map((item, idx) => (
          <div
            key={item.step}
            className={`py-4 ${
              idx === 0
                ? "sm:pr-5"
                : idx === 1
                  ? "sm:px-5"
                  : "sm:pl-5"
            }`}
          >
            <span
              className={`text-[11px] font-mono ${
                isLight ? "text-slate-400" : "text-zinc-500"
              }`}
            >
              {item.step}
            </span>
            <h2
              className={`text-[13.5px] font-semibold mt-0.5 ${
                isLight ? "text-slate-900" : "text-white"
              }`}
            >
              {item.title}
            </h2>
            <p className={`text-[12.5px] mt-0.5 ${isLight ? "text-slate-500" : "text-zinc-400"}`}>
              {item.desc}
            </p>
          </div>
        ))}
      </div>

      {/* Inline Supported Providers Directory */}
      <div className="mb-10">
        <h2
          className={`text-[12px] font-medium uppercase tracking-widest mb-3 ${
            isLight ? "text-slate-500" : "text-zinc-500"
          }`}
        >
          Supported Providers
        </h2>

        <div
          className={`border-y divide-y ${
            isLight
              ? "border-slate-200 divide-slate-200/80"
              : "border-white/[0.08] divide-white/[0.08]"
          }`}
        >
          {PROVIDERS.map((provider) => (
            <Link
              key={provider.name}
              href={provider.href}
              className={`group flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-4.5 px-3 -mx-3 rounded-lg transition-colors ${
                isLight
                  ? "hover:bg-slate-50"
                  : "hover:bg-white/[0.03]"
              }`}
            >
              <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                <div
                  className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${
                    isLight
                      ? "bg-white border-slate-200 group-hover:border-slate-300"
                      : "bg-[#11131a] border-white/[0.09] group-hover:border-white/[0.18]"
                  }`}
                >
                  <ProviderMark id={provider.id} isLight={isLight} />
                </div>

                <div className="min-w-0">
                  <div className="flex flex-wrap items-baseline gap-2">
                    <h3
                      className={`text-[15px] font-semibold ${
                        isLight ? "text-slate-950" : "text-white"
                      }`}
                    >
                      {provider.name}
                    </h3>
                    <span
                      className={`text-[12px] ${
                        isLight ? "text-slate-400" : "text-zinc-500"
                      }`}
                    >
                      {provider.category}
                    </span>
                  </div>
                  <p
                    className={`text-[13px] leading-relaxed mt-0.5 line-clamp-1 ${
                      isLight ? "text-slate-600" : "text-zinc-400"
                    }`}
                  >
                    {provider.description}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0 pl-12.5 sm:pl-0">
                <span
                  className={`text-[11.5px] font-mono ${
                    isLight ? "text-slate-500" : "text-zinc-500"
                  }`}
                >
                  {provider.authBadge}
                </span>
                <ArrowRight
                  className={`w-4 h-4 transition-transform group-hover:translate-x-0.5 ${
                    isLight
                      ? "text-slate-400 group-hover:text-slate-950"
                      : "text-zinc-600 group-hover:text-white"
                  }`}
                />
              </div>
            </Link>
          ))}
        </div>
      </div>

      {/* Quiet Security Architecture Row */}
      <div
        className={`pt-6 border-t flex items-start gap-3.5 ${
          isLight ? "border-slate-200" : "border-white/[0.08]"
        }`}
      >
        <ShieldCheck
          className={`w-4.5 h-4.5 shrink-0 mt-0.5 ${
            isLight ? "text-slate-700" : "text-zinc-300"
          }`}
        />
        <div>
          <h4
            className={`text-[13.5px] font-semibold ${
              isLight ? "text-slate-900" : "text-white"
            }`}
          >
            Encrypted at rest with AES-256-GCM
          </h4>
          <p
            className={`text-[13px] leading-relaxed mt-1 ${
              isLight ? "text-slate-500" : "text-zinc-400"
            }`}
          >
            All API keys and OAuth tokens are encrypted before storage and decrypted strictly in
            isolated memory during active build or deployment operations.
          </p>
        </div>
      </div>
    </div>
  );
}
