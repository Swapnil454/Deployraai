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
      whatItUnlocks={[
        { capability: "Repository Import & Branch Picker", detail: "Lists your public and private GitHub repos cleanly inside Projects -> New Deployment." },
        { capability: "Automated Stack Analysis", detail: "Inspects package.json, root folders, and framework configs to prefill build & start commands." },
        { capability: "AST PR Code Reviews & Fix PRs", detail: "Posts line-by-line review comments, opens 1-click SDK Setup PRs, and commits verified Security/Issue fixes onto clean PR branches." },
        { capability: "Branch Security Scans", detail: "Downloads archives in isolated memory for AST data-flow & OSV CVE vulnerability scanning." },
      ]}
      settingsFormExample={[
        { field: "GitHub Row -> Action Button", whatToEnter: "Click Connect (uses GitHub OAuth 2.0 — no manual Personal Access Token copy needed)", example: "Click Connect -> Approve Authorize DeployAI" },
        { field: "Organization Access (If Org Repo)", whatToEnter: "Click Grant next to your GitHub Organization during OAuth consent", example: "Grant access to your-org" },
      ]}
      troubleshooting={[
        { issue: "Private or Organization repository not showing up in Import list?", solution: "Disconnect GitHub in Settings and click Connect again — on the GitHub OAuth consent page, verify private repo scope (`repo`) is granted and click Grant beside any Organization." },
        { issue: "Setup SDK PR or Create Fix PR returns permission error?", solution: "Ensure your GitHub account has write access to the selected repository and is not blocked by organization branch-protection rules preventing PR branch creation." },
      ]}
    />
  );
}
