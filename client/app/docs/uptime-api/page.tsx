"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { ArrowLeft, Bot, Key, Shield, Terminal, Webhook } from "lucide-react";

const noopSubscribe = () => () => {};

export default function UptimeApiDocsPage() {
  const clientOrigin = useSyncExternalStore(
    noopSubscribe,
    () => window.location.origin,
    () => "https://your-domain.com"
  );
  const origin = process.env.NEXT_PUBLIC_API_URL || clientOrigin;
  const apiBase = `${origin.replace(/\/+$/, "")}/api/uptime-cron/external`;

  return (
    <main className="min-h-screen bg-[#09090b] px-6 py-10 text-zinc-100 lg:px-10">
      <div className="mx-auto max-w-4xl space-y-8">
        <div className="border-b border-[#1f2026] pb-6">
          <Link
            href="/dashboard/uptime-cron/integrations"
            className="mb-4 inline-flex items-center gap-1.5 text-[12.5px] text-zinc-400 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Integrations &amp; API
          </Link>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-zinc-500">
            Developer API &amp; MCP Reference
          </p>
          <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-white">
            Deployra Uptime API &amp; MCP Documentation
          </h1>
          <p className="mt-2 text-[13.5px] text-zinc-400">
            Programmatically inspect monitors, query incidents, toggle pause states, and connect AI agents via Streamable HTTP MCP.
          </p>
        </div>

        {/* Authentication & Key Scopes */}
        <section className="space-y-3 rounded-xl border border-[#1d1f26] bg-[#0c0d11] p-6">
          <h2 className="flex items-center gap-2 text-[15px] font-semibold text-white">
            <Key className="h-4 w-4 text-zinc-300" />
            Authentication &amp; Key Scopes
          </h2>
          <p className="text-[13px] text-zinc-400">
            Pass any generated token (<code className="font-mono text-zinc-200">dpr_up_...</code>) via{" "}
            <code className="font-mono text-zinc-200">X-API-Key: &lt;key&gt;</code> or{" "}
            <code className="font-mono text-zinc-200">Authorization: Bearer &lt;key&gt;</code>.
          </p>
          <div className="grid gap-3 pt-2 sm:grid-cols-3">
            <div className="rounded-lg border border-[#1f2026] bg-[#111217] p-3.5">
              <p className="font-mono text-[11px] uppercase text-emerald-400">main</p>
              <p className="mt-1 text-[12.5px] text-zinc-300">
                Full read + write access across all monitors in your workspace.
              </p>
            </div>
            <div className="rounded-lg border border-[#1f2026] bg-[#111217] p-3.5">
              <p className="font-mono text-[11px] uppercase text-sky-400">readonly</p>
              <p className="mt-1 text-[12.5px] text-zinc-300">
                Read-only access to monitors, checks, and incidents across the workspace.
              </p>
            </div>
            <div className="rounded-lg border border-[#1f2026] bg-[#111217] p-3.5">
              <p className="font-mono text-[11px] uppercase text-amber-400">monitor</p>
              <p className="mt-1 text-[12.5px] text-zinc-300">
                Read-only access strictly scoped to one monitor ID.
              </p>
            </div>
          </div>
        </section>

        {/* REST API Endpoints */}
        <section className="space-y-4 rounded-xl border border-[#1d1f26] bg-[#0c0d11] p-6">
          <h2 className="flex items-center gap-2 text-[15px] font-semibold text-white">
            <Terminal className="h-4 w-4 text-zinc-300" />
            REST Endpoints
          </h2>
          <div className="space-y-2.5 text-[12.5px]">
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
                className="flex flex-col justify-between gap-2 rounded-lg border border-[#1f2026] bg-[#111217] px-4 py-3 sm:flex-row sm:items-center"
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2 font-mono text-[12px]">
                    <span className="rounded bg-[#1a1d26] px-1.5 py-0.5 font-semibold text-white">
                      {ep.method}
                    </span>
                    <span className="text-zinc-200">{ep.path}</span>
                  </div>
                  <p className="text-[12px] text-zinc-400">{ep.desc}</p>
                </div>
                <span className="shrink-0 rounded bg-[#181a22] px-2 py-0.5 font-mono text-[11px] text-zinc-400">
                  {ep.scope}
                </span>
              </div>
            ))}
          </div>

          <pre className="overflow-x-auto rounded-lg border border-[#23252d] bg-[#090a0d] p-4 font-mono text-[11.5px] text-zinc-300">
{`curl -H "X-API-Key: dpr_up_YOUR_KEY" \\
  ${apiBase}/monitors`}
          </pre>
        </section>

        {/* MCP Endpoint */}
        <section className="space-y-4 rounded-xl border border-[#1d1f26] bg-[#0c0d11] p-6">
          <h2 className="flex items-center gap-2 text-[15px] font-semibold text-white">
            <Bot className="h-4 w-4 text-zinc-300" />
            MCP Server Endpoint (Streamable HTTP)
          </h2>
          <p className="text-[13px] text-zinc-400">
            Connect AI agents directly to{" "}
            <code className="font-mono text-zinc-200">{apiBase}/mcp</code> via JSON-RPC 2.0.
            Available tools: <code className="font-mono text-zinc-200">list_monitors</code>,{" "}
            <code className="font-mono text-zinc-200">get_monitor_details</code>,{" "}
            <code className="font-mono text-zinc-200">list_incidents</code>, and (for{" "}
            <code className="font-mono text-zinc-200">main</code> keys){" "}
            <code className="font-mono text-zinc-200">create_monitor</code> &amp;{" "}
            <code className="font-mono text-zinc-200">pause_monitor</code>.
          </p>
          <pre className="overflow-x-auto rounded-lg border border-[#23252d] bg-[#090a0d] p-4 font-mono text-[11.5px] text-zinc-300">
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
        <section className="space-y-3 rounded-xl border border-[#1d1f26] bg-[#0c0d11] p-6">
          <h2 className="flex items-center gap-2 text-[15px] font-semibold text-white">
            <Webhook className="h-4 w-4 text-zinc-300" />
            Webhook Signatures (<Shield className="inline h-3.5 w-3.5" /> HMAC-SHA256)
          </h2>
          <p className="text-[13px] text-zinc-400">
            When a Signing Secret is configured on a Webhook integration, Deployra signs the exact raw JSON body using{" "}
            <code className="font-mono text-zinc-200">X-Deployra-Signature: sha256=&lt;hex&gt;</code>.
          </p>
        </section>
      </div>
    </main>
  );
}
