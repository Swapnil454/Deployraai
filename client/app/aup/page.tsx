"use client";

import React from "react";
import Link from "next/link";
import EditorialLegalPage, {
  type EditorialTocItem,
  useEditorialStyles,
} from "../components/EditorialLegalPage";

const TOC_ITEMS: EditorialTocItem[] = [
  { id: "purpose", label: "Purpose & Scope" },
  { id: "prohibited-workloads", label: "Prohibited Workloads & Activities" },
  { id: "authorized-monitoring", label: "Authorized Synthetic & Uptime Probing" },
  { id: "resource-integrity", label: "Resource Fair Use & Sandbox Boundaries" },
  { id: "enforcement", label: "Enforcement & Reporting Abuse" },
  { id: "contact-information", label: "Contact Information" },
];

export default function AcceptableUsePage() {
  const { headingCls, subHeadingItalicCls, bodyCls, strongCls, listCls, linkCls } =
    useEditorialStyles();

  return (
    <EditorialLegalPage
      titleLines={["Deployra Services,", "Inc. Acceptable Use"]}
      tocTitle="Deployra Services, Inc. Acceptable Use"
      tocItems={TOC_ITEMS}
      lastModified="December 9, 2026"
    >
      {/* Introduction */}
      <div className="space-y-5">
        <p className={bodyCls}>
          This Acceptable Use Policy (&ldquo;AUP&rdquo;) sets forth rules designed to
          protect the security, reliability, and availability of the Deployra platform
          for all customers.{" "}
          <strong className={strongCls}>
            By using Deployra, you agree to comply with this AUP in addition to our
            Terms of Use and Privacy Policy.
          </strong>
        </p>

        <p className={bodyCls}>
          You may print a copy of this Acceptable Use Policy by clicking{" "}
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

      {/* 1. Purpose & Scope */}
      <section id="purpose" className="space-y-4">
        <h2 className={headingCls}>Purpose &amp; Scope</h2>
        <p className={bodyCls}>
          This AUP applies to every workspace, container build, deployed application,
          cron worker, status page, and synthetic uptime monitor operated on or
          orchestrated through Deployra, including Starter, Pro, Team, and Enterprise
          tiers.
        </p>
      </section>

      {/* 2. Prohibited Workloads & Activities */}
      <section id="prohibited-workloads" className="space-y-4">
        <h2 className={headingCls}>Prohibited Workloads &amp; Activities</h2>
        <p className={bodyCls}>
          You may not use the Services to host, build, transmit, or facilitate any
          illegal, harmful, or abusive activity, including:
        </p>
        <ul className={listCls}>
          <li>
            <strong className={strongCls}>Unauthorized Compute &amp; Mining:</strong>{" "}
            Cryptocurrency mining, proof-of-work farming, distributed hash cracking, or
            reselling free-tier compute without written authorization.
          </li>
          <li>
            <strong className={strongCls}>Network Attacks &amp; Scanning:</strong>{" "}
            Denial-of-service (DoS/DDoS) attacks, packet flooding, port scanning,
            vulnerability probing, or brute-forcing third-party infrastructure.
          </li>
          <li>
            <strong className={strongCls}>Malware &amp; Deception:</strong>{" "}
            Distributing malware, ransomware, trojans, phishing pages, credential
            harvesters, or deceptive impersonation sites.
          </li>
          <li>
            <strong className={strongCls}>Spam &amp; Unsolicited Messaging:</strong>{" "}
            Sending bulk unsolicited emails, automated webhook spam, or abusive
            notification floods.
          </li>
          <li>
            <strong className={strongCls}>Illegal Content:</strong> Hosting or
            distributing content that violates applicable law or infringes third-party
            intellectual property rights.
          </li>
        </ul>
      </section>

      {/* 3. Authorized Synthetic & Uptime Probing */}
      <section id="authorized-monitoring" className="space-y-4">
        <h2 className={headingCls}>Authorized Synthetic &amp; Uptime Probing</h2>
        <p className={subHeadingItalicCls}>Endpoint Ownership Requirement</p>
        <p className={bodyCls}>
          Deployra&apos;s multi-region uptime and cron monitors issue automated HTTP,
          DNS, and SSL probes on your configured schedule. You may only configure
          monitors targeting domains, APIs, and endpoints that your organization owns,
          operates, or has explicit permission to probe. Using Deployra monitors to
          overload, harass, or stress-test unauthorized third-party targets is strictly
          prohibited.
        </p>
      </section>

      {/* 4. Resource Fair Use & Sandbox Boundaries */}
      <section id="resource-integrity" className="space-y-4">
        <h2 className={headingCls}>Resource Fair Use &amp; Sandbox Boundaries</h2>
        <p className={bodyCls}>
          You must not attempt to bypass container isolation, kernel boundaries,
          rate-limiting controls, build timeout limits, or workspace quota enforcement.
          Testing or probing Deployra&apos;s own infrastructure outside an authorized
          responsible disclosure is prohibited.
        </p>
      </section>

      {/* 5. Enforcement & Reporting Abuse */}
      <section id="enforcement" className="space-y-4">
        <h2 className={headingCls}>Enforcement &amp; Reporting Abuse</h2>
        <p className={bodyCls}>
          Deployra reserves the right to rate-limit, pause monitors, suspend builds, or
          terminate workspaces that violate this AUP or pose an active risk to platform
          stability or third parties. Where practical, we will notify you before taking
          remedial action unless immediate mitigation is required to stop ongoing abuse.
        </p>
        <p className={bodyCls}>
          If you observe abuse originating from a Deployra deployment or status page,
          please report it immediately with URLs and timestamps to{" "}
          <a href="mailto:security@deployra.ai" className={linkCls}>
            security@deployra.ai
          </a>
          .
        </p>
      </section>

      {/* 6. Contact Information */}
      <section id="contact-information" className="space-y-4">
        <h2 className={headingCls}>Contact Information</h2>
        <div className={`${bodyCls} space-y-1`}>
          <p>Deployra Services, Inc.</p>
          <p>
            Abuse &amp; Security:{" "}
            <a href="mailto:security@deployra.ai" className={linkCls}>
              security@deployra.ai
            </a>
          </p>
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
