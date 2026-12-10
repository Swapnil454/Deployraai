"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpen,
  Cloud,
  GitBranch,
  Layers,
  Menu,
  Server,
  Triangle,
  X,
  Zap,
} from "lucide-react";
import Footer from "../../components/Footer";
import { useTheme } from "../../components/ThemeContext";

interface NavItem {
  name: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  exact?: boolean;
}

const OVERVIEW_ITEMS: NavItem[] = [
  { name: "Introduction", href: "/docs/integrations", icon: BookOpen, exact: true },
];

const PROVIDER_ITEMS: NavItem[] = [
  { name: "GitHub", href: "/docs/integrations/github", icon: GitBranch },
  { name: "Vercel", href: "/docs/integrations/vercel", icon: Triangle },
  { name: "Render", href: "/docs/integrations/render", icon: Layers },
  { name: "Netlify", href: "/docs/integrations/netlify", icon: Zap },
  { name: "Railway", href: "/docs/integrations/railway", icon: Server },
  { name: "Cloudflare", href: "/docs/integrations/cloudflare", icon: Cloud },
];

export default function IntegrationsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const { isLight } = useTheme();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const renderNavLink = (item: NavItem) => {
    const isActive = item.exact
      ? pathname === item.href
      : pathname.startsWith(item.href);
    const Icon = item.icon;

    return (
      <Link
        key={item.href}
        href={item.href}
        onClick={() => setMobileNavOpen(false)}
        className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13.5px] transition-colors ${
          isActive
            ? isLight
              ? "bg-slate-200/70 text-slate-950 font-medium"
              : "bg-white/[0.08] text-white font-medium"
            : isLight
              ? "text-slate-600 hover:bg-slate-200/40 hover:text-slate-950"
              : "text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100"
        }`}
      >
        <Icon
          className={`h-4 w-4 shrink-0 ${
            isActive
              ? isLight
                ? "text-slate-950"
                : "text-white"
              : isLight
                ? "text-slate-400"
                : "text-zinc-500"
          }`}
        />
        <span className="truncate">{item.name}</span>
      </Link>
    );
  };

  const sidebarContent = (
    <div className="flex flex-col h-full">
      {/* Sidebar Header */}
      <div
        className={`px-5 py-4 border-b ${
          isLight ? "border-slate-200/80" : "border-white/[0.07]"
        }`}
      >
        <span
          className={`text-[14px] font-semibold tracking-tight ${
            isLight ? "text-slate-950" : "text-white"
          }`}
        >
          Integrations
        </span>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-6">
        <div>
          <p
            className={`px-3 mb-1.5 text-[11px] font-medium uppercase tracking-wider ${
              isLight ? "text-slate-400" : "text-zinc-500"
            }`}
          >
            Overview
          </p>
          <div className="space-y-0.5">{OVERVIEW_ITEMS.map(renderNavLink)}</div>
        </div>

        <div>
          <p
            className={`px-3 mb-1.5 text-[11px] font-medium uppercase tracking-wider ${
              isLight ? "text-slate-400" : "text-zinc-500"
            }`}
          >
            Providers
          </p>
          <div className="space-y-0.5">{PROVIDER_ITEMS.map(renderNavLink)}</div>
        </div>
      </nav>
    </div>
  );

  return (
    <div
      className={`min-h-[calc(100vh-68px)] flex flex-col font-sans transition-colors ${
        isLight
          ? "bg-white text-slate-900"
          : "bg-[#08090c] text-zinc-300"
      }`}
    >
      <div className="flex flex-col lg:flex-row flex-1">
        {/* Mobile Sub-Header */}
        <div
          className={`lg:hidden flex items-center justify-between px-4 py-3 border-b sticky top-[68px] z-30 backdrop-blur-md ${
            isLight
              ? "bg-white/95 border-slate-200 text-slate-900"
              : "bg-[#0b0c10]/95 border-white/[0.08] text-white"
          }`}
        >
          <div className="flex items-center gap-2 text-[14px] font-semibold">
            <BookOpen
              className={`w-4 h-4 ${isLight ? "text-slate-900" : "text-white"}`}
            />
            <span>Integrations Hub</span>
          </div>
          <button
            type="button"
            onClick={() => setMobileNavOpen((prev) => !prev)}
            aria-label="Toggle documentation navigation"
            className={`p-2 rounded-lg border cursor-pointer ${
              isLight
                ? "border-slate-200 text-slate-700 hover:bg-slate-100"
                : "border-white/[0.1] text-zinc-300 hover:bg-white/[0.05]"
            }`}
          >
            {mobileNavOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>

        {/* Mobile Drawer */}
        {mobileNavOpen && (
          <div
            className={`lg:hidden border-b z-20 ${
              isLight
                ? "bg-slate-50 border-slate-200"
                : "bg-[#0c0d12] border-white/[0.08]"
            }`}
          >
            {sidebarContent}
          </div>
        )}

        {/* Desktop Sticky Sidebar */}
        <aside
          className={`hidden lg:flex lg:flex-col w-64 shrink-0 border-r lg:sticky lg:top-[68px] lg:h-[calc(100vh-68px)] z-20 ${
            isLight
              ? "bg-[#fafafa] border-slate-200/80"
              : "bg-[#0a0b0f] border-white/[0.07]"
          }`}
        >
          {sidebarContent}
        </aside>

        {/* Main Documentation Content Area */}
        <main className="flex-1 relative">
          <div className="max-w-[820px] mx-auto px-5 sm:px-8 md:px-12 py-10 sm:py-12 relative z-10">
            {children}
          </div>
        </main>
      </div>

      {/* Site Footer */}
      <div className="home-theme-root">
        <Footer />
      </div>
    </div>
  );
}
