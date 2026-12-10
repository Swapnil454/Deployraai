"use client";

import React from "react";
import Link from "next/link";

interface AuthShellProps {
  title: string;
  cornerVariant: "register" | "login";
  legalPrefix?: string;
  children: React.ReactNode;
}

const CELL = 38;

// Stepped square-tile coordinates (col, row) for the decorative corner grids
const CORNER_CELLS: Array<[number, number, number?]> = [
  [0, 0, 1],
  [1, 0, 1],
  [2, 0, 0.9],
  [3, 0, 0.8],
  [4, 0, 0.7],
  [5, 0, 0.6],
  [6, 0, 0.45],
  [7, 0, 0.3],
  [0, 1, 1],
  [1, 1, 0.95],
  [2, 1, 0.85],
  [3, 1, 0.75],
  [4, 1, 0.6],
  [5, 1, 0.4],
  [0, 2, 0.95],
  [1, 2, 0.9],
  [2, 2, 0.75],
  [3, 2, 0.6],
  [4, 2, 0.35],
  [0, 3, 0.9],
  [1, 3, 0.8],
  [2, 3, 0.65],
  [3, 3, 0.45],
  [6, 2, 0.35],
  [0, 4, 0.8],
  [1, 4, 0.7],
  [2, 4, 0.5],
  [4, 4, 0.3],
  [0, 5, 0.65],
  [1, 5, 0.5],
  [2, 5, 0.3],
  [0, 6, 0.5],
  [1, 6, 0.35],
  [0, 7, 0.35],
];

function CornerPixelGrid({
  position,
}: {
  position: "top-right" | "bottom-left" | "top-left" | "bottom-right";
}) {
  const width = CELL * 8 + 2;
  const height = CELL * 8 + 2;

  const transformClass =
    position === "top-right"
      ? "top-0 right-0"
      : position === "bottom-left"
        ? "bottom-0 left-0 rotate-180"
        : position === "top-left"
          ? "top-0 left-0 -scale-x-100"
          : "bottom-0 right-0 -scale-y-100";

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      fill="none"
      aria-hidden="true"
      className={`pointer-events-none fixed ${transformClass} opacity-90 select-none`}
    >
      {CORNER_CELLS.map(([col, row, alpha = 1], idx) => {
        // Coordinates anchored to top-right inside SVG: x from right edge, y from top edge
        const x = width - (col + 1) * CELL - 1;
        const y = row * CELL + 1;
        return (
          <rect
            key={idx}
            x={x}
            y={y}
            width={CELL}
            height={CELL}
            fill={idx === 23 || idx === 27 ? "rgba(255,255,255,0.018)" : "transparent"}
            stroke={`rgba(255, 255, 255, ${(0.095 * alpha).toFixed(3)})`}
            strokeWidth="1"
          />
        );
      })}
    </svg>
  );
}

export default function AuthShell({
  title,
  cornerVariant,
  legalPrefix = "By continuing, you agree to our",
  children,
}: AuthShellProps) {
  return (
    <div
      suppressHydrationWarning
      className="min-h-screen w-full bg-[#09090b] text-white flex flex-col justify-between px-4 py-8 relative overflow-hidden font-sans"
    >
      {/* Decorative stepped square-grid corners */}
      {cornerVariant === "register" ? (
        <>
          <CornerPixelGrid position="top-right" />
          <CornerPixelGrid position="bottom-left" />
        </>
      ) : (
        <>
          <CornerPixelGrid position="top-left" />
          <CornerPixelGrid position="bottom-right" />
        </>
      )}

      {/* Top spacer for vertical centering */}
      <div className="h-6 sm:h-10 shrink-0" />

      {/* Centered Auth Column */}
      <main className="relative z-10 w-full max-w-[356px] mx-auto flex flex-col items-center">
        <Link
          href="/"
          aria-label="Deployra Home"
          className="mb-5 inline-flex items-center justify-center hover:opacity-90 transition-opacity"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/deployra-icon.png"
            alt="Deployra"
            className="h-8 w-auto object-contain"
          />
        </Link>

        <h1 className="text-[26px] sm:text-[28px] font-medium tracking-[-0.02em] text-white text-center mb-7">
          {title}
        </h1>

        <div className="w-full">{children}</div>
      </main>

      {/* Bottom Legal Footer */}
      <footer className="relative z-10 pt-10 pb-1 text-center text-[11.5px] text-zinc-500 leading-relaxed">
        <p>
          {legalPrefix}{" "}
          <Link
            href="/terms"
            className="underline underline-offset-2 text-zinc-400 hover:text-zinc-200 transition-colors"
          >
            terms of service
          </Link>{" "}
          and{" "}
          <Link
            href="/privacy"
            className="underline underline-offset-2 text-zinc-400 hover:text-zinc-200 transition-colors"
          >
            privacy policy
          </Link>
          .
        </p>
      </footer>
    </div>
  );
}
