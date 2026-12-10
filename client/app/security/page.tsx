"use client";

import React from "react";
import Link from "next/link";
import EditorialLegalPage, { type EditorialTocItem } from "../components/EditorialLegalPage";
import { useTheme } from "../components/ThemeContext";

const TOC_ITEMS: EditorialTocItem[] = [
  { id: "overview", label: "Overview & Security Commitment" },
  { id: "encryption", label: "Encryption at Rest & in Transit" },
  { id: "build-isolation", label: "Build & Runtime Isolation" },
  { id: "access-control", label: "Authentication & Access Control" },
  { id: "ai-safety", label: "AI Auto-Fix Sandboxing & Code Privacy" },
  { id: "telemetry-security", label: "Telemetry, Monitoring & Logging" },
  { id: "compliance", label: "Subprocessors & Compliance" },
  { id: "vulnerability-disclosure", label: "Vulnerability Disclosure & Contact" },
];

export default function SecurityPage() {
  const { isLight } = useTheme();

  const headingCls = `text-[22px] sm:text-[25px] font-medium tracking-[-0.02em] pt-3 ${
    isLight ? "text-slate-950" : "text-white"
  }`;
  const subHeadingItalicCls = `text-[15px] italic underline underline-offset-4 ${
    isLight ? "text-slate-900" : "text-zinc-100"
  }`;
  const bodyCls = `text-[14.5px] leading-[1.75] ${
    isLight ? "text-slate-700" : "text-zinc-300"
  }`;
  const strongCls = `font-semibold ${isLight ? "text-slate-950" : "text-white"}`;
  const listCls = `list-disc pl-6 space-y-1.5 text-[14.5px] leading-[1.7] ${
    isLight ? "text-slate-700" : "text-zinc-300"
  }`;
  const linkCls = `underline underline-offset-2 transition-colors ${
    isLight
      ? "text-slate-900 hover:text-emerald-700"
      : "text-zinc-200 hover:text-white"
  }`;

  return (
    <EditorialLegalPage
      titleLines={["Deployra Services,", "Inc. Security"]}
      tocTitle="Deployra Services, Inc. Security"
      tocItems={TOC_ITEMS}
      lastModified="December 9, 2026"
    >
      {/* Introduction */}
      <div className="space-y-5">
        <p className={bodyCls}>
          Security is foundational to every layer of the Deployra platform.{" "}
          <strong className={strongCls}>
            This page outlines the technical, architectural, and operational controls
            Deployra Services, Inc. maintains to protect your source code, deployment
            secrets, third-party integration tokens, and production telemetry.
          </strong>
        </p>

        <p className={bodyCls}>
          For information about how we collect and process personal data, please refer
          to our{" "}
          <Link href="/privacy" className={linkCls}>
            Privacy Policy
          </Link>
          . Your use of Deployra is governed by our{" "}
          <Link href="/terms" className={linkCls}>
            Terms of Use
          </Link>{" "}
          and{" "}
          <Link href="/aup" className={linkCls}>
            Acceptable Use Policy
          </Link>
          .
        </p>

        <p className={bodyCls}>
          You may print a copy of this Security overview by clicking{" "}
          <button
            type="button"
            onClick={() => window.print()}
            className={`${linkCls} cursor-pointer`}
          >
            here
          </button>
          .
        </p>
      </div>

      {/* 1. Overview & Security Commitment */}
      <section id="overview" className="space-y-4">
        <h2 className={headingCls}>Overview &amp; Security Commitment</h2>
        <p className={bodyCls}>
          Deployra orchestrates automated builds, cloud infrastructure, multi-region
          uptime probing, and AI-assisted incident remediation. Because customers trust
          us with sensitive repository connections and production environments, we apply
          defense-in-depth across network transport, credential storage, container
          execution, and access governance.
        </p>
      </section>

      {/* 2. Encryption at Rest & in Transit */}
      <section id="encryption" className="space-y-4">
        <h2 className={headingCls}>Encryption at Rest &amp; in Transit</h2>

        <p className={subHeadingItalicCls}>Transport Layer Protection</p>
        <p className={bodyCls}>
          All public dashboard requests, API calls, TracePilot SDK telemetry ingestion,
          webhook deliveries, and inter-service mesh communications are encrypted in
          transit using TLS 1.2+ and TLS 1.3 with modern cipher suites and automatic
          edge SSL termination.
        </p>

        <p className={`${subHeadingItalicCls} pt-1`}>Credential &amp; Secret Vaulting</p>
        <ul className={listCls}>
          <li>
            <strong className={strongCls}>AES-256-GCM Envelope Encryption:</strong>{" "}
            Environment variables, database connection strings, and connected provider
            tokens (GitHub, Vercel, Render, Netlify, Railway, and Cloudflare) are
            encrypted at rest using authenticated AES-256-GCM encryption.
          </li>
          <li>
            <strong className={strongCls}>No Plaintext Persistence:</strong> Secrets are
            never written to plaintext logs or unencrypted configuration files and are
            decrypted strictly inside isolated runtime memory during active build or
            deployment execution.
          </li>
          <li>
            <strong className={strongCls}>Least-Privilege Scopes:</strong> We recommend
            and document scoped tokens (such as Cloudflare Zone DNS Edit/Read) across
            our{" "}
            <Link href="/docs/integrations" className={linkCls}>
              Integrations Hub
            </Link>
            .
          </li>
        </ul>
      </section>

      {/* 3. Build & Runtime Isolation */}
      <section id="build-isolation" className="space-y-4">
        <h2 className={headingCls}>Build &amp; Runtime Isolation</h2>
        <p className={bodyCls}>
          Customer workloads are isolated throughout the software delivery lifecycle:
        </p>
        <ul className={listCls}>
          <li>
            <strong className={strongCls}>Ephemeral Build Runners:</strong> Repository
            builds execute inside dedicated, rootless Kaniko and Docker containers with
            strict CPU, memory, and filesystem boundaries, torn down immediately after
            completion.
          </li>
          <li>
            <strong className={strongCls}>Private Service Mesh:</strong> Internal
            applications, worker queues, and managed datastores communicate over
            encrypted private networking without exposing internal ports to the public
            internet.
          </li>
          <li>
            <strong className={strongCls}>Deterministic Rollbacks:</strong> Immutable
            deployment artifacts allow instant traffic rollback to verified previous
            releases in the event of a regression.
          </li>
        </ul>
      </section>

      {/* 4. Authentication & Access Control */}
      <section id="access-control" className="space-y-4">
        <h2 className={headingCls}>Authentication &amp; Access Control</h2>
        <ul className={listCls}>
          <li>
            <strong className={strongCls}>Federated &amp; Verified Sign-In:</strong>{" "}
            Workspace access supports GitHub OAuth, Google OAuth, and verified email
            authentication backed by Firebase Authentication.
          </li>
          <li>
            <strong className={strongCls}>Session Security:</strong> Authenticated
            sessions use signed JWT tokens stored in{" "}
            <code className="font-mono text-[13px]">HttpOnly</code> cookies scoped with
            strict credential policies to prevent client-side script exfiltration.
          </li>
          <li>
            <strong className={strongCls}>Role-Based Access Control (RBAC):</strong>{" "}
            Workspace administrators manage member permissions and project ownership
            checks across every protected API route.
          </li>
          <li>
            <strong className={strongCls}>Internal Administrative Access:</strong>{" "}
            Production infrastructure access is restricted to authorized engineering
            personnel using hardware-backed multi-factor authentication and audit
            logging.
          </li>
        </ul>
      </section>

      {/* 5. AI Auto-Fix Sandboxing & Code Privacy */}
      <section id="ai-safety" className="space-y-4">
        <h2 className={headingCls}>AI Auto-Fix Sandboxing &amp; Code Privacy</h2>
        <p className={bodyCls}>
          When runtime errors or dependency failures trigger autonomous remediation,
          Deployra enforces strict safety boundaries:
        </p>
        <ul className={listCls}>
          <li>
            <strong className={strongCls}>Isolated Verification:</strong> Candidate code
            patches are tested inside isolated sandboxes before being proposed.
          </li>
          <li>
            <strong className={strongCls}>Review-First Pull Requests:</strong> Automated
            fixes are submitted exclusively as Pull Requests for your team to review and
            merge — Deployra never force-pushes unreviewed patches directly over
            protected production branches.
          </li>
          <li>
            <strong className={strongCls}>Zero Public Model Training:</strong> Your
            proprietary source code, build artifacts, and environment secrets are never
            used to train third-party public foundation models.
          </li>
        </ul>
      </section>

      {/* 6. Telemetry, Monitoring & Logging */}
      <section id="telemetry-security" className="space-y-4">
        <h2 className={headingCls}>Telemetry, Monitoring &amp; Logging</h2>
        <p className={bodyCls}>
          TracePilot observability, ClickHouse log ingestion, and our multi-region uptime
          engine are engineered to minimize exposure and false positives:
        </p>
        <ul className={listCls}>
          <li>
            <strong className={strongCls}>Quorum-Verified Probing:</strong> Outage
            detection requires multi-region confirmation to guard against isolated local
            network transients.
          </li>
          <li>
            <strong className={strongCls}>Configurable Retention:</strong> Logs, traces,
            and check history automatically expire according to your workspace plan
            retention window (7 to 90 days) and are purged upon project deletion.
          </li>
          <li>
            <strong className={strongCls}>Alert Channel Isolation:</strong> Outbound
            incident notifications to Slack, Discord, and PagerDuty transmit only
            operational alert metadata configured for the destination channel.
          </li>
        </ul>
      </section>

      {/* 7. Subprocessors & Compliance */}
      <section id="compliance" className="space-y-4">
        <h2 className={headingCls}>Subprocessors &amp; Compliance</h2>
        <p className={bodyCls}>
          We evaluate critical subprocessors (including Stripe for payment processing
          and Firebase Authentication for identity) for security posture and bind each
          under written data protection agreements. Payment card details are processed
          directly by PCI-DSS compliant Stripe infrastructure and never touch Deployra
          application servers.
        </p>
      </section>

      {/* 8. Vulnerability Disclosure & Contact */}
      <section id="vulnerability-disclosure" className="space-y-4">
        <h2 className={headingCls}>Vulnerability Disclosure &amp; Contact</h2>
        <p className={bodyCls}>
          We welcome responsible reports from security researchers and customers. If you
          believe you have discovered a security vulnerability in Deployra, please
          notify us immediately with reproduction steps and refrain from accessing or
          modifying data that does not belong to you.
        </p>
        <div className={`${bodyCls} space-y-1 pt-1`}>
          <p>Deployra Services, Inc. — Security Team</p>
          <p>
            Security Reports:{" "}
            <a href="mailto:security@deployra.ai" className={linkCls}>
              security@deployra.ai
            </a>
          </p>
          <p>
            Initial Acknowledgment: Within 24 hours of receipt
          </p>
          <p>
            Online Portal:{" "}
            <Link href="/contact" className={linkCls}>
              deployra.ai/contact
            </Link>
          </p>
        </div>
      </section>
    </EditorialLegalPage>
  );
}
