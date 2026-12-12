"use client";

import React, { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  Activity, Search, Play, Pause, ChevronDown, 
  Terminal, Globe, Server, AlertCircle, Clock,
  ChevronRight, BarChart2
} from "lucide-react";
import { ObservabilitySetup } from "@/components/observability/ObservabilitySetup";
import { CustomSelect } from "@/components/ui/CustomSelect";
import { 
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell, Line, ComposedChart, Area 
} from "recharts";

// Utility to format duration
const formatDuration = (ms: number) => {
  if (ms < 1) return "< 1ms";
  if (ms < 1000) return `${ms.toFixed(0)}ms`;
  return `${(ms / 1000).toFixed(2)}s`;
};

// Map status code
const getStatusColor = (code?: number) => {
  if (!code) return "text-zinc-500 bg-zinc-500/10";
  if (code >= 200 && code < 300) return "text-emerald-400 bg-emerald-400/10 border-emerald-400/20";
  if (code >= 300 && code < 400) return "text-blue-400 bg-blue-400/10 border-blue-400/20";
  if (code >= 400 && code < 500) return "text-yellow-400 bg-yellow-400/10 border-yellow-400/20";
  if (code >= 500) return "text-red-400 bg-red-400/10 border-red-400/20";
  return "text-zinc-400 bg-zinc-800 border-zinc-700";
};

