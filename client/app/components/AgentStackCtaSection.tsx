"use client";

import React from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { useTheme } from "./ThemeContext";
import {
  siAnthropic,
  siDjango,
  siDocker,
  siGithub,
  siGo,
  siMongodb,
  siNextdotjs,
  siNodedotjs,
  siPostgresql,
  siReact,
  siRedis,
  siRust,
  siTypescript,
  type SimpleIcon,
} from "simple-icons";

interface StackTile {
  id: string;
  label: string;
  desktopPos: string;
  renderIcon: (className?: string, isLight?: boolean) => React.ReactNode;
}

function SimpleIconGlyph({
  icon,
  color,
  className = "w-7 h-7",
}: {
  icon: SimpleIcon;
  color?: string;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill={color ?? `#${icon.hex}`}
      className={className}
      aria-hidden="true"
    >
      <path d={icon.path} />
    </svg>
  );
}

// Multi-color official Python mark (Blue #3776AB + Yellow #FFD43B)
function PythonFullColorLogo({ className = "w-7 h-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="pyBlue" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#387EB8" />
          <stop offset="100%" stopColor="#366994" />
        </linearGradient>
        <linearGradient id="pyYellow" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFE052" />
          <stop offset="100%" stopColor="#FFC331" />
        </linearGradient>
      </defs>
      <path
        fill="url(#pyBlue)"
        d="M11.914 0C5.82 0 6.2 2.656 6.2 2.656l.007 2.752h5.814v.826H3.9S0 5.789 0 11.969c0 6.18 3.403 5.96 3.403 5.96h2.032v-2.867s-.109-3.402 3.35-3.402h5.766s3.24.052 3.24-3.131V3.19S18.282 0 11.914 0zM8.708 1.85a1.045 1.045 0 1 1 0 2.09 1.045 1.045 0 0 1 0-2.09z"
      />
      <path
        fill="url(#pyYellow)"
        d="M12.086 24c6.094 0 5.714-2.656 5.714-2.656l-.007-2.752h-5.814v-.826h8.121S24 18.211 24 12.031c0-6.18-3.403-5.96-3.403-5.96h-2.032v2.867s.109 3.402-3.35 3.402H9.449s-3.24-.052-3.24 3.131v5.339S5.718 24 12.086 24zm3.206-1.85a1.045 1.045 0 1 1 0-2.09 1.045 1.045 0 0 1 0 2.09z"
      />
    </svg>
  );
}

// Multi-color official Vue.js mark (#41B883 + #35495E)
function VueFullColorLogo({ className = "w-7 h-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path fill="#41B883" d="M14.77 2.4L12 7.2 9.23 2.4H0l12 20.8L24 2.4h-9.23z" />
      <path fill="#35495E" d="M14.77 2.4L12 7.2 9.23 2.4H4.8L12 14.87 19.2 2.4h-4.43z" />
    </svg>
  );
}

// Multi-color official Bun mascot mark
function BunFullColorLogo({
  className = "w-7 h-7",
  isLight = false,
}: {
  className?: string;
  isLight?: boolean;
}) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        fill="#FBF0DF"
        stroke={isLight ? "#18181B" : "none"}
        strokeWidth={isLight ? "0.9" : undefined}
        d="M21.4 13.7c0 4.5-4.2 8.1-9.4 8.1s-9.4-3.6-9.4-8.1c0-3.2 2.1-6 5.2-7.3-.1-.9.3-1.9 1.1-2.5.9-.7 2.1-.7 3.1-.1 1-.6 2.2-.6 3.1.1.8.6 1.2 1.6 1.1 2.5 3.1 1.3 5.2 4.1 5.2 7.3z"
      />
      <ellipse cx="8.2" cy="13.8" rx="1.6" ry="1" fill="#F472B6" opacity="0.85" />
      <ellipse cx="15.8" cy="13.8" rx="1.6" ry="1" fill="#F472B6" opacity="0.85" />
      <circle cx="9.2" cy="11.8" r="1.2" fill="#18181B" />
      <circle cx="14.8" cy="11.8" r="1.2" fill="#18181B" />
      <circle cx="9.6" cy="11.4" r="0.38" fill="#FFFFFF" />
      <circle cx="15.2" cy="11.4" r="0.38" fill="#FFFFFF" />
      <path
        d="M10.7 13.5c.3.7 1 .9 1.3.9s1-.2 1.3-.9"
        fill="none"
        stroke="#18181B"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

