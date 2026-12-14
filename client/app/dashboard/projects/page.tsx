"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { Loader2, LayoutGrid, List, Search, GitBranch, Plus, Check, Trash2, Settings, ExternalLink, FolderKanban } from "lucide-react";
import { ProjectAvatar } from "@/components/dashboard/ProjectAvatar";

function PlatformLogo({ platform, size = "xs" }: { platform?: string | null; size?: "xs" | "sm" }) {
  const key = (platform || "").toLowerCase().trim();
  const dim = size === "xs" ? "h-3.5 w-3.5" : "h-4 w-4";

  switch (key) {
    case "vercel":
      return (
        <svg viewBox="0 0 1155 1000" fill="none" aria-label="Vercel" className={`${dim} shrink-0 text-white`}>
          <path d="m577.3 0 577.4 1000H0z" fill="currentColor" />
        </svg>
      );
    case "render":
      return (
        <svg viewBox="0 0 21 21" fill="currentColor" aria-label="Render" className={`${dim} shrink-0 text-white`}>
          <path d="M15.6491 0.00582604C12.9679 -0.120371 10.7133 1.81847 10.3286 4.373C10.3134 4.49154 10.2905 4.60627 10.2715 4.72099C9.67356 7.90268 6.88955 10.3119 3.5457 10.3119C2.35364 10.3119 1.23395 10.006 0.258977 9.47058C0.140914 9.40557 0 9.4897 0 9.62354V10.3081V20.6218H10.2677V12.8894C10.2677 11.4668 11.4178 10.3119 12.8346 10.3119H15.4015C18.3074 10.3119 20.6458 7.89121 20.5315 4.94662C20.4287 2.29649 18.2884 0.132023 15.6491 0.00582604Z" />
        </svg>
      );
    case "railway":
      return (
        <svg viewBox="67 15 144 144" fill="none" aria-label="Railway" className={`${dim} shrink-0 text-white`}>
          <path d="M204.443 116.854C193.075 141.7 168.049 158.997 138.924 158.997C90.2988 158.262 73.4029 117.029 73.3311 116.854H204.443Z" fill="currentColor" />
          <path d="M138.924 15C178.732 15.0003 211.001 47.2522 211 87.0293C210.993 94.7072 209.756 102.334 207.332 109.62H70.835C69.9423 106.835 69.3467 104.312 69.3467 104.312H169.343C175.731 104.311 181.006 101.043 183.458 95.5635C186.122 89.6007 184.994 83.3758 181.076 77.9619C176.838 72.1086 169.728 63.8922 164.805 60.1699C155.733 53.3073 144.205 52.3 134.825 51.9873L132.133 51.8877C127.784 51.7062 126.956 51.6064 104.693 51.6064V51.6152C104.693 51.6152 85.856 51.6272 76.1846 51.6475C88.5599 29.7872 111.994 15 138.924 15Z" fill="currentColor" />
          <path d="M177.241 91.1748C176.416 94.3667 173.877 96.9404 169.343 96.9404H67.6152C67.3529 95.0449 67.171 93.1222 67.0557 91.1748H177.241Z" fill="currentColor" />
          <path d="M104.673 58.8369C123.768 58.8369 127.022 58.915 131.819 59.1123C146.208 59.726 156.269 57.6306 174.968 81.7881C175.485 82.4465 175.998 83.122 176.38 83.8682H67C67.1026 81.4421 67.325 79.0211 67.668 76.6172H125.163V69.3164H69.1123C69.77 66.3355 71.1219 62.6702 72.5225 58.8896C83.342 58.8608 94.4528 58.8369 104.673 58.8369Z" fill="currentColor" />
        </svg>
      );
    case "netlify":
      return (
        <svg viewBox="0 0 165 209" fill="none" aria-label="Netlify" className={`${dim} shrink-0`}>
          <path d="M135.454 131.681L134.361 130.587L134.368 98.9172C134.368 93.4541 132.22 89.2182 125.625 89.0806C122.234 88.9926 118.354 89.0729 114.209 89.2488L113.59 89.8834L113.598 130.587L112.504 131.681H99.3913L98.2979 130.587V77.5388L99.3913 76.4454L128.901 76.1778C143.685 76.1778 149.668 86.3356 149.668 97.8009V130.587L148.575 131.681H135.454Z" fill="#FFFFFF" />
          <g stroke="#2FE3E3" strokeWidth="14" strokeLinecap="round" strokeLinejoin="round">
            <path d="M124 7V48" />
            <path d="M124 161V202" />
            <path d="M65 43L82 60" />
            <path d="M65 166L82 149" />
            <path d="M7 104H69" />
          </g>
        </svg>
      );
    default:
      return null;
  }
}