// Expandable trace details component
function TraceDetails({ trace }: { trace: any }) {
  const isError = trace.status_code === 2 || (trace.attributes?.['http.status_code'] && Number(trace.attributes['http.status_code']) >= 500);
  
  return (
    <div className="bg-[#111115] border-t border-zinc-700/80 p-5 sm:p-6 text-[13px]">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Basic Attributes */}
        <div className="lg:col-span-1 bg-[#18181d] border border-zinc-700/80 rounded-xl p-4 flex flex-col gap-3">
          <h4 className="text-zinc-200 font-semibold flex items-center gap-2 text-xs uppercase tracking-wider">
            <Server className="h-4 w-4 text-zinc-400" />
            Request Details
          </h4>
          <div className="space-y-2.5 text-zinc-400 text-xs">
            <div className="flex justify-between items-center border-b border-zinc-800 pb-2">
              <span>Method</span>
              <span className="text-zinc-100 font-mono font-medium">{trace.attributes?.['http.method'] || trace.http_method || '-'}</span>
            </div>
            <div className="flex justify-between items-center border-b border-zinc-800 pb-2">
              <span>Status</span>
              <span className={`font-mono font-semibold ${isError ? 'text-red-400' : 'text-emerald-400'}`}>
                {trace.attributes?.['http.status_code'] || (trace.status_code === 2 ? 'ERROR' : 'OK')}
              </span>
            </div>
            <div className="flex justify-between items-center border-b border-zinc-800 pb-2 gap-3">
              <span className="shrink-0">URL</span>
              <span className="text-zinc-200 truncate font-mono" title={trace.attributes?.['http.url']}>{trace.attributes?.['http.url'] || '-'}</span>
            </div>
            <div className="flex justify-between items-center border-b border-zinc-800 pb-2">
              <span>Duration</span>
              <span className="text-zinc-100 font-mono">{trace.duration_ms ? formatDuration(Number(trace.duration_ms)) : '-'}</span>
            </div>
            <div className="flex justify-between items-center pt-0.5">
              <span>Client IP</span>
              <span className="text-zinc-200 font-mono">{trace.attributes?.['net.peer.ip'] || '-'}</span>
            </div>
          </div>
        </div>

        {/* JSON Payload Inspector */}
        <div className="lg:col-span-2 bg-[#18181d] border border-zinc-700/80 rounded-xl p-4 flex flex-col gap-3">
          <h4 className="text-zinc-200 font-semibold flex items-center gap-2 text-xs uppercase tracking-wider">
            <Terminal className="h-4 w-4 text-zinc-400" />
            OpenTelemetry Attributes
          </h4>
          <div className="bg-[#0d0d11] border border-zinc-800 rounded-lg p-3.5 overflow-x-auto max-h-[280px] overflow-y-auto font-mono text-[11px] text-zinc-200 leading-relaxed">
            <pre>{JSON.stringify(trace.attributes, null, 2)}</pre>
          </div>
          
          {isError && trace.attributes?.['exception.stacktrace'] && (
            <>
              <h4 className="text-red-400 font-semibold mt-1 flex items-center gap-2 text-xs uppercase tracking-wider">
                <AlertCircle className="h-4 w-4" />
                Exception Stack Trace
              </h4>
              <div className="bg-[#1b0c0e] border border-red-500/30 rounded-lg p-3.5 overflow-x-auto max-h-[280px] overflow-y-auto font-mono text-[11px] text-red-200 leading-relaxed">
                <pre>{trace.attributes['exception.deobfuscated_stacktrace'] || trace.attributes['exception.stacktrace']}</pre>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default function ObservabilityTracesDashboard() {
  const router = useRouter();
  const params = useParams();
  const projectId = params.projectId as string;

  const [traces, setTraces] = useState<any[]>([]);
  const [histogramData, setHistogramData] = useState<any[]>([]);
  const [project, setProject] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [liveTail, setLiveTail] = useState(true);
  
  // Filters
  const [method, setMethod] = useState("");
  const [statusCode, setStatusCode] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  const [expandedTraceId, setExpandedTraceId] = useState<string | null>(null);
  
  // SSE EventSource ref
  const eventSourceRef = useRef<EventSource | null>(null);

  // Debounce search
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(searchQuery);
    }, 400);
    return () => clearTimeout(handler);
  }, [searchQuery]);

  // Fetch initial traces & histogram
  const fetchInitialData = useCallback(async () => {
    try {
      const qParams = new URLSearchParams();
      qParams.append('projectId', projectId);
      if (method) qParams.append('method', method);
      if (statusCode) qParams.append('statusCode', statusCode);
      
      const [tracesRes, histRes, projectRes] = await Promise.all([
        fetch(`${process.env.NEXT_PUBLIC_API_URL || ''}/api/observability/traces?${qParams.toString()}`, { credentials: 'include' }),
        fetch(`${process.env.NEXT_PUBLIC_API_URL || ''}/api/observability/traces/histogram?projectId=${projectId}`, { credentials: 'include' }),
        fetch(`${process.env.NEXT_PUBLIC_API_URL || ''}/api/projects/${projectId}`, { credentials: "include" })
      ]);

      if (tracesRes.ok) {
        const data = await tracesRes.json();
        setTraces(data.traces || []);
      }
      if (histRes.ok) {
        const hData = await histRes.json();
        setHistogramData(hData.histogram || []);
      }
      if (projectRes.ok) {
        setProject(await projectRes.json());
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [projectId, method, statusCode]);

  useEffect(() => {
    setLoading(true);
    fetchInitialData();
  }, [fetchInitialData]);

  // Setup Live Tail SSE (only once project observability is verified)
  useEffect(() => {
    if (!liveTail || !project?.observability?.verified) {
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
        eventSourceRef.current = null;
      }
      return;
    }

    let cancelled = false;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;

    const startSSE = () => {
      if (cancelled) return;
      const url = `${process.env.NEXT_PUBLIC_API_URL || ''}/api/observability/traces/stream?projectId=${projectId}`;
      const es = new EventSource(url, { withCredentials: true });
      
      es.onmessage = (event) => {
        try {
          const newTraces = JSON.parse(event.data);
          if (Array.isArray(newTraces) && newTraces.length > 0) {
            setTraces((prev) => {
              const combined = [...newTraces, ...prev];
              const unique = Array.from(new Map(combined.map(t => [t.span_id, t])).values());
              return unique.sort((a, b) => new Date(b.start_time).getTime() - new Date(a.start_time).getTime()).slice(0, 500);
            });
            fetchInitialData();
          }
        } catch (e) {
          console.error("SSE parse error", e);
        }
      };

      es.onerror = () => {
        es.close();
        if (!cancelled) {
          retryTimer = setTimeout(startSSE, 3000);
        }
      };

      eventSourceRef.current = es;
    };

    startSSE();

    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
        eventSourceRef.current = null;
      }
    };
  }, [liveTail, project?.observability?.verified, projectId, fetchInitialData]);

  const toggleTrace = (id: string) => {
    setExpandedTraceId(expandedTraceId === id ? null : id);
  };

  const filteredTraces = useMemo(() => {
    if (!debouncedSearch) return traces;
    const lowerSearch = debouncedSearch.toLowerCase();
    return traces.filter(t => 
      t.attributes?.['http.url']?.toLowerCase().includes(lowerSearch) ||
      t.attributes?.['http.method']?.toLowerCase().includes(lowerSearch) ||
      t.name?.toLowerCase().includes(lowerSearch) ||
      t.trace_id?.toLowerCase().includes(lowerSearch)
    );
  }, [traces, debouncedSearch]);

  if (project && !project.observability?.verified) {
    return (
      <div className="flex flex-col shrink-0 min-h-[calc(100vh-64px)] bg-black text-zinc-200 pb-24 font-sans p-4 sm:p-8">
        <ObservabilitySetup project={project} onVerified={fetchInitialData} />
      </div>
    );
  }

  if (loading) {
    return (
      <div className="w-full flex flex-col min-h-[calc(100vh-64px)] bg-black p-4 sm:p-8 pb-24 shrink-0">
        <div className="w-full space-y-6">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-zinc-800/80 pb-5">
            <div className="flex items-center gap-4">
              <div className="h-9 w-44 bg-zinc-800/60 rounded-lg animate-pulse" />
              <div className="h-8 w-32 bg-zinc-800/40 rounded-lg animate-pulse" />
            </div>
            <div className="flex items-center gap-3">
              <div className="h-9 w-[130px] bg-zinc-800/60 rounded-lg animate-pulse" />
              <div className="h-9 w-[150px] bg-zinc-800/60 rounded-lg animate-pulse" />
              <div className="h-9 w-[260px] bg-zinc-800/60 rounded-lg animate-pulse" />
            </div>
          </div>

          <div className="w-full rounded-2xl border border-zinc-700/80 bg-[#18181d] overflow-hidden p-6">
            <div className="flex items-center justify-between mb-5">
              <div className="h-5 w-52 bg-zinc-800/60 rounded-md animate-pulse" />
              <div className="h-6 w-24 bg-zinc-800/50 rounded-md animate-pulse" />
            </div>
            <div className="h-[200px] w-full bg-[#141418] border border-zinc-800 rounded-xl animate-pulse" />
          </div>

          <div className="w-full rounded-2xl border border-zinc-700/80 bg-[#18181d] overflow-hidden">
            <div className="px-5 py-4 border-b border-zinc-700/75 bg-[#21212a]">
              <div className="h-4 w-40 bg-zinc-800/60 rounded animate-pulse" />
            </div>
            <div className="divide-y divide-zinc-800/70 bg-[#141418]">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <div key={i} className="px-5 py-4 flex items-center gap-4">
                  <div className="w-24"><div className="h-4 w-16 bg-zinc-800/40 rounded animate-pulse" /></div>
                  <div className="w-20"><div className="h-4 w-12 bg-zinc-800/40 rounded animate-pulse" /></div>
                  <div className="flex-1"><div className="h-4 w-64 bg-zinc-800/40 rounded animate-pulse" /></div>
                  <div className="w-24 text-right"><div className="h-4 w-10 bg-zinc-800/40 rounded animate-pulse ml-auto" /></div>
                  <div className="w-28 text-right"><div className="h-6 w-14 bg-zinc-800/40 rounded-md animate-pulse ml-auto" /></div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full flex flex-col min-h-[calc(100vh-64px)] bg-black p-4 sm:p-8 pb-24 shrink-0">
      <div className="w-full space-y-6">
        {/* HEADER & CONTROLS */}
        <header className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 border-b border-zinc-800/80 pb-5">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-zinc-400">
              Realtime Span Stream
            </span>
            <div className="flex flex-wrap items-center gap-3 mt-1.5">
              <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-3">
                <span className="w-9 h-9 rounded-lg bg-[#18181b] border border-zinc-700/80 flex items-center justify-center shrink-0">
                  <Activity className="h-4 w-4 text-zinc-100" />
                </span>
                Live Traces
              </h1>

              {/* Live Tail Toggle */}
              <button 
                onClick={() => setLiveTail(!liveTail)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors border ${
                  liveTail 
                    ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/20' 
                    : 'bg-[#272730] text-zinc-300 border-zinc-600/80 hover:text-white'
                }`}
              >
                {liveTail ? <Pause className="h-3.5 w-3.5 fill-current" /> : <Play className="h-3.5 w-3.5 fill-current" />}
                {liveTail ? 'Live Tail Active' : 'Live Tail Paused'}
              </button>
            </div>
            <p className="text-zinc-400 mt-1.5 text-sm">
              Inspect live HTTP, database, and browser SDK spans with OpenTelemetry attribute inspection.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full lg:w-auto bg-[#18181d] border border-zinc-700/80 rounded-xl p-1.5">
            {/* Method Filter */}
            <div className="w-full sm:w-[130px]">
              <CustomSelect
                value={method}
                onChange={setMethod}
                options={[
                  { value: "", label: "All Methods" },
                  { value: "GET", label: "GET" },
                  { value: "POST", label: "POST" },
                  { value: "PUT", label: "PUT" },
                  { value: "DELETE", label: "DELETE" }
                ]}
              />
            </div>

            {/* Status Filter */}
            <div className="w-full sm:w-[155px]">
              <CustomSelect
                value={statusCode}
                onChange={setStatusCode}
                options={[
                  { value: "", label: "All Statuses" },
                  { value: "200", label: "200 OK" },
                  { value: "400", label: "400 Bad Request" },
                  { value: "404", label: "404 Not Found" },
                  { value: "500", label: "500 Server Error" },
                  { value: "ERROR", label: "Any Error (OTLP)" }
                ]}
              />
            </div>

            {/* Search */}
            <div className="relative w-full sm:w-[250px] group">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400 group-focus-within:text-indigo-400 transition-colors" />
              <input 
                type="text" 
                placeholder="Search URL, trace ID..." 
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="bg-[#121216] border border-zinc-700/80 text-zinc-100 text-[13px] rounded-lg pl-9 pr-3 h-9 w-full focus:outline-none focus:border-zinc-500 transition-colors placeholder:text-zinc-500 hover:bg-[#16161c]"
              />
            </div>
          </div>
        </header>

        {/* HISTOGRAM CHART */}
        <div className="w-full rounded-2xl border border-zinc-700/80 bg-[#18181d] overflow-hidden flex flex-col">
          <div className="flex items-center justify-between px-5 py-4 bg-[#21212a] border-b border-zinc-700/75">
            <div className="text-sm font-semibold text-white flex items-center gap-2.5">
              <BarChart2 className="h-4 w-4 text-indigo-400" />
              Request Volume &amp; Latency
            </div>
            <span className="text-[11px] font-medium text-zinc-300 bg-[#272730] px-2.5 py-1 rounded-md border border-zinc-600/80">
              Last 1 Hour
            </span>
          </div>
          
          <div className="w-full h-[210px] p-5 bg-[#141418]">
            {histogramData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={histogramData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="colorVolume" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#6366f1" stopOpacity={0.9}/>
                      <stop offset="95%" stopColor="#6366f1" stopOpacity={0.25}/>
                    </linearGradient>
                    <linearGradient id="colorLatency" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#34d399" stopOpacity={0.25}/>
                      <stop offset="95%" stopColor="#34d399" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  
                  <Tooltip 
                    contentStyle={{ backgroundColor: '#121216', border: '1px solid #3f3f46', borderRadius: '10px', fontSize: '12px', color: '#f4f4f5' }}
                    itemStyle={{ color: '#e4e4e7', fontWeight: 600, padding: '2px 0' }}
                    labelStyle={{ color: '#a1a1aa', marginBottom: '6px', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.05em', borderBottom: '1px solid #27272a', paddingBottom: '4px' }}
                    labelFormatter={(lbl) => new Date(lbl).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    cursor={{ fill: 'rgba(255,255,255,0.04)' }}
                  />
                  
                  <XAxis dataKey="bucket" stroke="#52525b" tick={{ fill: '#a1a1aa', fontSize: 11 }} tickFormatter={(lbl) => new Date(lbl).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} minTickGap={40} />
                  <YAxis yAxisId="left" hide domain={['auto', 'auto']} />
                  <YAxis yAxisId="right" orientation="right" stroke="#52525b" tick={{ fill: '#a1a1aa', fontSize: 11 }} tickFormatter={(v) => `${Math.round(v)}ms`} width={48} />
                  
                  <Bar yAxisId="left" dataKey="volume" name="Requests" fill="url(#colorVolume)" radius={[4, 4, 0, 0]} maxBarSize={36} />
                  
                  <Area type="monotone" yAxisId="right" dataKey="p90" name="P90 Latency (ms)" stroke="#34d399" strokeWidth={2} fill="url(#colorLatency)" activeDot={{ r: 4, fill: '#34d399', stroke: '#141418', strokeWidth: 2 }} />
                </ComposedChart>
              </ResponsiveContainer>
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center text-zinc-500 text-[13px] gap-3">
                <Clock className="h-6 w-6 opacity-30 animate-pulse" />
                Waiting for trace data...
              </div>
            )}
          </div>
        </div>

        {/* TRACES TABLE */}
        <div className="rounded-2xl border border-zinc-700/80 bg-[#18181d] overflow-hidden">
          <div className="px-5 py-4 bg-[#21212a] border-b border-zinc-700/75 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-white">Trace Stream</h2>
              <p className="text-xs text-zinc-400 mt-0.5">Click any row to inspect full request attributes and stack traces</p>
            </div>
            <span className="px-2.5 py-1 rounded-md bg-[#272730] border border-zinc-600/80 text-[11px] font-mono text-zinc-300">
              {filteredTraces.length} spans
            </span>
          </div>

          <div className="flex items-center gap-4 px-5 py-3 border-b border-zinc-700/75 bg-[#1b1b22] text-[11px] font-semibold text-zinc-300 uppercase tracking-wider">
            <div className="w-[100px] shrink-0">Time</div>
            <div className="w-[84px] shrink-0">Method</div>
            <div className="flex-1 min-w-0">URL / Name</div>
            <div className="w-[100px] shrink-0 text-right">Duration</div>
            <div className="w-[120px] shrink-0 text-right">Status / Code</div>
          </div>

          <div className="divide-y divide-zinc-800/80 flex flex-col bg-[#141418]">
            {filteredTraces.length === 0 ? (
              <div className="py-20 text-center text-zinc-500 text-sm">
                {loading ? 'Loading traces...' : 'No traces found matching your criteria.'}
              </div>
            ) : (
              filteredTraces.map((trace) => {
                const isError = trace.status_code === 2 || (trace.attributes?.['http.status_code'] && Number(trace.attributes['http.status_code']) >= 500);
                const rowKey = trace.span_id || trace.trace_id;
                const isExpanded = expandedTraceId === rowKey;
                const methodLabel = trace.attributes?.['http.method'] || trace.http_method || '-';
                const url = trace.attributes?.['http.url'] || trace.name || 'Unknown Trace';
                const code = trace.attributes?.['http.status_code'];
                const statusColor = getStatusColor(code ? Number(code) : undefined);

                return (
                  <React.Fragment key={trace.span_id}>
                    {/* Main Row */}
                    <div 
                      onClick={() => toggleTrace(rowKey)}
                      className={`flex items-center gap-4 px-5 py-3.5 text-[13px] cursor-pointer transition-colors ${
                        isExpanded ? 'bg-[#21212a]' : 'hover:bg-[#1f1f27]'
                      } ${isError ? 'bg-red-500/5 hover:bg-red-500/10' : ''}`}
                    >
                      {/* Time */}
                      <div className="w-[100px] shrink-0 text-zinc-400 font-mono text-xs tabular-nums">
                        {new Date(trace.start_time).toLocaleTimeString()}
                      </div>
                      
                      {/* Method */}
                      <div className="w-[84px] shrink-0">
                        <span className="inline-flex items-center justify-center px-2 py-0.5 rounded bg-[#272730] border border-zinc-700 font-mono text-[11px] font-semibold text-zinc-200">
                          {methodLabel}
                        </span>
                      </div>

                      {/* URL / Name */}
                      <div className="flex-1 min-w-0 flex items-center gap-2.5">
                        {isError && <AlertCircle className="h-4 w-4 text-red-400 shrink-0" />}
                        <span className={`truncate font-mono text-xs ${isError ? 'text-red-300 font-medium' : 'text-zinc-200'}`} title={url}>
                          {url}
                        </span>
                      </div>

                      {/* Duration */}
                      <div className="w-[100px] shrink-0 text-right font-mono text-xs text-zinc-300 tabular-nums">
                        {formatDuration(trace.duration_ms)}
                      </div>

                      {/* Status */}
                      <div className="w-[120px] shrink-0 flex items-center justify-end gap-3">
                        <span className={`px-2.5 py-0.5 rounded-md font-mono text-[11px] font-semibold border ${statusColor}`}>
                          {code || (isError ? 'ERROR' : 'OK')}
                        </span>
                        <ChevronRight className={`h-4 w-4 text-zinc-500 transition-transform ${isExpanded ? 'rotate-90 text-zinc-200' : ''}`} />
                      </div>
                    </div>

                    {/* Details Panel */}
                    {isExpanded && <TraceDetails trace={trace} />}
                  </React.Fragment>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