// TypeScript official blue badge with crisp white TS cutout
function TypeScriptFullColorLogo({ className = "w-7 h-7" }: { className?: string }) {
  return (
    <span className={`relative inline-flex items-center justify-center ${className}`}>
      <span className="absolute inset-[2px] rounded-[3px] bg-white" aria-hidden="true" />
      <SimpleIconGlyph icon={siTypescript} color="#3178C6" className="relative w-full h-full" />
    </span>
  );
}

// Official OpenAI blossom glyph
function OpenAiLogo({
  color = "#FFFFFF",
  className = "w-7 h-7",
}: {
  color?: string;
  className?: string;
}) {
  return (
    <svg viewBox="0 0 24 24" fill={color} className={className} aria-hidden="true">
      <path d="M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z" />
    </svg>
  );
}

// Tight, balanced symmetrical constellation closely framing the centered headline & CTA
const STACK_TILES: StackTile[] = [
  // ── Top Center Crown ──
  {
    id: "anthropic",
    label: "Anthropic",
    desktopPos: "lg:top-[8%] lg:left-1/2 lg:-translate-x-1/2",
    renderIcon: (cls, isLight) => (
      <SimpleIconGlyph icon={siAnthropic} color={isLight ? "#191919" : "#E6DDD3"} className={cls} />
    ),
  },

  // ── Left Wing (Exact mirror of Right Wing) ──
  {
    id: "nodejs",
    label: "Node.js",
    desktopPos: "lg:top-[11%] lg:left-[5%]",
    renderIcon: (cls, isLight) => (
      <SimpleIconGlyph icon={siNodedotjs} color={isLight ? "#4D8E3E" : "#68A063"} className={cls} />
    ),
  },
  {
    id: "python",
    label: "Python",
    desktopPos: "lg:top-[15%] lg:left-[31%]",
    renderIcon: (cls) => <PythonFullColorLogo className={cls} />,
  },
  {
    id: "typescript",
    label: "TypeScript",
    desktopPos: "lg:top-[28%] lg:left-[12%]",
    renderIcon: (cls) => <TypeScriptFullColorLogo className={cls} />,
  },
  {
    id: "docker",
    label: "Docker",
    desktopPos: "lg:top-[46%] lg:left-[5%]",
    renderIcon: (cls, isLight) => (
      <SimpleIconGlyph icon={siDocker} color={isLight ? "#2496ED" : "#38BDF8"} className={cls} />
    ),
  },
  {
    id: "rust",
    label: "Rust",
    desktopPos: "lg:bottom-[24%] lg:left-[12%]",
    renderIcon: (cls, isLight) => (
      <SimpleIconGlyph icon={siRust} color={isLight ? "#EA580C" : "#FB923C"} className={cls} />
    ),
  },
  {
    id: "vue",
    label: "Vue.js",
    desktopPos: "lg:bottom-[10%] lg:left-[5%]",
    renderIcon: (cls) => <VueFullColorLogo className={cls} />,
  },
  {
    id: "bun",
    label: "Bun",
    desktopPos: "lg:bottom-[8%] lg:left-[23%]",
    renderIcon: (cls, isLight) => <BunFullColorLogo className={cls} isLight={isLight} />,
  },
  {
    id: "openai",
    label: "OpenAI",
    desktopPos: "lg:bottom-[11%] lg:left-[38%]",
    renderIcon: (cls, isLight) => (
      <OpenAiLogo color={isLight ? "#000000" : "#FFFFFF"} className={cls} />
    ),
  },

  // ── Right Wing (Exact mirror of Left Wing) ──
  {
    id: "go",
    label: "Go",
    desktopPos: "lg:top-[11%] lg:right-[5%]",
    renderIcon: (cls, isLight) => (
      <SimpleIconGlyph icon={siGo} color={isLight ? "#0093B8" : "#22D3EE"} className={cls} />
    ),
  },
  {
    id: "nextjs",
    label: "Next.js",
    desktopPos: "lg:top-[15%] lg:right-[31%]",
    renderIcon: (cls, isLight) => (
      <SimpleIconGlyph icon={siNextdotjs} color={isLight ? "#000000" : "#FFFFFF"} className={cls} />
    ),
  },
  {
    id: "github",
    label: "GitHub",
    desktopPos: "lg:top-[28%] lg:right-[12%]",
    renderIcon: (cls, isLight) => (
      <SimpleIconGlyph icon={siGithub} color={isLight ? "#181717" : "#FFFFFF"} className={cls} />
    ),
  },
  {
    id: "django",
    label: "Django",
    desktopPos: "lg:top-[46%] lg:right-[5%]",
    renderIcon: (cls, isLight) => (
      <SimpleIconGlyph icon={siDjango} color={isLight ? "#092E20" : "#34D399"} className={cls} />
    ),
  },
  {
    id: "redis",
    label: "Redis",
    desktopPos: "lg:bottom-[24%] lg:right-[12%]",
    renderIcon: (cls, isLight) => (
      <SimpleIconGlyph icon={siRedis} color={isLight ? "#DC2626" : "#F87171"} className={cls} />
    ),
  },
  {
    id: "mongodb",
    label: "MongoDB",
    desktopPos: "lg:bottom-[10%] lg:right-[5%]",
    renderIcon: (cls, isLight) => (
      <SimpleIconGlyph icon={siMongodb} color={isLight ? "#16A34A" : "#4ADE80"} className={cls} />
    ),
  },
  {
    id: "postgresql",
    label: "PostgreSQL",
    desktopPos: "lg:bottom-[8%] lg:right-[23%]",
    renderIcon: (cls, isLight) => (
      <SimpleIconGlyph icon={siPostgresql} color={isLight ? "#2563EB" : "#60A5FA"} className={cls} />
    ),
  },
  {
    id: "react",
    label: "React",
    desktopPos: "lg:bottom-[11%] lg:right-[38%]",
    renderIcon: (cls, isLight) => (
      <SimpleIconGlyph icon={siReact} color={isLight ? "#0284C7" : "#61DAFB"} className={cls} />
    ),
  },
];