function getProjectPlatforms(project: any): string[] {
  const candidates = [
    project.configuration?.frontendPlatform,
    project.configuration?.backendPlatform,
  ]
    .map((p) => (p || "").toLowerCase().trim())
    .filter((p) => p && p !== "none");
  return Array.from(new Set(candidates));
}

function getProjectLiveUrl(project: any): string | null {
  return (
    project.latestDeployment?.finalSummary?.frontendUrl ||
    project.latestDeployment?.finalSummary?.backendUrl ||
    project.latestDeployment?.deploymentUrl ||
    project.monitors?.[0]?.url ||
    null
  );
}

function getProjectStatusBadge(project: any): { label: string; cls: string } {
  if (
    project.status === "deploying" ||
    ["queued", "running"].includes(project.latestDeployment?.status)
  ) {
    return { label: "Deploying", cls: "bg-indigo-600 text-white" };
  }
  if (project.latestDeployment?.status === "failed") {
    return { label: "Failed", cls: "bg-rose-600 text-white" };
  }
  if (
    project.status === "deployed" ||
    ["success", "completed"].includes(project.latestDeployment?.status)
  ) {
    return { label: "Live", cls: "bg-emerald-600 text-white" };
  }
  if (project.status === "configured") {
    return { label: "Configured", cls: "bg-[#232329] text-zinc-200 border border-zinc-700" };
  }
  return { label: "Draft", cls: "bg-[#232329] text-zinc-300 border border-zinc-700" };
}

const ProductionChecklistStatus = ({ project }: { project: any }) => {
  let hasFrontend = project.configuration?.frontendPlatform && project.configuration.frontendPlatform !== 'none';
  let hasBackend = project.configuration?.backendPlatform && project.configuration.backendPlatform !== 'none';
  
  if (!project.configuration || (!hasFrontend && !hasBackend)) {
    hasFrontend = true;
    hasBackend = false;
  }
  
  const totalComponents = (hasFrontend ? 1 : 0) + (hasBackend ? 1 : 0);

  const frontendMonitor = project.monitors?.find((m: any) => m.type === 'frontend');
  const backendMonitor = project.monitors?.find((m: any) => m.type === 'backend');

  const isDeployed = project.status === 'deployed' || ['success', 'completed'].includes(project.latestDeployment?.status);
  const isMonitorOk = (monitor: any) => !monitor || monitor.status === 'online' || monitor.status === 'unknown';

  const frontendActive = hasFrontend && isDeployed && isMonitorOk(frontendMonitor);
  const backendActive = hasBackend && isDeployed && isMonitorOk(backendMonitor);

  const activeComponents = (frontendActive ? 1 : 0) + (backendActive ? 1 : 0);
  
  const circumference = 62.8318;
  const gap = 8;
  const segmentLength = (circumference - gap * 2) / 2;
  const offsetStart = gap / 2; 

  return (
    <div className="relative h-6 w-6 rounded-full flex items-center justify-center group/checklist cursor-help" title="Production Checklist">
      <svg className="absolute inset-0 h-6 w-6 -rotate-[60deg] transform" viewBox="0 0 24 24">
        {totalComponents === 2 ? (
          <circle cx="12" cy="12" r="10" stroke="#334155" strokeWidth="2.5" fill="none" strokeDasharray={`${segmentLength} ${gap}`} strokeDashoffset={-offsetStart} strokeLinecap="round" />
        ) : (
          <circle cx="12" cy="12" r="10" stroke="#334155" strokeWidth="2.5" fill="none" />
        )}
      </svg>
      
      {totalComponents === 2 ? (
        <svg className="absolute inset-0 h-6 w-6 -rotate-[60deg] transform transition-all duration-500" viewBox="0 0 24 24">
          <circle 
            cx="12" cy="12" r="10" 
            stroke={frontendActive ? "#3b82f6" : "transparent"} 
            strokeWidth="2.5" 
            fill="none" 
            strokeDasharray={`${segmentLength} ${circumference - segmentLength}`} 
            strokeDashoffset={-offsetStart}
            strokeLinecap="round"
          />
          <circle 
            cx="12" cy="12" r="10" 
            stroke={backendActive ? "#3b82f6" : "transparent"} 
            strokeWidth="2.5" 
            fill="none" 
            strokeDasharray={`${segmentLength} ${circumference - segmentLength}`} 
            strokeDashoffset={-(offsetStart + segmentLength + gap)}
            strokeLinecap="round"
          />
        </svg>
      ) : (
        <svg className="absolute inset-0 h-6 w-6 -rotate-[60deg] transform transition-all duration-500" viewBox="0 0 24 24">
          <circle 
            cx="12" cy="12" r="10" 
            stroke={activeComponents === 1 ? "#3b82f6" : "transparent"} 
            strokeWidth="2.5" 
            fill="none" 
            strokeLinecap="round"
          />
        </svg>
      )}

      <div className="z-10 flex items-center justify-center">
        {totalComponents === 2 ? (
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5">
            <path d="M18 6 7 17l-5-5" stroke={frontendActive ? "#3b82f6" : "#94a3b8"} />
            <path d="m22 10-7.5 7.5L13 16" stroke={backendActive ? "#3b82f6" : "#94a3b8"} />
          </svg>
        ) : (
          <Check className="h-3.5 w-3.5" color={activeComponents === 1 ? "#3b82f6" : "#94a3b8"} strokeWidth={2.5} />
        )}
      </div>
    </div>
  );
};

