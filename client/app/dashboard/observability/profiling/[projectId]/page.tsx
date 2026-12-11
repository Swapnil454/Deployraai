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

  const flush = () => {
    const samples = buffer.splice(0, buffer.length);
    if (samples.length === 0) {
      const nav = performance.getEntriesByType('navigation')[0] as any;
      if (nav) samples.push({ stackTrace: ['browser', 'page-load', location.pathname], value: Math.max(1000, Math.round((nav.domInteractive || 50) * 1000)) });
    }
    if (samples.length > 0) {
      fetch('${endpoint}', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-project-id': '${projectId}', 'x-service-name': 'browser-spa', 'x-profile-type': 'cpu' },
        body: JSON.stringify({ profileType: 'cpu', serviceName: 'browser-spa', samples }),
        keepalive: true,
      }).catch(() => {});
    }
    const mem = (performance as any).memory;
    if (mem?.usedJSHeapSize) {
      fetch('${endpoint}', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-project-id': '${projectId}', 'x-service-name': 'browser-spa', 'x-profile-type': 'memory' },
        body: JSON.stringify({ profileType: 'memory', serviceName: 'browser-spa', samples: [{ stackTrace: ['browser', 'v8-heap', location.pathname], value: Math.round(mem.usedJSHeapSize) }] }),
        keepalive: true,
      }).catch(() => {});
    }
  };
  setTimeout(flush, 5000);
  setInterval(flush, 30000);
}`;
    }
    if (activeSetupTab === 'node') {
      return `# Install native backend profiler (Node.js server only — never install in browser SPAs)
npm install @datadog/pprof

// In your backend startup file (e.g., server.js / index.ts):
import * as pprof from '@datadog/pprof';
pprof.heap.start(128 * 1024, 64);

