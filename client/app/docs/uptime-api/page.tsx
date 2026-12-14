"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { ArrowLeft, Bot, Key, Shield, Terminal, Webhook } from "lucide-react";
import { DocsIntegrationsFrame } from "@/components/docs/DocsPortalShell";
import { useTheme } from "@/app/components/ThemeContext";

const noopSubscribe = () => () => {};

export default function UptimeApiDocsPage() {
  const { isLight } = useTheme();
  const clientOrigin = useSyncExternalStore(
    noopSubscribe,
    () => window.location.origin,
    () => "https://your-domain.com"
  );
  const origin = process.env.NEXT_PUBLIC_API_URL || clientOrigin;
  const apiBase = `${origin.replace(/\/+$/, "")}/api/uptime-cron/external`;

  return (
    <DocsIntegrationsFrame>
      <div className="space-y-8">
        <div className={`border-b pb-6 ${isLight ? "border-slate-200" : "border-zinc-800"}`}>
          <Link
            href="/dashboard/uptime-cron/integrations"
            className={`mb-4 inline-flex items-center gap-2 text-[14px] font-medium ${
              isLight ? "text-slate-600 hover:text-slate-950" : "text-zinc-400 hover:text-white"
            }`}
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Uptime Integrations &amp; API
          </Link>
          <p className={`text-[13px] font-bold uppercase tracking-widest ${isLight ? "text-sky-700" : "text-sky-400"}`}>
            Developer API &amp; MCP Reference
          </p>
          <h1 className={`mt-2 text-[36px] sm:text-[42px] font-bold tracking-tight leading-tight ${isLight ? "text-slate-950" : "text-white"}`}>
            Deployra Uptime API &amp; MCP
          </h1>
          <p className={`mt-3 text-[18px] leading-relaxed ${isLight ? "text-slate-700" : "text-zinc-300"}`}>
            Programmatically inspect monitors, query downtime incidents, toggle pause states, and connect AI agents over Streamable HTTP MCP.
          </p>
        </div>

        {/* Authentication & Key Scopes */}
        <section id="auth-scopes" data-toc-heading="Authentication & Key Scopes" className={`scroll-mt-24 space-y-4 rounded-2xl border p-6 ${isLight ? "border-slate-200 bg-slate-50" : "border-zinc-800 bg-[#0e0e12]"}`}>
          <h2 className={`flex items-center gap-2.5 text-[20px] font-semibold ${isLight ? "text-slate-950" : "text-white"}`}>
            <Key className="h-5 w-5 text-sky-400" />
            Authentication &amp; Key Scopes
          </h2>
          <p className={`text-[16px] leading-relaxed ${isLight ? "text-slate-700" : "text-zinc-300"}`}>
            Pass any generated token (<code className="font-mono text-sky-400">dpr_up_...</code>) via{" "}
            <code className="font-mono">X-API-Key: &lt;key&gt;</code> or{" "}
            <code className="font-mono">Authorization: Bearer &lt;key&gt;</code>.
          </p>
          <div className="grid gap-3.5 pt-2 sm:grid-cols-3">
            {[
              { scope: "main", badge: "text-emerald-400", desc: "Full read + write access across all monitors in your workspace." },
              { scope: "readonly", badge: "text-sky-400", desc: "Read-only access to monitors, checks, and incidents across the workspace." },
              { scope: "monitor", badge: "text-amber-400", desc: "Read-only access strictly scoped to one monitor ID." },
            ].map((item) => (
              <div key={item.scope} className={`rounded-xl border p-4 ${isLight ? "border-slate-200 bg-white" : "border-zinc-800 bg-[#141418]"}`}>
                <p className={`text-[13.5px] font-bold uppercase ${item.badge}`}>{item.scope}</p>
                <p className={`mt-1.5 text-[14.5px] leading-relaxed ${isLight ? "text-slate-600" : "text-zinc-300"}`}>
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* REST API Endpoints */}
        <section id="rest-endpoints" data-toc-heading="REST Endpoints" className={`scroll-mt-24 space-y-4 rounded-2xl border p-6 ${isLight ? "border-slate-200 bg-slate-50" : "border-zinc-800 bg-[#0e0e12]"}`}>
          <h2 className={`flex items-center gap-2.5 text-[20px] font-semibold ${isLight ? "text-slate-950" : "text-white"}`}>
            <Terminal className="h-5 w-5 text-emerald-400" />
            REST Endpoints
          </h2>
          <div className="space-y-3">
            {[
              { method: "GET", path: "/monitors", scope: "main, readonly, monitor", desc: "List accessible monitors and current status." },
              { method: "GET", path: "/monitors/:monitorId", scope: "main, readonly, monitor", desc: "Get monitor details + latest 20 checks + latest 10 incidents." },
              { method: "GET", path: "/incidents?status=open|resolved", scope: "main, readonly, monitor", desc: "List recent downtime incidents." },
              { method: "POST", path: "/monitors", scope: "main only", desc: "Create a new monitor (requires valid payload e.g. url, interval_seconds)." },
              { method: "PATCH", path: "/monitors/:monitorId/pause", scope: "main only", desc: "Pause or resume a monitor ({ paused: true|false })." },
              { method: "DELETE", path: "/monitors/:monitorId", scope: "main only", desc: "Delete a monitor from the workspace." },
            ].map((ep) => (
              <div
                key={`${ep.method}-${ep.path}`}
                className={`flex flex-col justify-between gap-2 rounded-xl border px-4 py-3.5 sm:flex-row sm:items-center ${
                  isLight ? "border-slate-200 bg-white" : "border-zinc-800 bg-[#141418]"
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2.5 font-mono text-[14px]">
                    <span className={`rounded border px-2 py-0.5 font-semibold ${isLight ? "border-slate-200 bg-slate-100 text-slate-900" : "border-zinc-700 bg-[#1d1d26] text-white"}`}>
                      {ep.method}
                    </span>
                    <span className={isLight ? "text-slate-900" : "text-zinc-100"}>{ep.path}</span>
                  </div>
                  <p className={`text-[14px] ${isLight ? "text-slate-600" : "text-zinc-300"}`}>{ep.desc}</p>
                </div>
                <span className={`shrink-0 rounded-md border px-2.5 py-1 text-[12.5px] font-medium ${isLight ? "border-slate-200 bg-slate-100 text-slate-700" : "border-zinc-700 bg-[#18181f] text-zinc-300"}`}>
                  {ep.scope}
                </span>
              </div>
            ))}
          </div>

          <pre className={`overflow-x-auto rounded-xl border p-4 font-mono text-[14px] leading-relaxed ${isLight ? "border-slate-200 bg-white text-slate-800" : "border-zinc-800 bg-[#050507] text-zinc-100"}`}>
{`curl -H "X-API-Key: dpr_up_YOUR_KEY" \\
  ${apiBase}/monitors`}
          </pre>
        </section>

        {/* MCP Endpoint */}
        <section id="mcp-endpoint" data-toc-heading="MCP Server (Streamable HTTP)" className={`scroll-mt-24 space-y-4 rounded-2xl border p-6 ${isLight ? "border-slate-200 bg-slate-50" : "border-zinc-800 bg-[#0e0e12]"}`}>
          <h2 className={`flex items-center gap-2.5 text-[20px] font-semibold ${isLight ? "text-slate-950" : "text-white"}`}>
            <Bot className="h-5 w-5 text-violet-400" />
            MCP Server Endpoint (Streamable HTTP)
          </h2>
          <p className={`text-[15.5px] leading-relaxed ${isLight ? "text-slate-700" : "text-zinc-300"}`}>
            Connect AI agents directly to <code className="font-mono text-sky-400">{apiBase}/mcp</code> via JSON-RPC 2.0.
            Available tools: <code className="font-mono">list_monitors</code>,{" "}
            <code className="font-mono">get_monitor_details</code>,{" "}
            <code className="font-mono">list_incidents</code>, and (for <code className="font-mono">main</code> keys){" "}
            <code className="font-mono">create_monitor</code> &amp; <code className="font-mono">pause_monitor</code>.
          </p>
          <pre className={`overflow-x-auto rounded-xl border p-4 font-mono text-[14px] leading-relaxed ${isLight ? "border-slate-200 bg-white text-slate-800" : "border-zinc-800 bg-[#050507] text-zinc-100"}`}>
{`{
  "mcpServers": {
    "deployra-uptime": {
      "url": "${apiBase}/mcp",
      "headers": {
        "X-API-Key": "dpr_up_YOUR_KEY"
      }
    }
  }
}`}
          </pre>
        </section>

        {/* Webhook Signature Verification */}
        <section id="webhook-signatures" data-toc-heading="Webhook HMAC Signatures" className={`scroll-mt-24 space-y-3 rounded-2xl border p-6 ${isLight ? "border-slate-200 bg-slate-50" : "border-zinc-800 bg-[#0e0e12]"}`}>
          <h2 className={`flex items-center gap-2.5 text-[20px] font-semibold ${isLight ? "text-slate-950" : "text-white"}`}>
            <Webhook className="h-5 w-5 text-amber-400" />
            Webhook Signatures (<Shield className="inline h-4 w-4" /> HMAC-SHA256)
          </h2>
          <p className={`text-[15.5px] leading-relaxed ${isLight ? "text-slate-700" : "text-zinc-300"}`}>
            When a Signing Secret is configured on a Webhook integration, Deployra signs the exact raw JSON body using{" "}
            <code className="font-mono text-sky-400">X-Deployra-Signature: sha256=&lt;hex&gt;</code>.
          </p>
        </section>
      </div>
    </DocsIntegrationsFrame>
  );
}
