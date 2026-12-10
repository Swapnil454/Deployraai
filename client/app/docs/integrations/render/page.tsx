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
    />
  );
}
