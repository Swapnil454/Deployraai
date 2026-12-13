"use client";

import React, { useEffect, useState } from "react";
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  FileText,
  KeyRound,
  Link2,
  Loader2,
  Lock,
  RefreshCw,
  Rocket,
  SlidersHorizontal,
  X,
} from "lucide-react";
import {
  EnvScope,
  EnvTargetEnvironment,
  EnvVariableItem,
  ProjectCapabilities,
  formatEnvironmentsLabel,
  formatEnvTimestamp,
  parseDotEnvText,
} from "./types";

const SCOPE_OPTIONS: { id: EnvScope; label: string; desc: string }[] = [
  { id: "frontend", label: "Frontend", desc: "Client build & browser runtime" },
  { id: "backend", label: "Backend", desc: "Server API runtime" },
  { id: "shared", label: "Shared", desc: "Both frontend & backend" },
];

const ENV_OPTIONS: { id: EnvTargetEnvironment; label: string }[] = [
  { id: "production", label: "Production" },
  { id: "preview", label: "Preview" },
  { id: "development", label: "Development" },
];

interface EnvEditorModalProps {
  isOpen: boolean;
  mode: "add" | "edit";
  projectId: string;
  projectName: string;
  capabilities?: ProjectCapabilities;
  initialVariable?: EnvVariableItem | null;
  initialScope?: EnvScope;
  onClose: () => void;
  onSaved: (opts?: { redeployed?: boolean; deploymentId?: string; message?: string }) => void;
}

