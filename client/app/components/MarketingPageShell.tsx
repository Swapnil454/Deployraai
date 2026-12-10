"use client";

import React from "react";
import Footer from "./Footer";
import { useTheme } from "./ThemeContext";

interface MarketingPageShellProps {
  eyebrow: string;
  title: string;
  accentWord?: string;
  description: string;
  breadcrumb?: string;
  maxWidthClass?: string;
  children: React.ReactNode;
}

export default function MarketingPageShell({
  eyebrow,
  title,
  accentWord,
  description,
  children,
}: MarketingPageShellProps) {
  const { isLight } = useTheme();
  const frameBorder = isLight ? "border-slate-200/90" : "border-white/[0.1]";

  return (
    <div
      className={`home-theme-root flex-1 flex flex-col w-full font-sans transition-colors ${
        isLight ? "bg-white text-slate-900" : "bg-[#09090b] text-zinc-200"
      }`}
    >
      {/* ── Outer Wrapper with Side Gaps & Continuous Vertical Rails down to Footer ── */}
      <div className="flex-1 w-full px-3 sm:px-8 lg:px-14 flex flex-col">
        <div className={`flex-1 w-full max-w-[1220px] mx-auto border-x ${frameBorder}`}>
          {/* Clean Framed Hero (matches EditorialLegalPage rhythm & typography) */}
          <section className={`relative w-full border-b ${frameBorder}`}>
            <div className="px-6 sm:px-10 lg:pl-[calc(8.333%+24px)] lg:pr-12 py-14 sm:py-20 lg:py-24">
              <p
                className={`text-[12px] font-medium uppercase tracking-[0.12em] mb-4 ${
                  isLight ? "text-slate-600" : "text-[#00e599]"
                }`}
              >
                {eyebrow}
              </p>

              <h1
                className={`text-[30px] sm:text-[44px] lg:text-[56px] xl:text-[60px] font-medium tracking-[-0.03em] leading-[1.06] max-w-3xl ${
                  isLight ? "text-slate-950" : "text-white"
                }`}
              >
                {title}
                {accentWord ? (
                  <>
                    {" "}
                    <span className={isLight ? "text-slate-950" : "text-[#00e599]"}>
                      {accentWord}
                    </span>
                  </>
                ) : null}
              </h1>

              <p
                className={`mt-5 text-[15.5px] sm:text-[17px] leading-[1.65] max-w-2xl ${
                  isLight ? "text-slate-600" : "text-zinc-400"
                }`}
              >
                {description}
              </p>
            </div>
          </section>

          {/* Main Content aligned identically to the framed editorial column */}
          <section className="px-6 sm:px-10 lg:pl-[calc(8.333%+24px)] lg:pr-12 py-12 sm:py-16 lg:py-20">
            {children}
          </section>
        </div>
      </div>

      <Footer />
    </div>
  );
}
