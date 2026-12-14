"use client";

import React from "react";
import IntegrationDocView, { InlineCode } from "../IntegrationDocView";

export default function VercelDocsPage() {
  return (
    <IntegrationDocView
      providerName="Vercel"
      category="Frontend Hosting"
      authType="Access Token"
      tokenPrefix="vk1_..."
      recommendedScope="Full Account"
      logoSrc="/vercel.svg"
      logoAlt="Vercel"
      logoMode="white-monochrome"
      logoWidthClass="h-6 w-6 object-contain"
      summary="Connecting Vercel allows Deployra to automatically provision Vercel projects, sync encrypted environment variables, and trigger zero-downtime frontend deployments."
      calloutTone="blue"
      calloutTitle="Secure Connection"
      calloutBody="You will need to generate a Vercel Access Token. This token grants Deployra programmatic access to create projects, manage env vars, and orchestrate deployments on your behalf."
      stepsHeading="How to get your Vercel Token"
      steps={[
        {
          title: "Open Vercel Account Tokens",
          description: (
            <>
              Go directly to the Vercel Tokens page below, or navigate to{" "}
              <strong>Settings &rarr; Tokens</strong> in your Vercel dashboard.
            </>
          ),
          actionLabel: "Open Vercel Tokens Page",
          actionHref: "https://vercel.com/account/tokens",
        },
        {
          title: "Create a New Token",
          description: (
            <>
              Click <strong>Create</strong> and configure the token settings:
            </>
          ),
          bullets: [
            <>
              <strong>Name:</strong> <InlineCode>Deploy Automation</InlineCode> (or any
              label you prefer)
            </>,
            <>
              <strong>Scope:</strong> <strong>Full Account</strong> (required to create
              projects and sync environment variables)
            </>,
            <>
              <strong>Expiration:</strong> Choose <strong>No Expiration</strong> to prevent
              automated deployments from failing unexpectedly.
            </>,
          ],
        },
        {
          title: "Copy the Token",
          description: (
            <>
              Copy the generated token (typically starts with{" "}
              <InlineCode>vk1_...</InlineCode>). Keep it safe — Vercel will only display
              the secret value once.
            </>
          ),
        },
        {
          title: "Paste into Dashboard Settings",
          description:
            "Return to your Deployra Settings page and paste the token into the Vercel connection modal.",
          isFinal: true,
        },
      ]}
      previous={{ label: "GitHub", href: "/docs/integrations/github" }}
      next={{ label: "Render", href: "/docs/integrations/render" }}
      whatItUnlocks={[
        { capability: "Frontend & Next.js Deployments", detail: "Provisions Vercel projects, deploys Next.js, Vite, React, and static builds, and streams compiler logs." },
        { capability: "Automatic Env Var Sync", detail: "Pushes Frontend & Shared AES-256 environment variables (including Dynamic Backend URL injection) directly into Vercel." },
        { capability: "Custom Domains & Open Graph Checks", detail: "Binds apex/subdomain records and previews live Open Graph metadata after rollouts." },
      ]}
      settingsFormExample={[
        { field: "Vercel Token Input", whatToEnter: "Paste your Personal Access Token created at vercel.com/account/tokens", example: "vk1_live_9f8e7d6c5b4a3f2e1d0c9b8a..." },
        { field: "Token Scope (on Vercel)", whatToEnter: "Must select Full Account (or target Team) with No Expiration recommended", example: "Scope: Full Account · Expiration: No Expiration" },
      ]}
      troubleshooting={[
        { issue: "403 Forbidden or Team projects failing to create?", solution: "Verify your token on Vercel was created under Full Account scope (or explicitly includes the Vercel Team owning your project)." },
        { issue: "Frontend build fails with Missing Module / TypeScript error?", solution: "Check Frontend Root Directory in Project Configure (e.g. set to `client` for monorepos), then open failed deployment Logs -> Analyze Error with AI." },
      ]}
    />
  );
}