async function sendProfile(buf, profileType) {
  await fetch('${endpoint}', {
    method: 'POST',
    headers: { 'x-project-id': '${projectId}', 'x-service-name': 'my-node-service', 'x-profile-type': profileType, 'Content-Type': 'application/octet-stream' },
    body: buf,
  });
}
async function captureAndSend() {
  const cpuBuf = await pprof.encode(await pprof.time.profile({ durationMillis: 5000 }));
  await sendProfile(cpuBuf, 'cpu');
  const heapBuf = await pprof.encode(pprof.heap.profile());
  await sendProfile(heapBuf, 'memory');
}
setTimeout(() => captureAndSend().catch(() => {}), 3000);
setInterval(() => captureAndSend().catch(() => {}), 30000);`;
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
      <div className="shrink-0 p-6 pb-24 space-y-6 max-w-[1200px] mx-auto w-full">
        <div className="mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-white flex items-center gap-3">
              <Activity className="w-8 h-8 text-indigo-400" />
              Continuous Profiling
            </h1>
            <p className="text-zinc-400 mt-2 max-w-2xl text-sm leading-relaxed">
              Capture CPU &amp; Memory flamegraphs across both Backend services (<code>pprof</code> / JFR / Python) and Browser SPAs (W3C JS Self-Profiling, LongTasks &amp; V8 Heap).
            </p>
          </div>
          {fastDetecting ? (
            <div className="inline-flex items-center gap-2 rounded-full border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-400 shrink-0">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Detecting project runtime...
            </div>
          ) : detectedMeta?.framework && detectedMeta.framework !== 'unknown' ? (
            <div className="inline-flex items-center gap-2 rounded-full border border-zinc-700 bg-zinc-900 px-3.5 py-1.5 text-xs text-zinc-200 shrink-0">
              {detectedMeta.isFrontendOnly ? (
                <Globe className="h-3.5 w-3.5 text-blue-400" />
              ) : (
                <Cpu className="h-3.5 w-3.5 text-emerald-400" />
              )}
              <span>
                Detected: <strong>{detectedMeta.frameworkLabel}</strong>
                {detectedMeta.entryFile ? ` · ${detectedMeta.entryFile}` : ''}
              </span>
            </div>
          ) : null}
        </div>

        <div className="bg-zinc-950/60 border border-zinc-800/60 rounded-xl overflow-x-clip shrink-0 shadow-2xl backdrop-blur-xl">
          <div className="border-b border-zinc-800/60 bg-zinc-900/40 p-6 lg:p-8">
            <div className="flex flex-col md:flex-row md:justify-between md:items-start gap-4">
              <div>
                <h3 className="text-xl font-semibold text-white mb-2">Connect Your Profiler</h3>
                <p className="text-zinc-400 text-sm">
                  {detectedMeta?.isFrontendOnly
                    ? 'Browser SPAs run client-side (no Node.js @datadog/pprof server addon). Use the browser-safe profiler below or let AI inject it cleanly.'
                    : 'Send server pprof or browser performance profiles to the ingestor to generate Flamegraphs.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <button
                  onClick={() => checkServices(true)}
                  disabled={isVerifying}
                  className="bg-zinc-800 hover:bg-zinc-700 text-white px-4 py-2 rounded-md font-medium text-sm flex items-center gap-2 transition-colors disabled:opacity-50"
                >
                  {isVerifying ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                  {isVerifying ? 'Checking...' : 'Verify Connection'}
                </button>
                <button
                  onClick={handleAnalyzeProfiling}
                  disabled={aiState === 'analyzing' || aiState === 'injecting'}
                  className="bg-indigo-600 hover:bg-indigo-500 text-white px-4 py-2 rounded-md font-medium text-sm flex items-center gap-2 transition-colors disabled:opacity-50"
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

            {(verifyError || verifyReport) && (
              <div className="mt-4 p-4 bg-[#0b0b0b] border border-zinc-800 rounded-lg space-y-3 text-xs">
                {verifyError && (
                  <div className="flex items-start gap-2 text-red-400">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{verifyError}</span>
                  </div>
                )}
                {verifyReport && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <div className="rounded border border-zinc-800 bg-black px-2.5 py-1.5 flex justify-between">
                      <span className="text-zinc-500">CPU Samples</span>
                      <span className="font-mono text-zinc-200">{verifyReport.cpuSamples ?? 0}</span>
                    </div>
                    <div className="rounded border border-zinc-800 bg-black px-2.5 py-1.5 flex justify-between">
                      <span className="text-zinc-500">Memory Samples</span>
                      <span className="font-mono text-zinc-200">{verifyReport.memorySamples ?? 0}</span>
                    </div>
                    <div className="rounded border border-zinc-800 bg-black px-2.5 py-1.5 flex justify-between">
                      <span className="text-zinc-500">Repo Profiler</span>
                      <span className={verifyReport.repoCheck?.profilerFound ? 'text-emerald-400' : 'text-amber-400'}>
                        {verifyReport.repoCheck?.profilerFound ? 'Found' : 'Missing'}
                      </span>
                    </div>
                    <div className="rounded border border-zinc-800 bg-black px-2.5 py-1.5 flex justify-between">
                      <span className="text-zinc-500">Services</span>
                      <span className="font-mono text-zinc-200">{verifyReport.services?.length ?? 0}</span>
                    </div>
                  </div>
                )}
                {verifyReport?.repoCheck?.openPrUrl && (
                  <a
                    href={verifyReport.repoCheck.openPrUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-blue-400 hover:text-blue-300 underline"
                  >
                    <GitPullRequest className="w-3.5 h-3.5" />
                    Merge Open Profiling PR #{verifyReport.repoCheck.openPrNumber} on GitHub first
                  </a>
                )}
              </div>
            )}

            {aiError && (
              <div className="mt-4 p-3 bg-red-500/10 border border-red-500/20 text-red-400 rounded-md text-sm flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                {aiError}
              </div>
            )}

            {aiState === 'review' && analysisResult && (
              <div className="mt-6 bg-black border border-zinc-800 rounded-lg p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-white font-semibold flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    Profiling Analysis Complete
                  </h4>
                  <span className="text-[11px] font-mono px-2.5 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-zinc-400">
                    Mode: {analysisResult.profilingMode} · {analysisResult.detectionSource || 'static'}
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                  <div>
                    <span className="text-zinc-500 text-xs block mb-1">Detected Stack</span>
                    <span className="text-zinc-200 font-medium">{analysisResult.frameworkLabel || analysisResult.framework}</span>
                  </div>
                  <div>
                    <span className="text-zinc-500 text-xs block mb-1">Target Entry File</span>
                    <span className="text-zinc-200 font-mono text-xs break-all">{analysisResult.entryFile || 'Repository root'}</span>
                  </div>
                  <div>
                    <span className="text-zinc-500 text-xs block mb-1">Planned Instrumentation</span>
                    <span className="text-zinc-200">{analysisResult.action}</span>
                  </div>
                </div>
                <p className="text-xs text-zinc-400 border-t border-zinc-800 pt-3">{analysisResult.message}</p>
                <div className="flex flex-wrap gap-3 pt-1">
                  <button
                    onClick={handleAutoInject}
                    className="bg-white hover:bg-zinc-200 text-black px-4 py-2 rounded-md font-medium text-xs flex items-center gap-2 transition-colors"
                  >
                    <Play className="w-3.5 h-3.5" />
                    Proceed &amp; Raise Profiling PR
                  </button>
                  <button
                    onClick={() => {
                      setAiState('idle');
                      try {
                        sessionStorage.removeItem(`profiling_analysis_${projectId}`);
                      } catch {}
                    }}
                    className="bg-zinc-900 border border-zinc-800 hover:bg-zinc-800 text-zinc-200 px-4 py-2 rounded-md font-medium text-xs transition-colors"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            )}

            {aiState === 'success' && (
              <div className="mt-6 bg-green-500/10 border border-green-500/20 rounded-lg p-6 flex flex-col items-center text-center">
                <div className="w-12 h-12 bg-green-500/20 rounded-full flex items-center justify-center mb-4 text-green-400">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <h4 className="text-white font-semibold text-lg mb-2">
                  Pull Request {prNumber ? `#${prNumber} ` : ''}Created!
                </h4>
                <p className="text-green-400/80 text-sm mb-4 max-w-md">
                  DeployAI injected profiler instrumentation into {modifiedFiles.length || 1} file(s) on branch <code className="text-green-300">{prBranch}</code>.
                </p>
                {modifiedFiles.length > 0 && (
                  <div className="flex flex-wrap justify-center gap-2 mb-5">
                    {modifiedFiles.map((f) => (
                      <code key={f} className="text-xs px-2.5 py-1 rounded bg-black/60 border border-green-500/20 text-zinc-200">
                        {f}
                      </code>
                    ))}
                  </div>
                )}
                <div className="flex flex-wrap gap-4">
                  <a
                    href={prUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="bg-green-600 hover:bg-green-500 text-white px-5 py-2.5 rounded-md font-medium text-sm flex items-center gap-2 transition-colors"
                  >
                    <ExternalLink className="w-4 h-4" />
                    Review Pull Request
                  </a>
                  <button
                    onClick={() => {
                      setAiState('idle');
                      setPrUrl('');
                      setAiError('');
                    }}
                    className="bg-zinc-800 hover:bg-zinc-700 text-white px-5 py-2.5 rounded-md font-medium text-sm transition-colors"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="p-6 lg:p-8 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-zinc-800/60">
              <div className="flex items-center gap-2 text-zinc-500 text-[13px] font-medium">
                <Terminal className="h-4 w-4" />
                MANUAL SETUP
              </div>

              <div className="flex flex-wrap bg-zinc-900 rounded-md p-1 border border-zinc-800 gap-1">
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
                    className={`px-3.5 py-1.5 text-xs font-medium rounded-sm transition-colors ${
                      activeSetupTab === tab.id
                        ? 'bg-zinc-800 text-white shadow-sm'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-black border border-zinc-800/80 rounded-lg overflow-hidden">
              <div className="flex items-center justify-between px-4 py-2.5 bg-zinc-900/60 border-b border-zinc-800/80">
                <span className="text-xs font-mono text-zinc-400">
                  {activeSetupTab === 'browser'
                    ? 'Frontend Browser Profiler (no @datadog/pprof needed)'
                    : `${activeSetupTab.toUpperCase()} Server Profiler`}
                </span>
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(getManualSnippet());
                    setCopiedCode(true);
                    setTimeout(() => setCopiedCode(false), 2000);
                  }}
                  className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white transition-colors"
                >
                  {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedCode ? 'Copied' : 'Copy Code'}
                </button>
              </div>
              <pre className="p-4 font-mono text-xs overflow-x-auto text-zinc-300 leading-relaxed whitespace-pre">
                {getManualSnippet()}
              </pre>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="shrink-0 p-6 pb-24 space-y-6 max-w-[1600px] mx-auto w-full">
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-6 mb-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-white flex items-center gap-3">
            <Activity className="w-8 h-8 text-white" />
            Continuous Profiling
          </h1>
          <p className="text-zinc-400 mt-2 max-w-xl text-sm leading-relaxed">
            Analyze {profileType === 'cpu' ? 'CPU' : 'Memory'} flamegraphs to find performance bottlenecks in your code.
          </p>
        </div>
        
        <div className="flex flex-wrap items-center gap-3 bg-zinc-900/40 p-1.5 rounded-xl border border-zinc-800/60 backdrop-blur-xl shadow-lg relative z-50">
          
          {/* Custom Toggle for Profile Type */}
          <div className="flex items-center bg-zinc-950/80 rounded-lg p-0.5 border border-zinc-800/50 shadow-inner">
            <button
              onClick={() => setProfileType('cpu')}
              className={`flex items-center gap-2 px-3.5 py-1.5 text-sm font-medium rounded-md transition-all duration-200 ${
                profileType === 'cpu' 
                  ? 'bg-indigo-500/10 text-indigo-400 shadow-sm' 
                  : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/50'
              }`}
            >
              <Cpu className="w-4 h-4" />
              CPU
            </button>
            <button
              onClick={() => setProfileType('memory')}
              className={`flex items-center gap-2 px-3.5 py-1.5 text-sm font-medium rounded-md transition-all duration-200 ${
                profileType === 'memory' 
                  ? 'bg-indigo-500/10 text-indigo-400 shadow-sm' 
                  : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/50'
              }`}
            >
              <HardDrive className="w-4 h-4" />
              Memory
            </button>
          </div>

          <div className="h-6 w-px bg-zinc-800/60 mx-0.5"></div>

          {/* Custom Built Service Selector */}
          <div className="relative w-[220px]" ref={dropdownRef}>
            <button 
              onClick={() => setIsDropdownOpen(!isDropdownOpen)}
              className="flex items-center justify-between w-full h-9 px-3 bg-zinc-950/80 border border-zinc-800/50 rounded-md text-sm text-zinc-100 hover:bg-zinc-900 focus:outline-none focus:ring-1 focus:ring-indigo-500/50 shadow-inner transition-colors"
            >
              <span className="truncate">
                {serviceName}
              </span>
              <ChevronDown className={`w-4 h-4 text-zinc-400 transition-transform duration-200 ${isDropdownOpen ? 'rotate-180' : ''}`} />
            </button>
            
            {isDropdownOpen && (
              <div className="absolute top-full left-0 mt-1 w-full bg-zinc-900 border border-zinc-700/80 rounded-md shadow-xl overflow-hidden z-50 backdrop-blur-2xl">
                {availableServices.map((svc) => (
                  <button
                    key={svc}
                    onClick={() => {
                      setServiceName(svc);
                      setIsDropdownOpen(false);
                    }}
                    className={`flex items-center w-full px-3 py-2 text-sm transition-colors ${
                      serviceName === svc 
                        ? 'bg-indigo-500/10 text-indigo-400 font-medium' 
                        : 'text-zinc-300 hover:bg-zinc-800/80 hover:text-white'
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
            className="h-9 bg-zinc-950/80 border-zinc-800/50 hover:bg-zinc-900 hover:text-white transition-all shadow-inner text-zinc-300"
          >
            <RefreshCw className={`w-4 h-4 mr-2 ${loading ? 'animate-spin text-indigo-400' : 'text-zinc-400'}`} />
            {loading ? 'Refreshing...' : 'Refresh'}
          </Button>

          <div className="h-6 w-px bg-zinc-800/60 mx-0.5"></div>

          <div className="flex items-center bg-zinc-950/80 rounded-lg p-0.5 border border-zinc-800/50 shadow-inner">
            <button
              onClick={() => setViewMode('table')}
              className={`flex items-center justify-center p-1.5 rounded-md transition-all duration-200 ${
                viewMode === 'table' 
                  ? 'bg-zinc-800 text-white shadow-sm' 
                  : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/50'
              }`}
              title="Table View"
            >
              <Table className="w-4 h-4" />
            </button>
            <button
              onClick={() => setViewMode('flamegraph')}
              className={`flex items-center justify-center p-1.5 rounded-md transition-all duration-200 ${
                viewMode === 'flamegraph' 
                  ? 'bg-zinc-800 text-white shadow-sm' 
                  : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/50'
              }`}
              title="Flamegraph View"
            >
              <Flame className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      <div className="min-h-[600px] flex flex-col bg-zinc-950/40 border border-zinc-800/40 rounded-xl overflow-hidden shadow-[0_8px_30px_rgb(0,0,0,0.12)] backdrop-blur-xl">
        {loading && (
          <div className="flex-1 w-full p-6 animate-pulse">
            <div className="flex items-center gap-2 mb-6">
              <div className="h-8 w-32 bg-zinc-800/50 rounded-md"></div>
              <div className="h-8 w-40 bg-zinc-800/50 rounded-md"></div>
            </div>
            <div className="h-10 w-full bg-zinc-800/50 rounded-md mb-4"></div>
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="flex justify-between items-center py-4 border-b border-zinc-800/40">
                <div className="h-5 bg-zinc-800/50 rounded w-1/3"></div>
                <div className="h-5 bg-zinc-800/50 rounded w-1/4"></div>
                <div className="h-5 bg-zinc-800/50 rounded w-1/4"></div>
              </div>
            ))}
          </div>
        )}
        
        {error && !loading && (
          <div className="flex-1 flex flex-col items-center justify-center py-20 px-4 text-center">
            <div className="w-16 h-16 bg-red-500/10 text-red-400 rounded-2xl flex items-center justify-center mb-4">
              <AlertCircle className="w-8 h-8" />
            </div>
            <h3 className="text-xl font-medium text-white mb-2">No Profiling Data</h3>
            <p className="text-zinc-400 max-w-md mx-auto">{error}</p>
            <Button 
              onClick={fetchProfile} 
              variant="outline"
              className="mt-6 bg-zinc-900 border-zinc-700 hover:bg-zinc-800"
            >
              <RefreshCw className="w-4 h-4 mr-2 text-zinc-400" />
              Try Again
            </Button>
          </div>
        )}
        
        {!loading && !error && profile && (
          <div className="flex-1 w-full relative">
            {viewMode === 'table' ? (
              <ProfilingTable data={profile} profileType={profileType} />
            ) : (
              <D3Flamegraph data={profile} profileType={profileType} />
            )}
          </div>
        )}
      </div>
    </div>
  );
}
