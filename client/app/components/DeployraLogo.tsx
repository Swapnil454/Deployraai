"use client";

import React, { useState } from "react";
import { useTheme } from "./ThemeContext";

const DEPLOYRA_LOGO_URL =
  "https://res.cloudinary.com/djhuduvrr/image/upload/v1787775599/deployraai_logo_lgkg7l.png";
const DEPLOYRA_LOCAL_LOGO = "/images/deployra-logo.png";
const DEPLOYRA_ICON_PATH = "/images/deployra-icon.png";

interface DeployraLogoProps {
  size?: "sm" | "md";
  showWordmark?: boolean;
}

export default function DeployraLogo({
  size = "md",
  showWordmark = true,
}: DeployraLogoProps) {
  const [imgSrc, setImgSrc] = useState(DEPLOYRA_LOGO_URL);
  const { isLight } = useTheme();

  if (!isLight && showWordmark) {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src={imgSrc}
        alt="Deployra"
        onError={() => {
          if (imgSrc !== DEPLOYRA_LOCAL_LOGO) {
            setImgSrc(DEPLOYRA_LOCAL_LOGO);
          }
        }}
        className={
          size === "sm"
            ? "h-5 sm:h-6 w-auto object-contain brightness-105"
            : "h-8.5 sm:h-9 md:h-9.5 w-auto object-contain brightness-105"
        }
      />
    );
  }

  return (
    <span className="inline-flex items-center gap-2 select-none">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={DEPLOYRA_ICON_PATH}
        alt={showWordmark ? "" : "Deployra"}
        className={
          size === "sm"
            ? "h-4.5 sm:h-5 w-auto object-contain shrink-0"
            : "h-7.5 sm:h-8 md:h-8.5 w-auto object-contain shrink-0"
        }
      />
      {showWordmark && (
        <span
          className={
            size === "sm"
              ? `text-[13.5px] font-semibold tracking-[0.06em] ${isLight ? "text-[#0f172a]" : "text-white"}`
              : `text-[18px] sm:text-[19px] font-semibold tracking-[0.06em] ${isLight ? "text-[#0f172a]" : "text-white"}`
          }
        >
          DEPLOYRA
        </span>
      )}
    </span>
  );
}

