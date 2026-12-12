"use client";

import { useState, useEffect, useCallback } from 'react';
import {
  Check,
  Copy,
  Terminal,
  ExternalLink,
  Loader2,
  ArrowRight,
  Play,
  Eye,
  RefreshCw,
  GitPullRequest,
  Globe,
  Cpu,
  AlertCircle,
} from 'lucide-react';

type MainTab = 'next' | 'express' | 'react' | 'python' | 'go';

export function ObservabilitySetup({
  project,
  onVerified,
}: {
  project: any;
  onVerified: () => void;
}) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState('');
  const [verifyReport, setVerifyReport] = useState<any>(null);
  const [fastDetecting, setFastDetecting] = useState(false);
  const [detectedMeta, setDetectedMeta] = useState<any>(null);

  const isFrontendOnly = Boolean(
    detectedMeta?.isFrontendOnly ||
      (project?.configuration?.backendPlatform === 'none' &&
        project?.configuration?.frontendPlatform &&
        project.configuration.frontendPlatform !== 'none') ||
      (project?.analysis?.frontend?.present && !project?.analysis?.backend?.present)
  );

  // Sub-variants for manual setup depth across all stacks
  const [activeTab, setActiveTab] = useState<MainTab>(isFrontendOnly ? 'react' : 'next');
  const [nodeModuleMode, setNodeModuleMode] = useState<'esm' | 'cjs'>('esm');
  const [spaVariant, setSpaVariant] = useState<'react' | 'vue' | 'html'>('react');
  const [pyVariant, setPyVariant] = useState<'fastapi' | 'flask' | 'django'>('fastapi');
  const [goVariant, setGoVariant] = useState<'http' | 'gin'>('http');

  // AI Flow States: idle -> analyzing -> review -> injecting -> success
  const [aiState, setAiState] = useState<'idle' | 'analyzing' | 'review' | 'injecting' | 'success'>('idle');
  const [analysisResult, setAnalysisResult] = useState<any>(null);
  const [injectResult, setInjectResult] = useState<any>(null);
  const [aiError, setAiError] = useState('');

  const apiUrl = process.env.NEXT_PUBLIC_API_URL || '';
  const ingestorUrl = (
    process.env.NEXT_PUBLIC_INGESTOR_URL || 'https://deployraai-56i8.onrender.com'
  ).replace(/\/+$/, '');
  const projectId = project?._id || 'your-project-id';
  const serviceName = project?.repoName || 'my-app';

  const syncTabForFramework = useCallback((fw?: string) => {
    if (!fw) return;
    if (fw === 'next') setActiveTab('next');
    else if (['express', 'fastify', 'nestjs', 'koa', 'hapi', 'hono', 'node'].includes(fw)) {
      setActiveTab('express');
    } else if (['react', 'vue', 'svelte', 'astro', 'angular', 'static-html'].includes(fw)) {
      setActiveTab('react');
      if (fw === 'react') setSpaVariant('react');
      else if (fw === 'static-html' || fw === 'astro') setSpaVariant('html');
      else setSpaVariant('vue');
    } else if (['python', 'fastapi', 'flask', 'django'].includes(fw)) {
      setActiveTab('python');
      if (fw === 'flask') setPyVariant('flask');
      else if (fw === 'django') setPyVariant('django');
      else setPyVariant('fastapi');
    } else if (['go', 'gin', 'fiber', 'echo', 'chi'].includes(fw)) {
      setActiveTab('go');
      setGoVariant(fw === 'gin' ? 'gin' : 'http');
    }
  }, []);

  const copyText = (key: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  // Auto-restore cached deep analysis OR run zero-cost manifest scan on mount
  useEffect(() => {
    if (!project?._id) return;

    let restored = false;
    try {
      const cached = sessionStorage.getItem(`ai_analysis_${project._id}`);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed?.framework) {
          setAnalysisResult(parsed);
          setDetectedMeta(parsed);
          syncTabForFramework(parsed.framework);
          setAiState('review');
          restored = true;
        }
      }
    } catch {}

    if (!restored) {
      // Check configuration hint first
      if (
        project?.configuration?.backendPlatform === 'none' &&
        project?.configuration?.frontendPlatform !== 'none'
      ) {
        setActiveTab('react');
      }

      setFastDetecting(true);
      fetch(`${apiUrl}/api/projects/${project._id}/observability/analyze?fast=1`, {
        method: 'POST',
        credentials: 'include',
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data && !data.error && data.framework && data.framework !== 'unknown') {
            setDetectedMeta(data);
            syncTabForFramework(data.framework);
          }
        })
        .catch(() => {})
        .finally(() => setFastDetecting(false));
    }
  }, [project?._id, project?.configuration?.backendPlatform, project?.configuration?.frontendPlatform, apiUrl, syncTabForFramework]);

  const handleVerify = async () => {
    setVerifying(true);
    setVerifyError('');
    try {
      const res = await fetch(`${apiUrl}/api/projects/${project._id}/observability/verify`, {
        method: 'POST',
        credentials: 'include',
      });
      const data = await res.json();
      setVerifyReport(data);
      if (res.ok && data.verified) {
        onVerified();
      } else {
        setVerifyError(
          data.message ||
            'No telemetry detected yet. Please verify your deployment is live and receiving traffic.'
        );
      }
    } catch (err: any) {
      setVerifyError(err.message || 'An error occurred during verification.');
    } finally {
      setVerifying(false);
    }
  };

  const handleAnalyze = async () => {
    setAiState('analyzing');
    setAiError('');
    try {
      const res = await fetch(`${apiUrl}/api/projects/${project._id}/observability/analyze`, {
        method: 'POST',
        credentials: 'include',
      });
      const data = await res.json();
      if (res.ok) {
        setAnalysisResult(data);
        setDetectedMeta(data);
        try {
          if (project?._id) {
            sessionStorage.setItem(`ai_analysis_${project._id}`, JSON.stringify(data));
          }
        } catch {}
        syncTabForFramework(data?.framework);
        setAiState('review');
      } else {
        setAiError(data.error || 'Failed to analyze project.');
        setAiState('idle');
      }
    } catch (err: any) {
      setAiError(err.message);
      setAiState('idle');
    }
  };

  const handleAutoInject = async () => {
    setAiState('injecting');
    setAiError('');
    try {
      const res = await fetch(`${apiUrl}/api/projects/${project._id}/observability/auto-inject`, {
        method: 'POST',
        credentials: 'include',
      });
      const data = await res.json();
      if (res.ok) {
        setInjectResult({ success: true, ...data });
        setAiState('success');
      } else {
        setAiError(data.error || 'Failed to generate PR.');
        setAiState('review');
      }
    } catch (err: any) {
      setAiError(err.message);
      setAiState('review');
    }
  };

  // Compute Manual Setup install command + snippet cleanly
  const getInstallCommand = () => {
    if (activeTab === 'python') {
      const extra =
        pyVariant === 'fastapi'
          ? 'opentelemetry-instrumentation-fastapi'
          : pyVariant === 'flask'
            ? 'opentelemetry-instrumentation-flask'
            : 'opentelemetry-instrumentation-django';
      return `pip install opentelemetry-api opentelemetry-sdk opentelemetry-exporter-otlp-proto-http opentelemetry-instrumentation-requests ${extra}`;
    }
    if (activeTab === 'go') {
      return goVariant === 'gin'
        ? 'go get go.opentelemetry.io/otel go.opentelemetry.io/otel/sdk go.opentelemetry.io/otel/exporters/otlp/otlptrace/otlptracehttp go.opentelemetry.io/contrib/instrumentation/github.com/gin-gonic/gin/otelgin'
        : 'go get go.opentelemetry.io/otel go.opentelemetry.io/otel/sdk go.opentelemetry.io/otel/exporters/otlp/otlptrace/otlptracehttp go.opentelemetry.io/contrib/instrumentation/net/http/otelhttp';
    }
    if (activeTab === 'react' && spaVariant !== 'react') {
      return '# Zero extra NPM dependency needed — use lightweight OTLP JSON + RUM snippet in Step 2';
    }
    return 'npm install @swapnil454/tracepilot';
  };

  const getConfigFileLabel = () => {
    if (activeTab === 'next') return 'instrumentation.ts (or src/instrumentation.ts)';
    if (activeTab === 'express') return nodeModuleMode === 'esm' ? 'src/index.ts / server.js (ESM)' : 'index.js / server.js (CJS)';
    if (activeTab === 'react') {
      if (spaVariant === 'react') return 'src/main.tsx or src/index.jsx';
      if (spaVariant === 'vue') return 'src/main.ts / src/main.js';
      return 'index.html (before </head>)';
    }
    if (activeTab === 'python') return pyVariant === 'django' ? 'manage.py / wsgi.py' : 'main.py / app.py';
    return 'main.go';
  };

  const getConfigCode = () => {
    if (activeTab === 'next') {
      return `process.env.TRACEPILOT_PROJECT_ID = '${projectId}';
process.env.TRACEPILOT_TOKEN = '${projectId}';
process.env.TRACEPILOT_SERVICE_NAME = '${serviceName}';
process.env.TRACEPILOT_INGESTOR_URL = '${ingestorUrl}';
process.env.TRACEPILOT_ENVIRONMENT = 'production';

import { initTracer, setupGlobalErrorCapture } from '@swapnil454/tracepilot';

export function register() {
  initTracer();
  setupGlobalErrorCapture();
}
// Note: for Next.js < 15 also add experimental: { instrumentationHook: true } in next.config.*`;
    }

    if (activeTab === 'express') {
      if (nodeModuleMode === 'esm') {
        return `// Load at the very top BEFORE importing your app/routes
process.env.TRACEPILOT_PROJECT_ID = '${projectId}';
process.env.TRACEPILOT_TOKEN = '${projectId}';
process.env.TRACEPILOT_SERVICE_NAME = '${serviceName}';
process.env.TRACEPILOT_INGESTOR_URL = '${ingestorUrl}';
process.env.TRACEPILOT_ENVIRONMENT = 'production';

import { initExpressObservability, observabilityMiddleware, errorObservabilityMiddleware } from '@swapnil454/tracepilot/express';
initExpressObservability();

// For Express apps:
// app.use(observabilityMiddleware());
// ... your routes ...
// app.use(errorObservabilityMiddleware());`;
      }
      return `// Load at the very top BEFORE requiring express/app
process.env.TRACEPILOT_PROJECT_ID = '${projectId}';
process.env.TRACEPILOT_TOKEN = '${projectId}';
process.env.TRACEPILOT_SERVICE_NAME = '${serviceName}';
process.env.TRACEPILOT_INGESTOR_URL = '${ingestorUrl}';
process.env.TRACEPILOT_ENVIRONMENT = 'production';

const { initExpressObservability, observabilityMiddleware, errorObservabilityMiddleware } = require('@swapnil454/tracepilot/express');
initExpressObservability();

// For Express apps:
// app.use(observabilityMiddleware());
// app.use(errorObservabilityMiddleware());`;
    }

    if (activeTab === 'react') {
      if (spaVariant === 'react') {
        return `import { TracePilotProvider } from '@swapnil454/tracepilot/react';

<TracePilotProvider
  token="${projectId}"
  serviceName="${serviceName}"
  ingestorUrl="${ingestorUrl}/v1/traces"
  rumUrl="${ingestorUrl}/v1/rum"
  enableSessionReplay
>
  <App />
</TracePilotProvider>`;
      }
      if (spaVariant === 'vue') {
        return `// Call once in src/main.ts or src/main.js
const sendTrace = (name: string, isError = false, msg = '') => {
  const now = String(Date.now() * 1_000_000);
  const hex = (n: number) => Array.from({ length: n }, () => Math.floor(Math.random() * 16).toString(16)).join('');
  fetch('${ingestorUrl}/v1/traces', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-tracepilot-project-id': '${projectId}' },
    body: JSON.stringify({
      resourceSpans: [{
        resource: { attributes: [{ key: 'service.name', value: { stringValue: '${serviceName}' } }] },
        scopeSpans: [{ spans: [{ traceId: hex(32), spanId: hex(16), name, startTimeUnixNano: now, endTimeUnixNano: now, status: { code: isError ? 2 : 1 } }] }]
      }]
    }),
    keepalive: true
  });
};
sendTrace('page_load ' + window.location.pathname);
window.addEventListener('error', (e) => sendTrace('window.error', true, e.message));`;
      }
      return `<script>
(function(){var p='${projectId}',u='${ingestorUrl}',s='${serviceName}';
var h=function(n){return Array.from({length:n},function(){return Math.floor(Math.random()*16).toString(16)}).join('')};
var t=String(Date.now()*1000000);
fetch(u+'/v1/traces',{method:'POST',headers:{'Content-Type':'application/json','x-tracepilot-project-id':p},body:JSON.stringify({resourceSpans:[{resource:{attributes:[{key:'service.name',value:{stringValue:s}}]},scopeSpans:[{spans:[{traceId:h(32),spanId:h(16),name:'page_load '+location.pathname,startTimeUnixNano:t,endTimeUnixNano:t,status:{code:1}}]}]}]}),keepalive:true});
fetch(u+'/v1/rum',{method:'POST',headers:{'Content-Type':'application/json','x-tracepilot-project-id':p},body:JSON.stringify({sessionId:h(16),url:location.href,events:[{type:'page_view',timestamp:Date.now()}]}),keepalive:true});
})();
</script>`;
    }

    if (activeTab === 'python') {
      const frameworkHook =
        pyVariant === 'fastapi'
          ? `from opentelemetry.instrumentation.fastapi import FastAPIInstrumentor\nFastAPIInstrumentor.instrument_app(app)`
          : pyVariant === 'flask'
            ? `from opentelemetry.instrumentation.flask import FlaskInstrumentor\nFlaskInstrumentor().instrument_app(app)`
            : `from opentelemetry.instrumentation.django import DjangoInstrumentor\nDjangoInstrumentor().instrument()`;

      return `from opentelemetry import trace
from opentelemetry.sdk.resources import Resource
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import BatchSpanProcessor
from opentelemetry.exporter.otlp.proto.http.trace_exporter import OTLPSpanExporter
from opentelemetry.instrumentation.requests import RequestsInstrumentor

provider = TracerProvider(resource=Resource.create({"service.name": "${serviceName}"}))
provider.add_span_processor(BatchSpanProcessor(OTLPSpanExporter(
    endpoint="${ingestorUrl}/v1/traces",
    headers={"x-tracepilot-project-id": "${projectId}"},
)))
trace.set_tracer_provider(provider)
RequestsInstrumentor().instrument()

# After creating your app:
${frameworkHook}`;
    }

    // Go
    const goMiddlewareHint =
      goVariant === 'gin'
        ? `// Wrap Gin router:\n// import "go.opentelemetry.io/contrib/instrumentation/github.com/gin-gonic/gin/otelgin"\n// r.Use(otelgin.Middleware("${serviceName}"))`
        : `// Wrap net/http handler:\n// handler := otelhttp.NewHandler(mux, "http-server")`;

    return `package main

import (
\t"context"
\t"go.opentelemetry.io/otel"
\t"go.opentelemetry.io/otel/exporters/otlp/otlptrace/otlptracehttp"
\t"go.opentelemetry.io/otel/sdk/resource"
\tsdktrace "go.opentelemetry.io/otel/sdk/trace"
\tsemconv "go.opentelemetry.io/otel/semconv/v1.21.0"
)

func initTelemetry(ctx context.Context) func(context.Context) error {
\texp, _ := otlptracehttp.New(ctx,
\t\totlptracehttp.WithEndpointURL("${ingestorUrl}/v1/traces"),
\t\totlptracehttp.WithHeaders(map[string]string{"x-tracepilot-project-id": "${projectId}"}),
\t)
\tres, _ := resource.New(ctx, resource.WithAttributes(semconv.ServiceName("${serviceName}")))
\ttp := sdktrace.NewTracerProvider(sdktrace.WithBatcher(exp), sdktrace.WithResource(res))
\totel.SetTracerProvider(tp)
\treturn tp.Shutdown
}
// In main(): shutdown := initTelemetry(context.Background()); defer shutdown(context.Background())
${goMiddlewareHint}`;
  };

  const envSnippet = `TRACEPILOT_PROJECT_ID=${projectId}\nTRACEPILOT_TOKEN=${projectId}\nTRACEPILOT_SERVICE_NAME=${serviceName}\nTRACEPILOT_INGESTOR_URL=${ingestorUrl}\nTRACEPILOT_ENVIRONMENT=production`;

  const renderVerifyDiagnostics = () => {
    if (!verifyError && !verifyReport) return null;

    const p = verifyReport?.pipelines;
    const rc = verifyReport?.repoCheck;
    const probes = Array.isArray(verifyReport?.liveProbe) ? verifyReport.liveProbe : [];

    return (
      <div className="mt-4 text-[12px] bg-[#0b0b0b] p-3.5 rounded-md border border-zinc-800 space-y-3">
        {verifyError && (
          <div className="flex items-start gap-2 text-red-400">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <p className="leading-relaxed">{verifyError}</p>
          </div>
        )}

        {p && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
            {[
              { label: 'Traces', val: p.traces ?? 0 },
              { label: 'Metrics', val: p.metrics ?? 0 },
              { label: 'Logs', val: p.logs ?? 0 },
              { label: 'Browser RUM', val: p.rum ?? 0 },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded border border-zinc-800 bg-black px-2.5 py-1.5 flex items-center justify-between"
              >
                <span className="text-zinc-500 text-[11px]">{item.label}</span>
                <span
                  className={`font-mono font-semibold ${
                    item.val > 0 ? 'text-emerald-400' : 'text-zinc-400'
                  }`}
                >
                  {item.val}
                </span>
              </div>
            ))}
          </div>
        )}

        {(rc?.checked || probes.length > 0) && (
          <div className="space-y-1.5 pt-1 border-t border-zinc-800/80 text-[11px] text-zinc-400">
            {rc?.checked && (
              <div className="flex items-center justify-between gap-2">
                <span>GitHub Default Branch SDK:</span>
                <span className={rc.sdkFound ? 'text-emerald-400 font-medium' : 'text-amber-400 font-medium'}>
                  {rc.sdkFound
                    ? `Detected (${(rc.matchedFiles || []).slice(0, 2).join(', ')})`
                    : 'Not detected yet'}
                </span>
              </div>
            )}
            {probes.map((pr: any, idx: number) => (
              <div key={idx} className="flex items-center justify-between gap-2">
                <span className="truncate max-w-[200px] font-mono">{pr.url}</span>
                <span className={pr.reachable ? 'text-emerald-400' : 'text-red-400'}>
                  {pr.reachable ? `HTTP ${pr.statusCode} · ${pr.latencyMs}ms` : pr.error || `HTTP ${pr.statusCode || 'ERR'}`}
                </span>
              </div>
            ))}
          </div>
        )}

        {rc?.openPrUrl && (
          <div className="pt-1">
            <a
              href={rc.openPrUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs text-blue-400 hover:text-blue-300 underline"
            >
              <GitPullRequest className="h-3.5 w-3.5" />
              Merge Open PR #{rc.openPrNumber} on GitHub first
            </a>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="bg-[#18181d] border border-zinc-700/80 rounded-2xl overflow-x-clip shrink-0 w-full">
      <div className="border-b border-zinc-700/75 bg-[#21212a] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-lg sm:text-xl font-semibold text-white mb-1">Setup Observability SDK</h3>
          <p className="text-zinc-400 text-xs sm:text-sm">
            Install the Tracepilot SDK to collect Traces, Logs, Browser RUM, and Infrastructure telemetry.
          </p>
        </div>

        {/* Detected Stack Indicator */}
        <div className="shrink-0">
          {fastDetecting ? (
            <div className="inline-flex items-center gap-2 rounded-xl border border-zinc-700/80 bg-[#18181d] px-3.5 py-2 text-xs text-zinc-300">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-400" />
              Scanning repository...
            </div>
          ) : detectedMeta?.framework && detectedMeta.framework !== 'unknown' ? (
            <div className="inline-flex items-center gap-2 rounded-xl border border-zinc-600/80 bg-[#272730] px-3.5 py-2 text-xs text-zinc-100">
              {detectedMeta.isFrontendOnly ? (
                <Globe className="h-3.5 w-3.5 text-sky-400" />
              ) : (
                <Cpu className="h-3.5 w-3.5 text-emerald-400" />
              )}
              <span>
                Detected: <strong>{detectedMeta.frameworkLabel || detectedMeta.framework}</strong>
                {detectedMeta.entryFile ? ` · ${detectedMeta.entryFile}` : ''}
              </span>
            </div>
          ) : null}
        </div>
      </div>

      <div className="p-5 sm:p-6 bg-[#141418] space-y-8">
        {/* Manual Setup Section */}
        <div>
          <div className="mb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-2 text-zinc-300 text-xs font-semibold uppercase tracking-wider">
              <Terminal className="h-4 w-4 text-indigo-400" />
              Manual Setup
            </div>

            <div className="flex flex-wrap bg-[#121216] rounded-xl p-1 border border-zinc-700/80 gap-1">
              {[
                { id: 'next', label: 'Next.js' },
                { id: 'express', label: 'Node.js / Express' },
                { id: 'react', label: 'React / Frontend SPA' },
                { id: 'python', label: 'Python' },
                { id: 'go', label: 'Go' },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => setActiveTab(t.id as MainTab)}
                  className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                    activeTab === t.id
                      ? 'bg-[#272730] text-white border border-zinc-600/80'
                      : 'text-zinc-400 hover:text-zinc-200 border border-transparent'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Step 1: Install SDK */}
            <div className="bg-[#18181d] border border-zinc-700/80 rounded-2xl p-5 flex flex-col min-w-0">
              <div className="flex items-center gap-3 mb-3">
                <div className="h-7 w-7 rounded-lg bg-[#272730] border border-zinc-600/80 text-white flex items-center justify-center text-xs font-bold shrink-0">
                  1
                </div>
                <h4 className="text-white font-semibold text-sm">Install SDK</h4>
              </div>
              <p className="text-xs sm:text-[13px] text-zinc-400 mb-4 flex-1 leading-relaxed">
                {activeTab === 'react'
                  ? "Open your frontend project's root directory terminal and install the TracePilot browser SDK."
                  : activeTab === 'next'
                    ? 'Install the TracePilot package in your Next.js repository root.'
                    : 'Open your backend service root terminal and install the OpenTelemetry / TracePilot dependencies.'}
              </p>

              <div className="bg-[#121216] border border-zinc-700/80 rounded-xl overflow-hidden mt-auto">
                <div className="flex items-center bg-[#21212a] px-3 py-2 border-b border-zinc-700/75">
                  <span className="text-[11px] text-zinc-300 font-medium bg-[#272730] border border-zinc-600/80 px-2 py-0.5 rounded">
                    {activeTab === 'react' ? 'Frontend Root Terminal' : 'Service Root Terminal'}
                  </span>
                  <button
                    onClick={() => copyText('install', getInstallCommand())}
                    className="ml-auto text-zinc-400 hover:text-white transition-colors"
                    title="Copy install command"
                  >
                    {copiedKey === 'install' ? (
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
                <pre className="p-3 overflow-x-auto text-[12px] font-mono text-zinc-200 whitespace-pre">
                  {getInstallCommand()}
                </pre>
              </div>
            </div>

            {/* Step 2: Configure SDK */}
            <div className="bg-[#18181d] border border-zinc-700/80 rounded-2xl p-5 flex flex-col min-w-0">
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-3">
                  <div className="h-7 w-7 rounded-lg bg-[#272730] border border-zinc-600/80 text-white flex items-center justify-center text-xs font-bold shrink-0">
                    2
                  </div>
                  <h4 className="text-white font-semibold text-sm">Configure SDK</h4>
                </div>

                {/* Variant Switchers */}
                {activeTab === 'express' && (
                  <div className="flex bg-[#121216] border border-zinc-700/80 rounded-lg p-0.5 text-[11px]">
                    {(['esm', 'cjs'] as const).map((m) => (
                      <button
                        key={m}
                        onClick={() => setNodeModuleMode(m)}
                        className={`px-2 py-0.5 rounded uppercase ${
                          nodeModuleMode === m ? 'bg-[#272730] text-white' : 'text-zinc-400'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                )}
                {activeTab === 'react' && (
                  <div className="flex bg-[#121216] border border-zinc-700/80 rounded-lg p-0.5 text-[11px]">
                    {[
                      { id: 'react', label: 'React' },
                      { id: 'vue', label: 'Vue/Svelte' },
                      { id: 'html', label: 'HTML' },
                    ].map((v) => (
                      <button
                        key={v.id}
                        onClick={() => setSpaVariant(v.id as any)}
                        className={`px-2 py-0.5 rounded ${
                          spaVariant === v.id ? 'bg-[#272730] text-white' : 'text-zinc-400'
                        }`}
                      >
                        {v.label}
                      </button>
                    ))}
                  </div>
                )}
                {activeTab === 'python' && (
                  <div className="flex bg-[#121216] border border-zinc-700/80 rounded-lg p-0.5 text-[11px]">
                    {(['fastapi', 'flask', 'django'] as const).map((v) => (
                      <button
                        key={v}
                        onClick={() => setPyVariant(v)}
                        className={`px-2 py-0.5 rounded capitalize ${
                          pyVariant === v ? 'bg-[#272730] text-white' : 'text-zinc-400'
                        }`}
                      >
                        {v}
                      </button>
                    ))}
                  </div>
                )}
                {activeTab === 'go' && (
                  <div className="flex bg-[#121216] border border-zinc-700/80 rounded-lg p-0.5 text-[11px]">
                    {[
                      { id: 'http', label: 'net/http' },
                      { id: 'gin', label: 'Gin' },
                    ].map((v) => (
                      <button
                        key={v.id}
                        onClick={() => setGoVariant(v.id as any)}
                        className={`px-2 py-0.5 rounded ${
                          goVariant === v.id ? 'bg-[#272730] text-white' : 'text-zinc-400'
                        }`}
                      >
                        {v.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <p className="text-xs sm:text-[13px] text-zinc-400 mb-3">
                Add initialization in <code className="text-zinc-200 font-mono">{getConfigFileLabel()}</code>:
              </p>

              <div className="bg-[#121216] border border-zinc-700/80 rounded-xl overflow-hidden mt-auto">
                <div className="flex items-center bg-[#21212a] px-3 py-2 border-b border-zinc-700/75">
                  <span className="text-[11px] text-indigo-300 font-mono truncate">
                    {getConfigFileLabel()}
                  </span>
                  <button
                    onClick={() => copyText('config', getConfigCode())}
                    className="ml-auto text-zinc-400 hover:text-white transition-colors shrink-0"
                    title="Copy configuration code"
                  >
                    {copiedKey === 'config' ? (
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
                <pre className="p-3 overflow-x-auto max-h-[240px] text-[11px] font-mono text-zinc-200 leading-relaxed whitespace-pre">
                  {getConfigCode()}
                </pre>
              </div>
            </div>

            {/* Step 3: Deploy & Verify */}
            <div className="bg-[#18181d] border border-zinc-700/80 rounded-2xl p-5 flex flex-col min-w-0">
              <div className="flex items-center gap-3 mb-3">
                <div className="h-7 w-7 rounded-lg bg-[#272730] border border-zinc-600/80 text-white flex items-center justify-center text-xs font-bold shrink-0">
                  3
                </div>
                <h4 className="text-white font-semibold text-sm">Deploy &amp; Verify</h4>
              </div>
              <p className="text-xs sm:text-[13px] text-zinc-400 leading-relaxed mb-4">
                Commit and deploy your changes, visit your live deployment (or hit a backend route), then run deep multi-pipeline verification.
              </p>

              {/* Environment Quick Copy */}
              <div className="bg-[#121216] border border-zinc-700/80 rounded-xl overflow-hidden mb-4">
                <div className="flex items-center bg-[#21212a] px-3 py-2 border-b border-zinc-700/75">
                  <span className="text-[11px] text-zinc-300 font-mono">
                    Recommended Env Vars
                  </span>
                  <button
                    onClick={() => copyText('env', envSnippet)}
                    className="ml-auto text-zinc-400 hover:text-white transition-colors"
                    title="Copy environment variables"
                  >
                    {copiedKey === 'env' ? (
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
                <pre className="p-2.5 overflow-x-auto text-[11px] font-mono text-zinc-300 whitespace-pre">
                  {envSnippet}
                </pre>
              </div>

              <div className="mt-auto">
                <button
                  onClick={handleVerify}
                  disabled={verifying}
                  className="w-full flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold py-2.5 rounded-lg transition-colors text-xs disabled:opacity-60"
                >
                  {verifying ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ArrowRight className="h-4 w-4" />
                  )}
                  {verifying ? 'Running Deep Check...' : 'Verify Installation'}
                </button>
                {renderVerifyDiagnostics()}
              </div>
            </div>
          </div>
        </div>

        {/* AI Agent Setup */}
        <div className="pt-6 border-t border-zinc-800/80">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2 text-zinc-300 text-xs font-semibold uppercase tracking-wider">
              <img src="/ai-icon.svg" alt="AI" className="w-4 h-4 object-contain opacity-80" />
              AI Agent Setup (Automated PR)
            </div>
            {aiState === 'review' && (
              <button
                onClick={handleAnalyze}
                className="inline-flex items-center gap-1.5 text-xs text-zinc-300 hover:text-white transition-colors"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Re-run Deep AI Scan
              </button>
            )}
          </div>

          <div className="bg-[#18181d] border border-zinc-700/80 rounded-2xl overflow-hidden flex flex-col">
            {aiState === 'idle' && (
              <div className="p-8 flex flex-col items-center justify-center min-h-[220px]">
                <button
                  onClick={handleAnalyze}
                  className="bg-[#272730] border border-zinc-600/80 hover:bg-[#31313c] text-white font-semibold px-5 py-2.5 rounded-xl transition-colors flex items-center gap-2.5"
                >
                  <img src="/ai-icon.svg" alt="AI" className="w-5 h-5 object-contain" />
                  <span className="text-xs sm:text-sm">Run Deep AI Analysis</span>
                </button>
                <p className="text-xs sm:text-[13px] text-zinc-400 mt-4 max-w-lg text-center leading-relaxed">
                  {isFrontendOnly
                    ? 'Inspect your repository tree, confirm your frontend framework & entry file, inject browser RUM + trace instrumentation, and open a ready-to-merge GitHub PR.'
                    : 'Scan your entire repository (Next.js, Express, Fastify, NestJS, React/Vue/Svelte, Python FastAPI/Flask/Django, Go Gin/Fiber, or fullstack monorepos), verify entry files, and open a production Pull Request.'}
                </p>
                {aiError && (
                  <div className="mt-4 text-red-400 text-[13px] bg-red-500/10 p-3 px-5 rounded-xl border border-red-500/25 text-center max-w-lg">
                    {aiError}
                  </div>
                )}
              </div>
            )}

            {aiState === 'analyzing' && (
              <div className="p-8 flex flex-col items-center justify-center min-h-[240px]">
                <Loader2 className="h-8 w-8 animate-spin text-zinc-400 mb-4" />
                <p className="text-zinc-300 font-medium text-sm">
                  Running Deep Repository &amp; AI Framework Analysis...
                </p>
                <p className="text-zinc-500 text-xs mt-2">
                  Scanning file tree, package manifests, monorepo services, and entry points
                </p>
              </div>
            )}

            {aiState === 'review' && (
              <div className="p-6 lg:p-8 flex flex-col">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                  <p className="text-white font-medium flex items-center gap-2">
                    <Check className="w-4 h-4 text-emerald-500" /> Deep Analysis Complete
                  </p>
                  {analysisResult?.detectionSource && (
                    <span className="text-[11px] font-mono px-2.5 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-zinc-400">
                      {analysisResult.detectionSource === 'ai+static'
                        ? 'AI + Manifest Verified'
                        : 'Manifest Tree Scan'}
                      {analysisResult.confidence ? ` · ${analysisResult.confidence} confidence` : ''}
                    </span>
                  )}
                </div>

                <div className="bg-black border border-zinc-800 p-4 rounded-md mb-6 space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <span className="text-zinc-500 text-xs block mb-1">Detected Framework</span>
                      <span className="text-zinc-200 text-sm font-medium">
                        {analysisResult?.frameworkLabel || analysisResult?.framework}
                      </span>
                    </div>
                    <div>
                      <span className="text-zinc-500 text-xs block mb-1">Target Entry File</span>
                      <span className="text-zinc-200 text-sm font-mono break-all">
                        {analysisResult?.entryFile || 'Repository root'}
                      </span>
                    </div>
                    <div>
                      <span className="text-zinc-500 text-xs block mb-1">Planned Action</span>
                      <span className="text-zinc-200 text-sm font-medium">{analysisResult?.action}</span>
                    </div>
                  </div>

                  {Array.isArray(analysisResult?.services) && analysisResult.services.length > 1 && (
                    <div className="pt-3 border-t border-zinc-800">
                      <span className="text-zinc-500 text-xs block mb-2">
                        Detected Monorepo Services (will instrument together if Fullstack)
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {analysisResult.services.map((svc: any, idx: number) => (
                          <span
                            key={idx}
                            className="text-xs px-2.5 py-1 rounded bg-zinc-900 border border-zinc-800 text-zinc-300 font-mono"
                          >
                            {svc.role}: {svc.frameworkLabel || svc.framework} ({svc.entryFile || svc.targetRoot})
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  <p className="text-sm text-zinc-400 pt-3 border-t border-zinc-800">
                    {analysisResult?.message}
                  </p>
                </div>

                {aiError && (
                  <div className="mb-4 text-red-400 text-[13px] bg-red-500/10 p-3 px-5 rounded-md border border-red-500/20">
                    {aiError}
                  </div>
                )}

                <div className="flex flex-wrap gap-3">
                  <button
                    onClick={handleAutoInject}
                    className="bg-zinc-100 hover:bg-white text-black font-medium px-4 py-2 rounded-md transition-colors flex items-center gap-2"
                  >
                    <Play className="w-4 h-4" />
                    <span className="text-[13px]">Proceed &amp; Raise Pull Request</span>
                  </button>
                  <button
                    onClick={() => {
                      setAiState('idle');
                      try {
                        if (project?._id) sessionStorage.removeItem(`ai_analysis_${project._id}`);
                      } catch {}
                    }}
                    className="bg-zinc-900 border border-zinc-800 hover:bg-zinc-800 text-white font-medium px-4 py-2 rounded-md transition-colors"
                  >
                    <span className="text-[13px]">Reset</span>
                  </button>
                </div>
              </div>
            )}

            {aiState === 'injecting' && (
              <div className="p-8 flex flex-col items-center justify-center min-h-[240px]">
                <Loader2 className="h-8 w-8 animate-spin text-zinc-400 mb-4" />
                <p className="text-zinc-300 font-medium text-sm">
                  Generating Idempotent Instrumentation &amp; Pull Request...
                </p>
                <p className="text-zinc-500 text-xs mt-2">
                  Updating dependencies, injecting SDK entry code, committing to a feature branch, and opening PR
                </p>
              </div>
            )}

            {aiState === 'success' && injectResult && (
              <div className="p-6 lg:p-8 flex flex-col">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                  <p className="text-white font-medium flex items-center gap-2">
                    <Check className="w-5 h-5 text-emerald-500" /> Pull Request #{injectResult.prNumber} Raised
                  </p>
                  {injectResult.branch && (
                    <span className="text-xs font-mono px-2.5 py-1 rounded bg-zinc-900 border border-zinc-800 text-zinc-400">
                      {injectResult.branch}
                    </span>
                  )}
                </div>

                <div className="bg-black border border-zinc-800 p-4 rounded-md mb-6 space-y-3">
                  <p className="text-[13px] text-zinc-400">
                    Stack: <strong className="text-zinc-200">{injectResult.frameworkLabel || injectResult.framework}</strong>
                    {' · '}Ingestor: <code className="text-zinc-300">{injectResult.ingestorBase || ingestorUrl}</code>
                  </p>
                  <div>
                    <span className="text-xs text-zinc-500 block mb-1.5">Modified Files:</span>
                    <div className="flex flex-wrap gap-2">
                      {(injectResult.files || [injectResult.file]).filter(Boolean).map((f: string) => (
                        <code
                          key={f}
                          className="text-xs px-2.5 py-1 rounded bg-zinc-900 border border-zinc-800 text-zinc-200"
                        >
                          {f}
                        </code>
                      ))}
                    </div>
                  </div>
                  <p className="text-xs text-zinc-500 pt-2 border-t border-zinc-800">
                    Next step: Merge PR #{injectResult.prNumber} on GitHub, redeploy your service, visit the live URL, and click <strong>Verify Installation</strong>.
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-start justify-between border-t border-zinc-800 pt-5 gap-4">
                  <div className="flex items-center gap-2 pt-1.5">
                    <img src="/ai-icon.svg" alt="AI" className="w-5 h-5 object-contain" />
                    <span className="text-sm font-medium text-white">Ready to Merge &amp; Verify</span>
                  </div>
                  <div className="flex flex-col items-end gap-2 w-full sm:w-auto">
                    <div className="flex flex-wrap gap-3">
                      <a
                        href={injectResult.prUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="bg-zinc-800 text-white hover:bg-zinc-700 text-sm font-medium px-4 py-2 rounded-md transition-colors flex items-center gap-2"
                      >
                        <ExternalLink className="w-4 h-4" /> View Pull Request
                      </a>
                      <button
                        onClick={handleVerify}
                        disabled={verifying}
                        className="bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium px-4 py-2 rounded-md transition-colors flex items-center gap-2 disabled:opacity-60"
                      >
                        {verifying ? <Loader2 className="h-4 w-4 animate-spin" /> : <Eye className="h-4 w-4" />}
                        {verifying ? 'Checking...' : 'Verify Installation'}
                      </button>
                    </div>
                    <div className="w-full">{renderVerifyDiagnostics()}</div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
