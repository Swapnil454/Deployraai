"use client";

import React, { useState, useEffect, useCallback, Suspense, useRef } from "react";
import { useSearchParams, useRouter, useParams } from "next/navigation";
import { Loader2, ArrowLeft, RefreshCw, Activity, GitBranch, GitCommit, CheckCircle2, RotateCcw, ArrowUpCircle, ExternalLink, MoreHorizontal, FileText } from "lucide-react";
import { DeploymentFilterBar } from "@/components/dashboard/DeploymentFilters";
import { ProjectAvatar } from "@/components/dashboard/ProjectAvatar";

function TimeAgoWithTooltip({ dateString }: { dateString: string }) {
  const [hovered, setHovered] = useState(false);

  const d = new Date(dateString);
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  
  const diffSecs = Math.floor(diffMs / 1000);
  const diffMins = Math.floor(diffSecs / 60);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);

  let displayTime = 'just now';
  if (diffDays > 0) displayTime = `${diffDays}d ago`;
  else if (diffHours > 0) displayTime = `${diffHours}h ago`;
  else if (diffMins > 0) displayTime = `${diffMins}m ago`;
  else if (diffSecs > 0) displayTime = `${diffSecs}s ago`;

  const parts = [];
  if (diffDays > 0) parts.push(`${diffDays} day${diffDays > 1 ? 's' : ''}`);
  if (diffHours % 24 > 0) parts.push(`${diffHours % 24} hour${diffHours % 24 > 1 ? 's' : ''}`);
  if (diffMins % 60 > 0) parts.push(`${diffMins % 60} minute${diffMins % 60 > 1 ? 's' : ''}`);
  
  const fullRelative = parts.length > 0 ? `${parts.join(', ')} ago` : 'just now';

  const utcDate = d.toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', day: 'numeric', year: 'numeric' });
  const utcTime = d.toLocaleTimeString('en-US', { timeZone: 'UTC', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true });

  const localDate = d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
  const localTime = d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true });
  
  const offset = -d.getTimezoneOffset();
  const offsetSign = offset >= 0 ? '+' : '-';
  const offsetHours = Math.floor(Math.abs(offset) / 60);
  const offsetMins = Math.abs(offset) % 60;
  const tzString = `GMT${offsetSign}${offsetHours}:${offsetMins.toString().padStart(2, '0')}`;

  return (
    <div 
      className="relative flex items-center cursor-default"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <span>{displayTime}</span>

      {hovered && (
        <div className="absolute z-50 right-[calc(100%+12px)] top-1/2 -translate-y-1/2 pointer-events-none">
          <div className="bg-[#1a1a20] border border-zinc-700 text-zinc-200 rounded-xl shadow-2xl p-3.5 text-xs whitespace-nowrap min-w-[300px]">
            <div className="text-zinc-400 mb-3 font-medium">{fullRelative}</div>
            
            <div className="flex items-center justify-between mb-2.5 gap-4">
              <div className="flex items-center gap-3">
                <span className="bg-[#232329] border border-zinc-700 text-zinc-300 px-2 py-0.5 rounded text-[11px] font-semibold tracking-wide w-[72px] text-center">UTC</span>
                <span className="text-zinc-100 font-medium">{utcDate}</span>
              </div>
              <span className="text-zinc-400 text-xs">{utcTime}</span>
            </div>

            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="bg-[#232329] border border-zinc-700 text-zinc-300 px-2 py-0.5 rounded text-[11px] font-semibold tracking-wide w-[72px] text-center">{tzString}</span>
                <span className="text-zinc-100 font-medium">{localDate}</span>
              </div>
              <span className="text-zinc-400 text-xs">{localTime}</span>
            </div>
          </div>
          <div className="absolute right-[-6px] top-1/2 -translate-y-1/2 w-0 h-0 border-y-[6px] border-y-transparent border-l-[6px] border-l-zinc-700">
            <div className="absolute right-[1px] top-1/2 -translate-y-1/2 w-0 h-0 border-y-[5px] border-y-transparent border-l-[5px] border-l-[#1a1a20]" />
          </div>
        </div>
      )}
    </div>
  );
}

