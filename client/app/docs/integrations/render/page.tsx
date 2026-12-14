"use client";

import React from "react";
import IntegrationDocView, { InlineCode } from "../IntegrationDocView";

export default function RenderDocsPage() {
  return (
    <IntegrationDocView
      providerName="Render"
      category="Backend & DBs"
      authType="API Key"
      tokenPrefix="rnd_..."
      recommendedScope="Account API Key"
      logoSrc="/render.svg"
      logoAlt="Render"
      logoMode="white-monochrome"
      logoWidthClass="h-5 w-auto max-w-[96px] object-contain"
      summary="Connecting Render allows Deployra to provision backend web services, managed PostgreSQL databases, and scheduled cron jobs directly from your repositories."
      calloutTone="purple"
      calloutTitle="API Key Required"
      calloutBody="You must provide a Render API Key. This securely grants Deployra permission to orchestrate web services, databases, and environment variables in your Render workspace."
      stepsHeading="How to get your Render API Key"
      steps={[
        {
          title: "Open Render Account Settings",
          description:
            "Navigate to your Render Account Settings and open the API Keys section.",
          actionLabel: "Open Render API Keys",
          actionHref: "https://dashboard.render.com/settings/api",
        },
        {
          title: "Create API Key",
          description: (
            <>
              Under <strong>API Keys</strong>, click <strong>Create API Key</strong> and
              assign a clear name:
            </>
          ),
          bullets: [
            <>
              <strong>Name:</strong> <InlineCode>Deploy Automation</InlineCode>
            </>,
          ],
        },
        {
          title: "Copy the Key",
          description: (
            <>
              Copy the generated key (starts with <InlineCode>rnd_...</InlineCode>). Store
              it securely, as Render will not display it again after closing the modal.
            </>
          ),
        },
        {
          title: "Paste into Dashboard Settings",
          description:
            "Return to your Deployra Settings page and paste the API key into the Render connection modal.",
          isFinal: true,
        },
      ]}
      previous={{ label: "Vercel", href: "/docs/integrations/vercel" }}
      next={{ label: "Netlify", href: "/docs/integrations/netlify" }}
      whatItUnlocks={[
        { capability: "Backend Web Service Deployments", detail: "Provisions Node.js, Express, FastAPI, Django, and Go services automatically from your backend root folder." },
        { capability: "Dynamic Backend URL Extraction", detail: "Captures your live `*.onrender.com` HTTPS endpoint automatically and injects it into Frontend builds." },
        { capability: "Secret Sync & Live CORS Updates", detail: "Pushes Backend secrets & updates `CLIENT_URL` automatically after Frontend deployment succeeds." },
      ]}
      settingsFormExample={[
        { field: "Render API Key Input", whatToEnter: "Paste your Account API Key created at dashboard.render.com/settings/api", example: "rnd_a1b2c3d4e5f6g7h8i9j0..." },
      ]}
      troubleshooting={[
        { issue: "Deploy succeeds on build but times out / returns 502 Bad Gateway?", solution: "Render requires your server to listen on `process.env.PORT` AND bind host `'0.0.0.0'` (`app.listen(process.env.PORT || 5000, '0.0.0.0')`)." },
        { issue: "CORS error when Vercel frontend calls Render backend?", solution: "Ensure `CLIENT_URL` is added to Backend Env Variables with Auto-Inject Live Frontend URL enabled, and strip any trailing `/` inside your CORS origin check." },
      ]}
    />
  );
}
