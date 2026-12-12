"use client";

import { useState, useEffect } from "react";
import { useRouter, useParams, useSearchParams } from "next/navigation";
import { ArrowLeft, CheckCircle2, Link2, Loader2, ExternalLink, Copy, Check, AlertCircle, Server, RefreshCw, Rocket, ChevronUp, ChevronDown, ChevronRight, Globe, Zap, Clock, ArrowUp, XCircle, AlertTriangle, Wrench, Activity, Radio, Route, FileCode2, BarChart3 } from "lucide-react";

const PLATFORM_LABELS: Record<string, string> = {
  vercel: "Vercel",
  render: "Render",
  railway: "Railway",
  netlify: "Netlify",
  cloudflare: "Cloudflare",
};

function formatPlatformName(platform?: string | null) {
  const key = (platform || "").toLowerCase().trim();
  if (!key || key === "none") return "Service";
  return PLATFORM_LABELS[key] || key.charAt(0).toUpperCase() + key.slice(1);
}

function inferPlatformFromUrl(url?: string | null): string | null {
  const raw = (url || "").toLowerCase();
  if (!raw) return null;
  if (raw.includes("vercel.app")) return "vercel";
  if (raw.includes("netlify.app")) return "netlify";
  if (raw.includes("onrender.com")) return "render";
  if (raw.includes("railway.app")) return "railway";
  return null;
}

function resolveMonitorPlatform(
  monitor: any,
  frontendPlatform: string,
  backendPlatform: string
): string {
  const explicit = (monitor?.platform || "").toLowerCase().trim();
  if (explicit && explicit !== "none") return explicit;
  const fromUrl = inferPlatformFromUrl(monitor?.url);
  if (fromUrl) return fromUrl;
  const fallback = monitor?.type?.toLowerCase() === "backend" ? backendPlatform : frontendPlatform;
  return fallback && fallback !== "none" ? fallback : "unknown";
}

function PlatformLogo({
  platform,
  size = "lg",
}: {
  platform?: string | null;
  size?: "xs" | "sm" | "lg";
}) {
  const normalized = (platform || "").toLowerCase().trim();
  const dim =
    size === "xs"
      ? "h-3.5 w-3.5"
      : size === "sm"
      ? "h-5 w-5"
      : "h-7 w-7";

  switch (normalized) {
    case "vercel":
      return (
        <svg
          viewBox="0 0 1155 1000"
          fill="none"
          aria-label="Vercel"
          className={`${dim} shrink-0 text-white`}
        >
          <path d="m577.3 0 577.4 1000H0z" fill="currentColor" />
        </svg>
      );
    case "render":
      return (
        <svg
          viewBox="0 0 21 21"
          fill="currentColor"
          aria-label="Render"
          className={`${dim} shrink-0 text-white`}
        >
          <path d="M15.6491 0.00582604C12.9679 -0.120371 10.7133 1.81847 10.3286 4.373C10.3134 4.49154 10.2905 4.60627 10.2715 4.72099C9.67356 7.90268 6.88955 10.3119 3.5457 10.3119C2.35364 10.3119 1.23395 10.006 0.258977 9.47058C0.140914 9.40557 0 9.4897 0 9.62354V10.3081V20.6218H10.2677V12.8894C10.2677 11.4668 11.4178 10.3119 12.8346 10.3119H15.4015C18.3074 10.3119 20.6458 7.89121 20.5315 4.94662C20.4287 2.29649 18.2884 0.132023 15.6491 0.00582604Z" />
        </svg>
      );
    case "railway":
      return (
        <svg
          viewBox="67 15 144 144"
          fill="none"
          aria-label="Railway"
          className={`${dim} shrink-0 text-white`}
        >
          <path
            d="M204.443 116.854C193.075 141.7 168.049 158.997 138.924 158.997C90.2988 158.262 73.4029 117.029 73.3311 116.854H204.443Z"
            fill="currentColor"
          />
          <path
            d="M138.924 15C178.732 15.0003 211.001 47.2522 211 87.0293C210.993 94.7072 209.756 102.334 207.332 109.62H70.835C69.9423 106.835 69.3467 104.312 69.3467 104.312H169.343C175.731 104.311 181.006 101.043 183.458 95.5635C186.122 89.6007 184.994 83.3758 181.076 77.9619C176.838 72.1086 169.728 63.8922 164.805 60.1699C155.733 53.3073 144.205 52.3 134.825 51.9873L132.133 51.8877C127.784 51.7062 126.956 51.6064 104.693 51.6064V51.6152C104.693 51.6152 85.856 51.6272 76.1846 51.6475C88.5599 29.7872 111.994 15 138.924 15Z"
            fill="currentColor"
          />
          <path
            d="M177.241 91.1748C176.416 94.3667 173.877 96.9404 169.343 96.9404H67.6152C67.3529 95.0449 67.171 93.1222 67.0557 91.1748H177.241Z"
            fill="currentColor"
          />
          <path
            d="M104.673 58.8369C123.768 58.8369 127.022 58.915 131.819 59.1123C146.208 59.726 156.269 57.6306 174.968 81.7881C175.485 82.4465 175.998 83.122 176.38 83.8682H67C67.1026 81.4421 67.325 79.0211 67.668 76.6172H125.163V69.3164H69.1123C69.77 66.3355 71.1219 62.6702 72.5225 58.8896C83.342 58.8608 94.4528 58.8369 104.673 58.8369Z"
            fill="currentColor"
          />
        </svg>
      );
    case "netlify":
      return (
        <svg
          viewBox="0 0 165 209"
          fill="none"
          aria-label="Netlify"
          className={`${dim} shrink-0`}
        >
          <path
            d="M135.454 131.681L134.361 130.587L134.368 98.9172C134.368 93.4541 132.22 89.2182 125.625 89.0806C122.234 88.9926 118.354 89.0729 114.209 89.2488L113.59 89.8834L113.598 130.587L112.504 131.681H99.3913L98.2979 130.587V77.5388L99.3913 76.4454L128.901 76.1778C143.685 76.1778 149.668 86.3356 149.668 97.8009V130.587L148.575 131.681H135.454Z"
            fill="#FFFFFF"
          />
          <g stroke="#2FE3E3" strokeWidth="14" strokeLinecap="round" strokeLinejoin="round">
            <path d="M124 7V48" />
            <path d="M124 161V202" />
            <path d="M65 43L82 60" />
            <path d="M65 166L82 149" />
            <path d="M7 104H69" />
          </g>
        </svg>
      );
    case "cloudflare":
      return <img src="/cloudflare.svg" alt="Cloudflare" className={`${dim} shrink-0 object-contain`} />;
    default:
      return <Globe className={`${dim} shrink-0 text-zinc-300`} />;
  }
}

function PlatformPill({
  platform,
  prefix,
}: {
  platform?: string | null;
  prefix?: string;
}) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-[#1f1f26] px-2.5 py-1 text-xs font-semibold text-zinc-100">
      <PlatformLogo platform={platform} size="xs" />
      <span>{prefix ? `${prefix} · ${formatPlatformName(platform)}` : formatPlatformName(platform)}</span>
    </span>
  );
}

