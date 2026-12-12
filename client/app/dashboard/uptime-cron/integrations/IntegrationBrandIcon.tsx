"use client";

import {
  siDiscord,
  siGooglechat,
  siMattermost,
  siNtfy,
  siPagerduty,
  siPushbullet,
  siSplunk,
  siTelegram,
  siZapier,
} from "simple-icons";

interface IntegrationBrandIconProps {
  provider: string;
  size?: "sm" | "md" | "lg";
}

const SIZE_MAP = {
  sm: { box: "h-7 w-7", svg: "h-3.5 w-3.5" },
  md: { box: "h-10 w-10", svg: "h-[18px] w-[18px]" },
  lg: { box: "h-11 w-11", svg: "h-5 w-5" },
};

const CIRCLE_SURFACE =
  "rounded-full border border-zinc-700/80 bg-[#242429]";

function SlackColorSvg({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M5.042 15.165a2.528 2.528 0 0 1-2.52 2.523A2.528 2.528 0 0 1 0 15.165a2.527 2.527 0 0 1 2.522-2.52h2.52v2.52zm1.271 0a2.527 2.527 0 0 1 2.521-2.52 2.527 2.527 0 0 1 2.521 2.52v6.313A2.528 2.528 0 0 1 8.834 24a2.528 2.528 0 0 1-2.521-2.522v-6.313z"
        fill="#E01E5A"
      />
      <path
        d="M8.834 5.042a2.528 2.528 0 0 1-2.521-2.52A2.528 2.528 0 0 1 8.834 0a2.528 2.528 0 0 1 2.521 2.522v2.52H8.834zm0 1.271a2.528 2.528 0 0 1 2.521 2.521 2.528 2.528 0 0 1-2.521 2.521H2.522A2.528 2.528 0 0 1 0 8.834a2.528 2.528 0 0 1 2.522-2.521h6.312z"
        fill="#36C5F0"
      />
      <path
        d="M18.956 8.834a2.528 2.528 0 0 1 2.522-2.521A2.528 2.528 0 0 1 24 8.834a2.528 2.528 0 0 1-2.522 2.521h-2.522V8.834zm-1.268 0a2.528 2.528 0 0 1-2.523 2.521 2.527 2.527 0 0 1-2.52-2.521V2.522A2.527 2.527 0 0 1 15.165 0a2.528 2.528 0 0 1 2.523 2.522v6.312z"
        fill="#2EB67D"
      />
      <path
        d="M15.165 18.956a2.528 2.528 0 0 1 2.523 2.522A2.528 2.528 0 0 1 15.165 24a2.527 2.527 0 0 1-2.52-2.522v-2.522h2.52zm0-1.268a2.527 2.527 0 0 1-2.52-2.523 2.526 2.526 0 0 1 2.52-2.52h6.313A2.527 2.527 0 0 1 24 15.165a2.528 2.528 0 0 1-2.522 2.523h-6.313z"
        fill="#ECB22E"
      />
    </svg>
  );
}

function SlackLegacySvg({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
      <path d="M5.042 15.165a2.528 2.528 0 0 1-2.52 2.523A2.528 2.528 0 0 1 0 15.165a2.527 2.527 0 0 1 2.522-2.52h2.52v2.52zm1.271 0a2.527 2.527 0 0 1 2.521-2.52 2.527 2.527 0 0 1 2.521 2.52v6.313A2.528 2.528 0 0 1 8.834 24a2.528 2.528 0 0 1-2.521-2.522v-6.313zM8.834 5.042a2.528 2.528 0 0 1-2.521-2.52A2.528 2.528 0 0 1 8.834 0a2.528 2.528 0 0 1 2.521 2.522v2.52H8.834zm0 1.271a2.528 2.528 0 0 1 2.521 2.521 2.528 2.528 0 0 1-2.521 2.521H2.522A2.528 2.528 0 0 1 0 8.834a2.528 2.528 0 0 1 2.522-2.521h6.312zm10.122 2.521a2.528 2.528 0 0 1 2.522-2.521A2.528 2.528 0 0 1 24 8.834a2.528 2.528 0 0 1-2.522 2.521h-2.522V8.834zm-1.268 0a2.528 2.528 0 0 1-2.523 2.521 2.527 2.527 0 0 1-2.52-2.521V2.522A2.527 2.527 0 0 1 15.165 0a2.528 2.528 0 0 1 2.523 2.522v6.312zm-2.523 10.122a2.528 2.528 0 0 1 2.523 2.522A2.528 2.528 0 0 1 15.165 24a2.527 2.527 0 0 1-2.52-2.522v-2.522h2.52zm0-1.268a2.527 2.527 0 0 1-2.52-2.523 2.526 2.526 0 0 1 2.52-2.52h6.313A2.527 2.527 0 0 1 24 15.165a2.528 2.528 0 0 1-2.522 2.523h-6.313z" />
    </svg>
  );
}

