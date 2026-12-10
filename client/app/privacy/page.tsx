"use client";

import React from "react";
import Link from "next/link";
import EditorialLegalPage, { type EditorialTocItem } from "../components/EditorialLegalPage";
import { useTheme } from "../components/ThemeContext";

const TOC_ITEMS: EditorialTocItem[] = [
  { id: "what-this-privacy-policy-covers", label: "What this Privacy Policy Covers" },
  { id: "personal-data", label: "Personal Data" },
  { id: "how-we-disclose-your-personal-data", label: "How We Disclose Your Personal Data" },
  { id: "tracking-tools", label: "Tracking Tools, Advertising, and Opt-Out" },
  { id: "data-security", label: "Data Security" },
  { id: "data-retention", label: "Data Retention" },
  { id: "personal-data-of-children", label: "Personal Data of Children" },
  { id: "us-state-privacy-rights", label: "U.S. State Privacy Rights" },
  { id: "exercising-us-state-rights", label: "Exercising Your Rights under U.S. State Privacy Laws" },
  { id: "eu-uk-data-subject-rights", label: "European Union and United Kingdom Data Subject Rights" },
  { id: "contact-information", label: "Contact Information" },
];

interface DataCategoryItem {
  number: number;
  name: string;
  description: string;
  purposes: string[];
  thirdParties: string[];
}

const PERSONAL_DATA_CATEGORIES: DataCategoryItem[] = [
  {
    number: 1,
    name: "Profile or Contact Data",
    description:
      "such as first and last name, email address, display avatar, and authentication identifiers.",
    purposes: [
      "Providing, Customizing and Improving the Services",
      "Authenticating Workspace Access & Security Alerts",
      "Corresponding with You",
    ],
    thirdParties: [
      "Service Providers (including identity & authentication providers such as Firebase Authentication)",
      "Customer Support & Notification Tools",
    ],
  },
  {
    number: 2,
    name: "Payment Data",
    description:
      "such as payment card type, last 4 digits of payment card, billing address, billing email, and subscription status.",
    purposes: [
      "Providing, Customizing and Improving the Services",
      "Processing Subscriptions, Invoices & Migration Credits",
    ],
    thirdParties: [
      "Service Providers (specifically our payment processing partner, Stripe, Inc.)",
    ],
  },
  {
    number: 3,
    name: "Commercial Data",
    description:
      "such as plan tier, usage quotas, deployment consumption records, and billing history.",
    purposes: [
      "Providing, Customizing and Improving the Services",
      "Preventing Fraud & Enforcing Usage Limits",
      "Corresponding with You",
    ],
    thirdParties: [
      "Service Providers",
      "Analytics & Billing Partners",
    ],
  },
  {
    number: 4,
    name: "Device / IP Data",
    description:
      "such as IP address, user-agent string, browser type, operating system, and session timestamps.",
    purposes: [
      "Providing, Customizing and Improving the Services",
      "Securing Accounts, Rate-Limiting & Abuse Prevention",
    ],
    thirdParties: [
      "Service Providers",
      "Edge Security & Infrastructure Providers (such as Cloudflare)",
    ],
  },
  {
    number: 5,
    name: "Repository, Deployment & Telemetry Data",
    description:
      "such as connected GitHub repository identifiers, build logs, encrypted environment variable keys, uptime monitor targets, and application trace metadata.",
    purposes: [
      "Executing Automated Builds, Deployments & Private Mesh Routing",
      "Running Multi-Region Uptime Checks & Alert Dispatching",
      "Generating Sandbox-Verified AI Auto-Fix Pull Requests When Requested",
    ],
    thirdParties: [
      "Cloud Hosting & DNS Providers Connected by You (such as GitHub, Vercel, Render, Netlify, Railway, and Cloudflare)",
      "Service Providers (telemetry storage and monitoring infrastructure)",
    ],
  },
  {
    number: 6,
    name: "Support & Communications Data",
    description:
      "such as support ticket messages, bug reports, diagnostic attachments, and feedback shared with our engineering team.",
    purposes: [
      "Diagnosing Incidents & Resolving Support Requests",
      "Improving Platform Reliability and Documentation",
    ],
    thirdParties: [
      "Service Providers",
    ],
  },
];

