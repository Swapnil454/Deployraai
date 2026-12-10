"use client";

import React from "react";
import Link from "next/link";
import EditorialLegalPage, {
  type EditorialTocItem,
  useEditorialStyles,
} from "../components/EditorialLegalPage";

const TOC_ITEMS: EditorialTocItem[] = [
  { id: "sla-overview", label: "Service Level Overview" },
  { id: "uptime-commitments", label: "Monthly Uptime Commitments" },
  { id: "service-credits", label: "Service Credit Schedule" },
  { id: "monitoring-and-measurement", label: "Measurement & Quorum Verification" },
  { id: "exclusions", label: "SLA Exclusions" },
  { id: "credit-claim-process", label: "Submitting a Credit Claim" },
  { id: "contact-information", label: "Contact Information" },
];

export default function SlaPolicyPage() {
  const { headingCls, subHeadingItalicCls, bodyCls, strongCls, listCls, linkCls } =
    useEditorialStyles();

  return (
    <EditorialLegalPage
      titleLines={["Deployra Services,", "Inc. SLA Policy"]}
      tocTitle="Deployra Services, Inc. SLA Policy"
      tocItems={TOC_ITEMS}
      lastModified="December 9, 2026"
    >
      {/* Introduction */}
      <div className="space-y-5">
        <p className={bodyCls}>
          This Service Level Agreement (&ldquo;SLA Policy&rdquo;) defines Deployra&apos;s
          availability commitments and service credit remedies for eligible paid
          workspaces.{" "}
          <strong className={strongCls}>
            This SLA Policy forms part of your agreement with Deployra under our Terms
            of Use and applies to production services and the core monitoring control
            plane on Pro, Team, and Enterprise plans.
          </strong>
        </p>

        <p className={bodyCls}>
          You may print a copy of this SLA Policy by clicking{" "}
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

      {/* 1. Service Level Overview */}
      <section id="sla-overview" className="space-y-4">
        <h2 className={headingCls}>Service Level Overview</h2>
        <p className={bodyCls}>
          &ldquo;Monthly Uptime Percentage&rdquo; is calculated by subtracting from 100%
          the percentage of continuous 1-minute intervals during a calendar month in
          which your covered Deployra production service or monitoring control plane
          experiences Downtime due to a Deployra platform failure.
        </p>
      </section>

      {/* 2. Monthly Uptime Commitments */}
      <section id="uptime-commitments" className="space-y-4">
        <h2 className={headingCls}>Monthly Uptime Commitments</h2>
        <p className={bodyCls}>
          Deployra commits to meet or exceed the following Monthly Uptime Percentages
          based on your active subscription tier:
        </p>
        <ul className={listCls}>
          <li>
            <strong className={strongCls}>Enterprise Plan:</strong> 99.99% Monthly
            Uptime Percentage (less than 4.38 minutes of unscheduled platform downtime
            per month).
          </li>
          <li>
            <strong className={strongCls}>Team &amp; Pro Plans:</strong> 99.9% Monthly
            Uptime Percentage (less than 43.8 minutes of unscheduled platform downtime
            per month).
          </li>
          <li>
            <strong className={strongCls}>Starter (Free) Plan:</strong> Best-effort
            availability; free-tier workspaces are not eligible for contractual SLA
            credits.
          </li>
        </ul>
      </section>

      {/* 3. Service Credit Schedule */}
      <section id="service-credits" className="space-y-4">
        <h2 className={headingCls}>Service Credit Schedule</h2>
        <p className={bodyCls}>
          If Deployra fails to meet the applicable Monthly Uptime Percentage in a given
          calendar month, you are eligible to receive a Service Credit calculated as a
          percentage of your monthly subscription fee for the affected workspace:
        </p>
        <ul className={listCls}>
          <li>
            <strong className={strongCls}>
              99.0% to &lt; 99.9% (Pro/Team) or 99.0% to &lt; 99.99% (Enterprise):
            </strong>{" "}
            10% Service Credit
          </li>
          <li>
            <strong className={strongCls}>95.0% to &lt; 99.0%:</strong> 25% Service
            Credit
          </li>
          <li>
            <strong className={strongCls}>Below 95.0%:</strong> 50% Service Credit
          </li>
        </ul>
        <p className={bodyCls}>
          Service Credits apply exclusively toward future Deployra invoices, cannot be
          exchanged for cash refunds, and serve as your sole and exclusive remedy for
          any unavailability or SLA breach.
        </p>
      </section>

      {/* 4. Measurement & Quorum Verification */}
      <section id="monitoring-and-measurement" className="space-y-4">
        <h2 className={headingCls}>Measurement &amp; Quorum Verification</h2>
        <p className={bodyCls}>
          Availability is verified using Deployra&apos;s multi-region synthetic probes
          and internal health telemetry across Americas, Europe, and Asia-Pacific.
          Isolated probe network transients that do not impact actual edge routing or
          multi-region quorum checks do not constitute platform Downtime.
        </p>
      </section>

      {/* 5. SLA Exclusions */}
      <section id="exclusions" className="space-y-4">
        <h2 className={headingCls}>SLA Exclusions</h2>
        <p className={subHeadingItalicCls}>Events Excluded from Downtime</p>
        <p className={bodyCls}>
          This SLA Policy does not apply to unavailability resulting from:
        </p>
        <ul className={listCls}>
          <li>
            Scheduled maintenance windows announced at least 48 hours in advance via the
            dashboard or status page.
          </li>
          <li>
            Customer application errors, unhandled exceptions, memory exhaustion,
            misconfigured environment variables, or incorrect DNS records.
          </li>
          <li>
            Outages or rate limits of third-party providers selected by you (such as
            external GitHub, Vercel, Render, Netlify, Railway, or upstream DNS services).
          </li>
          <li>
            Suspensions or throttling resulting from violations of our{" "}
            <Link href="/aup" className={linkCls}>
              Acceptable Use Policy
            </Link>{" "}
            or force majeure events beyond Deployra&apos;s reasonable control.
          </li>
        </ul>
      </section>

      {/* 6. Submitting a Credit Claim */}
      <section id="credit-claim-process" className="space-y-4">
        <h2 className={headingCls}>Submitting a Credit Claim</h2>
        <p className={bodyCls}>
          To request a Service Credit, open a ticket via{" "}
          <Link href="/dashboard/support" className={linkCls}>
            Dashboard Support
          </Link>{" "}
          or email{" "}
          <a href="mailto:legal@deployra.ai" className={linkCls}>
            legal@deployra.ai
          </a>{" "}
          within thirty (30) days of the end of the month in which the Downtime
          occurred. Please include your workspace ID, affected service names, and UTC
          timestamps. Approved credits are applied automatically to your next billing
          statement.
        </p>
      </section>

      {/* 7. Contact Information */}
      <section id="contact-information" className="space-y-4">
        <h2 className={headingCls}>Contact Information</h2>
        <div className={`${bodyCls} space-y-1`}>
          <p>Deployra Services, Inc.</p>
          <p>
            SLA &amp; Billing Inquiries:{" "}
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
