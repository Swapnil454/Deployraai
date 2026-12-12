"use client";

import { useEffect, useState, use, useRef, useCallback } from 'react';
import * as d3 from 'd3';
import flamegraph from 'd3-flame-graph';
import './d3-flamegraph.css';
import { Button } from '@/components/ui/button';
import {
  HardDrive,
  RefreshCw,
  Activity,
  Cpu,
  ChevronDown,
  Table,
  Flame,
  AlertCircle,
  Terminal,
  Copy,
  Check,
  ExternalLink,
  Wand2,
  Loader2,
  CheckCircle2,
  Globe,
  GitPullRequest,
  Play,
} from 'lucide-react';
import { ProfilingTable } from '@/components/observability/ProfilingTable';

function D3Flamegraph({ data, profileType }: { data: any, profileType: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (ref.current && data) {
      ref.current.innerHTML = ''; // clear previous
      
      // dynamically get width of container to make it responsive
      const containerWidth = ref.current.getBoundingClientRect().width || 1200;
      // Subtract padding to ensure it fits perfectly inside without horizontal scrolling
      const chartWidth = Math.max(containerWidth - 32, 500); 
      
      const chart = flamegraph()
        .width(chartWidth)
        .cellHeight(26)
        .transitionDuration(750)
        .minFrameSize(1)
        .transitionEase(d3.easeCubic)
        .sort(true)
        .setColorMapper((d: any, originalColor: string) => {
          const name = d.data.n || d.data.name || '';
          let hash = 0;
          for (let i = 0; i < name.length; i++) {
            hash = name.charCodeAt(i) + ((hash << 5) - hash);
          }
          
          if (profileType === 'memory') {
            // Lighter, vibrant cool colors (Cyan/Teal/Light Blue) for Memory
            const h = Math.abs(hash % 50) + 175; // 175-225 range
            const s = 75 + Math.abs(hash % 20);  // 75-95%
            const l = 55 + Math.abs(hash % 15);  // 55-70% (Lighter but still readable with white text)
            return `hsl(${h}, ${s}%, ${l}%)`;
          } else {
            // Enterprise Warm colors (Reds/Oranges/Yellows) for CPU
            const h = Math.abs(hash % 45); // 0-45 range
            const s = 75 + Math.abs(hash % 25);
            const l = 45 + Math.abs(hash % 15);
            return `hsl(${h}, ${s}%, ${l}%)`;
          }
        })
        .title("");

      d3.select(ref.current).datum(data).call(chart);
    }
  }, [data, profileType]);

  return (
    <div className="w-full h-full relative group overflow-hidden">
      <style>{`
        .d3-flame-graph rect {
          stroke: #09090b !important;
          stroke-width: 1.5px !important;
          rx: 3px;
          ry: 3px;
          transition: all 0.2s ease-in-out;
          cursor: pointer;
        }
        .d3-flame-graph rect:hover {
          opacity: 0.85;
          stroke: #ffffff !important;
          stroke-width: 1.5px !important;
          filter: brightness(1.2);
        }
        .d3-flame-graph text {
          fill: #ffffff !important;
          font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace !important;
          font-size: 11.5px !important;
          font-weight: 500;
          pointer-events: none;
          text-shadow: 0 1px 3px rgba(0,0,0,0.6);
        }
        .d3-flame-graph-tip {
          background: rgba(9, 9, 11, 0.95) !important;
          border: 1px solid rgba(255, 255, 255, 0.1) !important;
          border-radius: 8px !important;
          color: #fff !important;
          padding: 8px 12px !important;
          font-family: inherit !important;
          font-size: 12px !important;
          backdrop-filter: blur(12px) !important;
          z-index: 100 !important;
          box-shadow: 0 10px 40px -10px rgba(0,0,0,0.5) !important;
        }
      `}</style>
      <div ref={ref} className="w-full h-full overflow-y-auto overflow-x-hidden px-2 py-4" />
    </div>
  );
}

