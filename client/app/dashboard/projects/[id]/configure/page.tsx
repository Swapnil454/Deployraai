"use client";

import React, { useState, useEffect, useRef, CSSProperties } from "react";
import { createPortal } from "react-dom";
import { useRouter, useParams, useSearchParams } from "next/navigation";
import { ArrowLeft, Loader2, Save, Plus, Trash2, Upload, Eye, EyeOff, CheckCircle2, AlertCircle, Edit2, Server, Settings, Key, ChevronDown, Check, Globe, GitBranch, FolderGit2, Layers, Cpu, Database } from "lucide-react";

function PlatformIcon({ platform, size = "sm" }: { platform?: string | null; size?: "xs" | "sm" }) {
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
      return <Globe className={`${dim} shrink-0 text-zinc-400`} />;
  }
}

function CustomDropdown({ value, onChange, options, label }: { value: string, onChange: (v: string) => void, options: {value: string, label: string, disabled?: boolean, leftIcon?: React.ReactNode, rightElement?: React.ReactNode}[], label: string }) {
  const [open, setOpen] = useState(false);
  const [dropdownStyle, setDropdownStyle] = useState<CSSProperties>({});
  const triggerRef = useRef<HTMLDivElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const selected = options.find(o => o.value === value);

  const handleOpen = () => {
    if (!open && triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      setDropdownStyle({
        position: "fixed",
        top: rect.bottom + 6,
        left: rect.left,
        width: rect.width,
        zIndex: 99999,
      });
    }
    setOpen(prev => !prev);
  };

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        triggerRef.current && !triggerRef.current.contains(event.target as Node) &&
        dropdownRef.current && !dropdownRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleScroll = () => setOpen(false);
    document.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("scroll", handleScroll, true);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("scroll", handleScroll, true);
    };
  }, []);

  return (
    <div className="relative">
      <label className="mb-2 block text-xs font-bold text-zinc-400 uppercase tracking-wider">{label}</label>
      <div
        ref={triggerRef}
        onClick={handleOpen}
        className={`flex w-full items-center justify-between rounded-xl border bg-[#101013] px-4 py-3 text-[15px] font-medium cursor-pointer select-none transition-colors ${
          open ? "border-indigo-500 text-white" : "border-zinc-700 text-zinc-100 hover:border-zinc-500 hover:text-white"
        }`}
      >
        <div className="flex items-center gap-2.5">
          {selected?.leftIcon}
          <span>{selected?.label || "None"}</span>
        </div>
        <ChevronDown className={`h-4 w-4 text-zinc-400 transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
      </div>

      {open && typeof window !== "undefined" && createPortal(
        <div
          ref={dropdownRef}
          style={dropdownStyle}
          className="rounded-xl border border-zinc-700 bg-[#141417] overflow-hidden shadow-2xl"
        >
          {options.map((opt) => (
            <div
              key={opt.value}
              onClick={() => { 
                if (opt.disabled) return;
                onChange(opt.value); 
                setOpen(false); 
              }}
              className={`flex items-center justify-between px-4 py-3 text-[15px] transition-colors ${
                opt.disabled
                  ? "cursor-default text-zinc-500"
                  : value === opt.value
                    ? "bg-[#232329] text-white font-semibold cursor-pointer"
                    : "text-zinc-300 hover:bg-[#1a1a20] hover:text-white cursor-pointer"
              }`}
            >
              <div className={`flex items-center gap-2.5 ${opt.disabled ? "opacity-50" : ""}`}>
                {opt.leftIcon}
                <span>{opt.label}</span>
              </div>
              <div className="flex items-center gap-2">
                {opt.rightElement}
                {!opt.disabled && value === opt.value && <Check className="h-3.5 w-3.5 text-indigo-400" />}
              </div>
            </div>
          ))}
        </div>,
        document.body
      )}
    </div>
  );
}

export default function ConfigureProjectPage() {
  const router = useRouter();
  const params = useParams();
  const searchParams = useSearchParams();
  const projectId = params.id;
  const deploymentIdQuery = searchParams.get('deploymentId');

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [project, setProject] = useState<any>(null);
  const [toast, setToast] = useState<{message: string, type: "success"|"error"} | null>(null);

  const [configFixSuggestion, setConfigFixSuggestion] = useState<any>(null);
  const [applyingFix, setApplyingFix] = useState(false);
  const [showSharedVars, setShowSharedVars] = useState(false);
  const [integrations, setIntegrations] = useState<any>(null);

  const [editingEnvs, setEditingEnvs] = useState<{frontend: boolean, backend: boolean, shared: boolean}>({
    frontend: false,
    backend: false,
    shared: false
  });

  const toggleEditingEnv = (group: "frontend" | "backend" | "shared", isEditing: boolean) => {
    setEditingEnvs(prev => ({ ...prev, [group]: isEditing }));
  };

  const showToast = (message: string, type: "success"|"error") => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  const fileInputRefs = {
    frontend: useRef<HTMLInputElement>(null),
    backend: useRef<HTMLInputElement>(null),
    shared: useRef<HTMLInputElement>(null)
  };

  const [config, setConfig] = useState<any>({
    frontendPlatform: "none",
    backendPlatform: "none",
    databasePlatform: "none",
    storagePlatform: "none",
    frontendRoot: "/",
    backendRoot: "/",
    frontendBuildCommand: "",
    backendBuildCommand: "",
    backendStartCommand: "",
    installCommand: "npm install",
    outputDirectory: "",
    envVariables: {
      frontend: [],
      backend: [],
      shared: []
    }
  });

  useEffect(() => {
    fetchProject();
    fetchIntegrations();
    if (deploymentIdQuery) {
      fetchDeploymentForFix();
    }
  }, [projectId, deploymentIdQuery]);

  const fetchIntegrations = async () => {
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/integrations/status`, { credentials: "include" });
      if (res.ok) {
        setIntegrations(await res.json());
      }
    } catch (err) {
      console.error("Failed to fetch integrations", err);
    }
  };

  const fetchDeploymentForFix = async () => {
    try {
       const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/deployments/${deploymentIdQuery}`, { credentials: "include" });
       if (res.ok) {
          const data = await res.json();
          if (data.aiAnalysis?.configFixSuggestion) {
             setConfigFixSuggestion(data.aiAnalysis.configFixSuggestion);
          }
       }
    } catch (err) {
      console.error(err);
    }
  };

  const handleApplyConfigFix = async () => {
   if (!configFixSuggestion) return;
   
   if (configFixSuggestion.fieldPath.includes('envVariables')) {
      const pathParts = configFixSuggestion.fieldPath.split('.');
      const group = pathParts[2]; // backend
      const key = pathParts[3]; // MONGO_URI
      
      const updated = { ...config };
      updated.envVariables[group].push({ key, value: "", isSecret: true });
      setConfig(updated);
      setConfigFixSuggestion(null);
      showToast(`Added ${key} to ${group} environment variables. Please enter the value and save.`, "success");
      return;
   }
   
   try {
     setApplyingFix(true);
     const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/deployments/${deploymentIdQuery}/apply-config-fix`, {
        method: "POST",
        credentials: "include"
     });
     if (!res.ok) {
        const d = await res.json();
        throw new Error(d.error || "Failed to apply fix");
     }
     const data = await res.json();
     showToast("Configuration updated successfully. You can retry deployment now.", "success");
     
     const mappedConfig = { ...data.project.configuration };
     const mapEnvs = (envs: any[]) => envs.map(e => ({ ...e, showValue: false }));
     if (mappedConfig.envVariables) {
        mappedConfig.envVariables.frontend = mapEnvs(mappedConfig.envVariables.frontend || []);
        mappedConfig.envVariables.backend = mapEnvs(mappedConfig.envVariables.backend || []);
        mappedConfig.envVariables.shared = mapEnvs(mappedConfig.envVariables.shared || []);
     }
     setConfig(mappedConfig);
     setConfigFixSuggestion(null);
   } catch(err: any) {
     showToast(err.message || "Failed to apply fix", "error");
   } finally {
     setApplyingFix(false);
   }
  };

  const fetchProject = async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/projects/${projectId}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch project");
      const data = await res.json();
      setProject(data);
      
      if (data.status === 'analyzed') {
        const newConfig = { ...config };
        
        if (data.analysis.frontend.detected) {
          newConfig.frontendPlatform = "vercel";
          newConfig.frontendRoot = data.analysis.frontend.path || "/";
          newConfig.frontendBuildCommand = data.analysis.frontend.buildCommand || "npm run build";
          if (data.analysis.frontend.framework === "React Vite") {
            newConfig.outputDirectory = "dist";
          }
        }
        
        if (data.analysis.backend.detected) {
          newConfig.backendPlatform = "render";
          newConfig.backendRoot = data.analysis.backend.path || "/";
          newConfig.backendBuildCommand = "npm install";
          newConfig.backendStartCommand = data.analysis.backend.startCommand || "npm start";
        }

        const isFront = data.analysis.frontend?.detected;
        const isBack = data.analysis.backend?.detected;
        const isFull = data.analysis.isMonorepo || (isFront && isBack);
        const sFront = isFull || isFront || (!isFront && !isBack);
        const sBack = isFull || (!isFull && isBack && !isFront);
        
        if (sFront && newConfig.frontendPlatform === "none") newConfig.frontendPlatform = "vercel";
        if (sBack && newConfig.backendPlatform === "none") newConfig.backendPlatform = "railway";

        // We no longer auto-suggest env variables here per user request
        
        setConfig(newConfig);
      } else if (data.configuration) {
        const mappedConfig = { ...data.configuration };
        const mapEnvs = (envs: any[]) => envs.map(e => ({ ...e, showValue: false }));
        if (mappedConfig.envVariables) {
           mappedConfig.envVariables.frontend = mapEnvs(mappedConfig.envVariables.frontend || []);
           mappedConfig.envVariables.backend = mapEnvs(mappedConfig.envVariables.backend || []);
           mappedConfig.envVariables.shared = mapEnvs(mappedConfig.envVariables.shared || []);
        }
        setConfig(mappedConfig);
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  const handleSave = async () => {
    try {
      setSaving(true);
      
      const finalConfig = { ...config };
      const isFrontend = project?.analysis?.frontend?.detected;
      const isBackend = project?.analysis?.backend?.detected;
      const isFullstack = project?.analysis?.isMonorepo || (isFrontend && isBackend);
      const sFront = isFullstack || isFrontend || (!isFrontend && !isBackend);
      const sBack = isFullstack || (!isFullstack && isBackend && !isFrontend);
      
      if (!sFront) finalConfig.frontendPlatform = "none";
      if (!sBack) finalConfig.backendPlatform = "none";

      if (isFullstack) {
        const hasBackendTarget = finalConfig.envVariables.frontend?.some((e: any) => e.isBackendUrlTarget);
        const hasFrontendTarget = finalConfig.envVariables.backend?.some((e: any) => e.isFrontendUrlTarget);
        
        if (finalConfig.frontendPlatform !== "none" && finalConfig.backendPlatform !== "none") {
          if (!hasBackendTarget && finalConfig.envVariables.frontend?.length > 0) {
            showToast("Please mark exactly one Frontend variable to receive the Backend URL.", "error");
            setSaving(false);
            return;
          }
          if (!hasFrontendTarget && finalConfig.envVariables.backend?.length > 0) {
            showToast("Please mark exactly one Backend variable to receive the Frontend URL.", "error");
            setSaving(false);
            return;
          }
        }
      }

      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/projects/${projectId}/config`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ configuration: finalConfig })
      });
      if (!res.ok) throw new Error("Failed to save configuration");
      
      showToast("Configuration saved successfully! Redirecting...", "success");
      fetchProject(true); 
      setTimeout(() => {
        router.push(`/dashboard/projects/${projectId}/deploy`);
      }, 800);
    } catch (err: any) {
      showToast(err.message || "Failed to save", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleEnvChange = (group: string, index: number, field: string, val: string | boolean) => {
    const updated = { ...config };
    updated.envVariables[group][index][field] = val;
    setConfig(updated);
  };

  const addEnv = (group: string) => {
    const updated = { ...config };
    updated.envVariables[group].push({ key: "", value: "", isSecret: true, isBackendUrlTarget: false, isFrontendUrlTarget: false });
    setConfig(updated);
  };

  const removeEnv = (group: string, index: number) => {
    const updated = { ...config };
    updated.envVariables[group].splice(index, 1);
    setConfig(updated);
  };

  const handleFileUpload = (group: "frontend" | "backend" | "shared", e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      if (!text) return;

      const lines = text.split(/\r?\n/);
      const newVars: any[] = [];

      for (let line of lines) {
        line = line.trim();
        // Ignore comments and empty lines
        if (!line || line.startsWith("#")) continue;
        
        const splitIdx = line.indexOf("=");
        if (splitIdx === -1) continue;

        const key = line.substring(0, splitIdx).trim();
        let value = line.substring(splitIdx + 1).trim();

        // Remove surrounding quotes if present
        if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
          value = value.substring(1, value.length - 1);
        }

        newVars.push({ key, value, isSecret: true, isBackendUrlTarget: false, isFrontendUrlTarget: false });
      }

      // Merge with existing variables
      const updated = { ...config };
      const currentVars = [...updated.envVariables[group]];

      for (const newVar of newVars) {
        const existingIdx = currentVars.findIndex(v => v.key === newVar.key);
        if (existingIdx !== -1) {
          // Update existing value
          currentVars[existingIdx].value = newVar.value;
          currentVars[existingIdx].hasValue = true;
        } else {
          // Add new variable
          currentVars.push(newVar);
        }
      }

      updated.envVariables[group] = currentVars;
      setConfig(updated);

      // Clear the input so the same file can be uploaded again if needed
      if (fileInputRefs[group]?.current) {
        fileInputRefs[group].current!.value = "";
      }
    };
    reader.readAsText(file);
  };

  if (loading) {
    return <div className="flex min-h-screen items-center justify-center bg-black"><Loader2 className="h-8 w-8 animate-spin text-indigo-500" /></div>;
  }

  if (!project) return null;

  const isFrontend = project.analysis?.frontend?.detected;
  const isBackend = project.analysis?.backend?.detected;
  const isFullstack = project.analysis?.isMonorepo || (isFrontend && isBackend);
  const showFrontend = isFullstack || isFrontend || (!isFrontend && !isBackend);
  const showBackend = isFullstack || (!isFullstack && isBackend && !isFrontend);

  return (
    <div className="flex-1 bg-black px-6 sm:px-8 lg:px-10 py-7 pb-24 text-white">
      {/* Toast Notification */}
      {toast && (
        <div className={`fixed bottom-6 right-6 px-4 py-3 rounded-xl border flex items-center gap-2 text-sm font-semibold z-50 ${toast.type === "success" ? "bg-emerald-600 text-white border-emerald-500" : "bg-rose-600 text-white border-rose-500"}`}>
          {toast.type === "success" ? <CheckCircle2 className="h-4 w-4" /> : <AlertCircle className="h-4 w-4" />}
          {toast.message}
        </div>
      )}
      
      <div className="w-full max-w-[1600px] mx-auto">
        
        {configFixSuggestion && (
          <div className="mb-7 rounded-2xl border border-amber-700/70 bg-[#141417] overflow-hidden">
            <div className="flex items-center justify-between gap-4 border-b border-zinc-800 bg-[#1a1a20] px-6 py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-600 text-white">
                  <AlertCircle className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-white">Suggested Configuration Fix</h2>
                  <p className="text-xs text-zinc-400 mt-0.5">Recommended update detected from recent deployment diagnostics.</p>
                </div>
              </div>
              <button
                onClick={handleApplyConfigFix}
                disabled={applyingFix}
                className="flex items-center gap-2 rounded-lg bg-amber-600 hover:bg-amber-500 px-4 py-2 text-xs font-semibold text-white transition-colors disabled:opacity-50 shrink-0"
              >
                {applyingFix ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Edit2 className="h-3.5 w-3.5" />}
                Apply Fix Automatically
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div className="rounded-xl border border-zinc-800 bg-[#18181d] p-4 text-sm text-zinc-200 leading-relaxed">
                <span className="font-bold text-white block mb-1 text-xs uppercase tracking-wider">Issue Detected</span>
                {configFixSuggestion.reason}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="rounded-xl border border-rose-800/70 bg-[#18181d] p-4">
                  <p className="text-[11px] text-rose-400 font-bold mb-1.5 uppercase tracking-wider">Current Value</p>
                  <code className="text-rose-300 text-xs font-mono break-all">{configFixSuggestion.currentValue || 'None'}</code>
                </div>
                <div className="rounded-xl border border-emerald-800/70 bg-[#18181d] p-4">
                  <p className="text-[11px] text-emerald-400 font-bold mb-1.5 uppercase tracking-wider">Suggested Value</p>
                  <code className="text-emerald-300 text-xs font-mono break-all">{configFixSuggestion.suggestedValue || 'None'}</code>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Header */}
        <div className="mb-7 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-zinc-800/80 pb-6">
          <div className="flex items-start sm:items-center gap-4">
            <button 
              onClick={() => router.push('/dashboard')}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-zinc-700 bg-[#141417] text-zinc-300 hover:bg-[#232329] hover:text-white transition-colors"
              title="Back to dashboard"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">Configure Deployment</h1>
              <div className="text-sm text-zinc-400 mt-1.5 font-medium flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 text-zinc-200">
                  <FolderGit2 className="h-4 w-4 text-zinc-400" />
                  {project.repoFullName}
                </span>
                <span className="h-1 w-1 rounded-full bg-zinc-600"></span>
                <span className="inline-flex items-center gap-1.5 rounded-md border border-zinc-700 bg-[#141417] px-2.5 py-0.5 text-xs font-semibold text-zinc-100">
                  <GitBranch className="h-3.5 w-3.5 text-indigo-400" />
                  {project.selectedBranch}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={() => router.push(`/dashboard/projects/${projectId}/deploy`)}
              className="rounded-lg border border-zinc-700 bg-[#232329] hover:bg-[#2d2d35] px-4 py-2.5 text-sm font-semibold text-zinc-100 transition-colors"
            >
              View Deployment Hub
            </button>
            <button
              onClick={handleSave}
              disabled={saving}
              className="flex items-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 px-5 py-2.5 text-sm font-semibold text-white transition-colors disabled:opacity-50"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Save &amp; Deploy
            </button>
          </div>
        </div>

        {/* Stack Overview - Solid Cards */}
        <div className="mb-7 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: "Architecture", value: project.analysis?.isMonorepo ? "Monorepo" : "Single App", icon: Layers },
            { label: "Frontend", value: project.analysis?.frontend?.framework || "Not detected", icon: Globe },
            { label: "Backend", value: project.analysis?.backend?.framework || "Not detected", icon: Cpu },
            { label: "Database", value: project.analysis?.database?.type || "Not detected", icon: Database }
          ].map((stat, i) => {
            const Icon = stat.icon;
            return (
              <div key={i} className="rounded-2xl border border-zinc-800 bg-[#141417] hover:border-zinc-700 transition-colors p-5 flex items-center gap-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-zinc-700 bg-[#1a1a20] text-zinc-200">
                  <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs text-zinc-400 uppercase font-bold tracking-wider mb-0.5">{stat.label}</p>
                  <p className="text-white font-bold text-lg truncate">{stat.value}</p>
                </div>
              </div>
            );
          })}
        </div>

        <div className="space-y-6">
          {/* Section 1: Platforms */}
          <section className="rounded-2xl border border-zinc-800 bg-[#141417]">
            <div className="flex items-center justify-between gap-3 border-b border-zinc-800 bg-[#1a1a20] px-6 py-4 rounded-t-2xl">
              <div className="flex items-center gap-3.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-zinc-700 bg-[#232329] text-zinc-200">
                  <Server className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-white tracking-tight">Platform Selection</h2>
                  <p className="text-sm text-zinc-400 mt-0.5">Choose target hosting providers for each runtime service.</p>
                </div>
              </div>
            </div>
            <div className={`p-6 grid gap-6 ${showFrontend && showBackend ? 'sm:grid-cols-2' : 'sm:grid-cols-1'}`}>
              {showFrontend && (
              <div className="flex flex-col gap-2.5 rounded-xl border border-zinc-800 bg-[#18181d] p-5">
                <CustomDropdown 
                  label="Frontend Hosting"
                  value={config.frontendPlatform}
                  onChange={(val: string) => setConfig({...config, frontendPlatform: val})}
                  options={[
                    { value: "none", label: "None" },
                    { 
                      value: "vercel", 
                      label: "Vercel (Recommended)",
                      leftIcon: <PlatformIcon platform="vercel" />,
                      disabled: integrations && !integrations.vercel?.connected,
                      rightElement: integrations && !integrations.vercel?.connected ? <button onClick={(e) => { e.stopPropagation(); router.push('/dashboard/settings'); }} className="text-[10px] bg-[#232329] hover:bg-[#2d2d35] px-2.5 py-1 rounded text-white font-semibold border border-zinc-700 cursor-pointer">Connect</button> : null
                    },
                    { 
                      value: "netlify", 
                      label: "Netlify",
                      leftIcon: <PlatformIcon platform="netlify" />,
                      disabled: integrations && !integrations.netlify?.connected,
                      rightElement: integrations && !integrations.netlify?.connected ? <button onClick={(e) => { e.stopPropagation(); router.push('/dashboard/settings'); }} className="text-[10px] bg-[#232329] hover:bg-[#2d2d35] px-2.5 py-1 rounded text-white font-semibold border border-zinc-700 cursor-pointer">Connect</button> : null
                    }
                  ]}
                />
                {config.frontendPlatform !== "none" && integrations && !integrations[config.frontendPlatform]?.connected && (
                  <div className="text-xs text-rose-200 font-semibold bg-rose-950/50 border border-rose-800 px-3.5 py-2.5 rounded-xl flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
                      <span className="capitalize">{config.frontendPlatform} is not connected.</span>
                    </div>
                    <button onClick={(e) => { e.preventDefault(); router.push('/dashboard/settings'); }} className="underline hover:text-white whitespace-nowrap">Connect</button>
                  </div>
                )}
              </div>
              )}
              {showBackend && (
              <div className="flex flex-col gap-2.5 rounded-xl border border-zinc-800 bg-[#18181d] p-5">
                <CustomDropdown 
                  label="Backend Hosting"
                  value={config.backendPlatform}
                  onChange={(val: string) => setConfig({...config, backendPlatform: val})}
                  options={[
                    { value: "none", label: "None" },
                    { 
                      value: "render", 
                      label: "Render (Recommended)",
                      leftIcon: <PlatformIcon platform="render" />,
                      disabled: integrations && !integrations.render?.connected,
                      rightElement: integrations && !integrations.render?.connected ? <button onClick={(e) => { e.stopPropagation(); router.push('/dashboard/settings'); }} className="text-[10px] bg-[#232329] hover:bg-[#2d2d35] px-2.5 py-1 rounded text-white font-semibold border border-zinc-700 cursor-pointer">Connect</button> : null
                    },
                    { 
                      value: "railway", 
                      label: "Railway",
                      leftIcon: <PlatformIcon platform="railway" />,
                      disabled: integrations && !integrations.railway?.connected,
                      rightElement: integrations && !integrations.railway?.connected ? <button onClick={(e) => { e.stopPropagation(); router.push('/dashboard/settings'); }} className="text-[10px] bg-[#232329] hover:bg-[#2d2d35] px-2.5 py-1 rounded text-white font-semibold border border-zinc-700 cursor-pointer">Connect</button> : null
                    }
                  ]}
                />
                {config.backendPlatform !== "none" && integrations && !integrations[config.backendPlatform]?.connected && (
                  <div className="text-xs text-rose-200 font-semibold bg-rose-950/50 border border-rose-800 px-3.5 py-2.5 rounded-xl flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
                      <span className="capitalize">{config.backendPlatform} is not connected.</span>
                    </div>
                    <button onClick={(e) => { e.preventDefault(); router.push('/dashboard/settings'); }} className="underline hover:text-white whitespace-nowrap">Connect</button>
                  </div>
                )}
              </div>
              )}
            </div>
          </section>

          {/* Section 2: Build Settings */}
          <section className="rounded-2xl border border-zinc-800 bg-[#141417] overflow-hidden">
            <div className="flex items-center gap-3.5 border-b border-zinc-800 bg-[#1a1a20] px-6 py-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-zinc-700 bg-[#232329] text-zinc-200">
                <Settings className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-white tracking-tight">Build &amp; Runtime Settings</h2>
                <p className="text-sm text-zinc-400 mt-0.5">Configure root directories, build scripts, output paths, and start commands.</p>
              </div>
            </div>
            <div className={`p-6 grid gap-6 ${showFrontend && showBackend ? 'lg:grid-cols-2' : 'grid-cols-1'}`}>
              {showFrontend && (
              <div className="space-y-4 rounded-xl border border-zinc-800 bg-[#18181d] p-5">
                <div className="flex items-center justify-between border-b border-zinc-800 pb-3.5">
                  <div className="flex items-center gap-2.5">
                    <PlatformIcon platform={config.frontendPlatform} />
                    <h3 className="text-base font-bold text-white tracking-tight">Frontend Configuration</h3>
                  </div>
                  {config.frontendPlatform !== "none" && (
                    <span className="rounded-md border border-zinc-700 bg-[#232329] px-2.5 py-1 text-xs font-semibold capitalize text-zinc-100">
                      {config.frontendPlatform}
                    </span>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-bold text-zinc-400 mb-2 uppercase tracking-wider">Root Directory</label>
                  <input type="text" placeholder="e.g. client or /" value={config.frontendRoot} onChange={e => setConfig({...config, frontendRoot: e.target.value})} className="w-full rounded-xl border border-zinc-700 bg-[#101013] px-4 py-3 text-[15px] font-medium text-white transition-colors focus:border-indigo-500 focus:outline-none placeholder:text-zinc-600" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-zinc-400 mb-2 uppercase tracking-wider">Build Command</label>
                  <input type="text" placeholder="e.g. npm run build" value={config.frontendBuildCommand} onChange={e => setConfig({...config, frontendBuildCommand: e.target.value})} className="w-full rounded-xl border border-zinc-700 bg-[#101013] px-4 py-3 text-[15px] font-medium text-white transition-colors focus:border-indigo-500 focus:outline-none placeholder:text-zinc-600" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-zinc-400 mb-2 uppercase tracking-wider">Output Directory</label>
                  <input type="text" placeholder="e.g. dist" value={config.outputDirectory} onChange={e => setConfig({...config, outputDirectory: e.target.value})} className="w-full rounded-xl border border-zinc-700 bg-[#101013] px-4 py-3 text-[15px] font-medium text-white transition-colors focus:border-indigo-500 focus:outline-none placeholder:text-zinc-600" />
                </div>
              </div>
              )}

              {showBackend && (
              <div className="space-y-4 rounded-xl border border-zinc-800 bg-[#18181d] p-5">
                <div className="flex items-center justify-between border-b border-zinc-800 pb-3.5">
                  <div className="flex items-center gap-2.5">
                    <PlatformIcon platform={config.backendPlatform} />
                    <h3 className="text-base font-bold text-white tracking-tight">Backend Configuration</h3>
                  </div>
                  {config.backendPlatform !== "none" && (
                    <span className="rounded-md border border-zinc-700 bg-[#232329] px-2.5 py-1 text-xs font-semibold capitalize text-zinc-100">
                      {config.backendPlatform}
                    </span>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-bold text-zinc-400 mb-2 uppercase tracking-wider">Root Directory</label>
                  <input type="text" placeholder="e.g. server or /" value={config.backendRoot} onChange={e => setConfig({...config, backendRoot: e.target.value})} className="w-full rounded-xl border border-zinc-700 bg-[#101013] px-4 py-3 text-[15px] font-medium text-white transition-colors focus:border-indigo-500 focus:outline-none placeholder:text-zinc-600" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-zinc-400 mb-2 uppercase tracking-wider">Build/Install Command</label>
                  <input type="text" placeholder="e.g. npm install" value={config.backendBuildCommand} onChange={e => setConfig({...config, backendBuildCommand: e.target.value})} className="w-full rounded-xl border border-zinc-700 bg-[#101013] px-4 py-3 text-[15px] font-medium text-white transition-colors focus:border-indigo-500 focus:outline-none placeholder:text-zinc-600" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-zinc-400 mb-2 uppercase tracking-wider">Start Command</label>
                  <input type="text" placeholder="e.g. node app.js" value={config.backendStartCommand} onChange={e => setConfig({...config, backendStartCommand: e.target.value})} className="w-full rounded-xl border border-zinc-700 bg-[#101013] px-4 py-3 text-[15px] font-medium text-white transition-colors focus:border-indigo-500 focus:outline-none placeholder:text-zinc-600" />
                </div>
              </div>
              )}
            </div>
          </section>

          {/* Section 3: Environment Variables */}
          <section className="rounded-2xl border border-zinc-800 bg-[#141417] overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 bg-[#1a1a20] px-6 py-4">
              <div className="flex items-center gap-3.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-zinc-700 bg-[#232329] text-zinc-200">
                  <Key className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-white tracking-tight">Environment Variables</h2>
                  <p className="text-sm text-zinc-400 mt-0.5">Manage service secrets, .env file imports, and full-stack URL injection targets.</p>
                </div>
              </div>
              {!showSharedVars && (
                <button
                  onClick={() => setShowSharedVars(true)}
                  className="flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-[#232329] hover:bg-[#2d2d35] px-4 py-2 text-sm font-semibold text-zinc-100 transition-colors"
                >
                  <Plus className="h-4 w-4" /> Add Shared Variables
                </button>
              )}
            </div>
            
            <div className="p-6 space-y-5">
              {(["frontend", "backend", ...(showSharedVars ? ["shared"] : [])] as const).filter(g => (g === "frontend" && showFrontend) || (g === "backend" && showBackend) || g === "shared").map(g => {
                const group = g as "backend" | "frontend" | "shared";
                const isEditing = editingEnvs[group];
                const groupPlatform = group === "frontend" ? config.frontendPlatform : group === "backend" ? config.backendPlatform : null;
                return (
                <div key={group} className="rounded-xl border border-zinc-800 bg-[#18181d] p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-4 pb-3.5 border-b border-zinc-800">
                    <div className="flex items-center gap-2.5">
                      {groupPlatform && groupPlatform !== "none" && <PlatformIcon platform={groupPlatform} />}
                      <h3 className="text-base font-bold text-white capitalize tracking-tight">{group} Variables</h3>
                      <span className="rounded-md border border-zinc-700 bg-[#232329] px-2.5 py-0.5 text-xs font-bold text-zinc-200">
                        {config.envVariables[group]?.length || 0}
                      </span>
                    </div>
                    
                    {!isEditing ? (
                      <button onClick={() => toggleEditingEnv(group, true)} className="flex items-center gap-2 rounded-lg border border-zinc-700 bg-[#232329] hover:bg-[#2d2d35] px-4 py-2 text-sm font-semibold text-white transition-colors">
                        <Edit2 className="h-4 w-4" /> Edit Variables
                      </button>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2.5">
                        <input 
                          type="file" 
                          accept=".env,text/plain"
                          className="hidden" 
                          ref={fileInputRefs[group]} 
                          onChange={(e) => handleFileUpload(group, e)} 
                        />
                        
                        <button 
                          onClick={() => fileInputRefs[group].current?.click()} 
                          className="text-sm font-semibold flex items-center gap-1.5 rounded-lg bg-[#232329] hover:bg-[#2d2d35] text-zinc-100 border border-zinc-700 px-3.5 py-2 transition-colors"
                        >
                          <Upload className="h-4 w-4" /> Upload .env
                        </button>

                        <button onClick={() => addEnv(group)} className="text-sm font-semibold flex items-center gap-1.5 rounded-lg bg-[#232329] hover:bg-[#2d2d35] text-zinc-100 border border-zinc-700 px-3.5 py-2 transition-colors">
                          <Plus className="h-4 w-4" /> Add Variable
                        </button>
                      </div>
                    )}
                  </div>
                  
                  {config.envVariables[group]?.length === 0 ? (
                    <div className="text-center py-8 border border-zinc-800 border-dashed rounded-xl bg-[#121216] text-sm font-medium text-zinc-400">No variables configured for {group}</div>
                  ) : (
                    <div>
                      <div className="hidden lg:grid lg:grid-cols-12 gap-4 px-4 pb-2.5 text-xs font-bold uppercase tracking-wider text-zinc-400">
                        <div className="col-span-4">Variable Key</div>
                        <div className="col-span-5">Value</div>
                        <div className="col-span-3 text-right">Options</div>
                      </div>
                      <div className="space-y-2.5">
                        {config.envVariables[group].map((env: any, idx: number) => (
                          <div key={idx} className="grid grid-cols-1 lg:grid-cols-12 items-center gap-3 rounded-xl border border-zinc-800 bg-[#121216] px-4 py-3">
                            <div className="lg:col-span-4">
                              <input
                                type="text"
                                readOnly={!isEditing}
                                placeholder="KEY_NAME"
                                value={env.key}
                                onChange={e => handleEnvChange(group, idx, "key", e.target.value)}
                                className={`w-full rounded-lg border px-3 py-2 text-[15px] font-semibold text-white transition-colors outline-none ${isEditing ? 'border-zinc-700 bg-[#101013] focus:border-indigo-500' : 'border-transparent bg-transparent px-0'}`}
                              />
                            </div>
                            
                            <div className="relative lg:col-span-5 flex items-center">
                              <input 
                                type={env.showValue ? "text" : "password"} 
                                readOnly={!isEditing}
                                placeholder="Value" 
                                value={env.value} 
                                onChange={e => handleEnvChange(group, idx, "value", e.target.value)} 
                                onFocus={() => {
                                  if (isEditing) handleEnvChange(group, idx, "showValue", true);
                                }}
                                className={`w-full rounded-lg border px-3 py-2 pr-10 text-[15px] font-normal text-zinc-100 transition-colors outline-none ${isEditing ? 'border-zinc-700 bg-[#101013] focus:border-indigo-500' : 'border-transparent bg-transparent px-0'}`} 
                              />
                              <button
                                type="button"
                                onMouseDown={(e) => {
                                  e.preventDefault();
                                  handleEnvChange(group, idx, "showValue", !env.showValue);
                                }}
                                className={`absolute right-2 text-zinc-400 transition-colors hover:text-white focus:outline-none p-1 rounded-md hover:bg-[#232329] ${!isEditing && 'opacity-75 hover:opacity-100'}`}
                                tabIndex={-1}
                                title={env.showValue ? "Hide value" : "Reveal value"}
                              >
                                {env.showValue ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                              </button>
                            </div>

                            <div className="lg:col-span-3 flex flex-wrap items-center lg:justify-end gap-4 pt-1 lg:pt-0">
                              <label className="flex items-center gap-2 text-[13px] font-semibold text-zinc-300 cursor-pointer select-none">
                                <input type="checkbox" disabled={!isEditing} checked={env.isSecret} onChange={e => handleEnvChange(group, idx, "isSecret", e.target.checked)} className="rounded border-zinc-700 bg-[#101013] text-indigo-500 focus:ring-2 focus:ring-indigo-500 focus:ring-offset-black disabled:opacity-50 h-4 w-4" />
                                Secret
                              </label>
                              
                              {group === "frontend" && (
                                <label className="flex items-center gap-2 text-[13px] font-semibold text-indigo-400 cursor-pointer select-none" title="This variable will be automatically updated with the deployed Backend URL">
                                  <input type="checkbox" disabled={!isEditing} checked={env.isBackendUrlTarget} onChange={e => {
                                    if (e.target.checked) {
                                      const updated = { ...config };
                                      updated.envVariables.frontend.forEach((v: any, i: number) => {
                                        if (i !== idx) v.isBackendUrlTarget = false;
                                      });
                                      setConfig(updated);
                                    }
                                    handleEnvChange(group, idx, "isBackendUrlTarget", e.target.checked);
                                  }} className="rounded-full border-indigo-700 bg-[#101013] text-indigo-500 focus:ring-2 focus:ring-indigo-500 focus:ring-offset-black disabled:opacity-50 h-4 w-4" />
                                  Backend URL Target
                                </label>
                              )}

                              {group === "backend" && (
                                <label className="flex items-center gap-2 text-[13px] font-semibold text-emerald-400 cursor-pointer select-none" title="This variable will be automatically updated with the deployed Frontend URL">
                                  <input type="checkbox" disabled={!isEditing} checked={env.isFrontendUrlTarget} onChange={e => {
                                    if (e.target.checked) {
                                      const updated = { ...config };
                                      updated.envVariables.backend.forEach((v: any, i: number) => {
                                        if (i !== idx) v.isFrontendUrlTarget = false;
                                      });
                                      setConfig(updated);
                                    }
                                    handleEnvChange(group, idx, "isFrontendUrlTarget", e.target.checked);
                                  }} className="rounded-full border-emerald-700 bg-[#101013] text-emerald-500 focus:ring-2 focus:ring-emerald-500 focus:ring-offset-black disabled:opacity-50 h-4 w-4" />
                                  Frontend URL Target
                                </label>
                              )}

                              {isEditing && (
                                <button onClick={() => removeEnv(group, idx)} className="p-1.5 text-zinc-400 hover:text-rose-400 hover:bg-rose-950/50 rounded-lg transition-colors" title="Remove variable">
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  
                  {isEditing && (
                    <div className="mt-4 flex justify-end gap-2.5 border-t border-zinc-800 pt-4">
                      <button onClick={() => { toggleEditingEnv(group, false); fetchProject(true); }} className="px-4 py-2 text-sm font-semibold text-zinc-300 transition-colors hover:text-white hover:bg-[#232329] border border-zinc-700 rounded-lg">Cancel</button>
                      <button onClick={async () => { await handleSave(); toggleEditingEnv(group, false); }} className="rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white px-5 py-2 text-sm font-semibold transition-colors flex items-center gap-1.5">
                        {saving && <Loader2 className="h-4 w-4 animate-spin" />} Save {group} Variables
                      </button>
                    </div>
                  )}
                </div>
                );
              })}
            </div>
          </section>

          {/* Action Buttons at bottom */}
          <div className="mt-6 flex flex-col sm:flex-row items-center justify-end gap-3 border-t border-zinc-800 pt-6">
            <button
              onClick={() => router.push(`/dashboard/projects/${projectId}/deploy`)}
              className="w-full sm:w-auto rounded-lg border border-zinc-700 bg-[#141417] hover:bg-[#232329] px-6 py-3 text-sm font-semibold text-zinc-200 transition-colors"
            >
              Cancel &amp; View Deployments
            </button>
            <button 
              onClick={handleSave}
              disabled={saving}
              className="w-full sm:w-auto flex items-center justify-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white px-7 py-3 text-sm font-semibold transition-colors disabled:opacity-50 disabled:pointer-events-none"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Save Configuration
            </button>
          </div>

        </div>
      </div>
    </div>
  );
}
