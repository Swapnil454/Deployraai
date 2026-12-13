"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Check,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  MoreHorizontal,
  RefreshCw,
  Rocket,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import {
  EnvScope,
  EnvVariableItem,
  formatEnvironmentsLabel,
  formatEnvTimestamp,
} from "./types";

interface EnvVariableRowProps {
  projectId: string;
  variable: EnvVariableItem;
  showScopeBadge?: boolean;
  onViewModal: (v: EnvVariableItem) => void;
  onEdit: (v: EnvVariableItem) => void;
  onDelete: (v: EnvVariableItem) => void;
  onSync: (scope: EnvScope) => void;
  onRedeploy: (scope: EnvScope) => void;
}

const SCOPE_STYLES: Record<EnvScope, string> = {
  frontend: "bg-[#1a1f2c] text-zinc-200 border-zinc-700",
  backend: "bg-[#1c1a28] text-zinc-200 border-zinc-700",
  shared: "bg-[#16221e] text-zinc-200 border-zinc-700",
};

export function EnvVariableRow({
  projectId,
  variable,
  showScopeBadge = true,
  onViewModal,
  onEdit,
  onDelete,
  onSync,
  onRedeploy,
}: EnvVariableRowProps) {
  const [revealedValue, setRevealedValue] = useState<string | null>(null);
  const [isRevealing, setIsRevealing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setRevealedValue(null);
    setConfirmingDelete(false);
  }, [variable.key, variable.scope, variable.updatedAt]);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
        setConfirmingDelete(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMenuOpen(false);
        setConfirmingDelete(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [menuOpen]);

  const fetchDecryptedValue = async (): Promise<string | null> => {
    if (revealedValue !== null) return revealedValue;
    setIsRevealing(true);
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || ""}/api/environments/${projectId}/reveal`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ key: variable.key, scope: variable.scope }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to decrypt");
      setRevealedValue(data.value ?? "");
      return data.value ?? "";
    } catch (err) {
      console.error("Reveal error:", err);
      return null;
    } finally {
      setIsRevealing(false);
    }
  };

  const handleToggleReveal = async () => {
    if (revealedValue !== null) {
      setRevealedValue(null);
      return;
    }
    await fetchDecryptedValue();
  };

  const handleCopy = async () => {
    const val = await fetchDecryptedValue();
    if (val === null) return;
    await navigator.clipboard.writeText(val);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(240px,1.55fr)_minmax(180px,1.15fr)_minmax(160px,1fr)_100px_135px_84px] items-center gap-3.5 px-5 py-4 border-t border-zinc-800 bg-[#111115] hover:bg-[#17171d] transition-colors font-sans">
      {/* Key + Compact Scope Pill */}
      <div className="flex items-center gap-3 min-w-0">
        <div className="h-8 w-8 rounded-lg border border-zinc-800 bg-[#18181f] flex items-center justify-center shrink-0">
          {variable.isSecret ? (
            <Lock className="h-4 w-4 text-zinc-300" />
          ) : (
            <SlidersHorizontal className="h-4 w-4 text-zinc-300" />
          )}
        </div>
        <div className="min-w-0 flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => onViewModal(variable)}
            className="text-[14.5px] font-medium text-zinc-100 hover:text-white truncate text-left tracking-normal"
            title={`${variable.key} — click to view details`}
          >
            {variable.key}
          </button>
          {showScopeBadge && (
            <span
              className={`px-2 py-0.5 rounded-md border text-[11.5px] font-medium capitalize shrink-0 ${
                SCOPE_STYLES[variable.scope]
              }`}
            >
              {variable.scope}
            </span>
          )}
        </div>
      </div>

      {/* Inline View / Copy */}
      <div className="flex items-center gap-1.5 min-w-0">
        <div className="flex-1 min-w-0 h-8 flex items-center rounded-lg border border-zinc-800 bg-[#16161c] px-3 text-[13.5px] text-zinc-200 truncate">
          {revealedValue !== null ? (
            <span className="text-white select-all truncate">{revealedValue}</span>
          ) : (
            <span className="text-zinc-500 tracking-[0.16em] select-none">••••••••••</span>
          )}
        </div>
        <button
          type="button"
          onClick={handleToggleReveal}
          disabled={isRevealing}
          title={revealedValue !== null ? "Hide value" : "View value"}
          className="h-8 w-8 rounded-lg border border-zinc-800 bg-[#18181f] hover:bg-[#22222b] text-zinc-300 hover:text-white flex items-center justify-center shrink-0 transition-colors"
        >
          {isRevealing ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : revealedValue !== null ? (
            <EyeOff className="h-3.5 w-3.5" />
          ) : (
            <Eye className="h-3.5 w-3.5" />
          )}
        </button>
        <button
          type="button"
          onClick={handleCopy}
          title="Copy value"
          className="h-8 w-8 rounded-lg border border-zinc-800 bg-[#18181f] hover:bg-[#22222b] text-zinc-300 hover:text-white flex items-center justify-center shrink-0 transition-colors"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
        </button>
      </div>

      {/* Environments */}
      <div className="text-[14px] text-zinc-300 truncate" title={formatEnvironmentsLabel(variable.environments)}>
        {formatEnvironmentsLabel(variable.environments)}
      </div>

      {/* Type */}
      <div className="flex items-center gap-1.5 text-[14px] text-zinc-300">
        {variable.isSecret ? (
          <>
            <Lock className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
            <span>Secret</span>
          </>
        ) : (
          <span>Config</span>
        )}
      </div>

      {/* Timestamp */}
      <div className="text-[14px] text-zinc-400 truncate">
        {formatEnvTimestamp(variable.updatedAt, variable.createdAt)}
      </div>

      {/* Actions */}
      <div className="flex items-center justify-end gap-1 relative" ref={menuRef}>
        <button
          type="button"
          onClick={() => onEdit(variable)}
          title="Edit variable"
          className="h-8 w-8 rounded-lg border border-zinc-800 bg-[#18181f] hover:bg-[#24242e] text-zinc-300 hover:text-white flex items-center justify-center transition-colors"
        >
          <Edit3 className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => {
            setMenuOpen((o) => !o);
            setConfirmingDelete(false);
          }}
          title="More actions"
          className="h-8 w-8 rounded-lg border border-zinc-800 bg-[#18181f] hover:bg-[#24242e] text-zinc-300 hover:text-white flex items-center justify-center transition-colors"
        >
          <MoreHorizontal className="h-4 w-4" />
        </button>

        {menuOpen && (
          <div className="absolute right-0 top-[calc(100%+6px)] w-56 rounded-xl border border-zinc-700 bg-[#18181f] shadow-2xl py-1.5 z-40">
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onViewModal(variable);
              }}
              className="w-full px-3.5 py-2.5 text-left text-[13.5px] text-zinc-100 hover:bg-[#25252f] flex items-center gap-2.5"
            >
              <Eye className="h-4 w-4 text-zinc-400" />
              View Details
            </button>
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                handleCopy();
              }}
              className="w-full px-3.5 py-2.5 text-left text-[13.5px] text-zinc-100 hover:bg-[#25252f] flex items-center gap-2.5"
            >
              <Copy className="h-4 w-4 text-zinc-400" />
              Copy Value
            </button>
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onEdit(variable);
              }}
              className="w-full px-3.5 py-2.5 text-left text-[13.5px] text-zinc-100 hover:bg-[#25252f] flex items-center gap-2.5"
            >
              <Edit3 className="h-4 w-4 text-zinc-400" />
              Edit Variable
            </button>
            <div className="my-1 border-t border-zinc-800" />
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onSync(variable.scope);
              }}
              className="w-full px-3.5 py-2.5 text-left text-[13.5px] text-zinc-100 hover:bg-[#25252f] flex items-center gap-2.5"
            >
              <RefreshCw className="h-4 w-4 text-zinc-400" />
              Sync to Provider
            </button>
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onRedeploy(variable.scope);
              }}
              className="w-full px-3.5 py-2.5 text-left text-[13.5px] text-zinc-100 hover:bg-[#25252f] flex items-center gap-2.5"
            >
              <Rocket className="h-4 w-4 text-zinc-400" />
              Redeploy Service
            </button>
            <div className="my-1 border-t border-zinc-800" />
            {!confirmingDelete ? (
              <button
                type="button"
                onClick={() => setConfirmingDelete(true)}
                className="w-full px-3.5 py-2.5 text-left text-[13.5px] text-red-400 hover:bg-red-950/50 flex items-center gap-2.5"
              >
                <Trash2 className="h-4 w-4" />
                Delete Variable
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onDelete(variable);
                }}
                className="w-full px-3.5 py-2.5 text-left text-[13.5px] font-semibold text-red-200 bg-red-950/80 hover:bg-red-900/80 flex items-center gap-2.5"
              >
                <Trash2 className="h-4 w-4" />
                Confirm Delete
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