export function EnvEditorModal({
  isOpen,
  mode,
  projectId,
  projectName,
  capabilities,
  initialVariable,
  initialScope = "frontend",
  onClose,
  onSaved,
}: EnvEditorModalProps) {
  const [addTab, setAddTab] = useState<"single" | "bulk">("single");
  const [keyName, setKeyName] = useState("");
  const [valueInput, setValueInput] = useState("");
  const [showValue, setShowValue] = useState(false);
  const [loadingExistingValue, setLoadingExistingValue] = useState(false);
  const [valueLoaded, setValueLoaded] = useState(false);

  const [scope, setScope] = useState<EnvScope>(initialScope);
  const [environments, setEnvironments] = useState<EnvTargetEnvironment[]>(["production"]);
  const [isSecret, setIsSecret] = useState(true);
  const [isBackendUrlTarget, setIsBackendUrlTarget] = useState(false);
  const [isFrontendUrlTarget, setIsFrontendUrlTarget] = useState(false);
  const [syncToProvider, setSyncToProvider] = useState(true);

  const [bulkText, setBulkText] = useState("");
  const [overwriteExisting, setOverwriteExisting] = useState(true);

  const [submitting, setSubmitting] = useState(false);
  const [submittingAction, setSubmittingAction] = useState<"save" | "redeploy" | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setSubmitting(false);
    setSubmittingAction(null);

    if (mode === "edit" && initialVariable) {
      setAddTab("single");
      setKeyName(initialVariable.key);
      setScope(initialVariable.scope);
      setEnvironments(
        Array.isArray(initialVariable.environments) && initialVariable.environments.length > 0
          ? initialVariable.environments
          : ["production"]
      );
      setIsSecret(initialVariable.isSecret !== false);
      setIsBackendUrlTarget(Boolean(initialVariable.isBackendUrlTarget));
      setIsFrontendUrlTarget(Boolean(initialVariable.isFrontendUrlTarget));
      setValueInput("");
      setValueLoaded(false);
      setShowValue(false);
    } else {
      setAddTab("single");
      setKeyName("");
      setValueInput("");
      setValueLoaded(true);
      setShowValue(true);
      setScope(initialScope);
      setEnvironments(["production"]);
      setIsSecret(true);
      setIsBackendUrlTarget(false);
      setIsFrontendUrlTarget(false);
      setBulkText("");
    }
  }, [isOpen, mode, initialVariable, initialScope]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !submitting) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, submitting, onClose]);

  if (!isOpen) return null;

  const canSyncTarget =
    (scope === "frontend" && capabilities?.canSyncFrontend) ||
    (scope === "backend" && capabilities?.canSyncBackend) ||
    (scope === "shared" && (capabilities?.canSyncFrontend || capabilities?.canSyncBackend));

  const toggleEnvironment = (env: EnvTargetEnvironment) => {
    setEnvironments((prev) => {
      if (prev.includes(env)) {
        return prev.length > 1 ? prev.filter((item) => item !== env) : prev;
      }
      return [...prev, env];
    });
  };

  const handleLoadCurrentValue = async () => {
    if (!initialVariable) return;
    setLoadingExistingValue(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || ""}/api/environments/${projectId}/reveal`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ key: initialVariable.key, scope: initialVariable.scope }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load current value");
      setValueInput(data.value || "");
      setValueLoaded(true);
      setShowValue(true);
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setLoadingExistingValue(false);
    }
  };

  const parsedBulkVars = parseDotEnvText(bulkText);

  const handleSubmit = async (triggerRedeployAfter: boolean) => {
    setErrorMsg(null);
    setSubmitting(true);
    setSubmittingAction(triggerRedeployAfter ? "redeploy" : "save");

    try {
      const baseUrl = process.env.NEXT_PUBLIC_API_URL || "";

      if (mode === "add" && addTab === "bulk") {
        if (parsedBulkVars.length === 0) {
          throw new Error("Paste at least one valid KEY=value line to import.");
        }
        const payload = {
          overwriteExisting,
          syncToProvider: triggerRedeployAfter ? false : syncToProvider,
          variables: parsedBulkVars.map((v) => ({
            key: v.key,
            value: v.value,
            scope,
            environments,
            isSecret,
          })),
        };
        const res = await fetch(`${baseUrl}/api/environments/${projectId}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to import variables");
      } else if (mode === "add") {
        const cleanKey = keyName.trim();
        if (!cleanKey) throw new Error("Variable key is required.");
        if (!valueInput) throw new Error("Variable value is required.");

        const res = await fetch(`${baseUrl}/api/environments/${projectId}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            key: cleanKey,
            value: valueInput,
            scope,
            environments,
            isSecret,
            isBackendUrlTarget,
            isFrontendUrlTarget,
            syncToProvider: triggerRedeployAfter ? false : syncToProvider,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to add variable");
      } else if (mode === "edit" && initialVariable) {
        const cleanKey = keyName.trim();
        if (!cleanKey) throw new Error("Variable key is required.");

        const res = await fetch(`${baseUrl}/api/environments/${projectId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            originalKey: initialVariable.key,
            originalScope: initialVariable.scope,
            key: cleanKey,
            value: valueInput ? valueInput : undefined,
            scope,
            environments,
            isSecret,
            isBackendUrlTarget,
            isFrontendUrlTarget,
            syncToProvider: triggerRedeployAfter ? false : syncToProvider,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to update variable");
      }

      if (triggerRedeployAfter) {
        const redeployTarget = scope === "shared" ? "all" : scope;
        const redeployRes = await fetch(`${baseUrl}/api/environments/${projectId}/redeploy`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ target: redeployTarget }),
        });
        const redeployData = await redeployRes.json();
        if (!redeployRes.ok) {
          throw new Error(redeployData.error || "Variable saved, but redeploy failed");
        }
        onSaved({
          redeployed: true,
          deploymentId: redeployData.deploymentId,
          message: "Saved variable and triggered redeployment.",
        });
      } else {
        onSaved({
          redeployed: false,
          message: mode === "add" ? "Environment variable saved." : "Environment variable updated.",
        });
      }
      onClose();
    } catch (err: any) {
      setErrorMsg(err.message || "Operation failed");
    } finally {
      setSubmitting(false);
      setSubmittingAction(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 px-4 py-4 font-sans"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div className="w-full max-w-[720px] rounded-xl border border-zinc-800 bg-[#0b0b0e] shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Top Modal Header */}
        <div className="flex items-center justify-between border-b border-zinc-800 px-6 py-4 bg-[#111115] shrink-0">
          <div>
            <h2 className="text-[18px] font-semibold text-white tracking-tight">
              {mode === "add" ? "Add Environment Variable" : `Edit ${initialVariable?.key}`}
            </h2>
            <p className="text-[13.5px] text-zinc-400 mt-0.5">
              Project: <span className="text-zinc-200 font-medium">{projectName}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="h-8 w-8 rounded-lg border border-zinc-800 bg-[#18181f] hover:bg-[#23232c] text-zinc-400 hover:text-white flex items-center justify-center transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Underline Tabs (matches page navigation style) */}
        {mode === "add" && (
          <div className="border-b border-zinc-800 px-6 bg-[#0d0d11] flex items-center gap-6 shrink-0">
            <button
              type="button"
              onClick={() => setAddTab("single")}
              className={`py-3 text-[14px] font-medium border-b-2 transition-colors ${
                addTab === "single"
                  ? "border-white text-white"
                  : "border-transparent text-zinc-400 hover:text-zinc-200"
              }`}
            >
              Single Variable
            </button>
            <button
              type="button"
              onClick={() => setAddTab("bulk")}
              className={`py-3 text-[14px] font-medium border-b-2 flex items-center gap-1.5 transition-colors ${
                addTab === "bulk"
                  ? "border-white text-white"
                  : "border-transparent text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              Paste .env
            </button>
          </div>
        )}

        {/* Body */}
        <div className="px-6 py-5 space-y-5 overflow-y-auto sidebar-scrollbar">
          {errorMsg && (
            <div className="rounded-lg border border-red-900/80 bg-red-950/50 px-4 py-2.5 text-[13.5px] text-red-200">
              {errorMsg}
            </div>
          )}

          {addTab === "bulk" && mode === "add" ? (
            <div className="space-y-3">
              <div>
                <label className="block text-[14px] font-medium text-zinc-200 mb-2">
                  Paste .env contents
                </label>
                <textarea
                  rows={6}
                  value={bulkText}
                  onChange={(e) => setBulkText(e.target.value)}
                  placeholder={"DATABASE_URL=postgres://...\nNEXT_PUBLIC_API_URL=https://api.example.com\nJWT_SECRET=\"super_secret\""}
                  className="w-full rounded-lg border border-zinc-800 bg-[#141418] px-3.5 py-2.5 text-[14px] text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-500 transition-colors"
                />
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[13px] text-zinc-400">
                  <span>
                    Detected <strong className="text-white">{parsedBulkVars.length}</strong> valid variable
                    {parsedBulkVars.length === 1 ? "" : "s"}
                  </span>
                  <label className="flex items-center gap-2 cursor-pointer text-zinc-300">
                    <input
                      type="checkbox"
                      checked={overwriteExisting}
                      onChange={(e) => setOverwriteExisting(e.target.checked)}
                      className="rounded border-zinc-700 bg-[#141418]"
                    />
                    Overwrite existing keys in same scope
                  </label>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Key */}
              <div>
                <label className="block text-[14px] font-medium text-zinc-200 mb-1.5">Key</label>
                <input
                  type="text"
                  value={keyName}
                  onChange={(e) => setKeyName(e.target.value.replace(/\s+/g, "_"))}
                  placeholder="e.g. NEXT_PUBLIC_API_URL or JWT_SECRET"
                  className="w-full h-11 rounded-lg border border-zinc-800 bg-[#141418] px-3.5 text-[14.5px] text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-500 transition-colors"
                />
              </div>

              {/* Value */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-[14px] font-medium text-zinc-200">
                    Value{" "}
                    {mode === "edit" && !valueLoaded && (
                      <span className="text-zinc-500 font-normal">(leave empty to keep existing)</span>
                    )}
                  </label>
                  <div className="flex items-center gap-2.5">
                    {mode === "edit" && !valueLoaded && (
                      <button
                        type="button"
                        onClick={handleLoadCurrentValue}
                        disabled={loadingExistingValue}
                        className="text-[12.5px] font-medium text-zinc-200 hover:text-white px-2.5 py-1 rounded-md border border-zinc-700 bg-[#18181f] flex items-center gap-1.5 transition-colors"
                      >
                        {loadingExistingValue ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Eye className="h-3 w-3" />
                        )}
                        Load Current Value
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowValue((v) => !v)}
                      className="text-[13px] font-medium text-zinc-300 hover:text-white flex items-center gap-1.5 transition-colors"
                    >
                      {showValue ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      {showValue ? "Hide" : "Show"}
                    </button>
                  </div>
                </div>
                {showValue ? (
                  <textarea
                    rows={2}
                    value={valueInput}
                    onChange={(e) => setValueInput(e.target.value)}
                    placeholder={
                      mode === "edit"
                        ? "Enter new value or leave empty to keep existing"
                        : "Enter variable value..."
                    }
                    className="w-full rounded-lg border border-zinc-800 bg-[#141418] px-3.5 py-2.5 text-[14.5px] text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-500 transition-colors"
                  />
                ) : (
                  <input
                    type="password"
                    value={valueInput}
                    onChange={(e) => setValueInput(e.target.value)}
                    placeholder={
                      mode === "edit"
                        ? "•••••••••••• (unchanged unless modified)"
                        : "Enter variable value..."
                    }
                    className="w-full h-11 rounded-lg border border-zinc-800 bg-[#141418] px-3.5 text-[14.5px] text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-500 transition-colors"
                  />
                )}
              </div>
            </div>
          )}

          {/* Service Scope */}
          <div>
            <label className="block text-[14px] font-medium text-zinc-200 mb-2">Service Scope</label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {SCOPE_OPTIONS.map((opt) => {
                const active = scope === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setScope(opt.id)}
                    className={`rounded-lg border px-3.5 py-3 text-left transition-colors ${
                      active
                        ? "border-zinc-400 bg-[#1b1b23] text-white"
                        : "border-zinc-800 bg-[#141418] text-zinc-300 hover:border-zinc-700 hover:bg-[#17171d]"
                    }`}
                  >
                    <div className="text-[14px] font-semibold flex items-center justify-between">
                      <span>{opt.label}</span>
                      {active && <Check className="h-3.5 w-3.5 text-white shrink-0" />}
                    </div>
                    <div className="text-[12.5px] text-zinc-400 mt-0.5 leading-snug">{opt.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Environments & Variable Type */}
          <div className="grid grid-cols-1 sm:grid-cols-[1.45fr_1fr] gap-4">
            <div>
              <label className="block text-[14px] font-medium text-zinc-200 mb-2">Environments</label>
              <div className="flex flex-wrap sm:flex-nowrap gap-2">
                {ENV_OPTIONS.map((env) => {
                  const active = environments.includes(env.id);
                  return (
                    <button
                      key={env.id}
                      type="button"
                      onClick={() => toggleEnvironment(env.id)}
                      className={`h-10 px-3 rounded-lg border text-[13.5px] font-medium flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors flex-1 ${
                        active
                          ? "border-zinc-400 bg-[#1b1b23] text-white"
                          : "border-zinc-800 bg-[#141418] text-zinc-400 hover:text-zinc-200 hover:border-zinc-700"
                      }`}
                    >
                      {active && <Check className="h-3.5 w-3.5 text-emerald-400 shrink-0" />}
                      <span>{env.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-[14px] font-medium text-zinc-200 mb-2">Variable Type</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setIsSecret(true)}
                  className={`h-10 px-3 rounded-lg border text-[13.5px] font-medium flex items-center justify-center gap-2 transition-colors ${
                    isSecret
                      ? "border-zinc-400 bg-[#1b1b23] text-white"
                      : "border-zinc-800 bg-[#141418] text-zinc-400 hover:text-zinc-200 hover:border-zinc-700"
                  }`}
                >
                  <Lock className="h-3.5 w-3.5 shrink-0" />
                  <span>Secret</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsSecret(false)}
                  className={`h-10 px-3 rounded-lg border text-[13.5px] font-medium flex items-center justify-center gap-2 transition-colors ${
                    !isSecret
                      ? "border-zinc-400 bg-[#1b1b23] text-white"
                      : "border-zinc-800 bg-[#141418] text-zinc-400 hover:text-zinc-200 hover:border-zinc-700"
                  }`}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
                  <span>Config</span>
                </button>
              </div>
            </div>
          </div>

          {/* Dynamic URL Injection + Provider Sync */}
          <div className="rounded-lg border border-zinc-800 bg-[#121216] p-3.5 space-y-2.5">
            {addTab === "single" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsBackendUrlTarget((v) => !v)}
                  className={`flex items-center gap-2.5 rounded-lg border px-3 py-2 text-left text-[13px] transition-colors ${
                    isBackendUrlTarget
                      ? "border-zinc-500 bg-[#1b1b23] text-white"
                      : "border-zinc-800 bg-[#15151a] text-zinc-300 hover:border-zinc-700"
                  }`}
                >
                  <Link2 className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                  <span className="truncate">Auto-inject Backend URL</span>
                  {isBackendUrlTarget && <Check className="h-3.5 w-3.5 text-emerald-400 ml-auto shrink-0" />}
                </button>

                <button
                  type="button"
                  onClick={() => setIsFrontendUrlTarget((v) => !v)}
                  className={`flex items-center gap-2.5 rounded-lg border px-3 py-2 text-left text-[13px] transition-colors ${
                    isFrontendUrlTarget
                      ? "border-zinc-500 bg-[#1b1b23] text-white"
                      : "border-zinc-800 bg-[#15151a] text-zinc-300 hover:border-zinc-700"
                  }`}
                >
                  <Link2 className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                  <span className="truncate">Auto-inject Frontend URL</span>
                  {isFrontendUrlTarget && <Check className="h-3.5 w-3.5 text-emerald-400 ml-auto shrink-0" />}
                </button>
              </div>
            )}

            {canSyncTarget && (
              <label className="flex items-center gap-2.5 text-[13.5px] text-zinc-300 cursor-pointer pt-0.5">
                <input
                  type="checkbox"
                  checked={syncToProvider}
                  onChange={(e) => setSyncToProvider(e.target.checked)}
                  className="rounded border-zinc-600 bg-[#18181f]"
                />
                Push variable changes directly to live hosting provider on save
              </label>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800 px-6 py-4 bg-[#111115] shrink-0">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="h-10 px-4 rounded-lg border border-zinc-700 bg-[#18181f] hover:bg-[#22222b] text-[14px] font-medium text-zinc-200 transition-colors"
          >
            Cancel
          </button>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => handleSubmit(false)}
              disabled={submitting}
              className="h-10 px-4 rounded-lg border border-zinc-600 bg-[#1c1c24] hover:bg-[#262631] text-[14px] font-semibold text-white flex items-center gap-2 transition-colors disabled:opacity-50"
            >
              {submittingAction === "save" && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Save
            </button>
            <button
              type="button"
              onClick={() => handleSubmit(true)}
              disabled={submitting || (!capabilities?.hasFrontendService && !capabilities?.hasBackendService)}
              title={
                !capabilities?.hasFrontendService && !capabilities?.hasBackendService
                  ? "Configure a deployment platform first to enable redeployment"
                  : "Save and trigger service redeployment"
              }
              className="h-10 px-4 rounded-lg bg-white hover:bg-zinc-200 text-[14px] font-semibold text-black flex items-center gap-2 transition-colors disabled:opacity-50"
            >
              {submittingAction === "redeploy" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Rocket className="h-3.5 w-3.5" />
              )}
              Save &amp; Redeploy
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

interface EnvViewModalProps {
  isOpen: boolean;
  projectId: string;
  projectName: string;
  variable: EnvVariableItem | null;
  onClose: () => void;
  onEdit: (v: EnvVariableItem) => void;
  onRedeploy: (scope: EnvScope) => void;
}

export function EnvViewModal({
  isOpen,
  projectId,
  projectName,
  variable,
  onClose,
  onEdit,
  onRedeploy,
}: EnvViewModalProps) {
  const [revealedValue, setRevealedValue] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !variable) return;
    setRevealedValue(null);
    setErrorMsg(null);
    setCopied(false);

    let cancelled = false;
    setLoading(true);
    fetch(`${process.env.NEXT_PUBLIC_API_URL || ""}/api/environments/${projectId}/reveal`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ key: variable.key, scope: variable.scope }),
    })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to decrypt value");
        if (!cancelled) setRevealedValue(data.value);
      })
      .catch((err) => {
        if (!cancelled) setErrorMsg(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, projectId, variable]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !variable) return null;

  const handleCopy = async () => {
    if (revealedValue === null) return;
    await navigator.clipboard.writeText(revealedValue);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 px-4 font-sans"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl rounded-xl border border-zinc-800 bg-[#0b0b0e] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-zinc-800 px-6 py-4 bg-[#111115]">
          <div className="flex items-center gap-2.5 min-w-0">
            <KeyRound className="h-4 w-4 text-zinc-300 shrink-0" />
            <h2 className="text-[17px] font-semibold text-white truncate">{variable.key}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-8 w-8 rounded-lg border border-zinc-800 bg-[#18181f] hover:bg-[#23232c] text-zinc-400 hover:text-white flex items-center justify-center"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div className="grid grid-cols-2 gap-3 text-[13.5px]">
            <div className="rounded-lg border border-zinc-800 bg-[#141418] p-3.5">
              <div className="text-zinc-500 text-[12px]">Project</div>
              <div className="text-zinc-100 font-medium mt-0.5 truncate">{projectName}</div>
            </div>
            <div className="rounded-lg border border-zinc-800 bg-[#141418] p-3.5">
              <div className="text-zinc-500 text-[12px]">Scope &amp; Type</div>
              <div className="text-zinc-100 font-medium mt-0.5 capitalize">
                {variable.scope} · {variable.isSecret ? "Secret" : "Config"}
              </div>
            </div>
            <div className="rounded-lg border border-zinc-800 bg-[#141418] p-3.5">
              <div className="text-zinc-500 text-[12px]">Environments</div>
              <div className="text-zinc-100 font-medium mt-0.5">{formatEnvironmentsLabel(variable.environments)}</div>
            </div>
            <div className="rounded-lg border border-zinc-800 bg-[#141418] p-3.5">
              <div className="text-zinc-500 text-[12px]">Last Change</div>
              <div className="text-zinc-100 font-medium mt-0.5">
                {formatEnvTimestamp(variable.updatedAt, variable.createdAt)}
              </div>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[14px] font-medium text-zinc-200">Decrypted Value</span>
              <button
                type="button"
                onClick={handleCopy}
                disabled={revealedValue === null}
                className="text-[13px] font-medium text-zinc-300 hover:text-white flex items-center gap-1.5 disabled:opacity-40"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? "Copied" : "Copy"}
              </button>
            </div>

            <div className="rounded-lg border border-zinc-800 bg-[#141418] p-3.5 min-h-[76px] text-[14.5px] text-zinc-100 break-all">
              {loading ? (
                <div className="flex items-center gap-2 text-zinc-400">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Decrypting...
                </div>
              ) : errorMsg ? (
                <span className="text-red-300">{errorMsg}</span>
              ) : (
                revealedValue
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-zinc-800 px-6 py-4 bg-[#111115]">
          <button
            type="button"
            onClick={() => {
              onClose();
              onRedeploy(variable.scope);
            }}
            className="h-10 px-4 rounded-lg border border-zinc-700 bg-[#18181f] hover:bg-[#22222b] text-[13.5px] font-medium text-zinc-100 flex items-center gap-2"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Redeploy {variable.scope === "shared" ? "Services" : variable.scope}
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              onEdit(variable);
            }}
            className="h-10 px-4 rounded-lg bg-white hover:bg-zinc-200 text-[14px] font-semibold text-black"
          >
            Edit Variable
          </button>
        </div>
      </div>
    </div>
  );
}

interface EnvRedeployModalProps {
  isOpen: boolean;
  projectId: string;
  projectName: string;
  capabilities?: ProjectCapabilities;
  defaultTarget?: "frontend" | "backend" | "all";
  onClose: () => void;
  onRedeployStarted: (deploymentId?: string, message?: string) => void;
}

export function EnvRedeployModal({
  isOpen,
  projectId,
  projectName,
  capabilities,
  defaultTarget = "all",
  onClose,
  onRedeployStarted,
}: EnvRedeployModalProps) {
  const [target, setTarget] = useState<"frontend" | "backend" | "all">(defaultTarget);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    if (defaultTarget === "frontend" && capabilities?.hasFrontendService) setTarget("frontend");
    else if (defaultTarget === "backend" && capabilities?.hasBackendService) setTarget("backend");
    else if (capabilities?.hasFrontendService && capabilities?.hasBackendService) setTarget("all");
    else if (capabilities?.hasFrontendService) setTarget("frontend");
    else if (capabilities?.hasBackendService) setTarget("backend");
    else setTarget("all");
  }, [isOpen, defaultTarget, capabilities]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !loading) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, loading, onClose]);

  if (!isOpen) return null;

  const hasFe = Boolean(capabilities?.hasFrontendService);
  const hasBe = Boolean(capabilities?.hasBackendService);

  const handleConfirm = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || ""}/api/environments/${projectId}/redeploy`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ target }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to start redeployment");
      onRedeployStarted(data.deploymentId, `Redeployment started for ${projectName}`);
      onClose();
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 px-4 font-sans"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !loading) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-xl border border-zinc-800 bg-[#0b0b0e] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-zinc-800 px-6 py-4 bg-[#111115]">
          <h2 className="text-[17px] font-semibold text-white">Sync &amp; Redeploy Services</h2>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="h-8 w-8 rounded-lg border border-zinc-800 bg-[#18181f] hover:bg-[#23232c] text-zinc-400 hover:text-white flex items-center justify-center"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <p className="text-[14px] text-zinc-300 leading-relaxed">
            Push latest encrypted environment variables for <span className="font-semibold text-white">{projectName}</span> and trigger a new build so changes take effect immediately.
          </p>

          {errorMsg && (
            <div className="rounded-lg border border-red-900/80 bg-red-950/50 px-3.5 py-2.5 text-[13.5px] text-red-200">
              {errorMsg}
            </div>
          )}

          <div className="space-y-2.5">
            {hasFe && hasBe && (
              <button
                type="button"
                onClick={() => setTarget("all")}
                className={`w-full rounded-lg border px-4 py-3 text-left transition-colors ${
                  target === "all"
                    ? "border-zinc-400 bg-[#1b1b23] text-white"
                    : "border-zinc-800 bg-[#141418] text-zinc-300 hover:border-zinc-700"
                }`}
              >
                <div className="text-[14.5px] font-semibold">Full Stack (Frontend + Backend)</div>
                <div className="text-[12.5px] text-zinc-400 mt-0.5 capitalize">
                  Syncs {capabilities?.frontendPlatform} &amp; {capabilities?.backendPlatform}
                </div>
              </button>
            )}

            {hasFe && (
              <button
                type="button"
                onClick={() => setTarget("frontend")}
                className={`w-full rounded-lg border px-4 py-3 text-left transition-colors ${
                  target === "frontend"
                    ? "border-zinc-400 bg-[#1b1b23] text-white"
                    : "border-zinc-800 bg-[#141418] text-zinc-300 hover:border-zinc-700"
                }`}
              >
                <div className="text-[14.5px] font-semibold">Frontend Only</div>
                <div className="text-[12.5px] text-zinc-400 mt-0.5 capitalize">Platform: {capabilities?.frontendPlatform}</div>
              </button>
            )}

            {hasBe && (
              <button
                type="button"
                onClick={() => setTarget("backend")}
                className={`w-full rounded-lg border px-4 py-3 text-left transition-colors ${
                  target === "backend"
                    ? "border-zinc-400 bg-[#1b1b23] text-white"
                    : "border-zinc-800 bg-[#141418] text-zinc-300 hover:border-zinc-700"
                }`}
              >
                <div className="text-[14.5px] font-semibold">Backend Only</div>
                <div className="text-[12.5px] text-zinc-400 mt-0.5 capitalize">Platform: {capabilities?.backendPlatform}</div>
              </button>
            )}

            {!hasFe && !hasBe && (
              <div className="rounded-lg border border-zinc-800 bg-[#141418] px-4 py-3 text-[13.5px] text-zinc-400">
                No hosting platform configured on this project yet. Configure deployment platforms first.
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-zinc-800 px-6 py-4 bg-[#111115]">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="h-10 px-4 rounded-lg border border-zinc-700 bg-[#18181f] hover:bg-[#22222b] text-[14px] font-medium text-zinc-200"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={loading || (!hasFe && !hasBe)}
            className="h-10 px-4 rounded-lg bg-white hover:bg-zinc-200 text-[14px] font-semibold text-black flex items-center gap-2 disabled:opacity-50"
          >
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Rocket className="h-3.5 w-3.5" />}
            Trigger Redeploy
          </button>
        </div>
      </div>
    </div>
  );
}
