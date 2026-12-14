"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { useTheme } from "./ThemeContext";

interface TabItem {
  id: string;
  title: string;
  description: string;
  linkText: string;
  linkHref: string;
}

const TABS: TabItem[] = [
  {
    id: "multi-location",
    title: "Multi-location checks",
    description: "Check from up to four regions and catch the outages only part of the world sees.",
    linkText: "Learn more",
    linkHref: "/docs/uptime-cron#protocols-table",
  },
  {
    id: "response-time",
    title: "Response time alerts",
    description: "Detect performance issues before they cause downtime. Get instant alerts when response times exceed your custom thresholds.",
    linkText: "Learn more",
    linkHref: "/docs/uptime-cron#uptime-monitor-http-form",
  },
  {
    id: "incident-tools",
    title: "Incident management tools",
    description: "Track, prioritize, and resolve incidents fast. Collaborate with your team using notes, timelines, and status updates.",
    linkText: "Learn more",
    linkHref: "/docs/issues-incidents-slos#incidents-lifecycle",
  },
  {
    id: "role-access",
    title: "Role-based team access",
    description: "Manage access with granular permissions. Assign roles, limit visibility, and control who can edit monitors, view alerts, or manage integrations.",
    linkText: "Learn more",
    linkHref: "/docs/uptime-cron#team-workspaces-invites",
  },
  {
    id: "maintenance",
    title: "Maintenance windows",
    description: "Run updates without the noise. Schedule maintenance periods to suppress alerts and keep your uptime data accurate.",
    linkText: "Learn more",
    linkHref: "/docs/uptime-cron#maintenance-window-form",
  },
];

interface SatelliteCard {
  src: string;
  alt: string;
  position: "top-right" | "top-left" | "bottom-left" | "bottom-right";
  widthClass: string;
}

interface TabGraphicConfig {
  mainSrc: string;
  mainAlt: string;
  containerMaxWidth: string;
  mainMaxHeight: string;
  topCard: SatelliteCard;
  bottomCard: SatelliteCard;
}

const TAB_GRAPHICS: Record<string, TabGraphicConfig> = {
  "response-time": {
    mainSrc: "/images/deployra-response-time-alerts.svg",
    mainAlt: "Deployra Real-Time Response Time & Latency Alerts",
    containerMaxWidth: "max-w-[460px] xl:max-w-[500px]",
    mainMaxHeight: "max-h-[280px]",
    topCard: {
      src: "/images/deployra-alert-rule-card.svg",
      alt: "Latency Rule Exceeded",
      position: "top-right",
      widthClass: "w-[170px] sm:w-[200px] md:w-[210px]",
    },
    bottomCard: {
      src: "/images/deployra-oncall-escalation-card.svg",
      alt: "On-Call Escalated",
      position: "bottom-left",
      widthClass: "w-[175px] sm:w-[205px] md:w-[215px]",
    },
  },
  "incident-tools": {
    mainSrc: "/images/deployra-incident-management.svg",
    mainAlt: "Deployra Incident Management Progression & Root Cause",
    containerMaxWidth: "max-w-[480px] xl:max-w-[520px]",
    mainMaxHeight: "max-h-[300px]",
    topCard: {
      src: "/images/deployra-traceroute-card.svg",
      alt: "Automated Traceroute Diagnostics",
      position: "top-left",
      widthClass: "w-[170px] sm:w-[200px] md:w-[210px]",
    },
    bottomCard: {
      src: "/images/deployra-status-page-sync-card.svg",
      alt: "Public Status Page Sync",
      position: "bottom-right",
      widthClass: "w-[175px] sm:w-[205px] md:w-[215px]",
    },
  },
  "role-access": {
    mainSrc: "/images/deployra-role-access.svg",
    mainAlt: "Deployra Role-Based Access Control Matrix",
    containerMaxWidth: "max-w-[480px] xl:max-w-[520px]",
    mainMaxHeight: "max-h-[300px]",
    topCard: {
      src: "/images/deployra-invite-member-card.svg",
      alt: "Invite Team Member",
      position: "top-right",
      widthClass: "w-[170px] sm:w-[200px] md:w-[210px]",
    },
    bottomCard: {
      src: "/images/deployra-sso-security-card.svg",
      alt: "2FA and SSO Enforced",
      position: "bottom-left",
      widthClass: "w-[175px] sm:w-[205px] md:w-[215px]",
    },
  },
  maintenance: {
    mainSrc: "/images/deployra-maintenance-windows.svg",
    mainAlt: "Deployra Maintenance Windows & Alert Suppression Scheduler",
    containerMaxWidth: "max-w-[480px] xl:max-w-[520px]",
    mainMaxHeight: "max-h-[300px]",
    topCard: {
      src: "/images/deployra-maintenance-schedule-card.svg",
      alt: "Next Maintenance Schedule",
      position: "top-left",
      widthClass: "w-[170px] sm:w-[200px] md:w-[210px]",
    },
    bottomCard: {
      src: "/images/deployra-suppress-alerts-card.svg",
      alt: "Suppress Alerts During Maintenance Window",
      position: "bottom-right",
      widthClass: "w-[175px] sm:w-[205px] md:w-[215px]",
    },
  },
};