function MsTeamsSvg({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <circle cx="18.5" cy="6.5" r="2.2" fill="#7B83EB" />
      <path
        d="M15.8 10h4.2c1.1 0 2 .9 2 2v4.3a2.7 2.7 0 0 1-2.7 2.7h-.8V12.5A2.5 2.5 0 0 0 16 10h-.2z"
        fill="#5059C9"
      />
      <circle cx="13.2" cy="5.5" r="2.7" fill="#7B83EB" />
      <rect x="2" y="6.5" width="11.5" height="11.5" rx="2.2" fill="#4B53BC" />
      <path d="M5 10.2h5.5v1.4H8.4v4.7H7v-4.7H5v-1.4z" fill="#ffffff" />
      <path
        d="M14.5 10h2.4a1.6 1.6 0 0 1 1.6 1.6v5.2a4.2 4.2 0 0 1-4.2 4.2h-.3a4.2 4.2 0 0 1-4-3h2.9A2.6 2.6 0 0 0 15.5 15.4V10h-1z"
        fill="#7B83EB"
      />
    </svg>
  );
}

function WebhookSvg({ className }: { className: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M18 16.98h-5.99c-1.1 0-1.95.94-2.48 1.9A4 4 0 0 1 2 17c.01-.7.2-1.4.57-2" />
      <path d="m6 17 3.13-5.78c.53-.97.1-2.18-.5-3.1a4 4 0 1 1 6.89-4.06" />
      <path d="m12 6 3.13 5.73C15.66 12.7 16.9 13 18 13a4 4 0 0 1 0 8" />
    </svg>
  );
}

function PushoverSvg({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M6 20V5.2C6 4.54 6.54 4 7.2 4h6.3c3.3 0 5.5 1.9 5.5 4.8 0 2.9-2.2 4.9-5.5 4.9H9.3V20H6zm3.3-9.1h3.9c1.55 0 2.55-.8 2.55-2.08 0-1.27-1-2.07-2.55-2.07H9.3v4.15z"
        fill="#249DF1"
      />
    </svg>
  );
}

const SIMPLE_ICON_MAP: Record<string, { path: string; hex: string }> = {
  telegram: { path: siTelegram.path, hex: "#26A5E4" },
  discord: { path: siDiscord.path, hex: "#5865F2" },
  mattermost: { path: siMattermost.path, hex: "#2979FF" },
  google_chat: { path: siGooglechat.path, hex: "#34A853" },
  zapier: { path: siZapier.path, hex: "#FF4F00" },
  pagerduty: { path: siPagerduty.path, hex: "#06AC38" },
  splunk: { path: siSplunk.path, hex: "#65A637" },
  pushbullet: { path: siPushbullet.path, hex: "#4AB367" },
  ntfy: { path: siNtfy.path, hex: "#56C2A8" },
};

export default function IntegrationBrandIcon({
  provider,
  size = "md",
}: IntegrationBrandIconProps) {
  const dim = SIZE_MAP[size];

  if (provider === "slack") {
    return (
      <span className={`flex shrink-0 items-center justify-center ${CIRCLE_SURFACE} ${dim.box}`}>
        <SlackColorSvg className={dim.svg} />
      </span>
    );
  }

  if (provider === "slack_legacy") {
    return (
      <span
        className={`flex shrink-0 items-center justify-center text-zinc-200 ${CIRCLE_SURFACE} ${dim.box}`}
      >
        <SlackLegacySvg className={dim.svg} />
      </span>
    );
  }

  if (provider === "ms_teams") {
    return (
      <span className={`flex shrink-0 items-center justify-center ${CIRCLE_SURFACE} ${dim.box}`}>
        <MsTeamsSvg className={dim.svg} />
      </span>
    );
  }

  if (provider === "webhook") {
    return (
      <span
        className={`flex shrink-0 items-center justify-center text-rose-400 ${CIRCLE_SURFACE} ${dim.box}`}
      >
        <WebhookSvg className={dim.svg} />
      </span>
    );
  }

  if (provider === "pushover") {
    return (
      <span className={`flex shrink-0 items-center justify-center ${CIRCLE_SURFACE} ${dim.box}`}>
        <PushoverSvg className={dim.svg} />
      </span>
    );
  }

  const si = SIMPLE_ICON_MAP[provider];
  if (si) {
    return (
      <span className={`flex shrink-0 items-center justify-center ${CIRCLE_SURFACE} ${dim.box}`}>
        <svg viewBox="0 0 24 24" className={dim.svg} fill={si.hex} aria-hidden="true">
          <path d={si.path} />
        </svg>
      </span>
    );
  }

  return (
    <span
      className={`flex shrink-0 items-center justify-center font-mono text-[11px] font-bold text-zinc-200 ${CIRCLE_SURFACE} ${dim.box}`}
    >
      {provider.slice(0, 2).toUpperCase()}
    </span>
  );
}
