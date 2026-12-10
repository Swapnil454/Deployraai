"use client";

import React from "react";
import IntegrationDocView, { InlineCode } from "../IntegrationDocView";

export default function GitHubDocsPage() {
  return (
    <IntegrationDocView
      providerName="GitHub"
      category="Source Control"
      authType="OAuth 2.0"
      tokenPrefix="OAuth Grant"
      recommendedScope="read:user, user:email, repo"
      logoSrc="/github-logo.svg"
      logoAlt="GitHub"
      logoMode="white-monochrome"
      logoWidthClass="h-7 w-7 object-contain"
      summary="Connecting GitHub is the first step to automating your deployments. It enables Deployra to import repositories, detect tech stacks via AST inspection, configure webhooks, and trigger builds on every push."
      calloutTone="emerald"
      calloutTitle="1-Click OAuth Integration"
      calloutBody="Unlike providers that require manual API keys, GitHub uses a secure OAuth 2.0 flow. You do not need to manually generate or paste personal access tokens."
      stepsHeading="How to connect GitHub"
      steps={[
        {
          title: 'Click "Connect" in Workspace Settings',
          description: (
            <>
              Open your Workspace <strong>Settings</strong> page, locate the{" "}
              <strong>GitHub</strong> integration row, and click <strong>Connect</strong>.
            </>
          ),
        },
        {
          title: "Authorize the Deployra GitHub App",
          description:
            "You will be redirected to GitHub to review and approve the requested OAuth scopes:",
          bullets: [
            <>
              <InlineCode>read:user</InlineCode> &amp; <InlineCode>user:email</InlineCode>{" "}
              — Verify your GitHub identity and account email.
            </>,
            <>
              <InlineCode>public_repo</InlineCode> (or repository access) — Clone and
              inspect repositories to automate deployments and AI Auto-Fix PRs.
            </>,
          ],
        },
        {
          title: "Connection Active",
          description:
            "You will be redirected back to your dashboard with GitHub marked as connected and ready for repository imports.",
          isFinal: true,
        },
      ]}
      previous={{ label: "Introduction", href: "/docs/integrations" }}
      next={{ label: "Vercel", href: "/docs/integrations/vercel" }}
    />
  );
}