export default function AgentStackCtaSection() {
  const { isLight } = useTheme();
  return (
    <section className="relative w-full bg-[#111111] overflow-hidden">
      {/* ── Background Matrix Grid matching homepage ── */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#1f1f2820_1px,transparent_1px),linear-gradient(to_bottom,#1f1f2820_1px,transparent_1px)] bg-[size:76px_76px] pointer-events-none z-0" />

      {/* ── Emerald Volumetric Bottom Glow with Textured Grain (Low & Very Light) ── */}
      <div
        className="absolute inset-x-0 bottom-0 h-[48%] pointer-events-none z-0 overflow-hidden"
        style={{
          maskImage:
            "linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.3) 42%, rgba(0,0,0,0.8) 78%, black 100%)",
          WebkitMaskImage:
            "linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.3) 42%, rgba(0,0,0,0.8) 78%, black 100%)",
        }}
        aria-hidden="true"
      >
        {/* Base Wide Emerald Horizon Glow */}
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 85% 75% at 50% 108%, rgba(0, 229, 153, 0.14) 0%, rgba(16, 185, 129, 0.09) 38%, rgba(6, 78, 59, 0.07) 68%, transparent 100%)",
          }}
        />

        {/* Left Sweeping Volumetric Ray */}
        <div
          className="absolute -bottom-28 left-[18%] sm:left-[24%] w-[400px] sm:w-[500px] h-[260px] -rotate-[22deg] blur-[60px] opacity-65"
          style={{
            background:
              "radial-gradient(ellipse 60% 80% at 50% 75%, rgba(0, 229, 153, 0.14) 0%, rgba(5, 150, 105, 0.09) 50%, transparent 100%)",
          }}
        />

        {/* Right Sweeping Volumetric Ray */}
        <div
          className="absolute -bottom-28 right-[16%] sm:right-[22%] w-[420px] sm:w-[520px] h-[270px] rotate-[20deg] blur-[62px] opacity-65"
          style={{
            background:
              "radial-gradient(ellipse 60% 80% at 50% 75%, rgba(52, 211, 153, 0.13) 0%, rgba(16, 185, 129, 0.08) 52%, transparent 100%)",
          }}
        />

        {/* Center Highlight Core */}
        <div
          className="absolute -bottom-16 left-1/2 -translate-x-1/2 w-[480px] sm:w-[620px] h-[160px] blur-[52px] opacity-70"
          style={{
            background:
              "radial-gradient(ellipse 70% 80% at 50% 90%, rgba(110, 231, 183, 0.10) 0%, rgba(0, 229, 153, 0.09) 48%, transparent 100%)",
          }}
        />

        {/* Stippled Film Grain Texture Overlay */}
        {!isLight && (
          <div
            className="absolute inset-0 opacity-[0.12] mix-blend-overlay"
            style={{
              backgroundImage:
                "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='1'/%3E%3C/svg%3E\")",
            }}
          />
        )}
      </div>

      <div className="relative z-10 max-w-[1120px] mx-auto px-5 sm:px-8 lg:px-10 py-16 sm:py-20 lg:py-0 lg:min-h-[520px] xl:min-h-[550px] flex flex-col items-center justify-center">
        {/* ── DESKTOP SYMMETRICAL BORDERLESS LOGO CONSTELLATION (lg+) ── */}
        <div className="hidden lg:block absolute inset-0 pointer-events-none" aria-hidden="true">
          {STACK_TILES.map((tile) => (
            <div
              key={tile.id}
              className={`absolute ${tile.desktopPos} pointer-events-auto group flex flex-col items-center`}
            >
              <div
                className={`p-1.5 opacity-95 group-hover:opacity-100 group-hover:scale-110 transition-all duration-150 ${
                  isLight
                    ? "drop-shadow-[0_4px_10px_rgba(15,23,42,0.12)]"
                    : "drop-shadow-[0_4px_14px_rgba(0,0,0,0.85)]"
                }`}
              >
                {tile.renderIcon("w-8 h-8 xl:w-9 xl:h-9", isLight)}
              </div>
              <span className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150 absolute -bottom-5 left-1/2 -translate-x-1/2 whitespace-nowrap px-2 py-0.5 rounded bg-[#181a24] border border-white/[0.1] text-[10px] font-mono text-zinc-200 shadow-md">
                {tile.label}
              </span>
            </div>
          ))}
        </div>

        {/* ── CENTERPIECE: Single-Line Headline + Subtext + Clean CTA ── */}
        <div className="relative z-20 flex flex-col items-center text-center max-w-[720px] mx-auto px-2">
          <h2 className="font-heading text-[28px] sm:text-[36px] md:text-[42px] lg:text-[40px] xl:text-[46px] font-semibold text-white tracking-[-0.03em] leading-[1.12] mb-3.5">
            Built by you, or your agents<span className="text-[#00e599]">.</span>
          </h2>

          <p className="text-[14.5px] sm:text-[16px] text-zinc-400 font-normal leading-[1.6] max-w-[440px] mb-7">
            Start building with Deployra across any stack — with autonomous telemetry, instant rollbacks, and zero surprises.
          </p>

          <Link
            href="/register"
            className="inline-flex items-center justify-center gap-2 bg-white hover:bg-zinc-200 text-black font-semibold text-[14px] sm:text-[15px] px-7 py-3 rounded-full transition-colors shadow-[0_8px_24px_-6px_rgba(255,255,255,0.2)] group"
          >
            <span>Deploy your app for free</span>
            <ChevronRight className="w-4 h-4 text-zinc-600 group-hover:translate-x-0.5 transition-transform" />
          </Link>
        </div>

        {/* ── MOBILE / TABLET RESPONSIVE BORDERLESS STACK GRID (< lg) ── */}
        <div className="lg:hidden mt-12 w-full max-w-[540px]">
          <div className="grid grid-cols-4 sm:grid-cols-6 gap-5 justify-items-center">
            {STACK_TILES.slice(0, 12).map((tile) => (
              <div
                key={tile.id}
                title={tile.label}
                className={`flex items-center justify-center p-1 opacity-85 ${
                  isLight
                    ? "drop-shadow-[0_3px_8px_rgba(15,23,42,0.12)]"
                    : "drop-shadow-[0_4px_12px_rgba(0,0,0,0.6)]"
                }`}
              >
                {tile.renderIcon("w-7 h-7 sm:w-8 sm:h-8", isLight)}
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
