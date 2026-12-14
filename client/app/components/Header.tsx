"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import DeployraLogo from "./DeployraLogo";

export default function Header() {
  const [user, setUser] = useState<Record<string, unknown> | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const pathname = usePathname();

  const isStandalonePage =
    pathname.startsWith("/dashboard") ||
    pathname.startsWith("/login") ||
    pathname.startsWith("/register") ||
    pathname.startsWith("/signup") ||
    pathname.startsWith("/status-page") ||
    pathname.startsWith("/admin") ||
    pathname === "/docs" ||
    pathname.startsWith("/docs/");

  useEffect(() => {
    if (isStandalonePage) return;
    const fetchUser = async () => {
      try {
        const response = await fetch(
          `${process.env.NEXT_PUBLIC_API_URL || ""}/api/auth/me`,
          { credentials: "include" }
        );
        if (response.ok) {
          const userData = await response.json();
          setUser(userData);
        }
      } catch {
        // Silently fail if not logged in
      }
    };
    fetchUser();
  }, [isStandalonePage]);

  const handleLogout = async () => {
    try {
      await fetch(
        `${process.env.NEXT_PUBLIC_API_URL || ""}/api/auth/logout`,
        {
          method: "POST",
          credentials: "include",
        }
      );
      setUser(null);
      window.location.href = "/";
    } catch (error) {
      console.error("Logout failed", error);
    }
  };

  // Hide header on dashboard and dedicated standalone pages
  if (isStandalonePage) {
    return null;
  }

  const navLinks = [
    { label: "Product", href: "/product" },
    { label: "Developers", href: "/docs" },
    { label: "Resources", href: "/pricing" },
    { label: "Pricing", href: "/pricing" },
    { label: "Company", href: "/about" },
  ];

  return (
    <>
      {/* ── Top Announcement Banner (Scrolls away with page naturally) ─── */}
      <div className="home-theme-root w-full">
        <div className="w-full bg-[#011910] py-2 sm:py-2.5 px-4 text-center text-[13px] text-white/95 tracking-normal select-none relative z-40">
          <span>Monitor your software, APIs &amp; servers with instant alerts and live status pages — free to start. </span>
          <Link
            href={user ? "/dashboard/uptime-cron" : "/register"}
            className="underline hover:text-white transition-colors ml-1 font-medium underline-offset-2"
          >
            Start monitoring &rarr;
          </Link>
        </div>
      </div>

      {/* ── Main Navigation Bar (Sticks to top of screen on scroll) ── */}
      <header className="home-theme-root sticky top-0 z-50 w-full bg-[#111111] font-sans select-none">
        <nav className="w-full h-[68px] bg-[#111111] border-b border-zinc-800/70 flex items-center justify-between pl-6 sm:pl-8 pr-0">
        {/* Left Section: Logo + Navigation Links */}
        <div className="flex items-center gap-8 lg:gap-11 h-full">
          {/* Deployra Brand Logo */}
          <Link
            href="/"
            className="flex items-center py-2 transition-opacity hover:opacity-90 flex-shrink-0"
          >
            <DeployraLogo size="md" />
          </Link>

          {/* Desktop Nav Links */}
          <div className="hidden md:flex items-center gap-7 lg:gap-9 text-[15.5px] text-zinc-300 font-normal">
            {navLinks.map((link) => (
              <Link
                key={link.label}
                href={link.href}
                className="hover:text-white transition-colors"
              >
                {link.label}
              </Link>
            ))}
          </div>
        </div>

        {/* Right Section: Migrate link & Full-Height White Block CTA */}
        <div className="flex items-center h-full">
          <div className="hidden md:flex items-center gap-6 lg:gap-8 text-[15.5px] mr-6 lg:mr-8">
            <Link
              href="/"
              className="text-zinc-300 hover:text-white font-normal transition-colors whitespace-nowrap"
            >
              Migrate to Deployra
            </Link>
          </div>

          {/* White Full-Height Block CTA Button touching the right edge */}
          {user ? (
            <Link
              href="/dashboard"
              className="h-full bg-white text-black font-normal text-[15.5px] px-6 lg:px-8 flex items-center justify-center transition-colors hover:bg-zinc-100 active:bg-zinc-200 whitespace-nowrap border-l border-zinc-200/20"
            >
              Dashboard
            </Link>
          ) : (
            <Link
              href="/register"
              className="h-full bg-white text-black font-normal text-[15.5px] px-8 lg:px-10 flex items-center justify-center transition-colors hover:bg-zinc-100 active:bg-zinc-200 whitespace-nowrap border-l border-zinc-200/20"
            >
              Get started
            </Link>
          )}

          {/* Mobile Menu Hamburger */}
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="md:hidden text-zinc-400 hover:text-white p-2 mr-4 ml-1"
            aria-label="Toggle Navigation"
          >
            {mobileMenuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
        </div>
      </nav>

      {/* ── Mobile Navigation Dropdown ────────────────────────────── */}
      {mobileMenuOpen && (
        <div className="md:hidden bg-zinc-950 border-b border-zinc-800 px-6 py-5 flex flex-col gap-4 text-sm text-zinc-300 animate-in slide-in-from-top-2 duration-200">
          {navLinks.map((link) => (
            <Link
              key={link.label}
              href={link.href}
              onClick={() => setMobileMenuOpen(false)}
              className="hover:text-white transition-colors py-1 text-base font-normal"
            >
              {link.label}
            </Link>
          ))}
          <div className="border-t border-zinc-800 pt-4 flex flex-col gap-3">
            <Link
              href="/"
              onClick={() => setMobileMenuOpen(false)}
              className="hover:text-white transition-colors py-1 text-base"
            >
              Migrate to Deployra
            </Link>
            {user ? (
              <>
                <Link
                  href="/dashboard"
                  onClick={() => setMobileMenuOpen(false)}
                  className="hover:text-white transition-colors py-1 text-base"
                >
                  Dashboard
                </Link>
                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    handleLogout();
                  }}
                  className="text-left text-zinc-400 hover:text-white py-1 text-base"
                >
                  Sign out
                </button>
              </>
            ) : (
              <Link
                href="/login"
                onClick={() => setMobileMenuOpen(false)}
                className="hover:text-white transition-colors py-1 text-base"
              >
                Sign in
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
    </>
  );
}
