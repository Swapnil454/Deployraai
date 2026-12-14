"use client";

import React from "react";
import IntegrationDocView, { InlineCode } from "../IntegrationDocView";

export default function NetlifyDocsPage() {
  return (
    <IntegrationDocView
      providerName="Netlify"
      category="Frontend & Edge"
      authType="Personal Token"
      tokenPrefix="nfp_..."
      recommendedScope="User PAT"
      logoSrc="/netlify-logo-rounded-sparks.svg"
      logoAlt="Netlify"
      logoMode="netlify-sparks"
      logoWidthClass="h-7 w-auto max-w-[96px] object-contain"
      summary="Connecting Netlify allows Deployra to deploy frontend applications, configure build settings, and manage edge networks automatically via your Netlify account."
      calloutTone="teal"
      calloutTitle="Personal Access Token Required"
      calloutBody="You must provide a Netlify Personal Access Token (PAT) so Deployra can create sites, configure environment variables, and trigger deploys in your Netlify workspace."
      stepsHeading="How to get your Netlify Token"
      steps={[
        {
          title: "Open Netlify Applications Settings",
          description:
            "Navigate to User Settings in Netlify and open the Applications tab.",
          actionLabel: "Open Netlify Tokens",
          actionHref: "https://app.netlify.com/user/applications#personal-access-tokens",
        },
        {
          title: "Generate a New Access Token",
          description: (
            <>
              Under <strong>Personal access tokens</strong>, click{" "}
              <strong>New access token</strong>:
            </>
          ),
          bullets: [
            <>
              Give it a descriptive name such as{" "}
              <InlineCode>Deploy Automation</InlineCode>.
            </>,
          ],
        },
        {
          title: "Copy the Token",
          description: (
            <>
              Copy the generated token (typically starts with{" "}
              <InlineCode>nfp_...</InlineCode>). Keep it secure, as it will not be shown
              again.
            </>
          ),
        },
        {
          title: "Paste into Dashboard Settings",
          description:
            "Return to your Deployra Settings page and paste the token into the Netlify connection modal.",
          isFinal: true,
        },
      ]}
      previous={{ label: "Render", href: "/docs/integrations/render" }}
      next={{ label: "Railway", href: "/docs/integrations/railway" }}
      whatItUnlocks={[
        { capability: "Static & Edge Site Deployments", detail: "Creates Netlify sites and triggers production deploys for React Vite, Astro, Vue, and Next.js frontends." },
        { capability: "Environment Variable Synchronization", detail: "Syncs Frontend & Shared build variables (including Auto Backend URL) cleanly to Netlify." },
      ]}
      settingsFormExample={[
        { field: "Netlify Token Input", whatToEnter: "Paste your Personal Access Token created under Netlify User Settings -> Applications", example: "nfp_AbCdEfGhIjKlMnOpQrStUvWx..." },
      ]}
      troubleshooting={[
        { issue: "Site shows Page Not Found on SPA client routes (/dashboard, /login)?", solution: "Add a `_redirects` file in `public/` containing `/* /index.html 200` (or configure `netlify.toml`) so React Router / SPA refreshes serve `index.html`." },
        { issue: "Blank page after build?", solution: "Check Output Directory in Project Configure matches your bundler (`dist` for Vite, `build` for Create React App)." },
      ]}
    />
  );
}
