"use client";

import React, { useEffect, useState } from "react";
import Footer from "./Footer";
import { useTheme } from "./ThemeContext";

export interface EditorialTocItem {
  id: string;
  label: string;
}

interface EditorialLegalPageProps {
  titleLines: [string, string] | [string];
  tocTitle: string;
  tocItems: EditorialTocItem[];
  lastModified: string;
  children: React.ReactNode;
}

export function useEditorialStyles() {
  const { isLight } = useTheme();
  return {
    isLight,
    headingCls: `text-[22px] sm:text-[25px] font-medium tracking-[-0.02em] pt-3 ${
      isLight ? "text-slate-950" : "text-white"
    }`,
    subHeadingItalicCls: `text-[15px] italic underline underline-offset-4 ${
      isLight ? "text-slate-900" : "text-zinc-100"
    }`,
    bodyCls: `text-[14.5px] leading-[1.75] ${
      isLight ? "text-slate-700" : "text-zinc-300"
    }`,
    strongCls: `font-semibold ${isLight ? "text-slate-950" : "text-white"}`,
    listCls: `list-disc pl-6 space-y-1.5 text-[14.5px] leading-[1.7] ${
      isLight ? "text-slate-700" : "text-zinc-300"
    }`,
    linkCls: `underline underline-offset-2 transition-colors ${
      isLight
        ? "text-slate-900 hover:text-emerald-700"
        : "text-zinc-200 hover:text-white"
    }`,
  };
}

export default function EditorialLegalPage({
  titleLines,
  tocTitle,
  tocItems,
  lastModified,
  children,
}: EditorialLegalPageProps) {
  const { isLight } = useTheme();
  const [activeId, setActiveId] = useState<string>(tocItems[0]?.id ?? "");

  useEffect(() => {
    if (tocItems.length === 0) return;

    const handleScroll = () => {
      const offset = 150;
      let current = tocItems[0].id;

      for (const item of tocItems) {
        const el = document.getElementById(item.id);
        if (!el) continue;
        const top = el.getBoundingClientRect().top;
        if (top <= offset) {
          current = item.id;
        }
      }
      setActiveId(current);
    };

    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, [tocItems]);

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (!el) return;
    const y = el.getBoundingClientRect().top + window.scrollY - 96;
    window.scrollTo({ top: y, behavior: "smooth" });
    setActiveId(id);
  };

  const frameBorder = isLight ? "border-slate-200/90" : "border-white/[0.1]";

  return (
    <div
      className={`home-theme-root flex-1 flex flex-col w-full font-sans transition-colors ${
        isLight ? "bg-white text-slate-900" : "bg-[#09090b] text-zinc-200"
      }`}
    >
      {/* ── Outer Wrapper with Side Gaps on Both Left and Right ── */}
      <div className="flex-1 w-full px-3 sm:px-8 lg:px-14 flex flex-col">
        <div
          className={`flex-1 w-full max-w-[1220px] mx-auto border-x ${frameBorder}`}
        >
          {/* ── Hero Banner inside the Framed Rails (same bg as page) ── */}
          <section
            className={`relative w-full overflow-hidden border-b ${frameBorder}`}
          >
            <div className="relative z-10 px-6 sm:px-10 lg:pl-[calc(8.333%+24px)] lg:pr-12 py-14 sm:py-20 lg:py-24">
              <h1
                className={`text-[30px] sm:text-[44px] lg:text-[56px] xl:text-[60px] font-medium tracking-[-0.03em] leading-[1.06] ${
                  isLight ? "text-slate-950" : "text-white"
                }`}
              >
                {titleLines.map((line, i) => (
                  <span key={i} className="block">
                    {line}
                  </span>
                ))}
              </h1>
            </div>
          </section>

          {/* ── Main Two-Column Legal Body + Sticky Right TOC ── */}
          <section className="relative z-10 w-full px-6 sm:px-10 lg:pl-[calc(8.333%+24px)] lg:pr-12 py-12 sm:py-16 lg:py-20">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
              {/* Left Editorial Prose Column */}
              <article className="lg:col-span-8 max-w-[680px]">
                <p
                  className={`text-[14px] mb-7 ${
                    isLight ? "text-slate-600" : "text-zinc-300"
                  }`}
                >
                  Last Modified: {lastModified}
                </p>

                {/* Mobile / Tablet Compact TOC */}
                <div
                  className={`lg:hidden mb-9 rounded-lg border p-4 ${
                    isLight
                      ? "bg-slate-50 border-slate-200"
                      : "bg-[#111216] border-white/[0.1]"
                  }`}
                >
                  <p
                    className={`text-[13px] font-semibold mb-3 ${
                      isLight ? "text-slate-900" : "text-white"
                    }`}
                  >
                    {tocTitle}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {tocItems.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => scrollToSection(item.id)}
                        className={`text-left text-[12.5px] py-1 transition-colors cursor-pointer ${
                          activeId === item.id
                            ? isLight
                              ? "text-slate-950 font-semibold"
                              : "text-white font-semibold"
                            : isLight
                              ? "text-slate-600 hover:text-slate-900"
                              : "text-zinc-400 hover:text-zinc-200"
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-8">{children}</div>
              </article>

              {/* Right Sticky Table of Contents (Desktop) */}
              <aside className="hidden lg:block lg:col-span-4 lg:sticky lg:top-24">
                <p
                  className={`text-[13.5px] font-semibold mb-4 tracking-tight ${
                    isLight ? "text-slate-900" : "text-white"
                  }`}
                >
                  {tocTitle}
                </p>

                <nav
                  aria-label="Table of contents"
                  className={`border-l ${
                    isLight ? "border-slate-200" : "border-white/[0.12]"
                  }`}
                >
                  {tocItems.map((item) => {
                    const isActive = activeId === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => scrollToSection(item.id)}
                        className={`block w-full text-left pl-4 py-1.5 text-[12.5px] leading-snug transition-colors -ml-[1px] border-l-2 cursor-pointer ${
                          isActive
                            ? isLight
                              ? "border-slate-950 text-slate-950 font-medium"
                              : "border-white text-white font-medium"
                            : isLight
                              ? "border-transparent text-slate-500 hover:text-slate-900"
                              : "border-transparent text-zinc-400 hover:text-zinc-200"
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </nav>
              </aside>
            </div>
          </section>
        </div>
      </div>

      <Footer />
    </div>
  );
}