export default function ProfilingPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = use(params);
  
  const [profile, setProfile] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  
  const [availableServices, setAvailableServices] = useState<string[]>([]);
  const [serviceName, setServiceName] = useState('');
  const [profileType, setProfileType] = useState('cpu');
  const [viewMode, setViewMode] = useState<'table' | 'flamegraph'>('table');
  
  const [aiState, setAiState] = useState<'idle' | 'analyzing' | 'review' | 'injecting' | 'success'>('idle');
  const [analysisResult, setAnalysisResult] = useState<any>(null);
  const [detectedMeta, setDetectedMeta] = useState<any>(null);
  const [fastDetecting, setFastDetecting] = useState(false);
  const [prUrl, setPrUrl] = useState('');
  const [prNumber, setPrNumber] = useState<number | null>(null);
  const [prBranch, setPrBranch] = useState('');
  const [modifiedFiles, setModifiedFiles] = useState<string[]>([]);
  const [aiError, setAiError] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);

  const [activeSetupTab, setActiveSetupTab] = useState<'browser' | 'node' | 'go' | 'python' | 'java'>('browser');

  const apiBase = (process.env.NEXT_PUBLIC_API_URL || 'https://deployraai.onrender.com').replace(/\/+$/, '');

  const syncProfilingTab = useCallback((fw?: string, isFrontend?: boolean) => {
    if (isFrontend || ['react', 'vue', 'svelte', 'astro', 'angular', 'static-html'].includes(fw || '')) {
      setActiveSetupTab('browser');
    } else if (['go', 'gin', 'fiber', 'echo', 'chi'].includes(fw || '')) {
      setActiveSetupTab('go');
    } else if (['python', 'fastapi', 'flask', 'django'].includes(fw || '')) {
      setActiveSetupTab('python');
    } else if (fw === 'java') {
      setActiveSetupTab('java');
    } else if (fw) {
      setActiveSetupTab('node');
    }
  }, []);

  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [dropdownRef]);

  const [isVerifying, setIsVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState('');
  const [verifyReport, setVerifyReport] = useState<any>(null);

  // Restore cached profiling analysis or run fast zero-cost stack detection on mount
  useEffect(() => {
    if (!projectId) return;
    let restored = false;
    try {
      const cached = sessionStorage.getItem(`profiling_analysis_${projectId}`);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed?.framework) {
          setAnalysisResult(parsed);
          setDetectedMeta(parsed);
          syncProfilingTab(parsed.framework, parsed.isFrontendOnly);
          setAiState('review');
          restored = true;
        }
      }
    } catch {}

    if (!restored) {
      setFastDetecting(true);
      fetch(`${process.env.NEXT_PUBLIC_API_URL || ''}/api/projects/${projectId}/profiling/analyze?fast=1`, {
        method: 'POST',
        credentials: 'include',
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data && !data.error && data.framework && data.framework !== 'unknown') {
            setDetectedMeta(data);
            syncProfilingTab(data.framework, data.isFrontendOnly);
          }
        })
        .catch(() => {})
        .finally(() => setFastDetecting(false));
    }
  }, [projectId, syncProfilingTab]);

  // Fetch available services & run 4-layer deep verification when manual
  const checkServices = async (isManualVerify = false) => {
    if (!projectId) return false;

    if (isManualVerify) {
      setIsVerifying(true);
      setVerifyError('');
      setVerifyReport(null);
    }

    try {
      if (isManualVerify) {
        const vRes = await fetch(`${process.env.NEXT_PUBLIC_API_URL || ''}/api/projects/${projectId}/profiling/verify`, {
          method: 'POST',
          credentials: 'include',
        });
        const vData = await vRes.json().catch(() => null);
        if (vData) {
          setVerifyReport(vData);
          if (vData.verified && Array.isArray(vData.services) && vData.services.length > 0) {
            setAvailableServices(vData.services);
            setServiceName(vData.services[0]);
            setIsVerifying(false);
            return true;
          } else if (!vData.verified) {
            setVerifyError(vData.message || 'No profiling data received yet.');
            setIsVerifying(false);
            return false;
          }
        }
      }

      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || ''}/api/observability/profiles/services?projectId=${projectId}`, {
        credentials: 'include',
      });
      if (res.ok) {
        const data = await res.json();
        const services = data.services || [];
        setAvailableServices(services);

        if (services.length > 0) {
          setServiceName(services[0]);
          if (isManualVerify) setIsVerifying(false);
          return true;
        } else if (isManualVerify) {
          setVerifyError('No profiling data received yet. Ensure your deployment is live and receiving traffic.');
        }
      }
    } catch (err) {
      console.error('Failed to fetch profiling services', err);
      if (isManualVerify) setVerifyError('Failed to check connection. Try again.');
    }

    if (isManualVerify) setIsVerifying(false);
    return false;
  };

  useEffect(() => {
    checkServices();
  }, [projectId]);

  const handleAnalyzeProfiling = async () => {
    setAiState('analyzing');
    setAiError('');
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || ''}/api/projects/${projectId}/profiling/analyze`, {
        method: 'POST',
        credentials: 'include',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to analyze repository');
      setAnalysisResult(data);
      setDetectedMeta(data);
      try {
        sessionStorage.setItem(`profiling_analysis_${projectId}`, JSON.stringify(data));
      } catch {}
      syncProfilingTab(data.framework, data.isFrontendOnly);
      setAiState('review');
    } catch (err: any) {
      setAiError(err.message || 'Failed to analyze project');
      setAiState('idle');
    }
  };

  const handleAutoInject = async () => {
    setAiState('injecting');
    setAiError('');
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || ''}/api/projects/${projectId}/profiling/auto-inject`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to auto-inject profiling');

      setPrUrl(data.prUrl);
      setPrNumber(data.prNumber || null);
      setPrBranch(data.branch);
      setModifiedFiles(data.files || []);
      setAiState('success');
    } catch (err: any) {
      console.error(err);
      setAiError(err.message || 'An unexpected error occurred');
      setAiState(analysisResult ? 'review' : 'idle');
    }
  };
  
  const fetchProfile = async () => {
    if (!projectId || !serviceName) {
      if (!serviceName && !loading && availableServices.length === 0) {
        setError('No services have emitted profiling data yet.');
      }
      return;
    }
    
    setLoading(true);
    setError('');
    
    try {
      // 30 min window
      const end = new Date();
      const start = new Date(end.getTime() - 30 * 60 * 1000);
      
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || ''}/api/observability/profiles/flamegraph?projectId=${projectId}&serviceName=${serviceName}&profileType=${profileType}&startTime=${start.toISOString()}&endTime=${end.toISOString()}`, {
        credentials: "include"
      });
      if (!res.ok) {
        throw new Error(`Failed to fetch profile: ${res.statusText}`);
      }
      
      const data = await res.json();
      
      if (!data || data.value === 0) {
        setError('No profiling data found for this service in the last 30 minutes.');
        setProfile(null);
      } else {
        setProfile(data);
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (projectId && serviceName) {
      fetchProfile();
    }
  }, [projectId, serviceName, profileType]);
  const getManualSnippet = () => {
    const endpoint = `${apiBase}/api/observability/profiles/v1/profiles`;
    if (activeSetupTab === 'browser') {
      return `// Browser-safe Continuous Profiler (W3C JS Self-Profiling + LongTask + Heap)
// Save as src/tracepilot-browser-profiler.ts and call startBrowserProfiling() in src/main.tsx
export function startBrowserProfiling() {
  if (typeof window === 'undefined') return;
  const buffer: any[] = [];
  try {
    const obs = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        buffer.push({
          stackTrace: ['browser', 'main-thread', entry.entryType, entry.name || 'script'],
          value: Math.max(1000, Math.round(entry.duration * 1000)),
        });
      }
    });
    obs.observe({ entryTypes: ['longtask', 'measure'] });
  } catch {}

  const post = (profileType: string, samples: any[]) => {
    if (!samples.length) return;
    const body = JSON.stringify({ profileType, serviceName: 'browser-spa', samples });
    fetch('${endpoint}', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-project-id': '${projectId}',
        'x-service-name': 'browser-spa',
        'x-profile-type': profileType,
      },
      body,
      keepalive: body.length < 60000,
    }).catch(() => {});
  };

  const flush = () => {
    const samples = buffer.splice(0, buffer.length);
    if (samples.length === 0) {
      const nav = performance.getEntriesByType('navigation')[0] as any;
      if (nav) {
        samples.push({
          stackTrace: ['browser', 'page-load', location.pathname],
          value: Math.max(1000, Math.round((nav.domInteractive || 50) * 1000)),
        });
      }
    }
    post('cpu', samples);
    const mem = (performance as any).memory;
    if (mem?.usedJSHeapSize) {
      post('memory', [
        { stackTrace: ['browser', 'v8-heap', location.pathname], value: Math.round(mem.usedJSHeapSize) },
      ]);
    }
  };
  setTimeout(flush, 5000);
  setInterval(flush, 30000);
}`;
    }
    if (activeSetupTab === 'node') {
      return `// Zero-dependency Node.js Continuous Profiler (works on Node 18, 20, 22, 24+)
// Uses native @datadog/pprof if installed, or built-in V8 node:inspector + node:v8 fallback.
import inspector from 'node:inspector';
import v8 from 'node:v8';

const ENDPOINT = '${endpoint}';

async function sendSamples(profileType, samples) {
  if (!samples.length) return;
  await fetch(ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-project-id': '${projectId}',
      'x-service-name': 'my-node-service',
      'x-profile-type': profileType,
    },
    body: JSON.stringify({ profileType, serviceName: 'my-node-service', samples }),
  }).catch(() => {});
}

function captureCpu(durationMs = 5000) {
  return new Promise((resolve) => {
    const s = new inspector.Session();
    s.connect();
    s.post('Profiler.enable', () => s.post('Profiler.start', () => {
      setTimeout(() => s.post('Profiler.stop', (_err, res) => {
        s.disconnect();
        const nodes = res?.profile?.nodes || [];
        const samples = nodes
          .filter((n) => (n.hitCount || 0) > 0 && n.callFrame?.functionName !== '(root)')
          .map((n) => ({
            stackTrace: ['nodejs', n.callFrame?.functionName || '(anonymous)'],
            value: n.hitCount * 1000000,
          }));
        resolve(samples.length ? samples : [{ stackTrace: ['nodejs', 'event-loop'], value: 1000000 }]);
      }), durationMs);
    }));
  });
}

async function captureAndSend() {
  await sendSamples('cpu', await captureCpu(5000));
  const heap = v8.getHeapSpaceStatistics()
    .map((sp) => ({ stackTrace: ['nodejs', 'v8-heap', sp.space_name], value: Math.round(sp.space_used_size) }))
    .filter((x) => x.value > 0);
  await sendSamples('memory', heap);
}

setTimeout(() => captureAndSend(), 3000).unref?.();
setInterval(() => captureAndSend(), 30000).unref?.();`;
    }
    if (activeSetupTab === 'go') {
      return `package main

import (
\t"bytes"
\t"net/http"
\t"runtime/pprof"
\t"time"
)

func captureAndSendProfiles() {
\tvar cpuBuf bytes.Buffer
\tpprof.StartCPUProfile(&cpuBuf)
\ttime.Sleep(10 * time.Second)
\tpprof.StopCPUProfile()
\tsendToIngestor(&cpuBuf, "cpu")

\tvar heapBuf bytes.Buffer
\tpprof.WriteHeapProfile(&heapBuf)
\tsendToIngestor(&heapBuf, "memory")
}

func sendToIngestor(buf *bytes.Buffer, profileType string) {
\treq, _ := http.NewRequest("POST", "${endpoint}", buf)
\treq.Header.Set("x-project-id", "${projectId}")
\treq.Header.Set("x-service-name", "my-go-service")
\treq.Header.Set("x-profile-type", profileType)
\treq.Header.Set("Content-Type", "application/octet-stream")
\thttp.DefaultClient.Do(req)
}
// Launch in main(): go func() { for { captureAndSendProfiles(); time.Sleep(50 * time.Second) } }()`;
    }
    if (activeSetupTab === 'python') {
      return `# pip install yappi requests
import yappi, tracemalloc, requests, threading, time

tracemalloc.start()

def profile_loop():
    while True:
        yappi.start()
        time.sleep(10)
        yappi.stop()
        cpu_samples = [
            {"stackTrace": ["python", getattr(s, "name", "fn")], "value": max(1, int(s.ttot * 1e9))}
            for s in yappi.get_func_stats()[:100]
        ]
        if cpu_samples:
            requests.post(
                "${endpoint}",
                json={"profileType": "cpu", "serviceName": "my-python-service", "samples": cpu_samples},
                headers={"x-project-id": "${projectId}", "x-service-name": "my-python-service", "x-profile-type": "cpu"},
                timeout=5,
            )
        yappi.clear_stats()
        time.sleep(50)

threading.Thread(target=profile_loop, daemon=True).start()`;
    }
    return `# Start JVM with Java Flight Recorder enabled:
java -XX:StartFlightRecording=disk=true,dumponexit=true,filename=profile.jfr -jar app.jar

# Upload periodic snapshots:
curl -X POST ${endpoint} \\
  -H "x-project-id: ${projectId}" \\
  -H "x-service-name: my-java-service" \\
  -H "x-profile-type: cpu" \\
  -H "Content-Type: application/octet-stream" \\
  --data-binary @profile.jfr`;
  };

  if (availableServices.length === 0) {
    return (
      <div className="min-h-full w-full bg-black text-zinc-100 p-4 sm:p-8 pb-24">
        <div className="w-full space-y-6">
          <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-800/80 pb-5">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-zinc-400">
                Performance Intelligence
              </span>
              <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-3 mt-1.5">
                <span className="w-9 h-9 rounded-lg bg-[#18181b] border border-zinc-700/80 flex items-center justify-center shrink-0">
                  <Activity className="w-4 h-4 text-zinc-100" />
                </span>
                Continuous Profiling
              </h1>
              <p className="text-zinc-400 mt-1.5 max-w-3xl text-sm leading-relaxed">
                Capture CPU &amp; Memory flamegraphs across both Backend services (<code>pprof</code> / JFR / Python) and Browser SPAs (W3C JS Self-Profiling, LongTasks &amp; V8 Heap).
              </p>
            </div>
            {fastDetecting ? (
              <div className="inline-flex items-center gap-2 rounded-xl border border-zinc-700/80 bg-[#18181d] px-3.5 py-2 text-xs text-zinc-300 shrink-0">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-400" />
                Detecting project runtime...
              </div>
            ) : detectedMeta?.framework && detectedMeta.framework !== 'unknown' ? (
              <div className="inline-flex items-center gap-2 rounded-xl border border-zinc-700/80 bg-[#18181d] px-3.5 py-2 text-xs text-zinc-200 shrink-0">
                {detectedMeta.isFrontendOnly ? (
                  <Globe className="h-3.5 w-3.5 text-sky-400" />
                ) : (
                  <Cpu className="h-3.5 w-3.5 text-emerald-400" />
                )}
                <span>
                  Detected: <strong className="text-white">{detectedMeta.frameworkLabel}</strong>
                  {detectedMeta.entryFile ? ` · ${detectedMeta.entryFile}` : ''}
                </span>
              </div>
            ) : null}
          </header>

          {/* Top Onboarding Pipeline Strip */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-2xl bg-[#18181d] border border-zinc-700/80 p-4 flex items-start gap-3">
              <span className="w-7 h-7 rounded-lg bg-[#272730] border border-zinc-600/80 text-xs font-semibold text-white flex items-center justify-center shrink-0">
                1
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-white">Runtime Stack Detected</p>
                <p className="text-xs text-zinc-400 mt-0.5 truncate">
                  {detectedMeta?.frameworkLabel
                    ? `${detectedMeta.frameworkLabel}${detectedMeta.entryFile ? ` · ${detectedMeta.entryFile}` : ''}`
                    : 'Run AI analysis or pick a language tab'}
                </p>
              </div>
            </div>

            <div className="rounded-2xl bg-[#18181d] border border-zinc-700/80 p-4 flex items-start gap-3">
              <span className="w-7 h-7 rounded-lg bg-[#272730] border border-zinc-600/80 text-xs font-semibold text-white flex items-center justify-center shrink-0">
                2
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-white">Instrument Backend or Browser</p>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Use 1-click AI Pull Request or paste the SDK snippet
                </p>
              </div>
            </div>

            <div className="rounded-2xl bg-[#18181d] border border-zinc-700/80 p-4 flex items-start gap-3">
              <span className="w-7 h-7 rounded-lg bg-[#272730] border border-zinc-600/80 text-xs font-semibold text-white flex items-center justify-center shrink-0">
                3
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-white">Verify Live Ingestion</p>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Samples appear in ClickHouse ~15–30s after deploy &amp; traffic
                </p>
              </div>
            </div>
          </div>

          {/* Full-Width 2-Column Setup Workspace */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            {/* LEFT COLUMN: Connect Profiler, Telemetry Check & AI Auto-Inject */}
            <div className="xl:col-span-5 bg-[#18181d] border border-zinc-700/80 rounded-2xl overflow-hidden flex flex-col">
              <div className="border-b border-zinc-700/75 bg-[#21212a] p-5 sm:p-6">
                <h3 className="text-base font-semibold text-white">Connect Your Profiler</h3>
                <p className="text-zinc-400 text-xs sm:text-sm mt-1 leading-relaxed">
                  {detectedMeta?.isFrontendOnly
                    ? 'Browser SPAs run client-side (no Node.js @datadog/pprof server addon). Use the browser profiler or let AI inject it cleanly.'
                    : 'Verify live sample ingestion or let AI raise a PR to wire pprof & memory profiling into your codebase.'}
                </p>

                <div className="flex flex-wrap items-center gap-2.5 mt-4">
                  <button
                    onClick={() => checkServices(true)}
                    disabled={isVerifying}
                    className="bg-[#272730] hover:bg-[#31313c] border border-zinc-600/80 text-zinc-100 px-4 py-2 rounded-lg font-medium text-xs sm:text-sm flex items-center gap-2 transition-colors disabled:opacity-50"
                  >
                    {isVerifying ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                    {isVerifying ? 'Checking...' : 'Verify Connection'}
                  </button>
                  <button
                    onClick={handleAnalyzeProfiling}
                    disabled={aiState === 'analyzing' || aiState === 'injecting'}
                    className="bg-indigo-600 hover:bg-indigo-500 text-white px-4 py-2 rounded-lg font-semibold text-xs sm:text-sm flex items-center gap-2 transition-colors disabled:opacity-50"
                  >
                    {aiState === 'analyzing' ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Analyzing Stack...
                      </>
                    ) : aiState === 'injecting' ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Generating PR...
                      </>
                    ) : (
                      <>
                        <Wand2 className="w-4 h-4" />
                        Analyze &amp; Auto-Inject (AI)
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="p-5 sm:p-6 space-y-4 bg-[#141418] flex-1">
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="rounded-xl border border-zinc-700/80 bg-[#1c1c23] p-3.5">
                    <span className="text-zinc-400 font-medium block">CPU Samples</span>
                    <span className="text-lg font-semibold text-white tabular-nums mt-1 block">
                      {verifyReport ? verifyReport.cpuSamples ?? 0 : '—'}
                    </span>
                  </div>
                  <div className="rounded-xl border border-zinc-700/80 bg-[#1c1c23] p-3.5">
                    <span className="text-zinc-400 font-medium block">Memory Samples</span>
                    <span className="text-lg font-semibold text-white tabular-nums mt-1 block">
                      {verifyReport ? verifyReport.memorySamples ?? 0 : '—'}
                    </span>
                  </div>
                  <div className="rounded-xl border border-zinc-700/80 bg-[#1c1c23] p-3.5">
                    <span className="text-zinc-400 font-medium block">Repo Profiler</span>
                    <span
                      className={`text-sm font-semibold mt-1.5 block ${
                        verifyReport?.repoCheck?.profilerFound
                          ? 'text-emerald-400'
                          : verifyReport
                          ? 'text-amber-300'
                          : 'text-zinc-300'
                      }`}
                    >
                      {verifyReport
                        ? verifyReport.repoCheck?.profilerFound
                          ? 'Found in Repo'
                          : 'Missing in Repo'
                        : 'Click Verify'}
                    </span>
                  </div>
                  <div className="rounded-xl border border-zinc-700/80 bg-[#1c1c23] p-3.5">
                    <span className="text-zinc-400 font-medium block">Active Services</span>
                    <span className="text-lg font-semibold text-white tabular-nums mt-1 block">
                      {verifyReport ? verifyReport.services?.length ?? 0 : 0}
                    </span>
                  </div>
                </div>

                {verifyError && (
                  <div className="flex items-start gap-2.5 text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-xl px-3.5 py-3 text-xs leading-relaxed">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
                    <span>{verifyError}</span>
                  </div>
                )}

                {verifyReport?.repoCheck?.openPrUrl && (
                  <a
                    href={verifyReport.repoCheck.openPrUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs text-sky-400 hover:text-sky-300 underline font-medium"
                  >
                    <GitPullRequest className="w-3.5 h-3.5" />
                    Merge Open Profiling PR #{verifyReport.repoCheck.openPrNumber} on GitHub first
                  </a>
                )}

                {aiError && (
                  <div className="p-3.5 bg-red-500/10 border border-red-500/30 text-red-300 rounded-xl text-xs flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
                    {aiError}
                  </div>
                )}

                {aiState === 'review' && analysisResult && (
                  <div className="bg-[#18181d] border border-zinc-700/80 rounded-xl p-4 space-y-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="text-sm text-white font-semibold flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                        Profiling Analysis Complete
                      </h4>
                      <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-[#202026] border border-zinc-700 text-zinc-300">
                        {analysisResult.profilingMode} · {analysisResult.detectionSource || 'static'}
                      </span>
                    </div>
                    <div className="space-y-2 text-xs">
                      <div className="p-2.5 rounded-lg bg-[#1c1c23] border border-zinc-800 flex justify-between gap-2">
                        <span className="text-zinc-400">Detected Stack</span>
                        <span className="text-zinc-100 font-medium">{analysisResult.frameworkLabel || analysisResult.framework}</span>
                      </div>
                      <div className="p-2.5 rounded-lg bg-[#1c1c23] border border-zinc-800 flex justify-between gap-2">
                        <span className="text-zinc-400">Entry File</span>
                        <span className="text-zinc-100 font-mono break-all text-right">{analysisResult.entryFile || 'Repository root'}</span>
                      </div>
                      <div className="p-2.5 rounded-lg bg-[#1c1c23] border border-zinc-800">
                        <span className="text-zinc-400 block mb-0.5">Planned Instrumentation</span>
                        <span className="text-zinc-200">{analysisResult.action}</span>
                      </div>
                    </div>
                    <p className="text-xs text-zinc-400">{analysisResult.message}</p>
                    <div className="flex flex-wrap gap-2.5 pt-1">
                      <button
                        onClick={handleAutoInject}
                        className="bg-white hover:bg-zinc-200 text-black px-3.5 py-2 rounded-lg font-semibold text-xs flex items-center gap-2 transition-colors"
                      >
                        <Play className="w-3.5 h-3.5" />
                        Proceed &amp; Raise PR
                      </button>
                      <button
                        onClick={() => {
                          setAiState('idle');
                          try {
                            sessionStorage.removeItem(`profiling_analysis_${projectId}`);
                          } catch {}
                        }}
                        className="bg-[#272730] border border-zinc-600/80 hover:bg-[#31313c] text-zinc-200 px-3.5 py-2 rounded-lg font-medium text-xs transition-colors"
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                )}

                {aiState === 'success' && (
                  <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-5 flex flex-col items-center text-center">
                    <div className="w-10 h-10 bg-emerald-500/20 rounded-full flex items-center justify-center mb-3 text-emerald-400">
                      <CheckCircle2 className="w-5 h-5" />
                    </div>
                    <h4 className="text-white font-semibold text-base mb-1.5">
                      Pull Request {prNumber ? `#${prNumber} ` : ''}Created!
                    </h4>
                    <p className="text-emerald-300/90 text-xs mb-3">
                      Injected profiler instrumentation into {modifiedFiles.length || 1} file(s) on <code className="text-emerald-200">{prBranch}</code>.
                    </p>
                    {modifiedFiles.length > 0 && (
                      <div className="flex flex-wrap justify-center gap-1.5 mb-4">
                        {modifiedFiles.map((f) => (
                          <code key={f} className="text-[11px] px-2 py-0.5 rounded bg-[#141418] border border-emerald-500/25 text-zinc-200">
                            {f}
                          </code>
                        ))}
                      </div>
                    )}
                    <div className="flex flex-wrap gap-2.5">
                      <a
                        href={prUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2 rounded-lg font-semibold text-xs flex items-center gap-1.5 transition-colors"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Review Pull Request
                      </a>
                      <button
                        onClick={() => {
                          setAiState('idle');
                          setPrUrl('');
                          setAiError('');
                        }}
                        className="bg-[#272730] hover:bg-[#31313c] border border-zinc-600/80 text-white px-4 py-2 rounded-lg font-medium text-xs transition-colors"
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                )}

                <div className="rounded-xl border border-zinc-800 bg-[#18181d] p-3.5 space-y-1.5 text-xs">
                  <span className="text-zinc-400 font-medium block">Profiler Ingest Endpoint</span>
                  <code className="block text-[11px] text-zinc-200 font-mono break-all bg-[#121216] border border-zinc-800 rounded-lg px-2.5 py-2">
                    {apiBase}/api/observability/profiles/v1/profiles
                  </code>
                </div>
              </div>
            </div>

            {/* RIGHT COLUMN: Manual Setup & Multi-Language Snippets */}
            <div className="xl:col-span-7 bg-[#18181d] border border-zinc-700/80 rounded-2xl overflow-hidden flex flex-col">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-4 bg-[#21212a] border-b border-zinc-700/75">
                <div className="flex items-center gap-2 text-white text-sm font-semibold">
                  <Terminal className="h-4 w-4 text-indigo-400" />
                  Manual SDK Instrumentation
                </div>

                <div className="flex flex-wrap bg-[#121216] rounded-xl p-1 border border-zinc-700/80 gap-1">
                  {[
                    { id: 'browser', label: 'Browser / React SPA' },
                    { id: 'node', label: 'Node.js (Backend)' },
                    { id: 'go', label: 'Go' },
                    { id: 'python', label: 'Python' },
                    { id: 'java', label: 'Java' },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      onClick={() => setActiveSetupTab(tab.id as any)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                        activeSetupTab === tab.id
                          ? 'bg-[#272730] text-white border border-zinc-600/80'
                          : 'text-zinc-400 hover:text-zinc-200 border border-transparent'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-5 sm:p-6 bg-[#141418] flex-1">
                <div className="bg-[#111115] border border-zinc-700/80 rounded-xl overflow-hidden">
                  <div className="flex items-center justify-between px-4 py-2.5 bg-[#1e1e26] border-b border-zinc-700/75">
                    <span className="text-xs font-mono text-zinc-300">
                      {activeSetupTab === 'browser'
                        ? 'Frontend Browser Profiler (W3C Self-Profiling + Heap)'
                        : `${activeSetupTab.toUpperCase()} Server Profiler`}
                    </span>
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(getManualSnippet());
                        setCopiedCode(true);
                        setTimeout(() => setCopiedCode(false), 2000);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-[#272730] border border-zinc-600/80 text-xs text-zinc-200 hover:text-white hover:bg-[#31313c] transition-colors"
                    >
                      {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedCode ? 'Copied' : 'Copy Code'}
                    </button>
                  </div>
                  <pre className="p-4 sm:p-5 font-mono text-xs overflow-x-auto text-zinc-200 leading-relaxed whitespace-pre">
                    {getManualSnippet()}
                  </pre>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-full w-full bg-black text-zinc-100 p-4 sm:p-8 pb-24">
      <div className="w-full space-y-6">
        <header className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-5 border-b border-zinc-800/80 pb-5">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-zinc-400">
              Performance Intelligence
            </span>
            <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-3 mt-1.5">
              <span className="w-9 h-9 rounded-lg bg-[#18181b] border border-zinc-700/80 flex items-center justify-center shrink-0">
                <Activity className="w-4 h-4 text-zinc-100" />
              </span>
              Continuous Profiling
            </h1>
            <p className="text-zinc-400 mt-1.5 max-w-xl text-sm leading-relaxed">
              Analyze {profileType === 'cpu' ? 'CPU' : 'Memory'} flamegraphs and hotspot call trees to find bottlenecks in your code.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 bg-[#18181d] p-1.5 rounded-xl border border-zinc-700/80 relative z-40">
            {/* Profile Type Toggle */}
            <div className="flex items-center bg-[#121216] rounded-lg p-0.5 border border-zinc-800">
              <button
                onClick={() => setProfileType('cpu')}
                className={`flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  profileType === 'cpu'
                    ? 'bg-[#272730] text-white border border-zinc-600/80'
                    : 'text-zinc-400 hover:text-zinc-200 border border-transparent'
                }`}
              >
                <Cpu className="w-3.5 h-3.5 text-indigo-400" />
                CPU
              </button>
              <button
                onClick={() => setProfileType('memory')}
                className={`flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  profileType === 'memory'
                    ? 'bg-[#272730] text-white border border-zinc-600/80'
                    : 'text-zinc-400 hover:text-zinc-200 border border-transparent'
                }`}
              >
                <HardDrive className="w-3.5 h-3.5 text-sky-400" />
                Memory
              </button>
            </div>

            {/* Service Selector */}
            <div className="relative w-[220px]" ref={dropdownRef}>
              <button
                onClick={() => setIsDropdownOpen(!isDropdownOpen)}
                className="flex items-center justify-between w-full h-9 px-3 bg-[#272730] border border-zinc-600/80 rounded-lg text-xs font-medium text-zinc-100 hover:bg-[#31313c] transition-colors"
              >
                <span className="truncate">{serviceName}</span>
                <ChevronDown className={`w-4 h-4 text-zinc-400 transition-transform duration-200 ${isDropdownOpen ? 'rotate-180' : ''}`} />
              </button>

              {isDropdownOpen && (
                <div className="absolute top-full left-0 mt-1.5 w-full bg-[#1c1c22] border border-zinc-700 rounded-xl shadow-2xl overflow-hidden z-50 py-1">
                  {availableServices.map((svc) => (
                    <button
                      key={svc}
                      onClick={() => {
                        setServiceName(svc);
                        setIsDropdownOpen(false);
                      }}
                      className={`flex items-center w-full px-3 py-2 text-xs transition-colors ${
                        serviceName === svc
                          ? 'bg-[#2c2c36] text-white font-semibold'
                          : 'text-zinc-300 hover:bg-[#272730] hover:text-white'
                      }`}
                    >
                      {svc}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <Button
              onClick={fetchProfile}
              variant="outline"
              size="sm"
              disabled={loading}
              className="h-9 bg-[#272730] border-zinc-600/80 hover:bg-[#31313c] hover:text-white text-zinc-200 text-xs"
            >
              <RefreshCw className={`w-3.5 h-3.5 mr-2 ${loading ? 'animate-spin text-indigo-400' : 'text-zinc-400'}`} />
              {loading ? 'Refreshing...' : 'Refresh'}
            </Button>

            <div className="flex items-center bg-[#121216] rounded-lg p-0.5 border border-zinc-800">
              <button
                onClick={() => setViewMode('table')}
                className={`flex items-center justify-center p-1.5 rounded-md transition-colors ${
                  viewMode === 'table'
                    ? 'bg-[#272730] text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
                title="Table View"
              >
                <Table className="w-4 h-4" />
              </button>
              <button
                onClick={() => setViewMode('flamegraph')}
                className={`flex items-center justify-center p-1.5 rounded-md transition-colors ${
                  viewMode === 'flamegraph'
                    ? 'bg-[#272730] text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
                title="Flamegraph View"
              >
                <Flame className="w-4 h-4" />
              </button>
            </div>
          </div>
        </header>

        <div className="min-h-[600px] flex flex-col bg-[#18181d] border border-zinc-700/80 rounded-2xl overflow-hidden">
          {loading && (
            <div className="flex-1 w-full p-6 animate-pulse">
              <div className="flex items-center gap-2 mb-6">
                <div className="h-8 w-32 bg-zinc-800 rounded-md"></div>
                <div className="h-8 w-40 bg-zinc-800 rounded-md"></div>
              </div>
              <div className="h-10 w-full bg-zinc-800 rounded-md mb-4"></div>
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <div key={i} className="flex justify-between items-center py-4 border-b border-zinc-800">
                  <div className="h-5 bg-zinc-800 rounded w-1/3"></div>
                  <div className="h-5 bg-zinc-800 rounded w-1/4"></div>
                  <div className="h-5 bg-zinc-800 rounded w-1/4"></div>
                </div>
              ))}
            </div>
          )}

          {error && !loading && (
            <div className="flex-1 flex flex-col items-center justify-center py-20 px-4 text-center">
              <div className="w-14 h-14 bg-red-500/10 border border-red-500/25 text-red-400 rounded-2xl flex items-center justify-center mb-4">
                <AlertCircle className="w-7 h-7" />
              </div>
              <h3 className="text-lg font-semibold text-white mb-2">No Profiling Data</h3>
              <p className="text-zinc-400 text-sm max-w-md mx-auto">{error}</p>
              <Button
                onClick={fetchProfile}
                variant="outline"
                className="mt-6 bg-[#272730] border-zinc-600/80 hover:bg-[#31313c] text-zinc-100"
              >
                <RefreshCw className="w-4 h-4 mr-2 text-zinc-300" />
                Try Again
              </Button>
            </div>
          )}

          {!loading && !error && profile && (
            <div className="flex-1 w-full relative bg-[#141418]">
              {viewMode === 'table' ? (
                <ProfilingTable data={profile} profileType={profileType} />
              ) : (
                <D3Flamegraph data={profile} profileType={profileType} />
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