const formatRelativeTime = (dateString: string) => {
  if (!dateString) return 'just now';
  const diffMs = Date.now() - new Date(dateString).getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffDays > 0) return `${diffDays}d ago`;
  if (diffHours > 0) return `${diffHours}h ago`;
  if (diffMins > 0) return `${diffMins}m ago`;
  return `just now`;
};

export default function ProjectsPage() {
  const router = useRouter();
  const [projects, setProjects] = useState<any[]>([]);
  const [loadingProjects, setLoadingProjects] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  const [projectToDelete, setProjectToDelete] = useState<any>(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);

  const handleDelete = async () => {
    if (deleteConfirmText !== projectToDelete?.repoFullName) return;
    setIsDeleting(true);
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || ''}/api/projects/${projectToDelete._id}`, { 
        method: "DELETE",
        credentials: "include" 
      });
      if (res.ok) {
        setProjects(projects.filter(p => p._id !== projectToDelete._id));
        setProjectToDelete(null);
        setDeleteConfirmText("");
      } else {
        console.error("Failed to delete project");
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsDeleting(false);
    }
  };
  
  useEffect(() => {
    const savedMode = localStorage.getItem('deployai_projects_view_mode') as 'grid' | 'list';
    if (savedMode === 'grid' || savedMode === 'list') {
      setViewMode(savedMode);
    }
  }, []);

  const handleViewModeChange = (mode: 'grid' | 'list') => {
    setViewMode(mode);
    localStorage.setItem('deployai_projects_view_mode', mode);
  };

  const lastUpdated = useRef(Date.now());
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    const now = Date.now();
    const delay = 300;     // Debounce wait time
    const maxWait = 1000;  // Throttle limit (maximum wait time before forcing a search)

    if (now - lastUpdated.current >= maxWait) {
      // Throttle condition met: Force update if maxWait elapsed
      setDebouncedSearch(searchQuery);
      lastUpdated.current = now;
      if (timerRef.current) clearTimeout(timerRef.current);
    } else {
      // Standard debounce
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        setDebouncedSearch(searchQuery);
        lastUpdated.current = Date.now();
      }, delay);
    }

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [searchQuery]);

  const fetchProjects = useCallback(async () => {
    setLoadingProjects(true);
    try {
      const params = new URLSearchParams();
      if (debouncedSearch) params.append('search', debouncedSearch);

      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || ''}/api/projects?${params.toString()}`, { credentials: "include" });
      if (res.ok) {
        setProjects(await res.json());
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingProjects(false);
    }
  }, [debouncedSearch]);

  useEffect(() => {
    fetchProjects();
  }, [fetchProjects]);

  return (
    <div className="flex-1 bg-black px-6 sm:px-8 lg:px-10 py-7 pb-20 text-white">
      <div className="w-full max-w-[1600px] mx-auto">
        {/* Toolbar */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 mb-7 border-b border-zinc-800 pb-6">
          <div className="relative flex-1 max-w-2xl">
            <div className="absolute inset-y-0 left-0 flex items-center pl-4 pointer-events-none">
              <Search className="h-4 w-4 text-zinc-400" />
            </div>
            <input
              type="text"
              placeholder="Search projects..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-[#141417] hover:border-zinc-600 border border-zinc-700 rounded-xl h-11 pl-11 pr-4 text-[15px] text-white placeholder-zinc-400 focus:outline-none focus:border-indigo-500 transition-colors"
            />
          </div>
          <div className="flex items-center justify-between sm:justify-end gap-3">
            <div className="flex items-center p-1 bg-[#141417] border border-zinc-700 rounded-xl h-11 shrink-0">
              <button
                onClick={() => handleViewModeChange('grid')}
                title="Grid view"
                className={`p-2 rounded-lg transition-colors ${viewMode === 'grid' ? 'bg-[#232329] text-white' : 'text-zinc-400 hover:text-white hover:bg-[#1a1a20]'}`}
              >
                <LayoutGrid className="h-[18px] w-[18px]" />
              </button>
              <button
                onClick={() => handleViewModeChange('list')}
                title="List view"
                className={`p-2 rounded-lg transition-colors ${viewMode === 'list' ? 'bg-[#232329] text-white' : 'text-zinc-400 hover:text-white hover:bg-[#1a1a20]'}`}
              >
                <List className="h-[18px] w-[18px]" />
              </button>
            </div>
            <button 
              onClick={() => router.push('/dashboard/new-deployment')}
              className="h-11 px-5 bg-white hover:bg-zinc-200 text-black rounded-xl text-sm font-semibold transition-colors active:scale-[0.98] flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" /> Add New Project
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="w-full">
          {loadingProjects ? (
            <div className="flex justify-center items-center py-24">
              <Loader2 className="h-8 w-8 animate-spin text-indigo-500" />
            </div>
          ) : projects.length === 0 ? (
            <div className="w-full flex flex-col items-center justify-center py-20 px-6 text-center rounded-2xl border border-dashed border-zinc-800 bg-[#141417]">
              <div className="h-14 w-14 rounded-2xl bg-[#1a1a20] border border-zinc-700 flex items-center justify-center mb-5 text-zinc-200">
                {searchQuery ? <Search className="h-6 w-6" /> : <FolderKanban className="h-6 w-6 text-emerald-400" />}
              </div>
              
              <h3 className="text-xl font-bold text-white mb-2 tracking-tight">
                {searchQuery ? "No projects found" : "Ready to deploy?"}
              </h3>
              
              <p className="text-sm text-zinc-400 max-w-md mb-6 leading-relaxed">
                {searchQuery 
                  ? `We couldn't find any projects matching "${searchQuery}". Try another project name.` 
                  : "You haven't created any projects yet. Connect a GitHub repository and deploy your first application in minutes."}
              </p>
              
              {!searchQuery && (
                <button 
                  onClick={() => router.push('/dashboard/new-deployment')}
                  className="px-5 py-2.5 bg-white hover:bg-zinc-200 text-black rounded-xl text-sm font-semibold transition-colors flex items-center gap-2"
                >
                  <Plus className="h-4 w-4" /> Create New Project
                </button>
              )}
            </div>
          ) : viewMode === 'grid' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5 xl:gap-5">
              {projects.map((project: any) => {
                const liveUrl = getProjectLiveUrl(project);
                const platforms = getProjectPlatforms(project);
                const statusBadge = getProjectStatusBadge(project);
                const targetPath = `/dashboard/projects/${project._id}/${['created', 'analyzed'].includes(project.status) ? 'configure' : 'deploy'}`;

                return (
                  <div 
                    key={project._id} 
                    className="group flex flex-col justify-between rounded-2xl border border-zinc-800 bg-[#141417] hover:border-zinc-600 transition-colors cursor-pointer p-4 xl:p-5 min-h-[196px] xl:min-h-[224px]"
                    onClick={() => router.push(targetPath)}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2.5 xl:gap-3 mb-3 xl:mb-4">
                        <div className="flex items-center gap-2.5 xl:gap-3.5 min-w-0">
                          <div className="h-9 w-9 xl:h-11 xl:w-11 shrink-0 flex items-center justify-center overflow-hidden rounded-xl border border-zinc-700 bg-[#1a1a20]">
                            <ProjectAvatar project={project} />
                          </div>
                          <div className="min-w-0">
                            <h3 className="font-bold text-white text-[15px] xl:text-[17px] group-hover:text-indigo-400 transition-colors leading-snug truncate">
                              {project.repoName}
                            </h3>
                            {liveUrl ? (
                              <a
                                href={liveUrl.startsWith('http') ? liveUrl : `https://${liveUrl}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                className="inline-flex items-center gap-1 text-sm text-zinc-400 hover:text-indigo-400 hover:underline truncate max-w-full mt-0.5"
                              >
                                <span className="truncate">{liveUrl.replace(/^https?:\/\//, '')}</span>
                                <ExternalLink className="h-3 w-3 shrink-0" />
                              </a>
                            ) : (
                              <p className="text-sm text-zinc-500 mt-0.5 truncate">Not deployed yet</p>
                            )}
                          </div>
                        </div>
                        
                        <div className="flex items-center gap-1.5 shrink-0">
                          {(project.status === 'deploying' || ['queued', 'running'].includes(project.latestDeployment?.status)) ? (
                            <div className="h-7 w-7 rounded-lg border border-zinc-700 flex items-center justify-center bg-[#1a1a20]" title="Deploying...">
                              <Loader2 className="h-3.5 w-3.5 text-indigo-400 animate-spin" />
                            </div>
                          ) : (
                            <ProductionChecklistStatus project={project} />
                          )}
                          <button
                            className="h-8 w-8 rounded-lg flex items-center justify-center hover:bg-[#232329] transition-colors text-zinc-400 hover:text-white"
                            onClick={(e) => { e.stopPropagation(); router.push(`/dashboard/projects/${project._id}/configure`); }}
                            title="Configure Project"
                          >
                            <Settings className="h-4 w-4" />
                          </button>
                          <button 
                            className="h-8 w-8 rounded-lg flex items-center justify-center hover:bg-rose-950/60 transition-colors text-zinc-400 hover:text-rose-400"
                            onClick={(e) => { e.stopPropagation(); setProjectToDelete(project); }}
                            title="Delete Project"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 mb-4">
                        <a 
                          href={`https://github.com/${project.repoFullName}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 bg-[#1a1a20] hover:bg-[#232329] text-zinc-200 px-3 py-1.5 rounded-lg text-[13px] font-medium transition-colors border border-zinc-700 max-w-full"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-current text-white shrink-0" aria-hidden="true"><path fillRule="evenodd" clipRule="evenodd" d="M12 2C6.477 2 2 6.48 2 12c0 4.42 2.87 8.17 6.84 9.5.5.08.66-.23.66-.5v-1.69c-2.77.6-3.36-1.34-3.36-1.34-.45-1.15-1.1-1.46-1.1-1.46-.91-.62.07-.6.07-.6 1 .07 1.53 1.03 1.53 1.03.87 1.52 2.34 1.07 2.91.83.09-.65.35-1.09.63-1.34-2.22-.25-4.55-1.11-4.55-4.92 0-1.11.38-2 1.03-2.71-.1-.25-.45-1.29.1-2.64 0 0 .84-.27 2.75 1.02.79-.22 1.65-.33 2.5-.33.85 0 1.71.11 2.5.33 1.91-1.29 2.75-1.02 2.75-1.02.55 1.35.2 2.39.1 2.64.65.71 1.03 1.6 1.03 2.71 0 3.82-2.34 4.66-4.57 4.91.36.31.69.92.69 1.85V21c0 .27.16.59.67.5C19.14 20.16 22 16.42 22 12A10 10 0 0012 2z"></path></svg>
                          <span className="truncate">{project.repoFullName}</span>
                        </a>
                        {platforms.map((platform) => (
                          <span
                            key={platform}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-[#1a1a20] px-2.5 py-1.5 text-xs font-semibold capitalize text-zinc-200"
                          >
                            <PlatformLogo platform={platform} size="xs" />
                            <span>{platform}</span>
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="pt-3.5 border-t border-zinc-800 flex items-end justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        {project.latestDeployment?.source?.commitMessage ? (
                          <a 
                            href={`https://github.com/${project.repoFullName}/commit/${project.latestDeployment.source.commitSha}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="block truncate text-sm font-medium text-zinc-100 hover:text-indigo-400 hover:underline transition-colors"
                            onClick={(e) => e.stopPropagation()}
                            title={project.latestDeployment.source.commitMessage}
                          >
                            {project.latestDeployment.source.commitMessage}
                          </a>
                        ) : (
                          <span className="block truncate text-sm font-medium text-zinc-500">No deployments yet</span>
                        )}
                        <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-400 mt-1">
                          <span>{formatRelativeTime(project.updatedAt)}</span>
                          <span>on</span>
                          <span className="inline-flex items-center gap-1 text-zinc-200 font-semibold">
                            <GitBranch className="h-3.5 w-3.5 text-zinc-400" /> {project.selectedBranch || 'main'}
                          </span>
                        </div>
                      </div>
                      <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider shrink-0 ${statusBadge.cls}`}>
                        {statusBadge.label}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="flex flex-col rounded-2xl border border-zinc-800 bg-[#141417] overflow-hidden divide-y divide-zinc-800">
              {projects.map((project: any) => {
                const liveUrl = getProjectLiveUrl(project);
                const platforms = getProjectPlatforms(project);
                const statusBadge = getProjectStatusBadge(project);
                const targetPath = `/dashboard/projects/${project._id}/${['created', 'analyzed'].includes(project.status) ? 'configure' : 'deploy'}`;

                return (
                  <div 
                    key={project._id} 
                    className="group flex flex-col md:flex-row md:items-center justify-between gap-4 px-6 py-4.5 hover:bg-[#1a1a20] transition-colors cursor-pointer"
                    onClick={() => router.push(targetPath)}
                  >
                    <div className="flex items-center gap-4 md:w-[32%] min-w-0">
                      <div className="h-10 w-10 shrink-0 flex items-center justify-center overflow-hidden rounded-xl border border-zinc-700 bg-[#1a1a20]">
                        <ProjectAvatar project={project} />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2.5">
                          <h3 className="font-bold text-white text-base truncate group-hover:text-indigo-400 transition-colors">
                            {project.repoName}
                          </h3>
                          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider shrink-0 ${statusBadge.cls}`}>
                            {statusBadge.label}
                          </span>
                        </div>
                        {liveUrl ? (
                          <a
                            href={liveUrl.startsWith('http') ? liveUrl : `https://${liveUrl}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-indigo-400 hover:underline truncate max-w-full mt-0.5"
                          >
                            <span className="truncate">{liveUrl.replace(/^https?:\/\//, '')}</span>
                            <ExternalLink className="h-3 w-3 shrink-0" />
                          </a>
                        ) : (
                          <p className="text-xs text-zinc-500 mt-0.5 truncate">Not deployed yet</p>
                        )}
                      </div>
                    </div>

                    <div className="hidden md:flex flex-col gap-1 md:w-[34%] min-w-0">
                      {project.latestDeployment?.source?.commitMessage ? (
                        <a 
                          href={`https://github.com/${project.repoFullName}/commit/${project.latestDeployment.source.commitSha}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="truncate text-sm font-medium text-zinc-200 hover:text-indigo-400 hover:underline transition-colors"
                          onClick={(e) => e.stopPropagation()}
                          title={project.latestDeployment.source.commitMessage}
                        >
                          {project.latestDeployment.source.commitMessage}
                        </a>
                      ) : (
                        <span className="truncate text-sm font-medium text-zinc-500">No deployments yet</span>
                      )}
                      <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-400">
                        <span>{formatRelativeTime(project.updatedAt)}</span>
                        <span>on</span>
                        <span className="inline-flex items-center gap-1 text-zinc-200 font-semibold">
                          <GitBranch className="h-3 w-3 text-zinc-400" /> {project.selectedBranch || 'main'}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between md:justify-end gap-3 md:w-[34%] shrink-0">
                      <div className="hidden xl:flex items-center gap-2 min-w-0">
                        {platforms.map((platform) => (
                          <span
                            key={platform}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-[#1a1a20] px-2.5 py-1 text-xs font-semibold capitalize text-zinc-200"
                          >
                            <PlatformLogo platform={platform} size="xs" />
                            <span>{platform}</span>
                          </span>
                        ))}
                        <a 
                          href={`https://github.com/${project.repoFullName}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 bg-[#1a1a20] hover:bg-[#232329] text-zinc-200 px-3 py-1 rounded-lg text-xs font-medium transition-colors border border-zinc-700"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-current text-white shrink-0" aria-hidden="true"><path fillRule="evenodd" clipRule="evenodd" d="M12 2C6.477 2 2 6.48 2 12c0 4.42 2.87 8.17 6.84 9.5.5.08.66-.23.66-.5v-1.69c-2.77.6-3.36-1.34-3.36-1.34-.45-1.15-1.1-1.46-1.1-1.46-.91-.62.07-.6.07-.6 1 .07 1.53 1.03 1.53 1.03.87 1.52 2.34 1.07 2.91.83.09-.65.35-1.09.63-1.34-2.22-.25-4.55-1.11-4.55-4.92 0-1.11.38-2 1.03-2.71-.1-.25-.45-1.29.1-2.64 0 0 .84-.27 2.75 1.02.79-.22 1.65-.33 2.5-.33.85 0 1.71.11 2.5.33 1.91-1.29 2.75-1.02 2.75-1.02.55 1.35.2 2.39.1 2.64.65.71 1.03 1.6 1.03 2.71 0 3.82-2.34 4.66-4.57 4.91.36.31.69.92.69 1.85V21c0 .27.16.59.67.5C19.14 20.16 22 16.42 22 12A10 10 0 0012 2z"></path></svg>
                          <span className="truncate max-w-[140px]">{project.repoFullName}</span>
                        </a>
                      </div>
                      
                      <div className="flex items-center gap-1.5">
                        {(project.status === 'deploying' || ['queued', 'running'].includes(project.latestDeployment?.status)) ? (
                          <div className="h-7 w-7 rounded-lg border border-zinc-700 flex items-center justify-center bg-[#1a1a20]" title="Deploying...">
                            <Loader2 className="h-3.5 w-3.5 text-indigo-400 animate-spin" />
                          </div>
                        ) : (
                          <ProductionChecklistStatus project={project} />
                        )}
                        <button
                          className="h-8 w-8 rounded-lg flex items-center justify-center hover:bg-[#232329] transition-colors text-zinc-400 hover:text-white"
                          onClick={(e) => { e.stopPropagation(); router.push(`/dashboard/projects/${project._id}/configure`); }}
                          title="Configure Project"
                        >
                          <Settings className="h-4 w-4" />
                        </button>
                        <button 
                          className="h-8 w-8 rounded-lg flex items-center justify-center hover:bg-rose-950/60 transition-colors text-zinc-400 hover:text-rose-400"
                          onClick={(e) => { e.stopPropagation(); setProjectToDelete(project); }}
                          title="Delete Project"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {projectToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4" onClick={() => !isDeleting && setProjectToDelete(null)}>
          <div className="bg-[#141417] border border-zinc-800 p-6 rounded-2xl w-full max-w-md shadow-2xl" onClick={e => e.stopPropagation()}>
            <h3 className="text-xl font-bold text-white mb-2">Delete Project</h3>
            <p className="text-zinc-400 text-sm mb-4 leading-relaxed">
              This action cannot be undone. This will permanently delete the project from Deployra, and remove all associated deployments, databases, and services from your cloud providers.
            </p>
            <div className="mb-6">
              <label className="block text-sm font-medium text-zinc-300 mb-2">
                Please type <span className="font-semibold text-rose-400 bg-rose-950/50 px-2 py-0.5 rounded border border-rose-800 select-all">{projectToDelete.repoFullName}</span> to confirm.
              </label>
              <input
                type="text"
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                className="w-full bg-[#101013] border border-zinc-700 rounded-xl h-11 px-3.5 text-sm text-white focus:outline-none focus:border-rose-500 transition-colors"
                placeholder={projectToDelete.repoFullName}
                autoFocus
              />
            </div>
            <div className="flex items-center justify-end gap-3">
              <button
                onClick={() => { setProjectToDelete(null); setDeleteConfirmText(""); }}
                disabled={isDeleting}
                className="px-4 py-2 text-sm font-semibold text-zinc-300 hover:text-white hover:bg-[#232329] rounded-lg transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={handleDelete}
                disabled={isDeleting || deleteConfirmText !== projectToDelete.repoFullName}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-lg text-sm font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
              >
                {isDeleting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                {isDeleting ? "Deleting..." : "Delete Project"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}