function ProjectLogsContent() {
  const router = useRouter();
  const params = useParams();
  const projectId = params.projectId as string;
  
  const [project, setProject] = useState<any>(null);
  const [deployments, setDeployments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  
  // Filters
  const [dateRange, setDateRange] = useState('all');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  
  const [environment, setEnvironment] = useState('all');
  const [branch, setBranch] = useState('all');
  const [author, setAuthor] = useState('all');
  const [status, setStatus] = useState<string[]>(['all']);

  const [authorsList, setAuthorsList] = useState<{value: string, label: string}[]>([]);
  const [branchesList, setBranchesList] = useState<{value: string, label: string}[]>([]);

  const [openActionId, setOpenActionId] = useState<string | null>(null);
  const [showToast, setShowToast] = useState(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const prevFiltersRef = useRef('');

  useEffect(() => {
    if (!openActionId) return;
    const handleGlobalClick = () => setOpenActionId(null);
    const timer = setTimeout(() => {
      document.addEventListener('click', handleGlobalClick);
    }, 10);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('click', handleGlobalClick);
    };
  }, [openActionId]);

  useEffect(() => {
    if (deployments.length > 0) {
      setAuthorsList(prev => {
        const newAuthors = new Set(prev.map(p => p.value));
        deployments.forEach(d => {
          const owner = d.source?.repoOwner || d.projectId?.repoFullName?.split('/')[0] || project?.repoFullName?.split('/')[0];
          if (owner) newAuthors.add(owner);
        });
        return Array.from(newAuthors).map(a => ({ value: a as string, label: a as string }));
      });
      setBranchesList(prev => {
        const newBranches = new Set(prev.map(p => p.value));
        deployments.forEach(d => d.source?.branch && newBranches.add(d.source.branch));
        return Array.from(newBranches).map(b => ({ value: b as string, label: b as string }));
      });
    }
  }, [deployments, project]);

  const clearFilters = () => {
    setDateRange('all');
    setCustomStart('');
    setCustomEnd('');
    setEnvironment('all');
    setBranch('all');
    setAuthor('all');
    setStatus(['all']);
  };

  const fetchProjectInfo = useCallback(async () => {
    try {
      const projRes = await fetch(`${process.env.NEXT_PUBLIC_API_URL || ''}/api/projects/${projectId}`, { credentials: "include" });
      if (projRes.ok) setProject(await projRes.json());
    } catch (err) {
      console.error(err);
    }
  }, [projectId]);

  useEffect(() => { fetchProjectInfo(); }, [fetchProjectInfo]);

  const fetchDeployments = useCallback(async (currentPage: number, isLoadMore: boolean = false) => {
    if (isLoadMore) setLoadingMore(true);
    else setLoading(true);
    
    try {
      const qParams = new URLSearchParams();
      qParams.append('page', currentPage.toString());
      qParams.append('limit', '20');
      qParams.append('projectId', projectId);
      
      if (dateRange === 'custom' && customStart && customEnd) {
         qParams.append('startDate', customStart);
         qParams.append('endDate', customEnd);
      } else if (dateRange && dateRange !== 'all') {
         qParams.append('days', dateRange);
      }
      
      if (environment && environment !== 'all') qParams.append('environment', environment);
      if (branch && branch !== 'all') qParams.append('branch', branch);
      if (author && author !== 'all') qParams.append('author', author);
      
      if (!status.includes('all') && status.length > 0) {
         qParams.append('status', status.join(','));
      }

      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || ''}/api/deployments?${qParams.toString()}`, { credentials: "include" });
      if (res.ok) {
        const hasMoreHeader = res.headers.get('X-Has-More');
        setHasMore(hasMoreHeader === 'true');
        const data = await res.json();
        
        if (isLoadMore) {
          setDeployments(prev => {
            const existingIds = new Set(prev.map(d => d._id));
            const newItems = data.filter((d: any) => !existingIds.has(d._id));
            return [...prev, ...newItems];
          });
        } else {
          setDeployments(data);
        }
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, [projectId, dateRange, customStart, customEnd, environment, branch, author, status]);

  useEffect(() => {
    const currentFilters = JSON.stringify({ projectId, dateRange, customStart, customEnd, environment, branch, author, status });
    let targetPage = page;
    let isLoadMore = false;
    
    if (prevFiltersRef.current !== currentFilters) {
      setPage(1);
      targetPage = 1;
      isLoadMore = false;
      prevFiltersRef.current = currentFilters;
    } else {
      isLoadMore = page > 1;
    }
    
    fetchDeployments(targetPage, isLoadMore);
  }, [fetchDeployments, page]);

  return (
    <div className="w-full flex flex-col flex-1 bg-black text-white px-5 sm:px-8 py-8">
      <div className="max-w-7xl w-full mx-auto space-y-6">
        {/* Header */}
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-800 pb-6">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-zinc-800 bg-[#141417]">
              <FileText className="h-5 w-5 text-white" />
            </div>
            <div className="min-w-0">
              <h1 className="text-2xl font-bold text-white tracking-tight">Deployment Logs</h1>
              <p className="text-sm text-zinc-400 mt-0.5">
                Inspect build and deployment log streams across branches and environments.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <span className="inline-flex items-center h-9 px-3 rounded-lg border border-zinc-800 bg-[#141417] text-xs font-semibold text-zinc-200">
              {deployments.length} {deployments.length === 1 ? "deployment" : "deployments"}
            </span>
            <button
              type="button"
              onClick={() => fetchDeployments(1, false)}
              disabled={loading}
              className="inline-flex items-center gap-2 h-9 px-3.5 rounded-lg border border-zinc-700 bg-[#232329] hover:bg-[#2d2d35] text-xs font-semibold text-white transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
          </div>
        </header>

        {/* Filter Toolbar */}
        <div className="w-full">
          <DeploymentFilterBar 
            dateRange={dateRange} setDateRange={setDateRange}
            customStart={customStart} setCustomStart={setCustomStart}
            customEnd={customEnd} setCustomEnd={setCustomEnd}
            environment={environment} setEnvironment={setEnvironment}
            branch={branch} setBranch={setBranch}
            author={author} setAuthor={setAuthor}
            status={status} setStatus={setStatus}
            authorsList={authorsList} branchesList={branchesList}
            onClear={clearFilters}
            onRefresh={() => fetchDeployments(1, false)}
          />
        </div>

        {/* Main Content List */}
        <div className="w-full flex-1">
          <div className="w-full">
            {loading ? (
              <div className="space-y-3">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-20 rounded-2xl border border-zinc-800 bg-[#141417] animate-pulse" />
                ))}
              </div>
            ) : deployments.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-20 text-center border border-zinc-800 rounded-2xl bg-[#141417]">
                <div className="h-12 w-12 rounded-xl border border-zinc-700 bg-[#1d1d24] flex items-center justify-center mb-4">
                  <Activity className="h-6 w-6 text-zinc-400" />
                </div>
                <h3 className="text-lg font-semibold text-white mb-1.5">No deployments found</h3>
                <p className="text-sm text-zinc-400 max-w-sm">
                  Try adjusting your filters or triggering a new deployment.
                </p>
              </div>
            ) : (
              <div className="flex flex-col border border-zinc-800 rounded-2xl overflow-visible bg-[#141417]">
                <div className="hidden md:flex items-center gap-4 px-5 py-3 bg-[#1a1a20] border-b border-zinc-800 rounded-t-2xl text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  <div className="flex-1 min-w-0">Deployment &amp; Commit</div>
                  <div className="w-[110px] shrink-0">Status</div>
                  <div className="w-[110px] shrink-0">Platform</div>
                  <div className="w-[120px] shrink-0">Branch</div>
                  <div className="w-[130px] shrink-0 text-right">Created</div>
                </div>

                {deployments.map((dep: any) => {
                  const isSuccess = dep.status === 'success' || dep.status === 'completed';
                  const isRunning = dep.status === 'running';

                  return (
                    <div 
                      key={dep._id} 
                      onClick={() => router.push(`/dashboard/logs/${projectId}/${dep._id}`)}
                      className="flex flex-wrap md:flex-nowrap items-center gap-4 px-5 py-4 hover:bg-[#1a1a20] transition-colors min-w-0 border-b border-zinc-800 last:border-b-0 last:rounded-b-2xl cursor-pointer"
                    >
                      {/* Deployment / Type / Message */}
                      <div className="flex items-center gap-3.5 shrink-0 flex-1 min-w-0 pr-2">
                        <div className="h-10 w-10 rounded-xl bg-[#1d1d24] border border-zinc-700 flex items-center justify-center shrink-0">
                          <FileText className="h-4 w-4 text-zinc-300" />
                        </div>
                        <div className="min-w-0 w-full max-w-[520px]">
                          <div className="flex items-center gap-2 mb-0.5">
                            <p className="text-[15px] font-semibold text-white truncate">
                              <span className="capitalize">{dep.serviceName || dep.type || 'Deployment'}</span> · {dep._id.slice(-8)}
                            </p>
                            <span className="shrink-0 text-xs font-semibold px-2 py-0.5 rounded-md border border-zinc-700 bg-[#232329] text-zinc-200">
                              {dep.logs?.length || 0} logs
                            </span>
                          </div>
                          <p className="text-xs text-zinc-400 truncate">
                            {dep.source?.commitMessage || dep.source?.commitSha || 'Manual deploy'}
                          </p>
                        </div>
                      </div>

                      {/* Status badge */}
                      <div className="flex items-center shrink-0 w-[110px]">
                        {isSuccess ? (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-emerald-600 text-white text-xs font-semibold">
                            Ready
                          </span>
                        ) : isRunning ? (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-indigo-600 text-white text-xs font-semibold">
                            Building
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-rose-600 text-white text-xs font-semibold">
                            Failed
                          </span>
                        )}
                      </div>

                      {/* Platform */}
                      <div className="flex items-center shrink-0 w-[110px]">
                        <span className="text-xs font-semibold px-2.5 py-0.5 rounded-md border border-zinc-700 bg-[#232329] text-zinc-200 capitalize">
                          {dep.platform || 'Vercel'}
                        </span>
                      </div>

                      {/* Branch */}
                      <div className="flex items-center gap-1.5 text-zinc-200 text-sm font-medium shrink-0 w-[120px]">
                        <GitBranch className="h-4 w-4 text-zinc-400 shrink-0" />
                        <span className="truncate">
                          {dep.source?.branch || 'main'}
                        </span>
                      </div>

                      {/* Time ago + Action Dots */}
                      <div className="flex items-center gap-3 shrink-0 ml-auto text-zinc-300 text-sm font-medium whitespace-nowrap w-[130px] justify-end">
                        <TimeAgoWithTooltip dateString={dep.createdAt} />
                        <div className="relative">
                          <button 
                            className="flex items-center justify-center h-8 w-8 rounded-lg border border-zinc-700 bg-[#232329] hover:bg-[#2d2d35] transition-colors text-zinc-200 hover:text-white"
                            onClick={(e) => { 
                              e.stopPropagation(); 
                              e.nativeEvent.stopPropagation();
                              setOpenActionId(openActionId === dep._id ? null : dep._id);
                            }}
                          >
                            <MoreHorizontal className="h-4 w-4" />
                          </button>

                          {openActionId === dep._id && (
                            <div 
                              className="absolute right-0 top-full mt-1.5 w-[160px] bg-[#1a1a20] border border-zinc-700 rounded-xl shadow-2xl p-1 z-50 text-xs font-semibold"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button 
                                onClick={() => { setOpenActionId(null); router.push(`/dashboard/logs/${projectId}/${dep._id}`); }}
                                className="w-full flex items-center px-3 py-2 rounded-lg text-zinc-200 hover:bg-[#27272e] hover:text-white transition-colors"
                              >
                                View Logs
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {hasMore && (
            <div className="mt-4">
              <button 
                onClick={() => setPage(p => p + 1)}
                disabled={loadingMore}
                className="w-full py-3 bg-[#1a1a20] hover:bg-[#232329] border border-zinc-700 text-white rounded-xl transition-colors text-sm font-semibold flex justify-center items-center gap-2"
              >
                {loadingMore && <Loader2 className="h-4 w-4 animate-spin text-zinc-400" />}
                Load More Deployments
              </button>
            </div>
          )}

        </div>
      </div>
    </div>
  );
}

export default function ProjectLogsPage() {
  return (
    <Suspense fallback={<div className="flex justify-center items-center py-20"><Loader2 className="animate-spin text-zinc-500" /></div>}>
      <ProjectLogsContent />
    </Suspense>
  );
}