export default function DeployPage() {
  const router = useRouter();
  const params = useParams();
  const searchParams = useSearchParams();
  const projectId = params.id;

  const [loading, setLoading] = useState(true);
  const [project, setProject] = useState<any>(null);
  const [integrations, setIntegrations] = useState<any>(null);
  const [activeModalProvider, setActiveModalProvider] = useState<string | null>(null);
  const [activeDisconnectProvider, setActiveDisconnectProvider] = useState<string | null>(null);
  const [apiKey, setApiKey] = useState("");
  const [savingKey, setSavingKey] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [copiedRecord, setCopiedRecord] = useState<string | null>(null);

  const handleCopyRecord = (value: string, key: string) => {
    navigator.clipboard.writeText(value);
    setCopiedRecord(key);
    setTimeout(() => setCopiedRecord(null), 2000);
  };

  const [activeDeploymentId, setActiveDeploymentId] = useState<string | null>(null);
  const [deploymentLogs, setDeploymentLogs] = useState<any>(null);
  const [showLogs, setShowLogs] = useState(true);
  const [deploymentsHistory, setDeploymentsHistory] = useState<any[]>([]);
  const [deploying, setDeploying] = useState(false);
  const [deployingTarget, setDeployingTarget] = useState<string | null>(null);

  const [toast, setToast] = useState<{message: string, type: "success"|"error"} | null>(null);
  const showToast = (message: string, type: "success"|"error") => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  const [monitors, setMonitors] = useState<any[]>([]);
  const [checkingMonitorId, setCheckingMonitorId] = useState<string | null>(null);

  useEffect(() => {
    fetchData();
    fetchDeploymentsHistory();
    fetchMonitors();
    
    const errorParam = searchParams.get('error');
    if (errorParam) {
      alert(`Connection failed: ${errorParam}. Please check your credentials and try again.`);
      // Optional: remove error from URL
      router.replace(`/dashboard/projects/${projectId}/deploy`, { scroll: false });
    }
  }, [projectId, searchParams, router]);

  const fetchData = async () => {
    try {
      setLoading(true);
      const [projRes, intRes] = await Promise.all([
        fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/projects/${projectId}`, { credentials: "include" }),
        fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/integrations/status`, { credentials: "include" })
      ]);
      
      if (!projRes.ok || !intRes.ok) throw new Error("Failed to load");
      
      const pData = await projRes.json();
      const iData = await intRes.json();
      
      setProject(pData);
      setIntegrations(iData);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const fetchDeploymentsHistory = async () => {
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/projects/${projectId}/deployments?t=${Date.now()}`, { 
        credentials: "include",
        cache: "no-store"
      });
      if (res.ok) {
        const data = await res.json();
        setDeploymentsHistory(data);
      }
    } catch (e) { console.error(e); }
  };



  const fetchMonitors = async () => {
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/projects/${projectId}/monitors?t=${Date.now()}`, { 
        credentials: "include",
        cache: "no-store"
      });
      if (res.ok) {
        const data = await res.json();
        setMonitors(data.monitors || []);
      }
    } catch (e) { console.error(e); }
  };

  useEffect(() => {
    let interval: any;
    
    const fetchActiveDeployment = async () => {
      try {
        const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/deployments/${activeDeploymentId}?t=${Date.now()}`, { 
          credentials: "include",
          cache: "no-store"
        });
        if (res.ok) {
          const data = await res.json();
          setDeploymentLogs(data);
          
          // Real-time update the history list item so it shows progress!
          setDeploymentsHistory(prev => {
            const exists = prev.find((d: any) => d._id === data._id);
            if (exists) {
              return prev.map((dep: any) => dep._id === data._id ? data : dep);
            } else {
              return [data, ...prev].sort((a: any, b: any) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
            }
          });

          if (data.status === 'success' || data.status === 'completed' || data.status === 'failed') {
             clearInterval(interval);
             fetchDeploymentsHistory();
             if (data.status === 'success' || data.status === 'completed') {
               fetchMonitors();
             }
          }
        }
      } catch (e) { console.error(e); }
    };

    if (activeDeploymentId) {
      fetchActiveDeployment(); // Fetch immediately on mount or ID change
      interval = setInterval(fetchActiveDeployment, 2000);
    }
    return () => clearInterval(interval);
  }, [activeDeploymentId]);

  const hasOngoingDeployment = deploymentsHistory.some((dep: any) => dep.status === 'queued' || dep.status === 'running');
  const hasFrontendDeployment = deploymentsHistory.some((dep: any) => dep.type === 'frontend');
  const hasBackendDeployment = deploymentsHistory.some((dep: any) => dep.type === 'backend');
  const hasFullStackDeployment = deploymentsHistory.some((dep: any) => dep.type === 'full');

  useEffect(() => {
    if (!activeDeploymentId && hasOngoingDeployment) {
      const ongoing = deploymentsHistory.find((dep: any) => dep.status === 'queued' || dep.status === 'running');
      if (ongoing) {
        setActiveDeploymentId(ongoing._id);
      }
    }
  }, [deploymentsHistory, activeDeploymentId, hasOngoingDeployment]);

  const triggerDeployment = async (type: 'frontend' | 'backend' | 'full') => {
    try {
      setDeployingTarget(type);
      setDeploying(true);
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/deployments/${projectId}/${type}`, {
        method: "POST",
        credentials: "include"
      });
      const data = await res.json();
      if (res.ok && data.deploymentId) {
        // Optimistically show the deployment card instantly
        setDeploymentLogs({
          _id: data.deploymentId,
          type: type,
          status: 'queued',
          logs: [{ timestamp: new Date().toISOString(), message: `Initializing ${type} deployment...`, level: 'info', step: 'deploy_trigger' }]
        });
        setActiveDeploymentId(data.deploymentId);
        showToast("Deployment started successfully", "success");
        fetchDeploymentsHistory(); // Refresh history immediately so the new deployment shows up below
      } else {
        alert(data.error || "Failed to start deployment");
      }
    } catch (e) {
      console.error(e);
      alert("Error starting deployment");
    } finally {
      setDeployingTarget(null);
      setDeploying(false);
    }
  };

  const handleOAuthConnect = (provider: string) => {
    const returnTo = encodeURIComponent(`${window.location.origin}/dashboard/projects/${projectId}/deploy`);
    window.location.href = `${process.env.NEXT_PUBLIC_API_URL}/api/integrations/${provider}/connect?returnTo=${returnTo}`;
  };

  const handleApiKeySubmit = async () => {
    try {
      setSavingKey(true);
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/integrations/${activeModalProvider}/connect-api-key`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: "include",
        body: JSON.stringify({ apiKey })
      });
      if (res.ok) {
        setActiveModalProvider(null);
        setApiKey("");
        fetchData();
      }
    } catch (err) {
      console.error(err);
    } finally {
      setSavingKey(false);
    }
  };



  const handleDisconnect = async () => {
    if (!activeDisconnectProvider) return;
    try {
      setDisconnecting(true);
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/integrations/${activeDisconnectProvider}/disconnect`, {
        method: 'POST',
        credentials: "include"
      });
      if (res.ok) {
        setActiveDisconnectProvider(null);
        fetchData();
      }
    } catch (err) {
      console.error(err);
    } finally {
      setDisconnecting(false);
    }
  };

  const handleCheckMonitor = async (monitorId: string) => {
    try {
      setCheckingMonitorId(monitorId);
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/monitors/${monitorId}/check-now`, {
        method: "POST",
        credentials: "include"
      });
      if (res.ok) {
        fetchMonitors();
      }
    } catch (e) {
      console.error(e);
    } finally {
      setCheckingMonitorId(null);
    }
  };

  const handleMonitorStateAction = async (monitorId: string, action: 'pause' | 'resume' | 'stop') => {
    try {
      setCheckingMonitorId(monitorId);
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/monitors/${monitorId}/${action}`, {
        method: "PATCH",
        credentials: "include"
      });
      if (res.ok) {
        fetchMonitors();
      }
    } catch (e) {
      console.error(e);
    } finally {
      setCheckingMonitorId(null);
    }
  };

  const handleStartProjectMonitoring = async () => {
    try {
      setCheckingMonitorId('start-all');
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/projects/${projectId}/monitors/start`, {
        method: "POST",
        credentials: "include"
      });
      if (res.ok) {
        fetchMonitors();
      }
    } catch (e) {
      console.error(e);
    } finally {
      setCheckingMonitorId(null);
    }
  };

  if (loading) {
    return <div className="flex min-h-screen items-center justify-center bg-black"><Loader2 className="h-8 w-8 animate-spin text-indigo-500" /></div>;
  }

  const isFrontend = project?.analysis?.frontend?.detected;
  const isBackend = project?.analysis?.backend?.detected;
  const isFullstack = project?.analysis?.isMonorepo || (isFrontend && isBackend);
  const showFrontend = isFullstack || isFrontend || (!isFrontend && !isBackend);
  const showBackend = isFullstack || (!isFullstack && isBackend && !isFrontend);

  const frontendPlatform = (!project?.configuration?.frontendPlatform || project.configuration.frontendPlatform === "none") && showFrontend ? "vercel" : (project?.configuration?.frontendPlatform || "none");
  const backendPlatform = (!project?.configuration?.backendPlatform || project.configuration.backendPlatform === "none") && showBackend ? "railway" : (project?.configuration?.backendPlatform || "none");
  
  const isFrontendConnected = integrations?.[frontendPlatform]?.connected;
  const isBackendConnected = integrations?.[backendPlatform]?.connected;
  const isCloudflareConnected = integrations?.cloudflare?.connected;

  const hasFrontendAction = frontendPlatform !== "none" && showFrontend;
  const hasBackendAction = backendPlatform !== "none" && showBackend;
  const hasFullstackAction = frontendPlatform !== "none" && backendPlatform !== "none" && isFullstack;
  const actionCardCount = Number(hasFrontendAction) + Number(hasBackendAction) + Number(hasFullstackAction);
  const actionGridClass =
    actionCardCount >= 3
      ? "grid grid-cols-1 lg:grid-cols-3 gap-4"
      : actionCardCount === 2
      ? "grid grid-cols-1 lg:grid-cols-2 gap-4"
      : "grid grid-cols-1 gap-4";

  return (
    <div className="flex-1 bg-black px-6 sm:px-8 lg:px-10 py-7 pb-24 text-white">
      <div className="w-full max-w-[1600px] mx-auto">
        
        {/* Header */}
        <div className="mb-7 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-zinc-800/80 pb-6">
          <div className="flex items-start sm:items-center gap-4">
            <button
              onClick={() => router.push(`/dashboard/projects/${projectId}/configure`)}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-zinc-700 bg-[#141417] text-zinc-300 hover:bg-[#232329] hover:text-white transition-colors"
              title="Back to configuration"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight text-white">
                  Deployment &amp; Service Control
                </h1>
                {project?.name && (
                  <span className="rounded-lg border border-zinc-700 bg-[#1a1a20] px-2.5 py-0.5 text-xs font-semibold text-zinc-200">
                    {project.name}
                  </span>
                )}
              </div>
              <p className="text-sm text-zinc-400 mt-1">
                Deploy connected frontend and backend services, inspect live endpoints, and track pipeline releases.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {hasFrontendAction && <PlatformPill platform={frontendPlatform} prefix="Frontend" />}
            {hasBackendAction && <PlatformPill platform={backendPlatform} prefix="Backend" />}
            <button
              onClick={() => router.push(`/dashboard/projects/${projectId}/configure`)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-[#232329] hover:bg-[#2d2d35] px-3 py-1.5 text-xs font-semibold text-zinc-100 transition-colors"
            >
              Configure Stack
            </button>
          </div>
        </div>

        <div className="w-full">
          {/* Section: Actions */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-white tracking-tight">Deployment Pipelines</h2>
                <p className="text-xs text-zinc-400 mt-0.5">Trigger individual service releases or run the synchronized full-stack pipeline.</p>
              </div>
            </div>
            
            {actionCardCount > 0 ? (
              <div className={actionGridClass}>
                {/* Frontend Action */}
                {hasFrontendAction && (
                  <div className="rounded-2xl border border-zinc-800 bg-[#141417] hover:border-zinc-700 transition-colors p-5 flex flex-col justify-between gap-5">
                    <div className="space-y-3.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3.5 min-w-0">
                          <div className="h-12 w-12 shrink-0 rounded-xl border border-zinc-700 bg-[#1a1a20] flex items-center justify-center">
                            <PlatformLogo platform={frontendPlatform} size="lg" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-base font-bold text-white">Frontend Service</h3>
                              <PlatformPill platform={frontendPlatform} />
                            </div>
                            <p className="text-xs text-zinc-400 mt-0.5">Client build &amp; edge distribution</p>
                          </div>
                        </div>
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold tracking-wider uppercase shrink-0 ${isFrontendConnected ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'}`}>
                          <span className="h-1.5 w-1.5 rounded-full bg-white"></span>
                          {isFrontendConnected ? 'Ready' : 'Disconnected'}
                        </span>
                      </div>
                      <p className="text-sm text-zinc-400 leading-relaxed">
                        {isFrontendConnected
                          ? `Ready to deploy frontend assets and runtime environment variables to ${formatPlatformName(frontendPlatform)}.`
                          : `Connect your ${formatPlatformName(frontendPlatform)} integration in Settings before triggering a frontend build.`}
                      </p>
                    </div>
                    {isFrontendConnected ? (
                      <button 
                        onClick={() => triggerDeployment('frontend')}
                        disabled={deploying || hasOngoingDeployment}
                        className="w-full flex items-center justify-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 px-5 py-2.5 text-sm font-semibold text-white active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                      >
                        <PlatformLogo platform={frontendPlatform} size="xs" />
                        {hasFrontendDeployment ? <><RefreshCw className="h-4 w-4" /> Redeploy Frontend</> : <><Rocket className="h-4 w-4" /> Deploy Frontend</>}
                      </button>
                    ) : (
                      <button 
                        onClick={() => router.push('/dashboard/settings')}
                        className="w-full flex items-center justify-center gap-2 rounded-lg bg-rose-600 hover:bg-rose-500 px-5 py-2.5 text-sm font-semibold text-white active:scale-[0.99] transition-colors whitespace-nowrap"
                      >
                        Connect {formatPlatformName(frontendPlatform)}
                      </button>
                    )}
                  </div>
                )}

                {/* Backend Action */}
                {hasBackendAction && (
                  <div className="rounded-2xl border border-zinc-800 bg-[#141417] hover:border-zinc-700 transition-colors p-5 flex flex-col justify-between gap-5">
                    <div className="space-y-3.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3.5 min-w-0">
                          <div className="h-12 w-12 shrink-0 rounded-xl border border-zinc-700 bg-[#1a1a20] flex items-center justify-center">
                            <PlatformLogo platform={backendPlatform} size="lg" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-base font-bold text-white">Backend Service</h3>
                              <PlatformPill platform={backendPlatform} />
                            </div>
                            <p className="text-xs text-zinc-400 mt-0.5">API server &amp; runtime host</p>
                          </div>
                        </div>
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold tracking-wider uppercase shrink-0 ${isBackendConnected ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'}`}>
                          <span className="h-1.5 w-1.5 rounded-full bg-white"></span>
                          {isBackendConnected ? 'Ready' : 'Disconnected'}
                        </span>
                      </div>
                      <p className="text-sm text-zinc-400 leading-relaxed">
                        {isBackendConnected
                          ? `Ready to build and deploy backend API services and environment configuration on ${formatPlatformName(backendPlatform)}.`
                          : `Connect your ${formatPlatformName(backendPlatform)} integration in Settings before triggering a backend deployment.`}
                      </p>
                    </div>
                    {isBackendConnected ? (
                      <button 
                        onClick={() => triggerDeployment('backend')}
                        disabled={deploying || hasOngoingDeployment}
                        className="w-full flex items-center justify-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 px-5 py-2.5 text-sm font-semibold text-white active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                      >
                        <PlatformLogo platform={backendPlatform} size="xs" />
                        {hasBackendDeployment ? <><RefreshCw className="h-4 w-4" /> Redeploy Backend</> : <><Rocket className="h-4 w-4" /> Deploy Backend</>}
                      </button>
                    ) : (
                      <button 
                        onClick={() => router.push('/dashboard/settings')}
                        className="w-full flex items-center justify-center gap-2 rounded-lg bg-rose-600 hover:bg-rose-500 px-5 py-2.5 text-sm font-semibold text-white active:scale-[0.99] transition-colors whitespace-nowrap"
                      >
                        Connect {formatPlatformName(backendPlatform)}
                      </button>
                    )}
                  </div>
                )}

                {/* Full Stack Action (Only if both are present) */}
                {hasFullstackAction && (
                  <div className="rounded-2xl border border-zinc-800 bg-[#141417] hover:border-zinc-700 transition-colors p-5 flex flex-col justify-between gap-5">
                    <div className="space-y-3.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="flex items-center gap-1.5 shrink-0">
                            <div className="h-12 w-12 rounded-xl border border-zinc-700 bg-[#1a1a20] flex items-center justify-center">
                              <PlatformLogo platform={frontendPlatform} size="sm" />
                            </div>
                            <span className="text-zinc-500 font-bold text-sm">+</span>
                            <div className="h-12 w-12 rounded-xl border border-zinc-700 bg-[#1a1a20] flex items-center justify-center">
                              <PlatformLogo platform={backendPlatform} size="sm" />
                            </div>
                          </div>
                          <div className="min-w-0">
                            <h3 className="text-base font-bold text-white">Full Stack Pipeline</h3>
                            <p className="text-xs text-zinc-400 mt-0.5">
                              {formatPlatformName(frontendPlatform)} + {formatPlatformName(backendPlatform)}
                            </p>
                          </div>
                        </div>
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold tracking-wider uppercase shrink-0 ${isFrontendConnected && isBackendConnected ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'}`}>
                          <span className="h-1.5 w-1.5 rounded-full bg-white"></span>
                          {isFrontendConnected && isBackendConnected ? 'Ready' : 'Incomplete'}
                        </span>
                      </div>
                      <p className="text-sm text-zinc-400 leading-relaxed">
                        Orchestrates backend + frontend deployments in order and wires production API/client URLs automatically.
                      </p>
                    </div>
                    <button 
                      onClick={() => triggerDeployment('full')}
                      disabled={!isFrontendConnected || !isBackendConnected || deploying || hasOngoingDeployment}
                      className="w-full flex items-center justify-center gap-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-white active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                    >
                      <PlatformLogo platform={frontendPlatform} size="xs" />
                      <span>+</span>
                      <PlatformLogo platform={backendPlatform} size="xs" />
                      {hasFullStackDeployment ? <><RefreshCw className="h-4 w-4 ml-1" /> Redeploy Full Stack</> : <><Rocket className="h-4 w-4 ml-1" /> Deploy Full Stack</>}
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="text-sm text-zinc-400 text-center py-8 rounded-2xl border border-zinc-800 border-dashed bg-[#141417]">
                No deployment platforms configured. Go back to Configuration to select platforms.
              </div>
            )}
          </div>
        </div>

        {/* Monitoring Section */}
        <div className="mt-8 rounded-2xl border border-zinc-800 bg-[#141417] overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 bg-[#1a1a20] px-6 py-4">
            <div>
              <h3 className="text-base font-bold text-white tracking-tight">Live Service Monitoring</h3>
              <p className="text-xs text-zinc-400 mt-0.5">Real-time health, latency, and uptime across your deployed endpoints.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                onClick={() => router.push(`/dashboard/projects/${projectId}/infrastructure`)}
                className="flex items-center gap-1.5 rounded-lg bg-[#232329] hover:bg-[#2d2d35] border border-zinc-700 px-3 py-1.5 text-xs font-semibold text-zinc-100 transition-colors"
              >
                <Server className="h-3.5 w-3.5 text-zinc-300" /> Infra Metrics
              </button>
              <button
                onClick={() => router.push(`/dashboard/projects/${projectId}/logs/settings`)}
                className="flex items-center gap-1.5 rounded-lg bg-[#232329] hover:bg-[#2d2d35] border border-zinc-700 px-3 py-1.5 text-xs font-semibold text-zinc-100 transition-colors"
              >
                <FileCode2 className="h-3.5 w-3.5 text-zinc-300" /> Log Rules
              </button>
              <button
                onClick={() => router.push(`/dashboard/projects/${projectId}/monitoring`)}
                className="flex items-center gap-1.5 rounded-lg bg-[#232329] hover:bg-[#2d2d35] border border-zinc-700 px-3 py-1.5 text-xs font-semibold text-zinc-100 transition-colors"
              >
                <BarChart3 className="h-3.5 w-3.5 text-zinc-300" /> View Dashboard
              </button>
            </div>
          </div>

          <div className="p-6">
            {monitors && monitors.length > 0 ? (
              <div className="space-y-4">
                {monitors.map((monitor: any, index: number) => {
                  const uptimePct = (monitor.totalChecks || 0) > 0
                    ? Math.round((monitor.uptimePercentage ?? 0) * 10) / 10
                    : 0; 
                  const isBackendMonitor = monitor.type?.toLowerCase() === 'backend';
                  const servicePlatform = resolveMonitorPlatform(monitor, frontendPlatform, backendPlatform);
                  const hasUsableScreenshot = (dep: any) =>
                    (dep.status === 'success' || dep.status === 'completed') &&
                    dep.finalSummary?.screenshotUrl &&
                    dep.finalSummary.screenshotUrl !== 'unavailable';

                  // A full deployment receives the same screenshot as its frontend child.
                  // Reuse it for the backend card so the two services visibly belong together.
                  const latestFullstackDeploy = deploymentsHistory.find((dep: any) =>
                    dep.type === 'full' && hasUsableScreenshot(dep)
                  );
                  const latestFrontendDeploy = deploymentsHistory.find((dep: any) =>
                    dep.type === 'frontend' && hasUsableScreenshot(dep)
                  );
                  const screenshotUrl = isBackendMonitor
                    ? latestFullstackDeploy?.finalSummary?.screenshotUrl || null
                    : latestFrontendDeploy?.finalSummary?.screenshotUrl || latestFullstackDeploy?.finalSummary?.screenshotUrl || null;
                  const isSharedFullstackPreview = isBackendMonitor && Boolean(screenshotUrl);
                  
                  return (
                  <div key={index} className="flex flex-col lg:flex-row gap-6 lg:items-center rounded-xl border border-zinc-800 bg-[#18181d] p-5">
                    {/* Frontend preview, shared with backend for full-stack releases. */}
                    <div className="w-full sm:w-[240px] aspect-[16/10] relative flex-shrink-0 rounded-xl border border-zinc-800 bg-[#121216] overflow-hidden group">
                      {screenshotUrl ? (
                        <>
                          <div className="absolute top-0 left-0 w-full h-5 bg-[#21212a] flex items-center px-2.5 gap-1.5 z-10 border-b border-zinc-800">
                            <div className="w-2 h-2 rounded-full bg-[#ff5f56]"></div>
                            <div className="w-2 h-2 rounded-full bg-[#ffbd2e]"></div>
                            <div className="w-2 h-2 rounded-full bg-[#27c93f]"></div>
                            <span className="ml-auto inline-flex items-center gap-1 text-[8px] font-bold tracking-wider text-zinc-200 uppercase">
                              {isSharedFullstackPreview ? 'Full Stack' : formatPlatformName(servicePlatform)}
                            </span>
                          </div>
                          <img
                            src={screenshotUrl.startsWith('http') ? screenshotUrl : `${process.env.NEXT_PUBLIC_API_URL}${screenshotUrl}`}
                            alt={isSharedFullstackPreview ? "Full-stack application preview" : "Frontend preview"}
                            className="w-full h-full object-cover object-top pt-5"
                          />
                        </>
                      ) : isBackendMonitor ? (
                        <div className="relative h-full overflow-hidden bg-[#18181d] px-4 pt-8">
                          <div className="absolute inset-x-0 top-0 flex h-5 items-center border-b border-zinc-800 bg-[#21212a] px-2.5">
                            <span className="text-[8px] font-bold tracking-[0.16em] text-zinc-300 uppercase">
                              {formatPlatformName(servicePlatform)} API
                            </span>
                            <span className="ml-auto flex items-center gap-1 text-[8px] font-semibold text-emerald-400"><Radio className="h-2.5 w-2.5" /> LIVE</span>
                          </div>
                          <div className="relative flex h-full flex-col justify-center">
                            <div className="mb-3 flex items-center gap-2.5">
                              <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-700 bg-[#232329]">
                                <PlatformLogo platform={servicePlatform} size="sm" />
                              </div>
                              <div>
                                <p className="text-[11px] font-semibold text-white">Backend Service</p>
                                <p className="text-[9px] text-zinc-400">{formatPlatformName(servicePlatform)} endpoint</p>
                              </div>
                            </div>
                            <div className="space-y-1.5 rounded-lg border border-zinc-800 bg-[#121216] p-2">
                              <div className="flex items-center gap-2 text-[9px] text-zinc-300"><Route className="h-3 w-3 text-indigo-400 shrink-0" /><span className="truncate">{monitor.url.replace(/^https?:\/\//, '')}</span></div>
                              <div className="flex items-center gap-2 text-[9px] text-zinc-300"><Activity className="h-3 w-3 text-emerald-400 shrink-0" /><span>{monitor.lastResponseTimeMs ? `${monitor.lastResponseTimeMs} ms response` : 'Awaiting health check'}</span></div>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="w-full h-full relative overflow-hidden bg-[#18181d] flex items-center justify-center">
                          <div className="absolute top-0 left-0 w-full h-5 bg-[#21212a] flex items-center px-2.5 gap-1.5 border-b border-zinc-800">
                            <div className="w-2 h-2 rounded-full bg-[#ff5f56]"></div>
                            <div className="w-2 h-2 rounded-full bg-[#ffbd2e]"></div>
                            <div className="w-2 h-2 rounded-full bg-[#27c93f]"></div>
                          </div>
                          <PlatformLogo platform={servicePlatform} size="lg" />
                        </div>
                      )}
                      <div className="absolute inset-0 bg-black/75 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                        <button 
                          onClick={() => {
                            const url = monitor.url;
                            window.open(url.startsWith('http') ? url : `https://${url}`, '_blank');
                          }}
                          className="px-4 py-2 rounded-lg font-semibold text-xs flex items-center gap-1.5 bg-white text-black hover:bg-zinc-200 transition-colors"
                        >
                          Visit Site <ExternalLink className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    
                    {/* Right side: Inline Title, Provider Logo & Metrics */}
                    <div className="flex-1 flex flex-col justify-center min-w-0">
                      <div className="flex flex-wrap items-center justify-between gap-3 mb-1.5">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-700 bg-[#232329] shrink-0">
                            <PlatformLogo platform={servicePlatform} size="sm" />
                          </span>
                          <h4 className="text-lg font-bold text-white capitalize">
                            {monitor.type} Service
                          </h4>
                          <PlatformPill platform={servicePlatform} />
                        </div>
                        <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider shrink-0 ${monitor.status === 'online' ? 'bg-emerald-600 text-white' : monitor.status === 'degraded' || monitor.status === 'paused' ? 'bg-amber-600 text-white' : monitor.status === 'offline' || monitor.status === 'stopped' ? 'bg-rose-600 text-white' : 'bg-[#232329] text-zinc-200 border border-zinc-700'}`}>
                          <span className={`h-1.5 w-1.5 rounded-full ${monitor.status === 'unknown' ? 'bg-zinc-400' : 'bg-white'}`}></span>
                          {monitor.status === 'unknown' ? 'Not checked' : monitor.status}
                        </span>
                      </div>
                       
                      <div className="flex items-center gap-2 mb-4">
                        <a href={monitor.url.startsWith('http') ? monitor.url : `https://${monitor.url}`} target="_blank" rel="noreferrer" className="text-sm text-indigo-400 hover:text-indigo-300 hover:underline truncate">
                          {monitor.url.replace(/^https?:\/\//, '')}
                        </a>
                        <button 
                          onClick={() => handleCopyRecord(monitor.url, 'url')}
                          className="text-zinc-400 hover:text-white transition-colors p-1 rounded-md hover:bg-[#232329]"
                          title="Copy URL"
                        >
                          {copiedRecord === 'url' ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                        </button>
                      </div>
                       
                      <div className="flex flex-wrap items-center gap-6 mt-1">
                        <div className="flex items-center gap-2.5">
                          <Zap className="h-4 w-4 text-indigo-400" />
                          <div className="flex flex-col">
                            <span className="text-[11px] text-zinc-400 font-medium whitespace-nowrap">Response Time</span>
                            <span className="text-sm font-semibold text-white">
                              {monitor.lastResponseTimeMs ? `${monitor.lastResponseTimeMs}ms` : '—'}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5">
                          <Clock className="h-4 w-4 text-zinc-400" />
                          <div className="flex flex-col">
                            <span className="text-[11px] text-zinc-400 font-medium whitespace-nowrap">Last Checked</span>
                            <span className="text-sm font-medium text-white whitespace-nowrap" title={monitor.lastCheckedAt ? new Date(monitor.lastCheckedAt).toLocaleString() : 'Never'}>
                              {monitor.lastCheckedAt ? new Date(monitor.lastCheckedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Never'}
                            </span>
                          </div>
                        </div>
                         
                        <div className="flex items-center gap-2.5">
                          <ArrowUp className="h-4 w-4 text-emerald-400" />
                          <div className="flex flex-col">
                            <span className="text-[11px] text-zinc-400 font-medium whitespace-nowrap">Uptime (24h)</span>
                            <span className="text-sm font-semibold text-white">
                              {uptimePct}%
                            </span>
                          </div>
                        </div>
                         
                        <div className="flex items-center gap-2 ml-auto shrink-0">
                          <button
                            onClick={() => handleCheckMonitor(monitor._id)}
                            disabled={checkingMonitorId === monitor._id}
                            className="flex items-center gap-1.5 rounded-lg bg-white hover:bg-zinc-200 px-3.5 py-1.5 text-xs font-semibold text-black active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                          >
                            {checkingMonitorId === monitor._id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin text-black" />
                            ) : <RefreshCw className="h-3.5 w-3.5 text-black" />}
                            Check Now
                          </button>
                          {monitor.isEnabled ? (
                            <button
                              onClick={() => handleMonitorStateAction(monitor._id, 'pause')}
                              disabled={checkingMonitorId === monitor._id}
                              className="rounded-lg bg-[#232329] hover:bg-[#2d2d35] border border-zinc-700 px-3 py-1.5 text-xs font-semibold text-amber-300 disabled:opacity-50 transition-colors"
                            >
                              Pause
                            </button>
                          ) : (
                            <button
                              onClick={() => handleMonitorStateAction(monitor._id, 'resume')}
                              disabled={checkingMonitorId === monitor._id}
                              className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50 transition-colors"
                            >
                              Resume
                            </button>
                          )}
                          {monitor.status !== 'stopped' && (
                            <button
                              onClick={() => handleMonitorStateAction(monitor._id, 'stop')}
                              disabled={checkingMonitorId === monitor._id}
                              className="rounded-lg bg-[#232329] hover:bg-[#2d2d35] border border-zinc-700 px-3 py-1.5 text-xs font-semibold text-rose-300 disabled:opacity-50 transition-colors"
                            >
                              Stop
                            </button>
                          )}
                        </div>
                      </div>
                       
                      {monitor.status === 'offline' && monitor.lastErrorMessage && (
                        <div className="mt-4 text-xs text-rose-200 bg-rose-950/50 p-3 rounded-xl border border-rose-800 flex items-start gap-2">
                          <AlertCircle className="h-4 w-4 mt-0.5 flex-shrink-0 text-rose-400" />
                          <span>{monitor.lastErrorMessage}</span>
                        </div>
                      )}
                    </div>
                  </div>
                )})}
              </div>
            ) : (
              <div className="text-center py-8 px-4 text-sm text-zinc-400 border border-dashed border-zinc-800 rounded-xl bg-[#18181d] space-y-3">
                <p>No active monitors running yet. Deploy your project (starts by default) or click Check Now to start monitoring existing URLs.</p>
                <button
                  onClick={handleStartProjectMonitoring}
                  disabled={checkingMonitorId === 'start-all'}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-white hover:bg-zinc-200 px-4 py-2 text-xs font-semibold text-black disabled:opacity-50 transition-colors"
                >
                  {checkingMonitorId === 'start-all' ? <Loader2 className="h-3.5 w-3.5 animate-spin text-black" /> : <RefreshCw className="h-3.5 w-3.5 text-black" />}
                  Check Now &amp; Start Monitoring
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Instant Loading Card while POST request is running */}
        {deploying && !activeDeploymentId && (
          <div className="mt-8 rounded-2xl border border-zinc-800 bg-[#141417] p-6">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-bold text-white">Deployment Logs</h2>
              <span className="text-xs font-bold uppercase tracking-wider text-white bg-indigo-600 px-3 py-1 rounded-full">
                Current Step: Initializing
              </span>
            </div>
            <div className="flex justify-between items-center mb-4 text-sm">
              <span className="text-zinc-400 capitalize">{deployingTarget} deployment • Preparing...</span>
              <span className="px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-[#232329] text-zinc-200 border border-zinc-700">
                STARTING
              </span>
            </div>
            <div className="bg-[#101013] border border-zinc-800 rounded-xl p-4 h-64 overflow-y-auto font-mono text-sm space-y-2">
              <div className="flex gap-3 text-zinc-500">
                <span>[{new Date().toLocaleTimeString()}]</span>
                <span className="text-indigo-400">Initiating {deployingTarget} deployment pipeline...</span>
              </div>
            </div>
          </div>
        )}

        {/* Logs Panel */}
        {activeDeploymentId && deploymentLogs && (
          <div className="mt-8 rounded-2xl border border-zinc-800 bg-[#141417] overflow-hidden">
            <div className="flex flex-wrap justify-between items-center gap-3 px-6 py-4 border-b border-zinc-800 bg-[#1a1a20]">
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="text-base font-bold text-white tracking-tight">Deployment Logs</h2>
                {deploymentLogs.logs.length > 0 && deploymentLogs.logs[deploymentLogs.logs.length - 1].step && (
                  <span className="flex items-center gap-2 px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider bg-indigo-600 text-white">
                    <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse"></span>
                    Step: {deploymentLogs.logs[deploymentLogs.logs.length - 1].step.replace(/_/g, ' ')}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-3">
                {(deploymentLogs.status === 'running' || deploymentLogs.status === 'queued') && (
                  <button 
                    onClick={async () => {
                      try {
                        const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/deployments/${activeDeploymentId}/cancel`, {
                          method: 'POST',
                          credentials: 'include'
                        });
                        if (res.ok) {
                          setActiveDeploymentId(null);
                          setDeploying(false);
                          showToast("Deployment cancelled successfully", "success");
                          fetchDeploymentsHistory();
                        } else {
                          showToast("Failed to cancel deployment", "error");
                        }
                      } catch (err) {
                        showToast("Error cancelling deployment", "error");
                      }
                    }}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white transition-colors text-xs font-semibold uppercase tracking-wider"
                  >
                    <AlertCircle className="h-3.5 w-3.5" /> Cancel
                  </button>
                )}
                <button onClick={() => setShowLogs(!showLogs)} className="p-1.5 rounded-lg bg-[#232329] hover:bg-[#2d2d35] text-zinc-300 hover:text-white transition-colors border border-zinc-700">
                  {showLogs ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                </button>
              </div>
            </div>
            
            {showLogs && (
              <div className="p-6">
                <div className="flex flex-wrap justify-between items-center gap-3 mb-5 text-sm">
                  <div className="flex flex-wrap items-center gap-2.5 text-zinc-400 capitalize">
                    <span className="font-semibold text-zinc-200">{deploymentLogs.type} Deployment</span>
                    <span className="w-1 h-1 rounded-full bg-zinc-600"></span>
                    {deploymentLogs.type === 'full' ? (
                      <div className="flex items-center gap-1.5">
                        <PlatformPill platform={frontendPlatform} />
                        <span className="text-zinc-500 font-bold">+</span>
                        <PlatformPill platform={backendPlatform} />
                      </div>
                    ) : (
                      <PlatformPill
                        platform={
                          deploymentLogs.platform ||
                          (deploymentLogs.type === 'backend' ? backendPlatform : frontendPlatform)
                        }
                      />
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-4">
                    {deploymentLogs.finalSummary?.frontendUrl ? (
                      <a href={deploymentLogs.finalSummary.frontendUrl} target="_blank" rel="noopener noreferrer" className="text-indigo-400 hover:text-indigo-300 flex items-center gap-1 text-sm font-medium transition-colors" onClick={(e) => e.stopPropagation()}>
                        <ExternalLink className="h-3.5 w-3.5" /> Visit App
                      </a>
                    ) : (
                      deploymentLogs.deploymentUrl && (
                        <a href={deploymentLogs.deploymentUrl} target="_blank" rel="noopener noreferrer" className="text-indigo-400 hover:text-indigo-300 flex items-center gap-1 text-sm font-medium transition-colors" onClick={(e) => e.stopPropagation()}>
                          <ExternalLink className="h-3.5 w-3.5" /> Visit App
                        </a>
                      )
                    )}
                    {deploymentLogs.finalSummary?.backendUrl && (
                      <a href={deploymentLogs.finalSummary.backendUrl} target="_blank" rel="noopener noreferrer" className="text-indigo-400 hover:text-indigo-300 flex items-center gap-1 text-sm font-medium transition-colors" onClick={(e) => e.stopPropagation()}>
                        <ExternalLink className="h-3.5 w-3.5" /> Backend API
                      </a>
                    )}
                    {deploymentLogs.finalSummary?.frontendDashboardUrl && (
                      <a href={deploymentLogs.finalSummary.frontendDashboardUrl} target="_blank" rel="noopener noreferrer" className="text-zinc-300 hover:text-white flex items-center gap-1 text-sm transition-colors" onClick={(e) => e.stopPropagation()}>
                        <ExternalLink className="h-3.5 w-3.5" /> Frontend Dashboard
                      </a>
                    )}
                    {deploymentLogs.finalSummary?.backendDashboardUrl ? (
                      <a href={deploymentLogs.finalSummary.backendDashboardUrl} target="_blank" rel="noopener noreferrer" className="text-zinc-300 hover:text-white flex items-center gap-1 text-sm transition-colors" onClick={(e) => e.stopPropagation()}>
                        <ExternalLink className="h-3.5 w-3.5" /> Backend Dashboard
                      </a>
                    ) : (
                      deploymentLogs.providerDashboardUrl && (
                        <a href={deploymentLogs.providerDashboardUrl} target="_blank" rel="noopener noreferrer" className="text-zinc-300 hover:text-white flex items-center gap-1 text-sm transition-colors" onClick={(e) => e.stopPropagation()}>
                          <ExternalLink className="h-3.5 w-3.5" /> Dashboard
                        </a>
                      )
                    )}
                    <span className={`px-3.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider
                      ${deploymentLogs.status === 'success' || deploymentLogs.status === 'completed' ? 'bg-emerald-600 text-white' : 
                        deploymentLogs.status === 'failed' ? 'bg-rose-600 text-white' : 
                        'bg-indigo-600 text-white animate-pulse'}`}>
                      {deploymentLogs.status}
                    </span>
                  </div>
                </div>
                
                {/* Solid Terminal Window */}
                <div className="border border-zinc-800 rounded-xl overflow-hidden bg-[#101013]">
                  <div className="bg-[#18181d] px-4 py-2.5 border-b border-zinc-800 flex items-center gap-2">
                    <div className="w-2.5 h-2.5 rounded-full bg-[#ff5f56]"></div>
                    <div className="w-2.5 h-2.5 rounded-full bg-[#ffbd2e]"></div>
                    <div className="w-2.5 h-2.5 rounded-full bg-[#27c93f]"></div>
                    <span className="ml-3 text-[11px] font-mono text-zinc-400">terminal ~ deploy</span>
                  </div>
                  <div className="bg-[#101013] p-5 h-[320px] overflow-y-auto font-mono text-[13px] space-y-2.5 leading-relaxed">
                    {deploymentLogs.logs.map((log: any, idx: number) => (
                      <div key={idx} className="flex gap-4">
                        <span className="text-zinc-500 shrink-0 select-none">[{new Date(log.timestamp).toLocaleTimeString()}]</span>
                        <span className={
                          log.level === 'error' ? 'text-rose-400 font-medium' :
                          log.level === 'warning' ? 'text-amber-400' :
                          log.level === 'success' ? 'text-emerald-400' : 'text-zinc-200'
                        }>{log.message}</span>
                      </div>
                    ))}
                    {(deploymentLogs.status === 'running' || deploymentLogs.status === 'queued') && (
                      <div className="flex gap-4 text-zinc-500 animate-pulse mt-6">
                        <span className="shrink-0 select-none">[{new Date().toLocaleTimeString()}]</span>
                        <span className="flex items-center gap-2">
                          <Loader2 className="h-3 w-3 animate-spin text-zinc-400" />
                          Waiting for next log entry...
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Final Deployment Summary Card */}
        {activeDeploymentId && deploymentLogs && (deploymentLogs.status === 'success' || deploymentLogs.status === 'failed') && (
          <div className={`mt-8 rounded-2xl border bg-[#141417] overflow-hidden ${deploymentLogs.status === 'success' ? 'border-emerald-700/60' : 'border-rose-700/60'}`}>
            <div className="px-6 py-5 border-b border-zinc-800 bg-[#1a1a20] flex items-center gap-4">
              <div className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${deploymentLogs.status === 'success' ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'}`}>
                {deploymentLogs.status === 'success' ? <CheckCircle2 className="h-5 w-5" /> : <XCircle className="h-5 w-5" />}
              </div>
              <div>
                <h2 className="text-lg font-bold text-white tracking-tight">
                  {deploymentLogs.status === 'success' ? 'Deployment Completed Successfully' : 'Deployment Failed'}
                </h2>
                <p className="text-sm text-zinc-400 mt-0.5">
                  {deploymentLogs.status === 'success' ? 'All services are up and running.' : 'The deployment pipeline encountered an error.'}
                </p>
              </div>
            </div>
             
            <div className="p-6">
              <div className="grid md:grid-cols-2 gap-8">
                <div className="space-y-5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">Deployment Details</h3>
                  
                  <div className="grid grid-cols-2 gap-y-5 gap-x-4">
                    {/* Duration */}
                    <div>
                      <p className="text-xs text-zinc-400 mb-1">Duration</p>
                      <div className="flex items-center gap-2">
                        <Clock className="h-4 w-4 text-zinc-400" />
                        <span className="text-sm font-semibold text-white">
                          {deploymentLogs.finalSummary?.durationMs ? `${Math.round(deploymentLogs.finalSummary.durationMs / 1000)}s` : 'N/A'}
                        </span>
                      </div>
                    </div>
                     
                    {/* Environment */}
                    <div>
                      <p className="text-xs text-zinc-400 mb-1">Environment</p>
                      <div className="flex items-center gap-2">
                        <span className="h-2 w-2 rounded-full bg-indigo-500"></span>
                        <span className="text-sm font-semibold text-white capitalize">{deploymentLogs.type} Stack</span>
                      </div>
                    </div>
                     
                    {/* Frontend URL */}
                    <div className="col-span-2 border border-zinc-800 rounded-xl p-3.5 bg-[#18181d]">
                      <p className="text-xs text-zinc-400 mb-1.5">Frontend Domain</p>
                      {deploymentLogs.finalSummary?.frontendUrl || deploymentLogs.deploymentUrl ? (
                        <a href={deploymentLogs.finalSummary?.frontendUrl || deploymentLogs.deploymentUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 text-sm font-semibold text-indigo-400 hover:text-indigo-300 transition-colors group break-all">
                          {(deploymentLogs.finalSummary?.frontendUrl || deploymentLogs.deploymentUrl).replace(/^https?:\/\//, '')} 
                          <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-70 group-hover:opacity-100 transition-opacity" />
                        </a>
                      ) : (
                        <span className="text-sm font-semibold text-zinc-500">Not provisioned</span>
                      )}
                    </div>

                    {/* Backend URL */}
                    <div className="col-span-2 border border-zinc-800 rounded-xl p-3.5 bg-[#18181d]">
                      <p className="text-xs text-zinc-400 mb-1.5">Backend API Domain</p>
                      {deploymentLogs.finalSummary?.backendUrl ? (
                        <a href={deploymentLogs.finalSummary?.backendUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 text-sm font-semibold text-indigo-400 hover:text-indigo-300 transition-colors group break-all">
                          {deploymentLogs.finalSummary?.backendUrl.replace(/^https?:\/\//, '')} 
                          <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-70 group-hover:opacity-100 transition-opacity" />
                        </a>
                      ) : (
                        <span className="text-sm font-semibold text-zinc-500">Not provisioned</span>
                      )}
                    </div>
                  </div>
                </div>
                 
                <div className="space-y-4">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">Health Checks</h3>
                  <div className="bg-[#18181d] p-5 rounded-xl border border-zinc-800 h-full flex flex-col justify-center gap-2.5">
                    <HealthStatusRow label="Backend Connection" data={deploymentLogs.healthCheck?.backend} />
                    <HealthStatusRow label="Frontend Resolution" data={deploymentLogs.healthCheck?.frontend} />
                    <HealthStatusRow label="CORS Policy" data={deploymentLogs.healthCheck?.cors} />
                    <HealthStatusRow label="Database Connectivity" data={deploymentLogs.healthCheck?.database} />
                  </div>
                </div>
              </div>

              {deploymentLogs.status === 'failed' && (deploymentLogs.finalSummary?.failedStep || deploymentLogs.finalSummary?.failureReason) && (
                <div className="mt-8 p-5 rounded-xl bg-[#1a1416] border border-rose-800/70 relative overflow-hidden">
                  <div className="absolute top-0 left-0 w-1 h-full bg-rose-600"></div>
                  <div className="flex items-start gap-4">
                    <div className="p-2 bg-rose-600/20 rounded-lg border border-rose-700 text-rose-400 shrink-0 mt-0.5">
                      <AlertTriangle className="h-5 w-5" />
                    </div>
                    <div className="flex-1">
                      <h4 className="text-sm font-bold text-rose-300 mb-1">
                        Failed at Step: <span className="uppercase tracking-wider">{deploymentLogs.finalSummary?.failedStep || 'Unknown'}</span>
                      </h4>
                      <p className="text-sm text-rose-200/80 mb-4">{deploymentLogs.finalSummary?.failureReason || 'No specific error reason provided.'}</p>
                       
                      {deploymentLogs.finalSummary?.suggestedFix && (
                        <div className="p-4 bg-[#141417] rounded-xl border border-zinc-800">
                          <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 mb-2 flex items-center gap-1.5"><Wrench className="h-3.5 w-3.5" /> Suggested Fix</p>
                          <p className="text-sm text-zinc-200 font-medium leading-relaxed">{deploymentLogs.finalSummary.suggestedFix}</p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Recent Deployments */}
        <div className="mt-10 space-y-4">
          <div className="flex flex-col">
            <h2 className="text-xl font-bold text-white tracking-tight">Recent Deployments</h2>
            <p className="text-sm text-zinc-400 mt-0.5">Track the history of your deployments.</p>
          </div>
          {deploymentsHistory.length === 0 ? (
            <div className="text-sm text-zinc-400 text-center py-10 rounded-2xl border border-zinc-800 border-dashed bg-[#141417]">No deployments yet</div>
          ) : (
            <div className="rounded-2xl border border-zinc-800 bg-[#141417] overflow-hidden">
              <div className="divide-y divide-zinc-800">
                {deploymentsHistory.slice(0, 10).map(dep => {
                  const rowPlatform =
                    dep.type === 'full'
                      ? null
                      : dep.platform ||
                        inferPlatformFromUrl(dep.finalSummary?.frontendUrl || dep.finalSummary?.backendUrl || dep.deploymentUrl) ||
                        (dep.type === 'backend' ? backendPlatform : frontendPlatform);
                  return (
                  <div key={dep._id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 px-6 cursor-pointer hover:bg-[#1a1a20] transition-colors group" onClick={() => {setActiveDeploymentId(dep._id); setDeploymentLogs(dep);}}>
                    <div className="flex items-center gap-4 min-w-0">
                      <span className={`h-2.5 w-2.5 rounded-full shrink-0 ${dep.status === 'success' || dep.status === 'completed' ? 'bg-emerald-500' : dep.status === 'failed' ? 'bg-rose-500' : dep.status === 'queued' ? 'bg-zinc-500' : 'bg-indigo-500 animate-pulse'}`}></span>
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-zinc-700 bg-[#1a1a20]">
                        {dep.type === 'full' ? (
                          <div className="flex items-center gap-0.5">
                            <PlatformLogo platform={frontendPlatform} size="xs" />
                            <PlatformLogo platform={backendPlatform} size="xs" />
                          </div>
                        ) : (
                          <PlatformLogo platform={rowPlatform} size="sm" />
                        )}
                      </div>
                      <div className="flex flex-col gap-0.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="text-sm font-semibold text-white capitalize group-hover:text-zinc-100">{dep.type} Deployment</h4>
                          {dep.isLatest && <span className="bg-[#232329] border border-zinc-700 text-zinc-200 text-[10px] font-bold px-2 py-0.5 rounded uppercase tracking-wider">Latest</span>}
                        </div>
                        <div className="flex items-center gap-2 text-xs text-zinc-400">
                          {dep.type === 'full' ? (
                            <span>
                              {formatPlatformName(frontendPlatform)} + {formatPlatformName(backendPlatform)}
                            </span>
                          ) : (
                            <span className="capitalize">Platform: {formatPlatformName(rowPlatform)}</span>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center justify-between sm:justify-end gap-6">
                      <div className="flex items-center gap-2 text-zinc-400">
                        <Clock className="h-4 w-4 shrink-0" />
                        <span className="text-xs font-medium">{new Date(dep.createdAt).toLocaleString('en-US', { hour12: true })}</span>
                      </div>
                      <span className={`w-28 flex justify-center text-[11px] font-bold px-3 py-1 rounded-full uppercase tracking-wider ${dep.status === 'success' || dep.status === 'completed' ? 'text-white bg-emerald-600' : dep.status === 'failed' ? 'text-white bg-rose-600' : 'text-white bg-indigo-600'}`}>
                        {dep.status}
                      </span>
                    </div>
                  </div>
                  );
                })}
              </div>
              {deploymentsHistory.length > 10 && (
                <div className="border-t border-zinc-800 bg-[#1a1a20] p-2 flex justify-center">
                  <button 
                    onClick={() => router.push(`/dashboard/projects/${projectId}/deployments`)}
                    className="text-xs text-zinc-200 hover:text-white font-semibold flex items-center gap-1.5 transition-colors px-4 py-2 hover:bg-[#232329] rounded-lg"
                  >
                    Show More Deployments <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

      </div>

      {activeModalProvider && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 px-4">
          <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-[#141417] p-6">
            <h3 className="mb-2 text-lg font-bold text-white capitalize">Connect {activeModalProvider}</h3>
            <p className="mb-4 text-sm text-zinc-400">
              {activeModalProvider} does not support standard OAuth connection for this automation flow. Paste your {activeModalProvider} API Key/Token. It will be encrypted and stored securely.
            </p>
            <input
              type="password"
              placeholder={`Enter ${activeModalProvider} token...`}
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              className="mb-4 w-full rounded-xl border border-zinc-700 bg-[#101013] p-3 text-sm text-white focus:border-indigo-500 focus:outline-none"
            />
            <div className="flex justify-end gap-3">
              <button onClick={() => setActiveModalProvider(null)} className="px-4 py-2 text-sm font-medium text-zinc-400 hover:text-white">Cancel</button>
              <button 
                onClick={handleApiKeySubmit} 
                disabled={!apiKey || savingKey}
                className="flex items-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
              >
                {savingKey && <Loader2 className="h-4 w-4 animate-spin" />}
                Save Key
              </button>
            </div>
          </div>
        </div>
      )}

      {activeDisconnectProvider && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 px-4">
          <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-[#141417] p-6">
            <h3 className="mb-2 text-lg font-bold text-white capitalize">Disconnect {activeDisconnectProvider}</h3>
            <p className="mb-4 text-sm text-zinc-400">
              Are you sure you want to disconnect {activeDisconnectProvider}? This will remove your credentials and you will need to reconnect before deploying.
            </p>
            <div className="flex justify-end gap-3">
              <button onClick={() => setActiveDisconnectProvider(null)} className="px-4 py-2 text-sm font-medium text-zinc-400 hover:text-white">Cancel</button>
              <button 
                onClick={handleDisconnect} 
                disabled={disconnecting}
                className="flex items-center gap-2 rounded-lg bg-rose-600 hover:bg-rose-500 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
              >
                {disconnecting && <Loader2 className="h-4 w-4 animate-spin" />}
                Disconnect
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div className={`fixed top-6 right-6 px-4 py-3 rounded-xl flex items-center gap-2 text-sm font-semibold z-50 border ${toast.type === "success" ? "bg-emerald-600 text-white border-emerald-500" : "bg-rose-600 text-white border-rose-500"}`}>
          {toast.type === "success" ? <CheckCircle2 className="h-4 w-4" /> : <AlertCircle className="h-4 w-4" />}
          {toast.message}
        </div>
      )}

    </div>
  );
}



function HealthStatusRow({ label, data }: any) {
  if (!data) return null;
  const colors = {
    passed: 'text-white bg-emerald-600',
    warning: 'text-white bg-amber-600',
    failed: 'text-white bg-rose-600',
    skipped: 'text-zinc-300 bg-[#232329] border border-zinc-700',
    unknown: 'text-zinc-300 bg-[#232329] border border-zinc-700',
  };
  const colorClass = (colors as any)[data.status] || colors.unknown;

  return (
    <div className="flex justify-between items-center text-sm py-1.5 border-b border-zinc-800 last:border-0">
      <span className="text-zinc-200">{label}</span>
      <div className="text-right flex flex-col items-end">
        <span className={`px-2.5 py-0.5 rounded text-[11px] ${colorClass} uppercase tracking-wider font-bold`}>{data.status}</span>
        {(data.status === 'warning' || data.status === 'failed') && data.message && (
          <p className="text-xs text-zinc-400 mt-1 max-w-[200px] truncate" title={data.message}>{data.message}</p>
        )}
      </div>
    </div>
  );
}