export default function PrivacyPolicyPage() {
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
      titleLines={["Deployra Services,", "Inc. Privacy Policy"]}
      tocTitle="Deployra Services, Inc. Privacy Policy"
      tocItems={TOC_ITEMS}
      lastModified="December 9, 2026"
    >
      {/* Introduction */}
      <div className="space-y-5">
        <p className={bodyCls}>
          At Deployra, we take your privacy seriously. Please read this Privacy Policy to
          learn how we treat your personal data.{" "}
          <strong className={strongCls}>
            By using or accessing our Services in any manner, you acknowledge that you
            accept the practices and policies outlined below, and you hereby consent that
            we will collect, use and disclose your information as described in this
            Privacy Policy.
          </strong>
        </p>

        <p className={bodyCls}>
          Remember that your use of Deployra&apos;s Services is at all times subject to our{" "}
          <Link href="/terms" className={linkCls}>
            Terms of Use
          </Link>
          , which incorporates this Privacy Policy. Any terms we use in this Policy
          without defining them have the definitions given to them in the Terms of Use.
        </p>

        <p className={bodyCls}>
          You may print a copy of this Privacy Policy by clicking{" "}
          <button
            type="button"
            onClick={() => window.print()}
            className={`${linkCls} cursor-pointer`}
          >
            here
          </button>
          .
        </p>

        <p className={bodyCls}>
          As we continually work to improve our Services, we may need to change this
          Privacy Policy from time to time. We will alert you of material changes by
          placing a notice on the Deployra website, by sending you an email, and/or by
          some other means. Please note that if you have opted not to receive legal notice
          emails from us (or you haven&apos;t provided us with your email address), those
          legal notices will still govern your use of the Services, and you are still
          responsible for reading and understanding them. If you use the Services after
          any changes to the Privacy Policy have been posted, that means you agree to all
          of the changes.
        </p>
      </div>

      {/* 1. What this Privacy Policy Covers */}
      <section id="what-this-privacy-policy-covers" className="space-y-4">
        <h2 className={headingCls}>What this Privacy Policy Covers</h2>
        <p className={bodyCls}>
          This Privacy Policy covers how we treat Personal Data that we gather when you
          access or use our Services, including the Deployra dashboard, cloud deployment
          workflows, uptime and cron monitoring engine, TracePilot observability SDK, and
          public status pages. &ldquo;Personal Data&rdquo; means any information that
          identifies or relates to a particular individual and also includes information
          referred to as &ldquo;personally identifiable information&rdquo; or
          &ldquo;personal information&rdquo; under applicable data privacy laws, rules or
          regulations. This Privacy Policy does not cover the practices of companies we
          don&apos;t own or control or people we don&apos;t manage.
        </p>
      </section>

      {/* 2. Personal Data */}
      <section id="personal-data" className="space-y-5">
        <h2 className={headingCls}>Personal Data</h2>

        <p className={subHeadingItalicCls}>Categories of Personal Data We Collect</p>

        <p className={bodyCls}>
          This list details the categories of Personal Data that we collect and have
          collected over the past 12 months:
        </p>

        <div className="space-y-6">
          {PERSONAL_DATA_CATEGORIES.map((cat) => (
            <div key={cat.number} className="space-y-3">
              <p className={bodyCls}>
                <strong className={strongCls}>
                  {cat.number}. {cat.name}
                </strong>{" "}
                {cat.description}
              </p>

              <p className={bodyCls}>Business or Commercial Purpose(s) for Collection:</p>
              <ul className={listCls}>
                {cat.purposes.map((purpose) => (
                  <li key={purpose}>{purpose}</li>
                ))}
              </ul>

              <p className={bodyCls}>
                Categories of Third Parties to Whom We Disclose this Personal Data:
              </p>
              <ul className={listCls}>
                {cat.thirdParties.map((tp) => (
                  <li key={tp}>{tp}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <p className={`${subHeadingItalicCls} pt-2`}>
          Categories of Sources of Personal Data
        </p>
        <p className={bodyCls}>
          We collect Personal Data about you from the following categories of sources:
        </p>
        <ul className={listCls}>
          <li>
            <strong className={strongCls}>You:</strong> when you register an account,
            submit forms, configure monitors, paste integration tokens, or contact support.
          </li>
          <li>
            <strong className={strongCls}>Automatic Collection:</strong> when you
            interact with our web application, APIs, or SDKs (including IP addresses,
            request headers, and authentication session cookies).
          </li>
          <li>
            <strong className={strongCls}>Connected Third-Party Providers:</strong> when
            you authorize OAuth connections such as GitHub or Google, or link cloud
            providers like Vercel, Render, Netlify, Railway, and Cloudflare.
          </li>
        </ul>

        <p className={`${subHeadingItalicCls} pt-2`}>
          Our Commercial or Business Purposes for Collecting Personal Data
        </p>
        <ul className={listCls}>
          <li>Providing, customizing, and improving the Deployra Services.</li>
          <li>
            Managing user accounts, multi-region synthetic monitoring, incident alerting,
            and billing.
          </li>
          <li>
            Protecting against malicious, deceptive, fraudulent, or illegal activity, and
            enforcing our Acceptable Use Policy.
          </li>
          <li>
            Complying with applicable legal obligations, audit requirements, and court
            orders.
          </li>
        </ul>
        <p className={bodyCls}>
          We do not sell your Personal Data and we never use your private source code,
          environment secrets, or customer telemetry to train third-party public AI models.
        </p>
      </section>

      {/* 3. How We Disclose Your Personal Data */}
      <section id="how-we-disclose-your-personal-data" className="space-y-4">
        <h2 className={headingCls}>How We Disclose Your Personal Data</h2>
        <p className={bodyCls}>
          We disclose Personal Data only to the categories of service providers and other
          parties listed below as necessary to operate our platform:
        </p>
        <ul className={listCls}>
          <li>
            <strong className={strongCls}>Infrastructure &amp; Service Providers:</strong>{" "}
            We work with vetted vendors that perform services on our behalf, including
            authentication (Firebase Authentication), payment processing (Stripe, Inc.),
            database hosting, telemetry storage, and transactional email delivery. These
            providers are contractually restricted from using your Personal Data for any
            purpose other than delivering services to Deployra.
          </li>
          <li>
            <strong className={strongCls}>User-Authorized Integrations:</strong> When you
            explicitly connect third-party accounts (such as GitHub, Vercel, Render,
            Netlify, Railway, Cloudflare, Slack, Discord, or PagerDuty), we transmit the
            data needed to execute your requested deployments or deliver alert payloads.
          </li>
          <li>
            <strong className={strongCls}>Business Transfers:</strong> If Deployra is
            involved in a merger, acquisition, financing, or sale of assets, your
            information may be transferred as part of that transaction subject to the
            same privacy commitments.
          </li>
          <li>
            <strong className={strongCls}>Legal Compliance &amp; Protection:</strong> We
            may disclose information when required by law, subpoena, or to protect the
            rights, property, or safety of Deployra, our users, or the public.
          </li>
        </ul>
      </section>

      {/* 4. Tracking Tools, Advertising, and Opt-Out */}
      <section id="tracking-tools" className="space-y-4">
        <h2 className={headingCls}>Tracking Tools, Advertising, and Opt-Out</h2>
        <p className={bodyCls}>
          Deployra uses strictly necessary cookies and local browser storage to keep you
          signed in, protect against CSRF attacks, remember your Light/Dark interface
          theme (<code className="font-mono text-[13px]">deployra-theme</code>), and
          remember your last-used sign-in method.
        </p>
        <p className={bodyCls}>
          You can clear or restrict cookies and local storage through your browser
          settings at any time; however, disabling essential authentication cookies
          (<code className="font-mono text-[13px]">deployai_token</code>) will prevent
          you from staying signed into the Deployra dashboard. We honor Global Privacy
          Control (GPC) signals where required by law and do not run third-party
          cross-site behavioral advertising trackers inside the dashboard.
        </p>
      </section>

      {/* 5. Data Security */}
      <section id="data-security" className="space-y-4">
        <h2 className={headingCls}>Data Security</h2>
        <p className={bodyCls}>
          We seek to protect your Personal Data from unauthorized access, use, and
          disclosure using appropriate physical, technical, organizational, and
          administrative security measures:
        </p>
        <ul className={listCls}>
          <li>
            All network traffic between your browser, SDK agents, and Deployra APIs is
            encrypted in transit using TLS 1.2+ / TLS 1.3.
          </li>
          <li>
            Third-party provider API tokens and deployment environment secrets are
            encrypted at rest using AES-256-GCM envelope encryption and are decrypted
            only in isolated runtime memory during active builds or deployments.
          </li>
          <li>
            Production builds execute inside ephemeral, isolated containers with strict
            network and resource boundaries.
          </li>
        </ul>
        <p className={bodyCls}>
          Although we work hard to protect the security of your account and data, no
          method of internet transmission or electronic storage is completely impenetrable.
          Please keep your credentials confidential and notify us immediately at{" "}
          <a href="mailto:security@deployra.ai" className={linkCls}>
            security@deployra.ai
          </a>{" "}
          if you suspect unauthorized account activity. For more details, visit our{" "}
          <Link href="/security" className={linkCls}>
            Security page
          </Link>
          .
        </p>
      </section>

      {/* 6. Data Retention */}
      <section id="data-retention" className="space-y-4">
        <h2 className={headingCls}>Data Retention</h2>
        <p className={bodyCls}>
          We retain Personal Data for as long as you maintain an active Deployra account
          or as needed to provide the Services, resolve disputes, enforce agreements, and
          comply with legal obligations.
        </p>
        <p className={bodyCls}>
          Operational logs, traces, and uptime check history are retained according to
          your workspace plan (typically 7 to 90 days) before automatic expiration. When
          you delete a project or request account deletion, associated secrets and
          deployment configurations are purged from active systems, and residual backup
          copies are rotated out according to our backup lifecycle.
        </p>
      </section>

      {/* 7. Personal Data of Children */}
      <section id="personal-data-of-children" className="space-y-4">
        <h2 className={headingCls}>Personal Data of Children</h2>
        <p className={bodyCls}>
          As noted in our Terms of Use, Deployra does not knowingly collect or solicit
          Personal Data from anyone under the age of 16 (or the applicable age of digital
          consent in your jurisdiction). If you believe that a child under this age has
          provided Personal Data to us, please contact us at{" "}
          <a href="mailto:privacy@deployra.ai" className={linkCls}>
            privacy@deployra.ai
          </a>{" "}
          so we can promptly delete the information.
        </p>
      </section>

      {/* 8. U.S. State Privacy Rights */}
      <section id="us-state-privacy-rights" className="space-y-4">
        <h2 className={headingCls}>U.S. State Privacy Rights</h2>
        <p className={bodyCls}>
          If you are a resident of California, Virginia, Colorado, Connecticut, Utah, or
          another U.S. state with comprehensive consumer privacy legislation, you may have
          the following rights regarding your Personal Data, subject to statutory
          exceptions:
        </p>
        <ul className={listCls}>
          <li>
            <strong className={strongCls}>Right to Know &amp; Access:</strong> Request
            confirmation of whether we process your Personal Data and obtain a portable
            copy of the specific pieces of Personal Data we hold.
          </li>
          <li>
            <strong className={strongCls}>Right to Delete:</strong> Request deletion of
            Personal Data collected from you.
          </li>
          <li>
            <strong className={strongCls}>Right to Correct:</strong> Request correction
            of inaccurate Personal Data maintained about you.
          </li>
          <li>
            <strong className={strongCls}>Right to Opt Out of Sale / Sharing:</strong>{" "}
            Deployra does not sell Personal Data or share it for cross-context behavioral
            advertising.
          </li>
          <li>
            <strong className={strongCls}>Right to Non-Discrimination:</strong> We will
            not discriminate against you for exercising any of your privacy rights.
          </li>
        </ul>
      </section>

      {/* 9. Exercising Your Rights under U.S. State Privacy Laws */}
      <section id="exercising-us-state-rights" className="space-y-4">
        <h2 className={headingCls}>
          Exercising Your Rights under U.S. State Privacy Laws
        </h2>
        <p className={bodyCls}>
          To exercise any of the rights described above, please submit a verifiable
          consumer request by emailing{" "}
          <a href="mailto:privacy@deployra.ai" className={linkCls}>
            privacy@deployra.ai
          </a>{" "}
          or via our{" "}
          <Link href="/contact" className={linkCls}>
            Contact page
          </Link>
          . We will verify your identity using the email address associated with your
          Deployra account before fulfilling your request and respond within 45 days (or
          any shorter period required by applicable law). You may also designate an
          authorized agent to submit a request on your behalf with signed written
          permission.
        </p>
      </section>

      {/* 10. European Union and United Kingdom Data Subject Rights */}
      <section id="eu-uk-data-subject-rights" className="space-y-4">
        <h2 className={headingCls}>
          European Union and United Kingdom Data Subject Rights
        </h2>
        <p className={bodyCls}>
          If you are located in the European Economic Area (EEA), the United Kingdom, or
          Switzerland, we process your Personal Data under the following legal bases: (a)
          performance of a contract to deliver the Deployra Services you requested; (b)
          our legitimate interests in securing, maintaining, and improving our platform;
          (c) compliance with legal obligations; and (d) your consent where explicitly
          requested.
        </p>
        <p className={bodyCls}>
          You have the right to request access, rectification, erasure, restriction of
          processing, data portability, or to object to processing based on legitimate
          interests. Where Personal Data is transferred outside the EEA/UK, we rely on
          European Commission Standard Contractual Clauses (SCCs) or equivalent
          adequacy safeguards. You also have the right to lodge a complaint with your
          local data protection supervisory authority.
        </p>
      </section>

      {/* 11. Contact Information */}
      <section id="contact-information" className="space-y-4">
        <h2 className={headingCls}>Contact Information</h2>
        <p className={bodyCls}>
          If you have any questions or comments about this Privacy Policy, the ways in
          which we collect and use your Personal Data, or your choices and rights
          regarding such collection and use, please do not hesitate to contact us at:
        </p>
        <div className={`${bodyCls} space-y-1 pt-1`}>
          <p>Deployra Services, Inc.</p>
          <p>
            Email:{" "}
            <a href="mailto:privacy@deployra.ai" className={linkCls}>
              privacy@deployra.ai
            </a>
          </p>
          <p>
            Legal &amp; Compliance:{" "}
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
