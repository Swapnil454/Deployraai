"use client";

import { useState, useEffect, useMemo } from "react";
import { useRouter, useParams } from "next/navigation";
import { 
  ArrowLeft, ExternalLink, Loader2, RefreshCw, Bot, AlertTriangle, 
  CheckCircle2, Share, List, ChevronDown, ChevronRight, Clock, 
  Globe, GitBranch, GitCommit, Copy, MoreHorizontal, ArrowUp, ArrowUpCircle, Zap, CircleDashed, Smartphone, RotateCcw,
  FileCode, GitPullRequest, Wrench, Terminal
} from "lucide-react";
import { ProjectAvatar } from "@/components/dashboard/ProjectAvatar";
import QRCode from "react-qr-code";
import { DeploymentResourcesTab } from "@/components/deployments/DeploymentResourcesTab";
import { DeploymentSourceTab } from "@/components/deployments/DeploymentSourceTab";
import { DeploymentOpenGraphTab } from "@/components/deployments/DeploymentOpenGraphTab";
import { DeploymentLogsTab } from "@/components/deployments/DeploymentLogsTab";

const TreeLine = ({ isLast }: { isLast?: boolean }) => (
  <svg width="16" height="24" viewBox="0 0 16 24" fill="none" className="absolute left-[-16px] top-[-12px] text-zinc-700">
    <path d={isLast ? "M0 0V12C0 14.2091 1.79086 16 4 16H16" : "M0 0V24M0 12C0 14.2091 1.79086 16 4 16H16"} stroke="currentColor" strokeWidth="1.5" />
  </svg>
);

// Live monitor widget shown instead of screenshot for backend deployments
function LiveMonitorWidget({ deployment, primaryDomain }: { deployment: any, primaryDomain?: string }) {
  const [healthStatus, setHealthStatus] = useState<'checking' | 'up' | 'down' | 'unknown'>('checking');
  const [responseTime, setResponseTime] = useState<number | null>(null);
  const [lastChecked, setLastChecked] = useState<Date | null>(null);
  const [pingHistory, setPingHistory] = useState<{ ok: boolean; time: number }[]>([]);
  const [checkCount, setCheckCount] = useState(0);

  const backendUrl = primaryDomain || deployment.finalSummary?.backendUrl || deployment.deploymentUrl || deployment.providerUrl || '';
  const isDeploymentSuccess = deployment.status === 'success' || deployment.status === 'completed';
  const platform = deployment.platform;

  const checkHealth = async () => {
    if (!backendUrl || !isDeploymentSuccess) {
      setHealthStatus('unknown');
      return;
    }
    const start = Date.now();
    try {
      // Proxy through our own API to avoid CORS; fall back to a basic fetch
      const healthUrl = backendUrl.startsWith('http') ? backendUrl : `https://${backendUrl}`;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || ''}/api/proxy-health?url=${encodeURIComponent(healthUrl + '/health')}`, {
        credentials: 'include',
        signal: controller.signal,
      });
      clearTimeout(timeout);
      const elapsed = Date.now() - start;
      const ok = res.ok;
      setHealthStatus(ok ? 'up' : 'down');
      setResponseTime(elapsed);
      setLastChecked(new Date());
      setPingHistory(prev => [...prev.slice(-11), { ok, time: elapsed }]);
    } catch {
      const elapsed = Date.now() - start;
      setHealthStatus('down');
      setResponseTime(null);
      setLastChecked(new Date());
      setPingHistory(prev => [...prev.slice(-11), { ok: false, time: elapsed }]);
    }
    setCheckCount(c => c + 1);
  };

  useEffect(() => {
    if (!isDeploymentSuccess) { setHealthStatus('unknown'); return; }
    checkHealth();
    const interval = setInterval(checkHealth, 240000);
    return () => clearInterval(interval);
  }, [backendUrl, isDeploymentSuccess]);

  const platformColor = platform === 'railway' ? 'text-violet-400' : platform === 'render' ? 'text-emerald-400' : 'text-zinc-400';
  const platformLabel = platform === 'railway' ? 'Railway' : platform === 'render' ? 'Render' : platform || 'Backend';

  const statusColor = healthStatus === 'up' ? 'bg-emerald-500' : healthStatus === 'down' ? 'bg-red-500' : healthStatus === 'checking' ? 'bg-yellow-500 animate-pulse' : 'bg-zinc-600';
  const statusText = healthStatus === 'up' ? 'Operational' : healthStatus === 'down' ? 'Down' : healthStatus === 'checking' ? 'Checking…' : 'Unknown';

  const avgResponseTime = pingHistory.length > 0
    ? Math.round(pingHistory.reduce((s, p) => s + p.time, 0) / pingHistory.length)
    : null;
  const uptimePct = pingHistory.length > 0
    ? Math.round((pingHistory.filter(p => p.ok).length / pingHistory.length) * 100)
    : null;

  return (
    <div className="w-full aspect-[16/10] rounded-xl border border-zinc-800 bg-[#18181d] overflow-hidden flex flex-col">
      {/* Header bar */}
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-zinc-800 bg-[#21212a]">
        <div className="flex items-center gap-2">
          <div className={`h-2 w-2 rounded-full ${statusColor}`} />
          <span className="text-[13px] font-semibold text-white">Live Monitor</span>
          <span className={`text-[11px] font-medium ${platformColor}`}>{platformLabel}</span>
        </div>
        <button
          onClick={checkHealth}
          className="flex items-center gap-1 text-[11px] text-zinc-500 hover:text-zinc-300 transition-colors"
        >
          <RefreshCw className="h-3 w-3" /> Refresh
        </button>
      </div>

      {/* Status row */}
      <div className="px-4 py-3 border-b border-zinc-800/60">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className={`h-3 w-3 rounded-full ${statusColor}`} />
            <span className={`text-[15px] font-semibold ${healthStatus === 'up' ? 'text-emerald-400' : healthStatus === 'down' ? 'text-red-400' : 'text-zinc-400'}`}>
              {statusText}
            </span>
          </div>
          {responseTime !== null && (
            <span className="text-[13px] text-zinc-500 font-mono">{responseTime}ms</span>
          )}
        </div>
        {lastChecked && (
          <p className="text-[11px] text-zinc-600 mt-1">
            Last checked: {lastChecked.toLocaleTimeString()}
          </p>
        )}
      </div>

      {/* Stats grid */}
      <div className="grid grid-cols-3 divide-x divide-zinc-800/60 border-b border-zinc-800/60">
        <div className="px-3 py-2.5 text-center">
          <div className="text-[11px] text-zinc-500 mb-0.5">Avg Response</div>
          <div className="text-[14px] font-mono text-zinc-200">{avgResponseTime !== null ? `${avgResponseTime}ms` : '—'}</div>
        </div>
        <div className="px-3 py-2.5 text-center">
          <div className="text-[11px] text-zinc-500 mb-0.5">Uptime</div>
          <div className={`text-[14px] font-mono ${uptimePct === 100 ? 'text-emerald-400' : uptimePct !== null && uptimePct < 90 ? 'text-red-400' : 'text-zinc-200'}`}>
            {uptimePct !== null ? `${uptimePct}%` : '—'}
          </div>
        </div>
        <div className="px-3 py-2.5 text-center">
          <div className="text-[11px] text-zinc-500 mb-0.5">Checks</div>
          <div className="text-[14px] font-mono text-zinc-200">{checkCount}</div>
        </div>
      </div>

      {/* Ping history sparkline */}
      <div className="flex-1 px-4 py-3 flex flex-col justify-between">
        <div className="text-[11px] text-zinc-600 mb-2">Response history (last 12 pings)</div>
        <div className="flex items-end gap-1 h-10">
          {pingHistory.length === 0 ? (
            Array.from({ length: 12 }).map((_, i) => (
              <div key={i} className="flex-1 h-2 rounded-sm bg-zinc-800" />
            ))
          ) : (
            pingHistory.map((p, i) => {
              const maxTime = Math.max(...pingHistory.map(x => x.time), 1);
              const heightPct = Math.max(10, Math.round((p.time / maxTime) * 100));
              return (
                <div
                  key={i}
                  className={`flex-1 rounded-sm transition-all ${p.ok ? 'bg-emerald-500/70' : 'bg-red-500/70'}`}
                  style={{ height: `${heightPct}%` }}
                  title={`${p.ok ? 'OK' : 'Error'} — ${p.time}ms`}
                />
              );
            })
          )}
        </div>

        {/* Backend URL */}
        {backendUrl && (
          <a
            href={backendUrl.startsWith('http') ? backendUrl : `https://${backendUrl}`}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2 flex items-center gap-1 text-[11px] text-zinc-500 hover:text-zinc-300 transition-colors truncate"
          >
            <ExternalLink className="h-3 w-3 shrink-0" />
            <span className="truncate">{backendUrl.replace('https://', '').replace('http://', '')}</span>
          </a>
        )}
      </div>
    </div>
  );
}


