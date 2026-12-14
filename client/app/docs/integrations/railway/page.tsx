"use client";

import React from "react";
import IntegrationDocView, { InlineCode } from "../IntegrationDocView";

export default function RailwayDocsPage() {
  return (
    <IntegrationDocView
      providerName="Railway"
      category="Containers & Cron"
      authType="API Token"
      tokenPrefix="UUID Token"
      recommendedScope="Account Token"
      logoSrc="/railway-logo-clean.svg"
      logoAlt="Railway"
      logoMode="white-monochrome"
      logoWidthClass="h-5.5 w-auto max-w-[100px] object-contain"
      summary="Connecting Railway allows Deployra to automatically provision Docker-based backend services, managed databases, and scheduled workers via the Railway API."
      calloutTone="amber"
      calloutTitle="API Token Required"
      calloutBody="You must provide a Railway Account or Project Token. This grants Deployra programmatic access to provision, deploy, and scale services inside your Railway workspace."
      stepsHeading="How to get your Railway Token"
      steps={[
        {
          title: "Open Railway Account Settings",
          description:
            "Navigate to your Account Settings in Railway to manage your API tokens.",
          actionLabel: "Open Railway Tokens",
          actionHref: "https://railway.app/account/tokens",
        },
        {
          title: "Create New Token",
          description: (
            <>
              Click <strong>Create New Token</strong> and label it clearly, for example{" "}
              <InlineCode>Deploy Automation</InlineCode>.
            </>
          ),
        },
        {
          title: "Copy the Token",
          description: (
            <>
              Copy the generated token (for example <InlineCode>b46a...</InlineCode>) and
              keep it in a secure location.
            </>
          ),
        },
        {
          title: "Paste into Dashboard Settings",
          description:
            "Return to your Deployra Settings page and paste the token into the Railway connection modal.",
          isFinal: true,
        },
      ]}
      previous={{ label: "Netlify", href: "/docs/integrations/netlify" }}
      next={{ label: "Cloudflare", href: "/docs/integrations/cloudflare" }}
      whatItUnlocks={[
        { capability: "Containerized Backend & Worker Services", detail: "Automates deployment of Node.js, Python, Go, Java, and Dockerfile services on Railway." },
        { capability: "Environment Variable & Live URL Sync", detail: "Encrypts Backend/Shared variables and links live Railway endpoints into Frontend apps cleanly." },
      ]}
      settingsFormExample={[
        { field: "Railway API Token Input", whatToEnter: "Paste your Account Token created at railway.app/account/tokens (not a limited project token unless deploying only one service)", example: "b46a8c12-90de-4f31-9c2a-..." },
      ]}
      troubleshooting={[
        { issue: "Railway build fails in monorepo root?", solution: "Set Backend Root Directory inside Project Configure (e.g. `server`) and verify a clear Start Command (`npm start` or `node index.js`)." },
      ]}
    />
  );
}
