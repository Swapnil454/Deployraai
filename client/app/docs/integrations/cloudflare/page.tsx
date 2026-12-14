"use client";

import React from "react";
import IntegrationDocView from "../IntegrationDocView";

export default function CloudflareDocsPage() {
  return (
    <IntegrationDocView
      providerName="Cloudflare"
      category="DNS & Edge SSL"
      authType="Scoped API Token"
      tokenPrefix="Scoped Token"
      recommendedScope="Zone DNS: Edit, Zone: Read"
      logoSrc="/cloudflare.svg"
      logoAlt="Cloudflare"
      logoMode="full-color"
      logoWidthClass="h-7 w-7 object-contain"
      summary="Connecting Cloudflare allows Deployra to automatically provision DNS records, bind custom domains to your deployments, and configure edge caching rules."
      calloutTone="orange"
      calloutTitle="Scoped API Token Required"
      calloutBody="Provide a scoped Cloudflare API Token rather than your Global API Key. Least-privilege zone permissions keep your account isolated and secure."
      stepsHeading="How to get your Cloudflare Token"
      steps={[
        {
          title: "Open Cloudflare Profile Settings",
          description:
            "Navigate to your Cloudflare Profile Settings under the API Tokens tab.",
          actionLabel: "Open Cloudflare API Tokens",
          actionHref: "https://dash.cloudflare.com/profile/api-tokens",
        },
        {
          title: "Create Token with DNS Permissions",
          description: (
            <>
              Click <strong>Create Token</strong> and use the{" "}
              <strong>Edit zone DNS</strong> template (or a Custom Token) with these
              permissions:
            </>
          ),
          bullets: [
            <>
              <strong>Zone</strong> &rarr; <strong>DNS</strong> &rarr;{" "}
              <strong>Edit</strong>
            </>,
            <>
              <strong>Zone</strong> &rarr; <strong>Zone</strong> &rarr;{" "}
              <strong>Read</strong>
            </>,
          ],
        },
        {
          title: "Copy the Token",
          description:
            "Copy the generated API token immediately — Cloudflare will only display the token once.",
        },
        {
          title: "Paste into Dashboard Settings",
          description:
            "Return to your Deployra Settings page and paste the token into the Cloudflare connection modal.",
          isFinal: true,
        },
      ]}
      previous={{ label: "Railway", href: "/docs/integrations/railway" }}
      whatItUnlocks={[
        { capability: "Automated CNAME / A / TXT Provisioning", detail: "Creates exact DNS records automatically when binding custom domains inside Domains (`/dashboard/domains`)." },
        { capability: "Least-Privilege Isolation", detail: "Uses Scoped API Tokens limited strictly to Zone DNS Edit + Zone Read — never exposing billing or account keys." },
      ]}
      settingsFormExample={[
        { field: "Cloudflare Token Input", whatToEnter: "Paste Scoped API Token generated from Edit zone DNS template", example: "cf_scoped_ZoneDNSEdit_..." },
        { field: "Required Cloudflare Permissions", whatToEnter: "Select Zone -> DNS -> Edit AND Zone -> Zone -> Read", example: "Zone Resources: Include -> All zones (or specific domain)" },
      ]}
      troubleshooting={[
        { issue: "Custom Domain stays stuck on Verifying SSL / Pending?", solution: "Toggle Cloudflare's orange proxy cloud OFF (set to DNS Only / Grey Cloud) until Vercel or Render finishes Let's Encrypt validation. Once Active, you can re-enable orange proxy with SSL/TLS mode Full (Strict)." },
        { issue: "Too Many Redirects (ERR_TOO_MANY_REDIRECTS) loop?", solution: "Inside Cloudflare Dashboard -> SSL/TLS, switch encryption mode from Flexible to Full (Strict)." },
      ]}
    />
  );
}
