"use client";

import React from "react";
import Link from "next/link";
import EditorialLegalPage, {
  type EditorialTocItem,
  useEditorialStyles,
} from "../components/EditorialLegalPage";

const TOC_ITEMS: EditorialTocItem[] = [
  { id: "acceptance-of-terms", label: "Acceptance of Terms" },
  { id: "eligibility-and-accounts", label: "Eligibility & Workspace Accounts" },
  { id: "platform-services", label: "Use of Platform Services & Integrations" },
  { id: "customer-content", label: "Customer Code, Data & Intellectual Property" },
  { id: "ai-remediation", label: "Autonomous Remediation & Pull Requests" },
  { id: "fees-and-billing", label: "Fees, Subscriptions & Migration Credits" },
  { id: "suspension-and-termination", label: "Suspension & Termination" },
  { id: "disclaimers-and-liability", label: "Disclaimers & Limitation of Liability" },
  { id: "governing-law", label: "Governing Law & Changes to Terms" },
  { id: "contact-information", label: "Contact Information" },
];

export default function TermsOfUsePage() {
  const { headingCls, subHeadingItalicCls, bodyCls, strongCls, listCls, linkCls } =
    useEditorialStyles();

  return (
    <EditorialLegalPage
      titleLines={["Deployra Services,", "Inc. Terms of Use"]}
      tocTitle="Deployra Services, Inc. Terms of Use"
      tocItems={TOC_ITEMS}
      lastModified="December 9, 2026"
    >
      {/* Introduction */}
      <div className="space-y-5">
        <p className={bodyCls}>
          Welcome to Deployra. Please read these Terms of Use (&ldquo;Terms&rdquo;)
          carefully before accessing or using the Deployra website, dashboard, APIs,
          SDKs, or infrastructure automation services (collectively, the
          &ldquo;Services&rdquo;).{" "}
          <strong className={strongCls}>
            By creating an account, connecting a repository, or using the Services in
            any manner, you agree to be bound by these Terms, our Privacy Policy, and
            our Acceptable Use Policy.
          </strong>
        </p>

        <p className={bodyCls}>
          These Terms incorporate by reference our{" "}
          <Link href="/privacy" className={linkCls}>
            Privacy Policy
          </Link>
          ,{" "}
          <Link href="/aup" className={linkCls}>
            Acceptable Use Policy
          </Link>
          , and, where applicable to paid tiers, our{" "}
          <Link href="/sla" className={linkCls}>
            SLA Policy
          </Link>
          .
        </p>

        <p className={bodyCls}>
          You may print a copy of these Terms by clicking{" "}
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

      {/* 1. Acceptance of Terms */}
      <section id="acceptance-of-terms" className="space-y-4">
        <h2 className={headingCls}>Acceptance of Terms</h2>
        <p className={bodyCls}>
          If you are entering into these Terms on behalf of a company, organization, or
          other legal entity, you represent and warrant that you have full authority to
          bind that entity to these Terms, in which case &ldquo;you&rdquo; refers to
          that entity. If you do not agree to all of these Terms, do not access or use
          the Services.
        </p>
      </section>

      {/* 2. Eligibility & Workspace Accounts */}
      <section id="eligibility-and-accounts" className="space-y-4">
        <h2 className={headingCls}>Eligibility &amp; Workspace Accounts</h2>
        <p className={bodyCls}>
          You must be at least 16 years old (or the age of digital consent in your
          jurisdiction) to use the Services. You are responsible for maintaining accurate
          account registration details and safeguarding your authentication credentials,
          OAuth sessions, and third-party provider API tokens.
        </p>
        <ul className={listCls}>
          <li>
            You must notify Deployra immediately at{" "}
            <a href="mailto:security@deployra.ai" className={linkCls}>
              security@deployra.ai
            </a>{" "}
            if you suspect unauthorized access to your workspace.
          </li>
          <li>
            You are responsible for all deployments, infrastructure changes, and monitor
            configurations initiated under your workspace credentials.
          </li>
        </ul>
      </section>

      {/* 3. Use of Platform Services & Integrations */}
      <section id="platform-services" className="space-y-4">
        <h2 className={headingCls}>Use of Platform Services &amp; Integrations</h2>
        <p className={bodyCls}>
          Deployra provides automated repository inspection, cloud deployment
          orchestration, private service mesh networking, TracePilot telemetry
          ingestion, and multi-region uptime and cron monitoring.
        </p>
        <p className={subHeadingItalicCls}>Third-Party Provider Connections</p>
        <p className={bodyCls}>
          When you connect external platforms such as GitHub, Vercel, Render, Netlify,
          Railway, Cloudflare, Slack, Discord, or PagerDuty, you authorize Deployra to
          interact with those accounts on your behalf solely to perform the actions you
          configure. Your use of those third-party services remains governed by their
          respective terms.
        </p>
      </section>

      {/* 4. Customer Code, Data & Intellectual Property */}
      <section id="customer-content" className="space-y-4">
        <h2 className={headingCls}>Customer Code, Data &amp; Intellectual Property</h2>
        <p className={bodyCls}>
          You retain 100% ownership and all intellectual property rights in your source
          code, container images, environment configurations, and telemetry data
          (&ldquo;Customer Content&rdquo;). You grant Deployra a limited, worldwide,
          non-exclusive license solely as needed to build, deploy, host, monitor,
          troubleshoot, and display your Customer Content while providing the Services.
        </p>
        <p className={bodyCls}>
          Deployra retains all right, title, and interest in the Deployra platform,
          software, UI, trademarks, documentation, and underlying infrastructure.
        </p>
      </section>

      {/* 5. Autonomous Remediation & Pull Requests */}
      <section id="ai-remediation" className="space-y-4">
        <h2 className={headingCls}>Autonomous Remediation &amp; Pull Requests</h2>
        <p className={bodyCls}>
          Deployra&apos;s AI Auto-Fix features analyze runtime diagnostics and propose
          sandbox-verified code patches via Pull Requests. Because automated suggestions
          depend on repository context and test coverage, you remain responsible for
          reviewing, approving, and merging any generated Pull Request prior to
          production rollout.
        </p>
      </section>

      {/* 6. Fees, Subscriptions & Migration Credits */}
      <section id="fees-and-billing" className="space-y-4">
        <h2 className={headingCls}>Fees, Subscriptions &amp; Migration Credits</h2>
        <ul className={listCls}>
          <li>
            <strong className={strongCls}>Billing Cycles:</strong> Paid workspace plans
            are billed in advance on a monthly or annual cycle via our payment
            processor, Stripe, Inc.
          </li>
          <li>
            <strong className={strongCls}>Plan Changes &amp; Cancellations:</strong>{" "}
            You may upgrade, downgrade, or cancel your subscription at any time from
            Billing &amp; Usage. Cancellations take effect at the end of the current
            paid billing period, and fees already paid are non-refundable except where
            required by law or covered by SLA credits.
          </li>
          <li>
            <strong className={strongCls}>Migration Credits:</strong> Promotional or
            migration credits apply solely toward eligible Deployra usage charges, have
            no cash value, and expire according to the terms of the grant.
          </li>
        </ul>
      </section>

      {/* 7. Suspension & Termination */}
      <section id="suspension-and-termination" className="space-y-4">
        <h2 className={headingCls}>Suspension &amp; Termination</h2>
        <p className={bodyCls}>
          We may suspend or terminate access to the Services immediately if you materially
          breach these Terms or our{" "}
          <Link href="/aup" className={linkCls}>
            Acceptable Use Policy
          </Link>
          , fail to pay overdue fees after notice, or operate workloads that threaten
          network security or platform stability. Upon termination, your right to use
          the Services ceases and associated secrets and configurations are scheduled
          for deletion in accordance with our{" "}
          <Link href="/privacy" className={linkCls}>
            Privacy Policy
          </Link>
          .
        </p>
      </section>

      {/* 8. Disclaimers & Limitation of Liability */}
      <section id="disclaimers-and-liability" className="space-y-4">
        <h2 className={headingCls}>Disclaimers &amp; Limitation of Liability</h2>
        <p className={bodyCls}>
          EXCEPT AS EXPRESSLY PROVIDED IN OUR{" "}
          <Link href="/sla" className={linkCls}>
            SLA POLICY
          </Link>{" "}
          FOR ELIGIBLE PAID PLANS, THE SERVICES ARE PROVIDED &ldquo;AS IS&rdquo; AND
          &ldquo;AS AVAILABLE&rdquo; WITHOUT WARRANTIES OF ANY KIND, WHETHER EXPRESS,
          IMPLIED, OR STATUTORY.
        </p>
        <p className={bodyCls}>
          TO THE MAXIMUM EXTENT PERMITTED BY LAW, DEPLOYRA SHALL NOT BE LIABLE FOR ANY
          INDIRECT, INCIDENTAL, SPECIAL, CONSEQUENTIAL, OR PUNITIVE DAMAGES, OR ANY
          LOSS OF PROFITS, REVENUE, DATA, OR GOODWILL. DEPLOYRA&apos;S AGGREGATE
          LIABILITY ARISING OUT OF OR RELATING TO THESE TERMS SHALL NOT EXCEED THE
          AMOUNTS PAID BY YOU TO DEPLOYRA IN THE TWELVE (12) MONTHS PRECEDING THE
          CLAIM.
        </p>
      </section>

      {/* 9. Governing Law & Changes to Terms */}
      <section id="governing-law" className="space-y-4">
        <h2 className={headingCls}>Governing Law &amp; Changes to Terms</h2>
        <p className={bodyCls}>
          These Terms are governed by the laws of the State of Delaware, excluding its
          conflict-of-laws principles. We may update these Terms from time to time by
          posting revised terms on our website and updating the &ldquo;Last
          Modified&rdquo; date. Continued use of the Services after updates take effect
          constitutes acceptance of the revised Terms.
        </p>
      </section>

      {/* 10. Contact Information */}
      <section id="contact-information" className="space-y-4">
        <h2 className={headingCls}>Contact Information</h2>
        <p className={bodyCls}>
          If you have any questions about these Terms of Use, please contact us:
        </p>
        <div className={`${bodyCls} space-y-1 pt-1`}>
          <p>Deployra Services, Inc.</p>
          <p>
            Legal:{" "}
            <a href="mailto:legal@deployra.ai" className={linkCls}>
              legal@deployra.ai
            </a>
          </p>
          <p>
            Online:{" "}
            <Link href="/contact" className={linkCls}>
              deployra.ai/contact
            </Link>
          </p>
        </div>
      </section>
    </EditorialLegalPage>
  );
}
