"use client";

import React, { useState, useEffect } from "react";
import {
  Globe,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Copy,
  Check,
  ExternalLink,
  Image as ImageIcon,
  Loader2,
  Sparkles,
} from "lucide-react";

interface OGCheck {
  id: string;
  label: string;
  passed: boolean;
  severity: "pass" | "warning" | "error" | "info";
  detail: string;
}

interface OGResponse {
  targetUrl: string;
  finalUrl: string;
  statusCode: number;
  renderedMode: "ssr-html" | "csr-puppeteer";
  fetchDurationMs: number;
  score: number;
  preview: {
    title: string;
    description: string;
    image: string | null;
    imageAlt: string;
    url: string;
    domain: string;
    siteName: string;
    type: string;
    favicon: string;
    canonical: string | null;
    twitterCard: string;
    themeColor: string;
  };
  imageCheck: {
    url: string;
    reachable: boolean;
    statusCode: number | null;
    contentType: string | null;
    contentLength: number | null;
    warning: string | null;
  } | null;
  checks: OGCheck[];
  tags: {
    og: Record<string, string>;
    twitter: Record<string, string>;
    standard: Record<string, string>;
    all: { key: string; content: string; attrType: string }[];
    jsonLdCount: number;
  };
  generatedSnippet: string;
}

type SocialPlatform = "all" | "twitter" | "facebook" | "linkedin" | "discord";