export default function DeploymentDetailsPage() {
  const router = useRouter();
  const params = useParams();
  const deploymentId = params.id as string;

  const [loading, setLoading] = useState(true);
  const [deployment, setDeployment] = useState<any>(null);
  // True when the server confirmed screenshot is unavailable OR when 3-min UI timeout fires
  const [screenshotTimedOut, setScreenshotTimedOut] = useState(false);
  
  const [explaining, setExplaining] = useState(false);
  const [aiAnalysis, setAiAnalysis] = useState<any>(null);
  
  const [retrying, setRetrying] = useState(false);
  const [creatingFix, setCreatingFix] = useState(false);
  const [fixPrData, setFixPrData] = useState<any>(null);

  // Accordion states
  const [openSettings, setOpenSettings] = useState(false);
  const [openLogs, setOpenLogs] = useState(true);
  const [openSummary, setOpenSummary] = useState(false);
  const [openChecks, setOpenChecks] = useState(false);
  const [openDomains, setOpenDomains] = useState(false);
  const [openQR, setOpenQR] = useState(false);
  const [openMore, setOpenMore] = useState(false);

  const [copied, setCopied] = useState(false);
  const [showToast, setShowToast] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const [activeTab, setActiveTab] = useState<'deployment' | 'logs' | 'resources' | 'source' | 'og'>('deployment');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const tabParam = new URLSearchParams(window.location.search).get('tab');
    if (tabParam === 'logs' || tabParam === 'resources' || tabParam === 'source' || tabParam === 'og') {
      setActiveTab(tabParam);
    }
  }, []);

  const selectTab = (tab: 'deployment' | 'logs' | 'resources' | 'source' | 'og') => {
    setActiveTab(tab);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (tab === 'deployment') url.searchParams.delete('tab');
      else url.searchParams.set('tab', tab);
      window.history.replaceState({}, '', url.toString());
    }
  };

  const allDomainsToShow = useMemo(() => {
    if (!deployment) return [];
    const applicableCustomDomains = (deployment.customDomains || []).filter((d: any) => {
      if (d.status !== 'verified') return false;
      if (deployment.type === 'backend') return d.type === 'backend';
      if (deployment.type === 'frontend') return d.type === 'frontend' || d.type === 'www';
      return true;
    });

    const allDomains = new Set<string>();
    applicableCustomDomains.forEach((d: any) => allDomains.add(d.url));
    if (deployment.finalSummary?.frontendUrl) allDomains.add(deployment.finalSummary.frontendUrl);
    if (deployment.deploymentUrl) allDomains.add(deployment.deploymentUrl);
    if (deployment.providerUrl) allDomains.add(deployment.providerUrl);

    return Array.from(allDomains).filter((url: string) => 
      url && !url.includes('dashboard.render.com') && 
      !url.includes('railway.app/project/') && 
      !url.includes('vercel.com/')
    );
  }, [deployment]);

  const getVisitUrl = () => {
    if (allDomainsToShow.length > 0) return allDomainsToShow[0];
    return '#';
  };

  const handleShare = async () => {
    const url = getVisitUrl();
    if (url && url !== '#') {
      let finalUrl = url;
      if (!finalUrl.startsWith('http')) finalUrl = `https://${finalUrl}`;
      
      try {
        if (navigator.share) {
          await navigator.share({
            title: `Deployment - ${deployment?.projectId?.name || 'Application'}`,
            text: 'Check out this deployment preview!',
            url: finalUrl,
          });
        } else {
          // Fallback to clipboard if Web Share API is not supported
          await navigator.clipboard.writeText(finalUrl);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        }
      } catch (err) {
        console.log("Share canceled or failed", err);
      }
    }
  };

  const handleCopyUrl = async () => {
    const url = getVisitUrl();
    if (url && url !== '#') {
      let finalUrl = url;
      if (!finalUrl.startsWith('http')) finalUrl = `https://${finalUrl}`;
      try {
        await navigator.clipboard.writeText(finalUrl);
        setShowToast(true);
        setTimeout(() => setShowToast(false), 3000);
      } catch (err) {
        console.error("Failed to copy", err);
      }
    }
  };

  const handleRedeploy = async () => {
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/deployments/${deploymentId}/retry`, {
        method: "POST",
        credentials: "include"
      });
      const data = await res.json();
      if (res.ok && data.deploymentId) {
        setOpenMore(false);
        router.push(`/dashboard/deployments/${data.deploymentId}`);
      } else {
        console.error("Failed to redeploy:", data.error);
      }
    } catch (err) {
      console.error("Error triggering redeploy:", err);
    }
  };

  const handleInstantRollback = async () => {
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/deployments/${deploymentId}/rollback`, {
        method: "POST",
        credentials: "include"
      });
      const data = await res.json();
      if (res.ok && data.deploymentId) {
        setOpenMore(false);
        router.push(`/dashboard/deployments/${data.deploymentId}`);
      } else {
        console.error("Failed to rollback:", data.error);
        alert(data.error || "Failed to instantly rollback deployment");
      }
    } catch (err) {
      console.error("Error triggering rollback:", err);
      alert("Error triggering rollback");
    }
  };

  const handleDelete = async () => {
    setIsDeleting(true);
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/deployments/${deploymentId}`, {
        method: "DELETE",
        credentials: "include"
      });
      if (res.ok) {
        if (deployment.type === 'frontend') {
          router.push('/dashboard/deployments/frontend');
        } else if (deployment.type === 'backend') {
          router.push('/dashboard/deployments/backend');
        } else if (deployment.type === 'fullstack') {
          router.push('/dashboard/deployments/fullstack');
        } else {
          router.push('/dashboard/deployments');
        }
      } else {
        const data = await res.json();
        alert(`Failed to delete: ${data.error}`);
        setIsDeleting(false);
        setShowDeleteModal(false);
      }
    } catch (err) {
      console.error("Error deleting deployment:", err);
      setIsDeleting(false);
      setShowDeleteModal(false);
    }
  };

  useEffect(() => {
    fetchDeployment();
  }, [deploymentId]);

  useEffect(() => {
    let interval: NodeJS.Timeout;
    let screenshotTimeout: NodeJS.Timeout;

    const screenshotUrl = deployment?.finalSummary?.screenshotUrl;
    // Server writes 'unavailable' when all capture providers fail — stop polling
    const screenshotUnavailable = screenshotUrl === 'unavailable';
    const isPending = !deployment || deployment.status === 'queued' || deployment.status === 'running' ||
      ((deployment.status === 'completed' || deployment.status === 'success') &&
        !screenshotUrl && !screenshotUnavailable && !screenshotTimedOut);

    if (screenshotUnavailable) {
      setScreenshotTimedOut(true);
    }

    if (isPending && deploymentId) {
      interval = setInterval(async () => {
        try {
          const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/deployments/${deploymentId}`, { credentials: "include" });
          if (res.ok) {
            const data = await res.json();
            setDeployment(data);
            if (data.aiAnalysis) setAiAnalysis(data.aiAnalysis);
          }
        } catch (err) {}
      }, 3000);

      // Safety timeout: if a completed deployment still has no screenshot after 3 min, stop spinning
      const isAwaitingScreenshot =
        (deployment?.status === 'completed' || deployment?.status === 'success') &&
        !screenshotUrl && !screenshotUnavailable && !screenshotTimedOut;

      if (isAwaitingScreenshot) {
        screenshotTimeout = setTimeout(() => {
          setScreenshotTimedOut(true);
        }, 3 * 60 * 1000); // 3 minutes
      }
    }

    return () => {
      if (interval) clearInterval(interval);
      if (screenshotTimeout) clearTimeout(screenshotTimeout);
    };
  }, [deployment?.status, deployment?.finalSummary?.screenshotUrl, deploymentId, screenshotTimedOut]);

  const fetchDeployment = async () => {
    try {
      setLoading(true);
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/deployments/${deploymentId}`, { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        setDeployment(data);
        if (data.aiAnalysis) setAiAnalysis(data.aiAnalysis);
        if (data.fixPr) setFixPrData(data.fixPr);
        if (data.status === 'failed' || data.status === 'warning') {
          setOpenSummary(true);
        }
      } else {
        router.push('/dashboard');
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleExplainError = async (force = false) => {
    try {
      setExplaining(true);
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/deployments/${deploymentId}/explain-error`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ force }),
        credentials: "include"
      });
      const data = await res.json();
      if (res.ok && data.aiAnalysis) {
        setAiAnalysis(data.aiAnalysis);
        if (Array.isArray(data.logs)) {
          setDeployment((prev: any) => prev ? { ...prev, logs: data.logs, aiAnalysis: data.aiAnalysis } : prev);
        }
        setOpenSummary(true); // Open summary to show the AI diagnosis
      } else {
        alert(data.error || "Failed to generate explanation");
      }
    } catch (err) {
      console.error(err);
      alert("Error generating explanation");
    } finally {
      setExplaining(false);
    }
  };

  const handleRetryDeployment = async () => {
    try {
      setRetrying(true);
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/deployments/${deploymentId}/retry`, {
        method: "POST",
        credentials: "include"
      });
      const data = await res.json();
      if (res.ok && data.deploymentId) {
        window.location.href = `/dashboard/deployments/${data.deploymentId}`;
      } else {
        alert(data.error || "Failed to retry deployment");
        setRetrying(false);
      }
    } catch (err) {
      console.error(err);
      alert("Error retrying deployment");
      setRetrying(false);
    }
  };

  const handleCreateFixPr = async (force = false) => {
    try {
      setCreatingFix(true);
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/deployments/${deploymentId}/create-fix-pr`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ force }),
        credentials: "include"
      });
      const data = await res.json();
      if (res.ok && data.pr) {
        setFixPrData(data.pr);
        setAiAnalysis((prev: any) => prev ? { ...prev, fixStatus: 'pr_created' } : prev);
      } else {
        alert(data.error || "Failed to create Fix PR");
      }
    } catch (err) {
      console.error(err);
      alert("Error creating Fix PR");
    } finally {
      setCreatingFix(false);
    }
  };

  if (loading || !deployment) {
    return <div className="flex flex-1 min-h-[calc(100vh-64px)] items-center justify-center bg-black"><Loader2 className="h-8 w-8 animate-spin text-zinc-500" /></div>;
  }

  const isFailed = deployment.status === 'failed' || deployment.status === 'warning';
  const isSuccess = deployment.status === 'success' || deployment.status === 'completed';
  const isRunning = deployment.status === 'running';
  
  const owner = deployment.source?.repoOwner || deployment.projectId?.repoFullName?.split('/')[0] || 'github';
  const isProd = deployment.source?.branch === 'main' || deployment.source?.branch === 'master';
  
  // Calculate relative time for header
  const diffMs = Date.now() - new Date(deployment.createdAt).getTime();
  const diffSecs = Math.floor(diffMs / 1000);
  const diffMins = Math.floor(diffSecs / 60);
  const diffHrs = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHrs / 24);

  let timeAgo = 'just now';
  if (diffDays > 0) timeAgo = `${diffDays}d ago`;
  else if (diffHrs > 0) timeAgo = `${diffHrs}h ago`;
  else if (diffMins > 0) timeAgo = `${diffMins}m ago`;

  const durationSec = deployment.durationMs 
    ? Math.round(deployment.durationMs / 1000)
    : deployment.startedAt && deployment.completedAt
      ? Math.round((new Date(deployment.completedAt).getTime() - new Date(deployment.startedAt).getTime()) / 1000)
      : null;

  const shortCommitSha = deployment.source?.commitSha ? deployment.source.commitSha.substring(0, 7) : 'Unknown';
  const shortId = deploymentId.substring(deploymentId.length - 9);

  return (
    <div className="flex-1 bg-black text-zinc-200 font-sans pb-20">
      
      {/* VERCEL HEADER */}
      <div className="border-b border-zinc-800 bg-black sticky top-0 z-10 px-6 pt-3.5">
        <div className="max-w-[1560px] mx-auto">

          {/* Action Row */}
          <div className="flex items-center justify-between">
            {/* Tabs */}
            <div className="flex items-center gap-7">
              <button
                type="button"
                onClick={() => selectTab('deployment')}
                className={`text-[15px] pb-3.5 border-b-2 transition-colors ${
                  activeTab === 'deployment'
                    ? 'text-white font-semibold border-white'
                    : 'text-zinc-400 hover:text-zinc-200 font-medium border-transparent'
                }`}
              >
                Deployment
              </button>
              <button
                type="button"
                onClick={() => selectTab('logs')}
                className={`text-[15px] pb-3.5 border-b-2 transition-colors ${
                  activeTab === 'logs'
                    ? 'text-white font-semibold border-white'
                    : 'text-zinc-400 hover:text-zinc-200 font-medium border-transparent'
                }`}
              >
                Logs
              </button>
              <button
                type="button"
                onClick={() => selectTab('resources')}
                className={`text-[15px] pb-3.5 border-b-2 transition-colors ${
                  activeTab === 'resources'
                    ? 'text-white font-semibold border-white'
                    : 'text-zinc-400 hover:text-zinc-200 font-medium border-transparent'
                }`}
              >
                Resources
              </button>
              <button
                type="button"
                onClick={() => selectTab('source')}
                className={`text-[15px] pb-3.5 border-b-2 transition-colors ${
                  activeTab === 'source'
                    ? 'text-white font-semibold border-white'
                    : 'text-zinc-400 hover:text-zinc-200 font-medium border-transparent'
                }`}
              >
                Source
              </button>
              <button
                type="button"
                onClick={() => selectTab('og')}
                className={`text-[15px] pb-3.5 border-b-2 transition-colors ${
                  activeTab === 'og'
                    ? 'text-white font-semibold border-white'
                    : 'text-zinc-400 hover:text-zinc-200 font-medium border-transparent'
                }`}
              >
                Open Graph
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-[1560px] mx-auto px-6 py-8">
        {activeTab === 'logs' ? (
          <DeploymentLogsTab deployment={deployment} onRefresh={fetchDeployment} />
        ) : activeTab === 'resources' ? (
          <DeploymentResourcesTab deploymentId={deploymentId} />
        ) : activeTab === 'source' ? (
          <DeploymentSourceTab deploymentId={deploymentId} />
        ) : activeTab === 'og' ? (
          <DeploymentOpenGraphTab deploymentId={deploymentId} baseUrl={allDomainsToShow[0]} />
        ) : (
        <>
        {/* Main Details Card */}
        <div className="border border-zinc-800 rounded-2xl bg-[#141417] mb-6 relative">
          <div className="px-6 py-5 bg-[#1a1a20] border-b border-zinc-800 flex items-center justify-between rounded-t-2xl">
            <h2 className="text-lg font-semibold text-white">Deployment Details</h2>
            <div className="flex items-center gap-2.5">
              <button 
                onClick={handleShare}
                disabled={!isSuccess}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-lg border border-zinc-700 text-sm font-medium transition-colors ${!isSuccess ? 'bg-[#1a1a20] text-zinc-600 cursor-not-allowed opacity-60' : 'bg-[#232329] hover:bg-[#2d2d35] text-zinc-100'}`}
              >
                {copied ? <CheckCircle2 className="h-4 w-4 text-green-500" /> : <Share className="h-4 w-4" />} 
                {copied ? 'Copied' : 'Share'}
              </button>
              
              <button onClick={() => selectTab('logs')} className="flex items-center gap-2 px-3.5 py-2 rounded-lg border border-zinc-700 bg-[#232329] hover:bg-[#2d2d35] text-sm font-medium text-zinc-100 transition-colors">
                <List className="h-4 w-4" /> Logs
              </button>

              <div className="relative flex rounded-lg border border-zinc-700 divide-x divide-zinc-700 overflow-visible">
                <button 
                  disabled={!isSuccess}
                  onClick={() => {
                    const url = getVisitUrl();
                    if (url !== '#') window.open(url.startsWith('http') ? url : `https://${url}`, '_blank');
                  }}
                  className={`flex items-center gap-2 px-4 py-2 text-sm font-semibold transition-colors rounded-l-[7px] ${!isSuccess ? 'bg-zinc-800 text-zinc-500 cursor-not-allowed opacity-60' : 'bg-white hover:bg-zinc-200 text-black'}`}
                >
                  Visit
                </button>
                <button 
                  disabled={!isSuccess}
                  onClick={() => setOpenQR(!openQR)}
                  className={`flex items-center px-2.5 py-2 transition-colors rounded-r-[7px] ${!isSuccess ? 'bg-zinc-800 text-zinc-500 cursor-not-allowed opacity-60' : 'bg-white hover:bg-zinc-200 text-black'}`}
                >
                  <ChevronDown className="h-4 w-4" />
                </button>

                {openQR && (
                  <div className="absolute top-[calc(100%+8px)] right-0 w-[280px] bg-[#1a1a20] border border-zinc-700 rounded-xl shadow-2xl z-50 overflow-hidden">
                    <div className="px-4 py-3 border-b border-zinc-800 flex items-center gap-2">
                       <Smartphone className="h-4 w-4 text-zinc-400" />
                       <span className="text-[13px] font-medium text-white">Visit with Toolbar</span>
                    </div>
                    <div className="p-4">
                       <p className="text-[12px] text-zinc-400 mb-4 leading-relaxed">
                          Scan this QR code to open with the toolbar on a different device:
                       </p>
                       <div className="bg-white p-3 rounded-lg flex justify-center items-center mb-5 mx-2">
                          <QRCode value={getVisitUrl() !== '#' ? (getVisitUrl().startsWith('http') ? getVisitUrl() : `https://${getVisitUrl()}`) : 'https://vercel.com'} size={160} />
                       </div>
                       <div className="pt-4 border-t border-zinc-800">
                          <p className="text-[12px] text-zinc-500 mb-3 leading-relaxed">
                            Get easy access to the toolbar on your production deployments:
                          </p>
                          {/* <button className="w-full py-2 bg-white text-black text-[13px] font-medium rounded-md hover:bg-zinc-200 transition-colors">
                            Install Extension
                          </button> */}
                       </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="relative ml-1">
                <button 
                  onClick={() => setOpenMore(!openMore)}
                  className="flex items-center px-2.5 py-2 rounded-lg border border-zinc-700 bg-[#232329] hover:bg-[#2d2d35] text-zinc-200 transition-colors"
                >
                  <MoreHorizontal className="h-4 w-4" />
                </button>
                
                {openMore && (
                  <div className="absolute top-[calc(100%+8px)] right-0 w-[240px] bg-[#1a1a20] border border-zinc-700 rounded-xl shadow-2xl z-50 py-1.5">
                    {isSuccess && isProd && !deployment.isLatest ? (
                      <button 
                        onClick={handleInstantRollback}
                        className="w-full px-4 py-2 text-left text-[13px] text-zinc-300 hover:bg-zinc-800 transition-colors flex items-center justify-between"
                      >
                        Instant Rollback <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                    ) : (
                      <button className="w-full px-4 py-2 text-left text-[13px] text-zinc-500 flex items-center justify-between cursor-not-allowed">
                        Instant Rollback <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                    )}

                    {isSuccess && !isProd && !deployment.isLatest ? (
                      <button 
                        onClick={handleInstantRollback}
                        className="w-full px-4 py-2 text-left text-[13px] text-zinc-300 hover:bg-zinc-800 transition-colors flex items-center justify-between"
                      >
                        Promote to Production <ArrowUpCircle className="h-3.5 w-3.5" />
                      </button>
                    ) : (
                      <button className="w-full px-4 py-2 text-left text-[13px] text-zinc-500 flex items-center justify-between cursor-not-allowed">
                        Promote to Production <ArrowUpCircle className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button 
                      onClick={handleRedeploy}
                      className="w-full px-4 py-2 text-left text-[13px] text-zinc-300 hover:bg-zinc-800 transition-colors"
                    >
                      Redeploy
                    </button>

                    <button 
                      disabled={!isSuccess}
                      onClick={() => {
                        handleCopyUrl();
                        setOpenMore(false);
                      }}
                      className={`w-full px-4 py-2 text-left text-[13px] transition-colors ${!isSuccess ? 'text-zinc-600 cursor-not-allowed' : 'text-zinc-300 hover:bg-zinc-800'}`}
                    >
                      Copy URL
                    </button>
                    <button 
                      onClick={() => {
                        const type = deployment?.type || 'frontend';
                        const branch = deployment?.source?.branch || 'main';
                        const repoFullName = deployment.projectId?.repoFullName || 'unknown';
                        const projectName = deployment.projectId?.repoName || 'unknown';
                        router.push(`/dashboard/deployments/${type}?branch=${branch}&repoFullName=${repoFullName}&projectName=${projectName}`);
                      }}
                      className="w-full px-4 py-2 text-left text-[13px] text-zinc-300 hover:bg-zinc-800 transition-colors"
                    >
                      View All Branch Deployments
                    </button>
                    <div className="h-[1px] bg-zinc-800 my-1"></div>
                    <button 
                      onClick={() => {
                        setOpenMore(false);
                        setShowDeleteModal(true);
                      }}
                      className="w-full px-4 py-2 text-left text-[13px] text-red-500 hover:bg-red-500/10 transition-colors"
                    >
                      Delete
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
          
          <div className="flex flex-col lg:flex-row p-6 gap-8">
            {/* Left Panel: Screenshot for frontend, Live Monitor for backend */}
            <div className="w-full lg:w-[45%] xl:w-[40%] flex-shrink-0">
              {deployment.type === 'backend' ? (
                <LiveMonitorWidget deployment={deployment} primaryDomain={allDomainsToShow[0]} />
              ) : deployment.finalSummary?.screenshotUrl && deployment.finalSummary.screenshotUrl !== 'unavailable' ? (
                <div className="w-full aspect-[16/10] relative rounded-lg border border-zinc-800 overflow-hidden group">
                  <div className="absolute top-0 left-0 w-full h-4 bg-[#111] flex items-center px-2 gap-1 z-10 border-b border-zinc-800">
                    <div className="w-1.5 h-1.5 rounded-full bg-zinc-700"></div>
                    <div className="w-1.5 h-1.5 rounded-full bg-zinc-700"></div>
                    <div className="w-1.5 h-1.5 rounded-full bg-zinc-700"></div>
                  </div>
                  <img 
                    src={deployment.finalSummary.screenshotUrl.startsWith('http') ? deployment.finalSummary.screenshotUrl : `${process.env.NEXT_PUBLIC_API_URL}${deployment.finalSummary.screenshotUrl}`} 
                    alt="Application Preview" 
                    className="w-full h-full object-cover object-top pt-4"
                  />
                  <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                    <button 
                      disabled={!isSuccess}
                      onClick={() => {
                        const url = getVisitUrl();
                        if (url !== '#') window.open(url.startsWith('http') ? url : `https://${url}`, '_blank');
                      }}
                      className={`px-4 py-2 rounded-md font-medium text-sm flex items-center gap-2 ${!isSuccess ? 'bg-zinc-600/80 text-zinc-400 cursor-not-allowed' : 'bg-white text-black'}`}
                    >
                      Visit Site <ExternalLink className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ) : (
                <div className="w-full aspect-[16/10] bg-gradient-to-br from-indigo-600 to-purple-800 rounded-lg p-6 flex flex-col justify-center shadow-inner relative overflow-hidden">
                  <div className="absolute top-0 left-0 w-full h-4 bg-white/10 flex items-center px-2 gap-1">
                    <div className="w-1.5 h-1.5 rounded-full bg-white/30"></div>
                    <div className="w-1.5 h-1.5 rounded-full bg-white/30"></div>
                    <div className="w-1.5 h-1.5 rounded-full bg-white/30"></div>
                  </div>
                  {isSuccess && !screenshotTimedOut ? (
                    <>
                      <div className="flex items-center justify-center mb-2">
                         <Loader2 className="h-6 w-6 text-white/50 animate-spin" />
                      </div>
                      <h3 className="text-xl font-bold text-white text-center mt-2">
                        Capturing Preview...
                      </h3>
                      <p className="text-white/70 text-xs text-center mt-1 px-4">
                        We are currently capturing a live snapshot of your deployment.
                      </p>
                    </>
                  ) : isSuccess && screenshotTimedOut ? (
                    <>
                      <h3 className="text-xl font-bold text-white text-center mt-2">
                        {deployment.projectId?.name || "Application Preview"}
                      </h3>
                      <p className="text-white/70 text-xs text-center mt-1 px-4">
                        Screenshot unavailable. Visit your live site using the button above.
                      </p>
                    </>
                  ) : (
                    <>
                      <h3 className="text-xl font-bold text-white text-center mt-2">
                        {deployment.projectId?.name || "Application Preview"}
                      </h3>
                      <p className="text-white/70 text-xs text-center mt-1 px-4">
                        Preview snapshot will be generated upon successful complete build.
                      </p>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Right Info Grid */}
            <div className="flex-1">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-y-6 gap-x-4 mb-8">
                
                {/* Created */}
                <div>
                  <div className="text-sm text-zinc-400 mb-2">Created</div>
                  <div className="flex items-center gap-2 text-[15px]">
                    <img 
                      src={`https://github.com/${owner}.png`} 
                      alt={owner} 
                      className="w-5 h-5 rounded-full border border-zinc-700 object-cover"
                      onError={(e: any) => { e.currentTarget.style.display = 'none'; }}
                    />
                    <span className="text-zinc-100 font-medium">{owner}</span>
                    <span className="text-zinc-400 ml-1 text-sm">{timeAgo}</span>
                  </div>
                </div>

                {/* Status */}
                <div>
                  <div className="text-sm text-zinc-400 mb-2">Status</div>
                  <div className="flex items-center gap-2 text-[15px]">
                    {isSuccess ? (
                      <div className="h-2.5 w-2.5 rounded-full bg-[#55c786]"></div>
                    ) : isFailed ? (
                      <div className="h-2.5 w-2.5 rounded-full bg-[#f85149]"></div>
                    ) : isRunning ? (
                      <div className="h-2.5 w-2.5 rounded-full bg-yellow-500"></div>
                    ) : (
                      <CircleDashed className="h-3.5 w-3.5 text-zinc-500" />
                    )}
                    <span className="text-zinc-100 font-medium capitalize">{deployment.status === 'success' ? 'Ready' : deployment.status}</span>
                    {deployment.isLatest && <span className="text-zinc-400 ml-1 text-sm">Latest</span>}
                    {!deployment.isLatest && deployment.isLatestFrontend && <span className="text-zinc-400 ml-1 text-sm">Latest Frontend</span>}
                    {!deployment.isLatest && deployment.isLatestBackend && <span className="text-zinc-400 ml-1 text-sm">Latest Backend</span>}
                  </div>
                </div>

                {/* Duration */}
                <div>
                  <div className="text-sm text-zinc-400 mb-2">Duration</div>
                  <div className="flex items-center gap-1.5 text-[15px]">
                    <Clock className="h-4 w-4 text-zinc-400" />
                    <span className="text-zinc-100 font-medium">{durationSec !== null ? `${durationSec}s` : '—'}</span>
                    <span className="text-zinc-400 ml-1 text-sm">{timeAgo}</span>
                  </div>
                </div>

                {/* Environment */}
                <div>
                  <div className="text-sm text-zinc-400 mb-2">Environment</div>
                  <div className="flex items-center gap-2">
                    <span className={`inline-flex items-center gap-1.5 text-[15px] font-medium ${isProd ? 'text-zinc-100' : 'text-zinc-200'}`}>
                      <ArrowUpCircle className="h-4 w-4 text-zinc-400" />
                      {isProd ? 'Production' : 'Preview'}
                    </span>
                    {isProd && deployment.isLatest && (
                      <span className="bg-blue-600 text-white text-[11px] font-semibold px-2 py-0.5 rounded-md">CURRENT</span>
                    )}
                    {isProd && !deployment.isLatest && deployment.isLatestFrontend && (
                      <span className="bg-blue-600 text-white text-[11px] font-semibold px-2 py-0.5 rounded-md">CURRENT FRONTEND</span>
                    )}
                    {isProd && !deployment.isLatest && deployment.isLatestBackend && (
                      <span className="bg-blue-600 text-white text-[11px] font-semibold px-2 py-0.5 rounded-md">CURRENT BACKEND</span>
                    )}
                  </div>
                </div>

              </div>

              {/* Domains */}
              <div className="mb-6">
                <div className="text-sm text-zinc-400 mb-2">Domains</div>
                <div className="text-[15px] ml-1">
                  {allDomainsToShow.length > 0 ? (
                    <>
                      {/* Parent Domain */}
                      <div className="flex items-center gap-2 group relative z-10 bg-[#141417] py-0.5">
                        <Globe className="h-4 w-4 text-zinc-400" />
                        <a href={allDomainsToShow[0].startsWith('http') ? allDomainsToShow[0] : `https://${allDomainsToShow[0]}`} target="_blank" rel="noopener noreferrer" className="text-zinc-100 hover:underline font-medium">
                          {allDomainsToShow[0].replace('https://', '').replace('http://', '')}
                        </a>
                        {allDomainsToShow.length > 1 && (
                          <span className="bg-zinc-800 text-zinc-200 text-xs font-medium px-2 py-0.5 rounded ml-1">+{allDomainsToShow.length - 1}</span>
                        )}
                        <ExternalLink className="h-3.5 w-3.5 text-zinc-500 opacity-0 group-hover:opacity-100 transition-opacity" />
                      </div>
                      
                      {/* Children Domains */}
                      {allDomainsToShow.length > 1 && (
                        <div className="pl-6 mt-1 flex flex-col">
                          {allDomainsToShow.slice(1).map((domainStr: string, idx: number) => (
                            <div key={idx} className="flex items-center gap-2 relative py-1">
                              <TreeLine isLast={idx === allDomainsToShow.length - 2} />
                              <a href={domainStr.startsWith('http') ? domainStr : `https://${domainStr}`} target="_blank" rel="noopener noreferrer" className="text-zinc-300 hover:text-white hover:underline truncate max-w-[320px] text-sm z-10">
                                {domainStr.replace('https://', '').replace('http://', '')}
                              </a>
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  ) : (
                    <span className="text-zinc-500 text-sm">No domains assigned yet</span>
                  )}
                </div>
              </div>

              {/* Source */}
              <div>
                <div className="text-sm text-zinc-400 mb-2">Source</div>
                <div className="text-[15px] ml-1">
                  <div className="flex items-center gap-2 group relative z-10 bg-[#141417] py-0.5">
                    <GitBranch className="h-4 w-4 text-zinc-400" />
                    <span className="text-zinc-100 text-[15px] font-medium">{deployment.source?.branch || 'main'}</span>
                  </div>
                  <div className="pl-6 mt-1">
                    <div className="flex items-center gap-2 text-zinc-300 relative py-1">
                      <TreeLine isLast={true} />
                      <GitCommit className="h-4 w-4 text-zinc-400 z-10" />
                      <span className="text-zinc-200 text-sm font-medium z-10">{shortCommitSha}</span>
                      <span className="truncate max-w-[340px] text-sm text-zinc-300 z-10">{deployment.source?.commitMessage || 'Manual deployment'}</span>
                    </div>
                  </div>
                </div>
              </div>

            </div>
          </div>
        </div>

        {/* Accordions */}
        <div className="space-y-3">
          
          {/* Settings */}
          <AccordionItem 
            title="Deployment Settings" 
            badge="3 Recommendations" badgeColor="bg-blue-600 text-white"
            isOpen={openSettings} 
            toggle={() => setOpenSettings(!openSettings)}
          >
            <div className="p-5 bg-[#101013] text-[14px] text-zinc-300">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <span className="font-medium text-zinc-400">Build Command: </span> 
                  <code className="bg-[#232329] border border-zinc-700 px-2 py-0.5 rounded font-mono text-xs text-zinc-100">{deployment.configSnapshot?.buildCommand || 'npm run build'}</code>
                </div>
                <div>
                  <span className="font-medium text-zinc-400">Install Command: </span> 
                  <code className="bg-[#232329] border border-zinc-700 px-2 py-0.5 rounded font-mono text-xs text-zinc-100">{deployment.configSnapshot?.installCommand || 'npm install'}</code>
                </div>
                <div>
                  <span className="font-medium text-zinc-400">Output Directory: </span> 
                  <code className="bg-[#232329] border border-zinc-700 px-2 py-0.5 rounded font-mono text-xs text-zinc-100">{deployment.configSnapshot?.outputDirectory || 'dist'}</code>
                </div>
                <div>
                  <span className="font-medium text-zinc-400">Node Version: </span> 
                  <span className="text-zinc-200 font-medium">18.x</span>
                </div>
              </div>
            </div>
          </AccordionItem>

          {/* Logs */}
          <AccordionItem 
            title="Deploy Logs" 
            rightContent={
              <div className="flex items-center gap-4">
                {isFailed && <span className="flex items-center gap-1.5 text-red-400 text-[13px] font-medium"><AlertTriangle className="h-4 w-4" /> 1</span>}
                <span className="text-zinc-300 text-[13px] font-semibold">{durationSec ? `${durationSec}s` : ''}</span>
                {isSuccess ? <div className="h-5 w-5 rounded-full bg-blue-600 flex items-center justify-center"><CheckCircle2 className="h-3 w-3 text-white" /></div> : 
                 isFailed ? <div className="h-5 w-5 rounded-full bg-rose-600 flex items-center justify-center"><AlertTriangle className="h-3 w-3 text-white" /></div> :
                 <Loader2 className="h-4 w-4 text-zinc-400 animate-spin" />}
              </div>
            }
            isOpen={openLogs} 
            toggle={() => setOpenLogs(!openLogs)}
          >
            <div className="p-4 bg-[#101013]">
              <div className="bg-[#141417] border border-zinc-800 rounded-xl p-4 max-h-[420px] overflow-y-auto font-mono text-[14px] leading-6 space-y-1.5">
                {deployment.logs && deployment.logs.length > 0 ? deployment.logs.map((log: any, idx: number) => (
                  <div key={idx} className="flex gap-4 group">
                    <span className="text-zinc-600 select-none w-16 shrink-0">{new Date(log.timestamp).toLocaleTimeString([], {hour12: false, hour: '2-digit', minute:'2-digit', second:'2-digit'})}</span>
                    <span className={
                      log.level === 'error' ? 'text-red-400 break-words' :
                      log.level === 'warning' ? 'text-yellow-400 break-words' :
                      log.level === 'success' ? 'text-emerald-400 break-words' : 'text-zinc-300 break-words'
                    }>{log.message}</span>
                  </div>
                )) : (
                  <div className="text-zinc-500 py-4 text-center">No logs available for this deployment.</div>
                )}
              </div>
            </div>
          </AccordionItem>

          {/* Summary / AI Diagnosis */}
          <AccordionItem 
            title="Deployment Summary" 
            rightContent={
              <div className="flex items-center gap-4">
                <span className="flex items-center gap-2 text-zinc-400 text-[13px]"><List className="h-4 w-4" /> Resources</span>
                {isSuccess ? <div className="h-5 w-5 rounded-full bg-blue-500 flex items-center justify-center"><CheckCircle2 className="h-3 w-3 text-white" /></div> :
                 isFailed ? <div className="h-5 w-5 rounded-full bg-red-500 flex items-center justify-center"><AlertTriangle className="h-3 w-3 text-white" /></div> : null}
              </div>
            }
            isOpen={openSummary} 
            toggle={() => setOpenSummary(!openSummary)}
          >
            <div className="p-6 text-[14px]">
              
              {isSuccess && (
                <div className="flex flex-col items-center justify-center py-8 text-center bg-emerald-950/20 rounded-lg border border-emerald-500/20">
                  <div className="h-12 w-12 rounded-full bg-emerald-500/10 flex items-center justify-center mb-4">
                    <CheckCircle2 className="h-6 w-6 text-emerald-400" />
                  </div>
                  <h3 className="text-lg font-semibold text-emerald-400 mb-2">Deployment Successful</h3>
                  <p className="text-zinc-300 max-w-md mx-auto leading-relaxed">
                    {deployment.finalSummary?.message || "This deployment completed successfully and is ready to serve traffic without any detected issues."}
                  </p>
                </div>
              )}

              {isFailed && (!aiAnalysis || !aiAnalysis.summary) && (
                <div className="flex flex-col items-center justify-center py-9 text-center bg-[#141417] rounded-xl border border-zinc-800 border-dashed px-6">
                  <div className="h-11 w-11 rounded-xl bg-red-950/60 border border-red-800/60 flex items-center justify-center mb-3.5">
                    <AlertTriangle className="h-5 w-5 text-red-400" />
                  </div>
                  <p className="text-white font-semibold text-base mb-1.5">Deployment Failed</p>
                  <p className="text-zinc-400 mb-5 max-w-md text-[13.5px] leading-relaxed">
                    Run Deep Code &amp; Log Analysis to pull live provider build logs, inspect repository files, pinpoint the exact breaking line, and prepare an AI Fix PR.
                  </p>
                  <button 
                    onClick={() => handleExplainError(true)}
                    disabled={explaining}
                    className="flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50 transition-colors"
                  >
                    {explaining ? <Loader2 className="h-4 w-4 animate-spin" /> : <Bot className="h-4 w-4" />}
                    {explaining ? 'Analyzing Repo & Build Logs...' : 'Analyze Failure & Code with AI'}
                  </button>
                </div>
              )}

              {/* AI Diagnosis Block inside Summary */}
              {isFailed && aiAnalysis && aiAnalysis.summary && (
                <div className="rounded-xl border border-zinc-800 bg-[#141417] p-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 border-b border-zinc-800 pb-5">
                    <div className="flex items-start gap-3.5">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#232329] border border-zinc-700 text-indigo-400">
                        <Bot className="h-5 w-5" />
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-lg font-bold text-white">AI Forensic Diagnosis</h3>
                          {aiAnalysis.severity && (
                            <span className={`px-2 py-0.5 rounded text-[11px] font-semibold uppercase ${
                              aiAnalysis.severity === 'high' ? 'bg-red-600 text-white' :
                              aiAnalysis.severity === 'medium' ? 'bg-amber-600 text-white' : 'bg-zinc-700 text-zinc-200'
                            }`}>
                              {aiAnalysis.severity}
                            </span>
                          )}
                          {aiAnalysis.failureCategory && (
                            <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-zinc-800 text-zinc-300 border border-zinc-700">
                              {aiAnalysis.failureCategory.replace(/_/g, ' ')}
                            </span>
                          )}
                          {aiAnalysis.fixType && aiAnalysis.fixType !== 'unknown' && (
                            <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-indigo-600 text-white">
                              {aiAnalysis.fixType.replace(/_/g, ' ')}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-400 mt-1">
                          <span>Generated {new Date(aiAnalysis.generatedAt || Date.now()).toLocaleString()}</span>
                          {typeof aiAnalysis.analyzedFilesCount === 'number' && aiAnalysis.analyzedFilesCount > 0 && (
                            <span className="text-zinc-300 font-medium">• {aiAnalysis.analyzedFilesCount} repo files inspected</span>
                          )}
                          {aiAnalysis.providerLogsFetched && (
                            <span className="text-emerald-400 font-medium">• Provider build logs captured</span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        onClick={() => handleExplainError(true)}
                        disabled={explaining}
                        className="flex items-center gap-2 rounded-lg bg-[#232329] border border-zinc-700 px-3.5 py-2 text-[13px] font-medium text-zinc-200 hover:bg-zinc-800 hover:text-white disabled:opacity-50 transition-colors"
                      >
                        {explaining ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                        {explaining ? 'Analyzing...' : 'Re-analyze Code & Logs'}
                      </button>

                      {aiAnalysis.canAutoFix && aiAnalysis.fixStatus !== 'pr_created' && !fixPrData && (
                        <button
                          onClick={() => handleCreateFixPr(false)}
                          disabled={creatingFix}
                          className="flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-[13px] font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 transition-colors"
                        >
                          {creatingFix ? (
                            <><Loader2 className="h-4 w-4 animate-spin" /> Generating &amp; Verifying PR...</>
                          ) : (
                            <><GitPullRequest className="h-4 w-4" /> Fix with AI &amp; Raise PR</>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                  
                  <div className="space-y-5">
                    {/* Failing File Callout + Summary */}
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                        <p className="text-[12px] font-semibold text-zinc-400 uppercase tracking-wider">Problem Summary</p>
                        {aiAnalysis.failingFile && (
                          <span className="inline-flex items-center gap-1.5 font-mono text-xs bg-red-950/70 text-red-300 border border-red-800/70 px-2.5 py-1 rounded-md">
                            <FileCode className="h-3.5 w-3.5" />
                            {aiAnalysis.failingFile}{aiAnalysis.failingLine ? `:${aiAnalysis.failingLine}` : ''}
                          </span>
                        )}
                      </div>
                      <p className="text-white text-[14.5px] bg-[#101013] p-4 rounded-lg border border-zinc-800 leading-relaxed font-medium">
                        {aiAnalysis.summary}
                      </p>
                    </div>
                    
                    {/* Deep Technical Root Cause */}
                    {(aiAnalysis.technicalRootCause || aiAnalysis.likelyCause) && (
                      <div>
                        <p className="text-[12px] font-semibold text-zinc-400 uppercase tracking-wider mb-2 flex items-center gap-2">
                          <Terminal className="h-3.5 w-3.5 text-indigo-400" /> Deep Technical Root Cause
                        </p>
                        <div className="text-zinc-200 text-[14px] bg-[#101013] p-4 rounded-lg border border-zinc-800 leading-relaxed space-y-2.5 whitespace-pre-wrap">
                          {aiAnalysis.technicalRootCause || aiAnalysis.likelyCause}
                          {aiAnalysis.technicalRootCause && aiAnalysis.likelyCause && aiAnalysis.likelyCause !== aiAnalysis.technicalRootCause && (
                            <div className="pt-2.5 border-t border-zinc-800/80 text-zinc-400 text-[13.5px]">
                              <span className="text-zinc-300 font-semibold">Context: </span>{aiAnalysis.likelyCause}
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Exact Code Evidence */}
                    {Array.isArray(aiAnalysis.codeEvidence) && aiAnalysis.codeEvidence.length > 0 && (
                      <div>
                        <p className="text-[12px] font-semibold text-zinc-400 uppercase tracking-wider mb-2 flex items-center gap-2">
                          <FileCode className="h-3.5 w-3.5 text-amber-400" /> Affected Files &amp; Code Evidence
                        </p>
                        <div className="space-y-3">
                          {aiAnalysis.codeEvidence.map((ev: any, idx: number) => (
                            <div key={idx} className="rounded-lg border border-zinc-800 bg-[#101013] overflow-hidden">
                              <div className="flex items-center justify-between px-3.5 py-2 bg-[#1a1a20] border-b border-zinc-800">
                                <span className="font-mono text-xs text-zinc-200 font-medium">
                                  {ev.filePath || 'Source snippet'}{ev.line ? ` : line ${ev.line}` : ''}
                                </span>
                              </div>
                              {ev.snippet && (
                                <pre className="p-3.5 text-[12.5px] font-mono text-zinc-200 overflow-x-auto bg-black/50 leading-5">
                                  <code>{ev.snippet}</code>
                                </pre>
                              )}
                              {ev.explanation && (
                                <div className="px-3.5 py-2.5 text-[13px] text-zinc-300 border-t border-zinc-800/70 bg-[#121216] leading-relaxed">
                                  {ev.explanation}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Cross-File / Dependency Impact */}
                    {Array.isArray(aiAnalysis.crossFileImpact) && aiAnalysis.crossFileImpact.length > 0 && (
                      <div>
                        <p className="text-[12px] font-semibold text-zinc-400 uppercase tracking-wider mb-2">
                          Cross-File &amp; Dependency Impact
                        </p>
                        <ul className="space-y-2">
                          {aiAnalysis.crossFileImpact.map((impact: string, idx: number) => (
                            <li key={idx} className="flex gap-2.5 text-[13.5px] text-zinc-300 bg-[#101013] p-3 rounded-lg border border-zinc-800 leading-relaxed">
                              <span className="text-amber-400 font-bold shrink-0">•</span>
                              <span>{impact}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Suggested Fixes & AI PR Plan */}
                    {aiAnalysis.suggestedFixes && aiAnalysis.suggestedFixes.length > 0 && (
                      <div>
                        <p className="text-[12px] font-semibold text-emerald-400 uppercase tracking-wider mb-2 flex items-center gap-2">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Recommended Resolution Steps
                        </p>
                        <ul className="space-y-2">
                          {aiAnalysis.suggestedFixes.map((fix: string, idx: number) => (
                            <li key={idx} className="flex gap-3 text-[13.5px] text-zinc-200 bg-[#101013] p-3 rounded-lg border border-zinc-800 leading-relaxed">
                              <span className="text-indigo-400 font-bold shrink-0">{idx + 1}.</span>
                              <span>{fix}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* AI Fix Plan Preview */}
                    {aiAnalysis.canAutoFix && aiAnalysis.fixPlan?.targetFiles?.length > 0 && !fixPrData && (
                      <div className="rounded-lg border border-emerald-800/60 bg-emerald-950/20 p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                          <p className="text-xs font-semibold text-emerald-400 uppercase tracking-wider flex items-center gap-2">
                            <Wrench className="h-3.5 w-3.5" /> AI Auto-Fix Patch Plan
                          </p>
                          <span className="text-xs text-zinc-400">
                            Will validate syntax before opening GitHub PR
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-2 mb-3">
                          {aiAnalysis.fixPlan.targetFiles.map((tf: string, idx: number) => (
                            <span key={idx} className="font-mono text-xs px-2.5 py-1 rounded bg-[#141417] border border-zinc-700 text-zinc-200">
                              {tf}
                            </span>
                          ))}
                        </div>
                        {Array.isArray(aiAnalysis.fixPlan.changes) && aiAnalysis.fixPlan.changes.length > 0 && (
                          <ul className="space-y-1.5 text-[13px] text-zinc-300">
                            {aiAnalysis.fixPlan.changes.map((c: string, idx: number) => (
                              <li key={idx} className="flex gap-2">
                                <span className="text-emerald-400">→</span>
                                <span>{c}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}

                    {/* PR Result Card */}
                    {(fixPrData || aiAnalysis.fixStatus === 'pr_created') && (
                      <div className="p-5 rounded-lg bg-emerald-950/30 border border-emerald-600/40">
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                          <div className="flex items-center gap-2 text-emerald-400 font-bold text-base">
                            <CheckCircle2 className="h-5 w-5" />
                            Fix PR Created {fixPrData?.pullRequestNumber ? `(#${fixPrData.pullRequestNumber})` : ''}
                          </div>
                          {fixPrData?.branchName && (
                            <span className="font-mono text-xs px-2.5 py-1 rounded bg-black/50 border border-zinc-700 text-zinc-300">
                              {fixPrData.branchName}
                            </span>
                          )}
                        </div>
                        <p className="text-[13.5px] text-zinc-300 mb-4 leading-relaxed">
                          DeployAI patched and syntax-verified the affected repository files on a new branch and opened a Pull Request. Review and merge it on GitHub, then redeploy.
                        </p>

                        {Array.isArray(fixPrData?.filesChanged) && fixPrData.filesChanged.length > 0 && (
                          <div className="flex flex-wrap gap-2 mb-4">
                            {fixPrData.filesChanged.map((fc: string, idx: number) => (
                              <span key={idx} className="font-mono text-xs px-2.5 py-1 rounded bg-[#141417] border border-emerald-800/50 text-emerald-300">
                                {fc}
                              </span>
                            ))}
                          </div>
                        )}
                        
                        <div className="flex flex-wrap items-center gap-3">
                          {fixPrData?.pullRequestUrl ? (
                            <a 
                              href={fixPrData.pullRequestUrl} 
                              target="_blank" 
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-2 rounded-md bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500 transition-colors"
                            >
                              Review PR on GitHub <ExternalLink className="h-4 w-4" />
                            </a>
                          ) : (
                            <p className="text-[13px] text-zinc-400 italic">Open your GitHub repository Pull Requests tab to review.</p>
                          )}

                          <button 
                            onClick={handleRetryDeployment}
                            disabled={retrying}
                            className="flex items-center gap-2 rounded-md bg-white text-black px-4 py-2 text-sm font-medium hover:bg-zinc-200 disabled:opacity-50 transition-colors"
                          >
                            {retrying ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                            Retry After Merge
                          </button>

                          <button
                            onClick={() => handleCreateFixPr(true)}
                            disabled={creatingFix}
                            className="flex items-center gap-2 rounded-md bg-[#232329] border border-zinc-700 px-3.5 py-2 text-[13px] font-medium text-zinc-300 hover:text-white hover:bg-zinc-800 disabled:opacity-50 transition-colors"
                          >
                            {creatingFix ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <GitPullRequest className="h-3.5 w-3.5" />}
                            Generate Fresh PR
                          </button>
                        </div>
                      </div>
                    )}
                    
                    <div className="flex flex-wrap gap-4 pt-4 border-t border-zinc-800 items-center justify-between">
                      <div className="flex flex-wrap gap-6">
                        {aiAnalysis.severity && (
                          <div className="flex flex-col gap-1">
                            <span className="text-zinc-500 text-[11px] uppercase tracking-wider font-semibold">Severity</span>
                            <span className={`capitalize font-medium text-[13px] ${aiAnalysis.severity === 'high' ? 'text-red-400' : aiAnalysis.severity === 'medium' ? 'text-amber-400' : 'text-indigo-400'}`}>
                              {aiAnalysis.severity}
                            </span>
                          </div>
                        )}
                        <div className="flex flex-col gap-1">
                          <span className="text-zinc-500 text-[11px] uppercase tracking-wider font-semibold">Auto-Fix PR</span>
                          <span className={`font-medium text-[13px] ${aiAnalysis.canAutoFix ? 'text-emerald-400' : 'text-zinc-400'}`}>
                            {aiAnalysis.canAutoFix ? 'Ready via GitHub PR' : 'Manual Action Required'}
                          </span>
                        </div>
                      </div>

                      {/* Bottom action buttons */}
                      <div className="flex items-center gap-2.5">
                        {aiAnalysis.canAutoFix && aiAnalysis.fixStatus !== 'pr_created' && !fixPrData && (
                          <button 
                            onClick={() => handleCreateFixPr(false)}
                            disabled={creatingFix}
                            className="flex items-center gap-2 rounded-md bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 transition-colors"
                          >
                            {creatingFix ? <><Loader2 className="h-4 w-4 animate-spin" /> Fixing &amp; Raising PR...</> : <><GitPullRequest className="h-4 w-4" /> Fix with AI &amp; Raise PR</>}
                          </button>
                        )}
                        {aiAnalysis.failureCategory !== 'platform_internal_bug' && (
                          <button 
                            onClick={handleRetryDeployment}
                            disabled={retrying}
                            className="flex items-center gap-2 rounded-md bg-[#232329] border border-zinc-700 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 transition-colors"
                          >
                            {retrying ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                            Retry Deployment
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </AccordionItem>

          {/* Checks */}
          <AccordionItem 
            title="Deployment Checks" 
            rightContent={isRunning ? <Loader2 className="h-4 w-4 text-blue-500 animate-spin" /> : 
                          isSuccess ? <CheckCircle2 className="h-4 w-4 text-blue-500" /> : 
                          isFailed ? <AlertTriangle className="h-4 w-4 text-red-500" /> : <Clock className="h-4 w-4 text-zinc-500" />}
            isOpen={openChecks} 
            toggle={() => setOpenChecks(!openChecks)}
          >
            <div className="p-4 space-y-4">
              <HealthStatusRow 
                label="Backend Service Validation" 
                data={deployment.healthCheck?.backend || (deployment.type === 'frontend' ? { status: 'skipped', message: 'Not a backend deployment' } : { status: isSuccess ? 'passed' : isFailed ? 'failed' : 'pending' })} 
              />
              <HealthStatusRow 
                label="Frontend Verification" 
                data={deployment.healthCheck?.frontend || (deployment.type === 'backend' ? { status: 'skipped', message: 'Not a frontend deployment' } : { status: isSuccess ? 'passed' : isFailed ? 'failed' : 'pending' })} 
              />
              <HealthStatusRow 
                label="CORS Policy Check" 
                data={deployment.healthCheck?.cors || (deployment.type !== 'full' ? { status: 'skipped', message: 'N/A for partial deployments' } : { status: isSuccess ? 'passed' : isFailed ? 'failed' : 'pending' })} 
              />
              <HealthStatusRow 
                label="Database Connectivity" 
                data={deployment.healthCheck?.database || (deployment.type === 'frontend' ? { status: 'skipped', message: 'N/A for frontend' } : { status: isSuccess ? 'passed' : isFailed ? 'failed' : 'pending' })} 
              />
            </div>
          </AccordionItem>

          {/* Domains */}
          <AccordionItem 
            title="Assigning Custom Domains" 
            rightContent={isRunning ? <Loader2 className="h-4 w-4 text-blue-500 animate-spin" /> : 
                          isSuccess ? <CheckCircle2 className="h-4 w-4 text-blue-500" /> : 
                          isFailed ? <AlertTriangle className="h-4 w-4 text-red-500" /> : <Clock className="h-4 w-4 text-zinc-500" />}
            isOpen={openDomains} 
            toggle={() => setOpenDomains(!openDomains)}
          >
            <div className="p-4 text-[14px] text-zinc-400">
              <p className="mb-4">Domains are automatically assigned upon successful deployment.</p>
              <div className="space-y-2">
                {allDomainsToShow.length > 0 ? allDomainsToShow.map((domainStr: string, idx: number) => (
                  <div key={idx} className="flex items-center gap-3 p-3 bg-[#18181d] rounded-xl border border-zinc-800">
                    <Globe className="h-4 w-4 text-emerald-400" />
                    <span className="text-zinc-100 font-medium">{domainStr}</span>
                    <span className="ml-auto text-xs bg-emerald-600 text-white font-semibold px-2.5 py-0.5 rounded-md">Assigned</span>
                  </div>
                )) : (
                  isSuccess && <span className="text-zinc-500 italic">No domains configured.</span>
                )}
              </div>
            </div>
          </AccordionItem>

        </div>
        </>
        )}
      </div>

      {/* Toast Notification */}
      {showToast && (
        <div className="fixed bottom-6 right-6 bg-[#1a1a20] border border-zinc-700 text-white px-4 py-3 rounded-xl shadow-2xl flex items-center gap-3 z-50 animate-in fade-in slide-in-from-bottom-5">
          <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          <span className="text-[13px] font-medium">Link copied to clipboard</span>
        </div>
      )}

      {/* Delete Modal */}
      {showDeleteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-[500px] bg-[#141417] border border-zinc-700 rounded-2xl overflow-hidden shadow-2xl animate-in zoom-in-95 duration-200">
            <div className="p-6">
              <h2 className="text-[18px] font-semibold text-white mb-6">Delete Deployment</h2>
              <div className="text-[14px] text-zinc-300 space-y-4 leading-relaxed">
                <p>
                  <strong className="text-white">NOTE:</strong> Deployments that are not actively receiving any traffic do not generate any costs nor count towards any limits.
                </p>
                <p>
                  Deleting this deployment will prevent you from instantly reverting and might break links used in integrations, such as the ones in the pull requests of your Git provider.
                </p>
                <p className="text-white font-medium">Are you sure you want to continue?</p>
              </div>
            </div>
            <div className="px-6 py-4 border-t border-zinc-800 bg-[#1a1a20] flex items-center justify-between">
              <button 
                onClick={() => setShowDeleteModal(false)}
                disabled={isDeleting}
                className="px-4 py-2 text-[14px] font-medium text-zinc-200 hover:text-white transition-colors disabled:opacity-50 border border-zinc-700 bg-[#232329] hover:bg-[#2d2d35] rounded-lg"
              >
                Cancel
              </button>
              <button 
                onClick={handleDelete}
                disabled={isDeleting}
                className="px-4 py-2 text-[14px] font-medium bg-white hover:bg-zinc-200 text-black rounded-lg flex items-center gap-2 transition-colors disabled:opacity-50"
              >
                {isDeleting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function AccordionItem({ title, badge, badgeColor, rightContent, children, isOpen, toggle }: any) {
  return (
    <div className="border border-zinc-800 rounded-2xl bg-[#141417] overflow-hidden">
      <button 
        onClick={toggle}
        className="w-full flex items-center justify-between px-6 py-5 bg-[#1a1a20] hover:bg-[#232329] transition-colors text-left"
      >
        <div className="flex items-center gap-3">
          <ChevronRight className={`h-4 w-4 text-zinc-400 transition-transform duration-200 ${isOpen ? 'rotate-90' : ''}`} />
          <span className="text-[17px] font-semibold text-white">{title}</span>
          {badge && (
            <span className={`px-2.5 py-0.5 rounded-md text-xs font-semibold ${badgeColor}`}>
              {badge}
            </span>
          )}
        </div>
        {rightContent && <div>{rightContent}</div>}
      </button>
      {isOpen && (
        <div className="border-t border-zinc-800 bg-[#101013]">
          {children}
        </div>
      )}
    </div>
  );
}

function HealthStatusRow({ label, data }: any) {
  const isPending = !data || data.status === 'pending';
  const isSkipped = data?.status === 'skipped';
  const isSuccess = data?.status === 'passed' || data?.status === 'success';
  const isWarning = data?.status === 'warning';
  const isFailed = data?.status === 'failed';
  
  return (
    <div className="flex items-center justify-between py-2 border-b border-zinc-800/50 last:border-0 text-[14px]">
      <div className="flex items-center gap-3">
        {isPending ? <CircleDashed className="h-4 w-4 text-zinc-600 animate-spin-slow" /> :
         isSkipped ? <CircleDashed className="h-4 w-4 text-zinc-600" /> :
         isSuccess ? <CheckCircle2 className="h-4 w-4 text-emerald-500" /> :
         isWarning ? <AlertTriangle className="h-4 w-4 text-yellow-500" /> :
         <AlertTriangle className="h-4 w-4 text-red-500" />}
        <span className={isPending || isSkipped ? "text-zinc-500" : "text-zinc-300"}>{label}</span>
      </div>
      <div className="text-zinc-500 text-[13px]">
        {isPending ? 'Pending' : 
         isSkipped ? data.message || 'Skipped' :
         isSuccess ? data?.message || 'Passed' : 
         data?.message || data?.status}
      </div>
    </div>
  );
}