const SATELLITE_POSITION_CLASSES: Record<SatelliteCard["position"], string> = {
  "top-right": "-top-7 -right-3 sm:-top-9 sm:-right-7",
  "top-left": "-top-7 -left-3 sm:-top-9 sm:-left-7",
  "bottom-left": "-bottom-7 -left-3 sm:-bottom-9 sm:-left-7",
  "bottom-right": "-bottom-7 -right-3 sm:-bottom-9 sm:-right-7",
};

export default function DeepInsightsSection() {
  const { isLight } = useTheme();
  const [activeTab, setActiveTab] = useState<string>("multi-location");
  const [isPaused, setIsPaused] = useState(false);

  // Auto rotate tabs every 7 seconds unless user pauses / interacts
  useEffect(() => {
    if (isPaused) return;
    const interval = setInterval(() => {
      setActiveTab((prev) => {
        const currentIndex = TABS.findIndex((t) => t.id === prev);
        const nextIndex = (currentIndex + 1) % TABS.length;
        return TABS[nextIndex].id;
      });
    }, 7000);
    return () => clearInterval(interval);
  }, [isPaused]);

  return (
    <section className="relative w-full bg-[#111111] pt-6 sm:pt-10 lg:pt-12 pb-16 sm:pb-24 lg:pb-28 overflow-hidden z-10 font-sans">
      {/* ── Background Matrix Grid matching homepage ── */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#1f1f2820_1px,transparent_1px),linear-gradient(to_bottom,#1f1f2820_1px,transparent_1px)] bg-[size:76px_76px] pointer-events-none z-0" />

      <div className="relative z-10 max-w-[1380px] mx-auto px-5 sm:px-8 lg:px-12">
        {/* ── Header: Responsive 2-Column Headline & Subtitle ── */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-12 items-start mb-8 sm:mb-10 lg:mb-12">
          <div className="lg:col-span-7">
            <h2 className="text-[30px] sm:text-[40px] md:text-[46px] lg:text-[50px] font-normal text-white leading-[1.12] tracking-[-0.02em]">
              Deep insights<span className="text-[#00e599]">.</span> Full control<span className="text-[#00e599]">.</span>
              <span className="block text-white mt-1">
                Zero blind spots<span className="text-[#00e599]">.</span>
              </span>
            </h2>
          </div>

          <div className="lg:col-span-5 lg:pt-3 flex lg:justify-end">
            <p className="text-[14.5px] sm:text-[15.5px] text-zinc-400 font-normal leading-[1.65] max-w-md">
              Go beyond simple uptime checks with advanced monitoring, incident management and access built for scaling teams.
            </p>
          </div>
        </div>

        {/* ── Main Interactive Showcase ── */}
        <div
          className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center"
          onMouseEnter={() => setIsPaused(true)}
          onMouseLeave={() => setIsPaused(false)}
        >
          {/* ── LEFT COLUMN: Accordion Items with Smooth Slide & Indicator ── */}
          <div className="lg:col-span-5 flex flex-col space-y-1.5 sm:space-y-2 select-none">
            {TABS.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <div
                  key={tab.id}
                  onClick={() => {
                    setActiveTab(tab.id);
                    setIsPaused(true);
                  }}
                  className="relative pl-5 sm:pl-6 py-2 cursor-pointer group"
                >
                  {/* Left Vertical Active Indicator Bar */}
                  {isActive && (
                    <div className="absolute left-0 top-1 bottom-1 w-[3px] bg-[#00e599] rounded-full" />
                  )}

                  {/* Tab Title */}
                  <h3
                    className={`text-[19px] sm:text-[21px] md:text-[22px] font-semibold tracking-tight transition-colors duration-150 ${
                      isActive ? "text-white" : "text-zinc-500 group-hover:text-zinc-300"
                    }`}
                  >
                    {tab.title}
                  </h3>

                  {/* Subtitle with Simple Smooth Slide */}
                  {isActive && (
                    <div className="mt-2 text-[14px] text-zinc-400 leading-[1.6] max-w-md animate-slide-down">
                      <p>{tab.description}</p>

                      <Link
                        href={tab.linkHref}
                        className="inline-flex items-center gap-1.5 text-[#00e599] hover:text-[#00c985] text-[13.5px] font-medium mt-2.5 transition-colors group/link"
                      >
                        <span>{tab.linkText}</span>
                        <ChevronRight className="w-4 h-4 group-hover/link:translate-x-0.5 transition-transform" />
                      </Link>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* ── RIGHT COLUMN: Layered Showcase Mockup (Responsive & Clean) ── */}
          <div className="lg:col-span-7 relative w-full">
            {activeTab === "multi-location" ? (
              /* ── Multi-Location Checks: Inline World Map Graphic (Transparent BG, Compact & Subtle Opacity) ── */
              <div className="w-full relative flex items-center justify-center select-none py-2 lg:py-4">
                <img
                  src="/images/deployra-multi-location-checks.webp"
                  alt="Deployra Multi-Region Global Probing & Uptime Network"
                  style={
                    isLight
                      ? { filter: "invert(0.94) hue-rotate(180deg) contrast(1.06)" }
                      : undefined
                  }
                  className={`w-full max-w-[420px] xl:max-w-[460px] h-auto max-h-[260px] object-contain transition-opacity duration-300 ${
                    isLight ? "opacity-90 hover:opacity-100" : "opacity-70 hover:opacity-75"
                  }`}
                />
              </div>
            ) : (() => {
              const graphic = TAB_GRAPHICS[activeTab] ?? TAB_GRAPHICS.maintenance;
              const lightImgFilter = isLight
                ? { filter: "invert(0.95) hue-rotate(180deg) brightness(1.06) contrast(1.04)" }
                : undefined;
              return (
                /* ── Feature Tabs: Inline Graphic with Diagonal Satellite Cards ── */
                <div className="w-full relative flex items-center justify-center select-none py-6 sm:py-8 lg:py-10">
                  <div className={`relative w-full ${graphic.containerMaxWidth} flex items-center justify-center`}>
                    <div
                      className={`absolute ${SATELLITE_POSITION_CLASSES[graphic.topCard.position]} z-20 pointer-events-none ${
                        isLight
                          ? "drop-shadow-[0_12px_28px_rgba(15,23,42,0.14)]"
                          : "drop-shadow-[0_18px_36px_rgba(0,0,0,0.85)]"
                      }`}
                    >
                      <img
                        src={graphic.topCard.src}
                        alt={graphic.topCard.alt}
                        style={lightImgFilter}
                        className={`${graphic.topCard.widthClass} h-auto object-contain opacity-95 hover:opacity-100 transition-opacity`}
                      />
                    </div>

                    <img
                      src={graphic.mainSrc}
                      alt={graphic.mainAlt}
                      style={lightImgFilter}
                      className={`w-full h-auto ${graphic.mainMaxHeight} object-contain transition-opacity duration-300 ${
                        isLight
                          ? "opacity-95 hover:opacity-100 drop-shadow-[0_10px_28px_rgba(15,23,42,0.10)]"
                          : "opacity-80 hover:opacity-90 drop-shadow-[0_10px_35px_rgba(0,0,0,0.4)]"
                      }`}
                    />

                    <div
                      className={`absolute ${SATELLITE_POSITION_CLASSES[graphic.bottomCard.position]} z-20 pointer-events-none ${
                        isLight
                          ? "drop-shadow-[0_12px_28px_rgba(15,23,42,0.14)]"
                          : "drop-shadow-[0_18px_36px_rgba(0,0,0,0.85)]"
                      }`}
                    >
                      <img
                        src={graphic.bottomCard.src}
                        alt={graphic.bottomCard.alt}
                        style={lightImgFilter}
                        className={`${graphic.bottomCard.widthClass} h-auto object-contain opacity-95 hover:opacity-100 transition-opacity`}
                      />
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      </div>
    </section>
  );
}