export function DeploymentOpenGraphTab({
  deploymentId,
  baseUrl,
}: {
  deploymentId: string;
  baseUrl?: string;
}) {
  const [pathInput, setPathInput] = useState("/");
  const [renderJs, setRenderJs] = useState(false);
  const [platformView, setPlatformView] = useState<SocialPlatform>("all");
  const [data, setData] = useState<OGResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedSnippet, setCopiedSnippet] = useState(false);

  const inspectRoute = async (customPath = pathInput, forceJs = renderJs) => {
    try {
      setLoading(true);
      setError(null);
      const qs = new URLSearchParams({
        path: customPath || "/",
        renderJs: forceJs ? "true" : "false",
      });
      const res = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/api/deployments/${deploymentId}/open-graph?${qs.toString()}`,
        { credentials: "include" }
      );
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Failed to inspect Open Graph metadata");
      }
      setData(json);
    } catch (err: any) {
      setError(err.message || "Could not inspect deployment URL");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    inspectRoute("/", false);
  }, [deploymentId]);

  const handleCopySnippet = () => {
    if (!data?.generatedSnippet) return;
    navigator.clipboard.writeText(data.generatedSnippet);
    setCopiedSnippet(true);
    setTimeout(() => setCopiedSnippet(false), 1600);
  };

  const renderCheckIcon = (sev: OGCheck["severity"], passed: boolean) => {
    if (passed || sev === "pass") return <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />;
    if (sev === "error") return <XCircle className="h-4 w-4 text-red-500 shrink-0" />;
    return <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" />;
  };

  const cleanOriginDisplay = (data?.targetUrl || baseUrl || "").replace(/^https?:\/\//, "").split("/")[0];

  return (
    <div className="space-y-6 font-sans">
      {/* URL Route Tester Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          inspectRoute(pathInput, renderJs);
        }}
        className="border border-zinc-800 rounded-2xl bg-[#141417] p-4 flex flex-col lg:flex-row lg:items-center gap-3"
      >
        <div className="flex items-center flex-1 min-w-0 bg-[#101013] border border-zinc-800 focus-within:border-zinc-600 rounded-xl overflow-hidden">
          <span className="px-4 py-3 bg-[#1a1a20] border-r border-zinc-800 text-[14px] font-medium text-zinc-200 truncate max-w-[280px] shrink-0">
            {cleanOriginDisplay || "deployment-url"}
          </span>
          <input
            type="text"
            value={pathInput}
            onChange={(e) => setPathInput(e.target.value)}
            placeholder="/path/to/page"
            className="flex-1 bg-transparent px-4 py-3 text-[14px] font-medium text-white placeholder:text-zinc-500 outline-none min-w-0"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {["/", "/login", "/about"].map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => {
                setPathInput(preset);
                inspectRoute(preset, renderJs);
              }}
              className={`px-3 py-2.5 rounded-xl text-[13px] font-semibold transition-colors ${
                pathInput === preset
                  ? "bg-white text-black"
                  : "bg-[#232329] text-zinc-200 hover:bg-[#2d2d35]"
              }`}
            >
              {preset}
            </button>
          ))}

          <label className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-[#232329] text-[13px] font-medium text-zinc-100 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={renderJs}
              onChange={(e) => setRenderJs(e.target.checked)}
              className="accent-white rounded"
            />
            Force JS Render
          </label>

          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-zinc-200 text-black text-[14px] font-semibold transition-colors disabled:opacity-50"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
            Inspect URL
          </button>
        </div>
      </form>

      {loading ? (
        <div className="h-80 rounded-2xl border border-zinc-800 bg-[#141417] flex items-center justify-center gap-3 text-zinc-300">
          <Loader2 className="h-5 w-5 animate-spin" />
          <span className="text-[14px] font-medium">Crawling page metadata & verifying og:image...</span>
        </div>
      ) : error || !data ? (
        <div className="rounded-2xl border border-zinc-800 bg-[#141417] p-10 text-center space-y-3">
          <XCircle className="h-8 w-8 text-red-400 mx-auto" />
          <div className="text-[17px] font-semibold text-white">Open Graph Inspection Failed</div>
          <p className="text-[14px] text-zinc-300 max-w-lg mx-auto">{error}</p>
        </div>
      ) : (
        <>
          {/* Audit Summary + Diagnostics */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="border border-zinc-800 rounded-2xl bg-[#141417] p-6 flex flex-col justify-between space-y-5">
              <div>
                <div className="flex items-center justify-between mb-3">
                  <span className="text-[14px] font-medium text-zinc-300">Social Readiness Score</span>
                  <span className="px-2.5 py-1 rounded-lg bg-[#27272e] text-[12px] font-semibold text-white tabular-nums">
                    {data.renderedMode === "csr-puppeteer" ? "CSR DOM" : "SSR HTML"} · {data.fetchDurationMs}ms
                  </span>
                </div>
                <div className="flex items-baseline gap-2.5">
                  <span className="text-4xl font-bold text-white tabular-nums">{data.score}%</span>
                  <span className="text-[14px] text-zinc-400 tabular-nums">
                    ({data.checks.filter((c) => c.passed).length}/{data.checks.length} checks passed)
                  </span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-zinc-800 mt-3 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      data.score >= 80 ? "bg-emerald-500" : data.score >= 50 ? "bg-amber-400" : "bg-red-500"
                    }`}
                    style={{ width: `${data.score}%` }}
                  />
                </div>
              </div>

              <div className="space-y-3 pt-4 border-t border-zinc-800 text-[13px]">
                <div className="flex items-center justify-between text-zinc-400">
                  <span>HTTP Status</span>
                  <span className="px-2 py-0.5 rounded bg-emerald-600 text-white font-semibold tabular-nums">
                    {data.statusCode}
                  </span>
                </div>
                <div className="flex items-center justify-between text-zinc-400">
                  <span>Structured JSON-LD</span>
                  <span className="font-semibold text-white tabular-nums">{data.tags.jsonLdCount} schema(s)</span>
                </div>
                <div className="flex items-center justify-between text-zinc-400">
                  <span>Live Page</span>
                  <a
                    href={data.finalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-white hover:text-zinc-300 font-semibold"
                  >
                    Open <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              </div>
            </div>

            <div className="lg:col-span-2 border border-zinc-800 rounded-2xl bg-[#141417] overflow-hidden">
              <div className="px-6 py-4 bg-[#1a1a20] border-b border-zinc-800 flex items-center justify-between">
                <h3 className="text-[16px] font-semibold text-white">Meta Tag Audit</h3>
                <span className="px-2.5 py-0.5 rounded-md bg-zinc-800 text-[12px] font-semibold text-white tabular-nums">
                  {data.tags.all.length} meta tags found
                </span>
              </div>
              <div className="divide-y divide-zinc-800/70">
                {data.checks.map((chk) => (
                  <div key={chk.id} className="px-6 py-3.5 flex items-center justify-between gap-4 text-[14px]">
                    <div className="flex items-center gap-3">
                      {renderCheckIcon(chk.severity, chk.passed)}
                      <span className="px-2.5 py-0.5 rounded-md bg-[#232329] font-semibold text-white text-[13px]">
                        {chk.label}
                      </span>
                    </div>
                    <span className="text-zinc-300 text-right truncate max-w-[400px]">{chk.detail}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Platform Preview Header */}
          <div className="border border-zinc-800 rounded-2xl bg-[#141417] overflow-hidden">
            <div className="px-6 py-4 bg-[#1a1a20] border-b border-zinc-800 flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-[16px] font-semibold text-white">Social Card Previews</h3>
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    { id: "all", label: "All Platforms" },
                    { id: "twitter", label: "X / Twitter" },
                    { id: "facebook", label: "Facebook" },
                    { id: "linkedin", label: "LinkedIn" },
                    { id: "discord", label: "Discord / Slack" },
                  ] as { id: SocialPlatform; label: string }[]
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPlatformView(p.id)}
                    className={`px-3 py-1.5 rounded-lg text-[13px] font-semibold transition-colors ${
                      platformView === p.id
                        ? "bg-white text-black"
                        : "bg-[#232329] text-zinc-200 hover:bg-[#2d2d35]"
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-6 grid grid-cols-1 xl:grid-cols-2 gap-6 bg-[#101013]">
              {/* X / Twitter Card */}
              {(platformView === "all" || platformView === "twitter") && (
                <div className="space-y-2.5">
                  <div className="text-[13px] font-medium text-zinc-300 flex items-center justify-between">
                    <span>X (Twitter) · {data.preview.twitterCard}</span>
                    <span className="px-2 py-0.5 rounded bg-[#232329] text-[12px] font-semibold text-zinc-200">twitter:card</span>
                  </div>
                  <div className="rounded-2xl border border-zinc-800 bg-[#0d0d10] overflow-hidden max-w-[540px]">
                    <div className="aspect-[1.91/1] bg-[#18181d] relative flex items-center justify-center overflow-hidden border-b border-zinc-800">
                      {data.preview.image ? (
                        <img
                          src={data.preview.image}
                          alt={data.preview.imageAlt}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="flex flex-col items-center gap-2 text-zinc-500 text-[13px]">
                          <ImageIcon className="h-7 w-7" />
                          <span>No og:image / twitter:image</span>
                        </div>
                      )}
                      <span className="absolute bottom-2.5 left-3 px-2.5 py-0.5 rounded-md bg-black/90 text-white text-[12px] font-semibold truncate max-w-[85%]">
                        {data.preview.domain}
                      </span>
                    </div>
                    <div className="px-4 py-3.5">
                      <div className="text-[15px] font-semibold text-white truncate">
                        {data.preview.title || "Untitled Page"}
                      </div>
                      <div className="text-[13px] text-zinc-400 line-clamp-2 mt-1">
                        {data.preview.description || "No description provided."}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Facebook Card */}
              {(platformView === "all" || platformView === "facebook") && (
                <div className="space-y-2.5">
                  <div className="text-[13px] font-medium text-zinc-300 flex items-center justify-between">
                    <span>Facebook / Open Graph</span>
                    <span className="px-2 py-0.5 rounded bg-[#232329] text-[12px] font-semibold text-zinc-200">og:title · og:description</span>
                  </div>
                  <div className="border border-zinc-800 bg-[#1b1c20] overflow-hidden max-w-[540px] rounded-xl">
                    <div className="aspect-[1.91/1] bg-[#141417] flex items-center justify-center overflow-hidden border-b border-zinc-800">
                      {data.preview.image ? (
                        <img
                          src={data.preview.image}
                          alt={data.preview.imageAlt}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="flex flex-col items-center gap-2 text-zinc-500 text-[13px]">
                          <ImageIcon className="h-7 w-7" />
                          <span>No og:image</span>
                        </div>
                      )}
                    </div>
                    <div className="px-4 py-3.5 bg-[#1e1f24]">
                      <div className="text-[12px] font-medium uppercase tracking-wide text-zinc-400 truncate">
                        {data.preview.domain}
                      </div>
                      <div className="text-[15px] font-semibold text-white truncate mt-0.5">
                        {data.preview.title || "Untitled Page"}
                      </div>
                      <div className="text-[13px] text-zinc-400 truncate mt-0.5">
                        {data.preview.description || "No description provided."}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* LinkedIn Card */}
              {(platformView === "all" || platformView === "linkedin") && (
                <div className="space-y-2.5">
                  <div className="text-[13px] font-medium text-zinc-300 flex items-center justify-between">
                    <span>LinkedIn Feed Preview</span>
                    <span className="px-2 py-0.5 rounded bg-[#232329] text-[12px] font-semibold text-zinc-200">1200×627</span>
                  </div>
                  <div className="border border-zinc-800 bg-[#18191d] overflow-hidden max-w-[540px] rounded-xl">
                    <div className="aspect-[1.91/1] bg-[#141417] flex items-center justify-center overflow-hidden border-b border-zinc-800">
                      {data.preview.image ? (
                        <img
                          src={data.preview.image}
                          alt={data.preview.imageAlt}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="flex flex-col items-center gap-2 text-zinc-500 text-[13px]">
                          <ImageIcon className="h-7 w-7" />
                          <span>No og:image</span>
                        </div>
                      )}
                    </div>
                    <div className="px-4 py-3.5">
                      <div className="text-[15px] font-semibold text-white line-clamp-2">
                        {data.preview.title || "Untitled Page"}
                      </div>
                      <div className="text-[13px] text-zinc-400 mt-1 flex items-center gap-1.5">
                        <Globe className="h-3.5 w-3.5" />
                        <span>{data.preview.domain}</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Discord / Slack Card */}
              {(platformView === "all" || platformView === "discord") && (
                <div className="space-y-2.5">
                  <div className="text-[13px] font-medium text-zinc-300 flex items-center justify-between">
                    <span>Discord / Slack Embed</span>
                    <span className="px-2 py-0.5 rounded bg-[#232329] text-[12px] font-semibold text-zinc-200">
                      theme-color: {data.preview.themeColor}
                    </span>
                  </div>
                  <div
                    className="rounded-xl bg-[#1c1d22] border border-zinc-800 p-4 max-w-[540px] border-l-4"
                    style={{ borderLeftColor: data.preview.themeColor || "#3f3f46" }}
                  >
                    <div className="text-[13px] text-zinc-300 mb-1.5 flex items-center gap-2 font-medium">
                      {data.preview.favicon && (
                        <img src={data.preview.favicon} alt="" className="w-4 h-4 rounded-sm" />
                      )}
                      <span>{data.preview.siteName}</span>
                    </div>
                    <div className="text-[15px] font-semibold text-sky-400 mb-1 truncate">
                      {data.preview.title || data.preview.domain}
                    </div>
                    <div className="text-[13px] text-zinc-300 line-clamp-2 mb-3">
                      {data.preview.description || "No og:description meta tag configured."}
                    </div>
                    {data.preview.image && (
                      <div className="rounded-lg overflow-hidden border border-zinc-800 max-h-[210px]">
                        <img
                          src={data.preview.image}
                          alt={data.preview.imageAlt}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* All Meta Tags Table & Copyable Fix Snippet */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <div className="border border-zinc-800 rounded-2xl bg-[#141417] overflow-hidden">
              <div className="px-6 py-4 bg-[#1a1a20] border-b border-zinc-800 flex items-center justify-between">
                <h3 className="text-[16px] font-semibold text-white">Extracted Head Tags</h3>
                <span className="px-2.5 py-0.5 rounded-md bg-zinc-800 text-[12px] font-semibold text-white tabular-nums">
                  {data.tags.all.length} tags
                </span>
              </div>
              <div className="max-h-[400px] overflow-y-auto sidebar-scrollbar divide-y divide-zinc-800/70 text-[14px]">
                <div className="px-5 py-3 flex justify-between gap-4">
                  <span className="px-2 py-0.5 rounded bg-[#232329] text-[12px] font-semibold text-zinc-200 shrink-0 self-start">
                    &lt;title&gt;
                  </span>
                  <span className="text-white font-medium text-right break-all">{data.preview.title || "—"}</span>
                </div>
                {data.preview.canonical && (
                  <div className="px-5 py-3 flex justify-between gap-4">
                    <span className="px-2 py-0.5 rounded bg-[#232329] text-[12px] font-semibold text-zinc-200 shrink-0 self-start">
                      canonical
                    </span>
                    <span className="text-zinc-200 text-[13px] text-right break-all">
                      {data.preview.canonical}
                    </span>
                  </div>
                )}
                {data.tags.all.map((tag, idx) => (
                  <div key={`${tag.key}-${idx}`} className="px-5 py-3 flex justify-between gap-4">
                    <span className="px-2 py-0.5 rounded bg-[#232329] text-[12px] font-semibold text-zinc-200 shrink-0 self-start">
                      {tag.key}
                    </span>
                    <span className="text-zinc-200 text-right break-all">{tag.content || "—"}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="border border-zinc-800 rounded-2xl bg-[#141417] overflow-hidden flex flex-col">
              <div className="px-6 py-4 bg-[#1a1a20] border-b border-zinc-800 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <Sparkles className="h-4 w-4 text-zinc-300" />
                  <h3 className="text-[16px] font-semibold text-white">Recommended &lt;head&gt; Meta Snippet</h3>
                </div>
                <button
                  type="button"
                  onClick={handleCopySnippet}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#232329] hover:bg-[#2d2d35] border border-zinc-700 text-[13px] font-semibold text-white transition-colors"
                >
                  {copiedSnippet ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedSnippet ? "Copied" : "Copy Snippet"}
                </button>
              </div>
              <pre className="p-5 font-[ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace] text-[13px] leading-relaxed text-zinc-200 bg-[#101013] overflow-auto sidebar-scrollbar flex-1">
                <code>{data.generatedSnippet}</code>
              </pre>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
