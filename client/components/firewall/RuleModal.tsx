"use client";

import React, { useEffect, useState } from "react";
import { X, Loader2, ShieldPlus, AlertTriangle } from "lucide-react";
import type { FirewallAction, FirewallRule } from "./types";

interface RuleModalProps {
  open: boolean;
  onClose: () => void;
  initialPreset?: Partial<Omit<FirewallRule, "id" | "enabled">> | null;
  onCreate: (payload: Omit<FirewallRule, "id" | "enabled"> & { confirmDestructive?: boolean }) => Promise<void>;
}

const CATASTROPHIC_CIDRS = new Set(["0.0.0.0/0", "::/0", "0.0.0.0", "::", "*"]);

export function RuleModal({ open, onClose, initialPreset, onCreate }: RuleModalProps) {
  const [name, setName] = useState("");
  const [action, setAction] = useState<FirewallAction>("log");
  const [conditionField, setConditionField] = useState<FirewallRule["conditionField"]>("path");
  const [operator, setOperator] = useState<FirewallRule["operator"]>("starts_with");
  const [value, setValue] = useState("");
  const [priority, setPriority] = useState(100);
  const [rateLimitMax, setRateLimitMax] = useState(60);
  const [rateLimitWindowSec, setRateLimitWindowSec] = useState(60);
  const [confirmDestructive, setConfirmDestructive] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (initialPreset) {
      setName(initialPreset.name || "");
      setAction(initialPreset.action || "log");
      setConditionField(initialPreset.conditionField || "path");
      setOperator(initialPreset.operator || "starts_with");
      setValue(initialPreset.value || "");
      setPriority(initialPreset.priority || 100);
      setRateLimitMax(initialPreset.rateLimitMax || 60);
      setRateLimitWindowSec(initialPreset.rateLimitWindowSec || 60);
    }
    setConfirmDestructive(false);
    setError(null);
  }, [open, initialPreset]);

  if (!open) return null;

  const trimmedVal = value.trim();
  const isBroadPathBlock =
    (action === "deny" || action === "challenge" || (action === "rate_limit" && rateLimitMax < 5)) &&
    conditionField === "path" &&
    (trimmedVal === "/" || trimmedVal === "/*" || trimmedVal === "/api" || trimmedVal === "/api/") &&
    (operator === "starts_with" || operator === "contains");

  const isCatastrophicIp =
    (action === "deny" || action === "challenge") &&
    conditionField === "ip" &&
    CATASTROPHIC_CIDRS.has(trimmedVal);

  const applyPreset = (
    pName: string,
    pAction: FirewallAction,
    pField: FirewallRule["conditionField"],
    pOp: FirewallRule["operator"],
    pVal: string,
    rlMax = 60
  ) => {
    setName(pName);
    setAction(pAction);
    setConditionField(pField);
    setOperator(pOp);
    setValue(pVal);
    setRateLimitMax(rlMax);
    setConfirmDestructive(false);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim() || !trimmedVal) {
      setError("Rule name and match value are required.");
      return;
    }
    if (isCatastrophicIp) {
      setError(`Anti-lockout guard: Blocking "${trimmedVal}" would lock out 100% of users.`);
      return;
    }
    if (isBroadPathBlock && !confirmDestructive) {
      setError("Anti-lockout guard: Confirm broad root path impact below or choose Log action instead.");
      return;
    }

    setSubmitting(true);
    try {
      await onCreate({
        name: name.trim(),
        action,
        conditionField,
        operator,
        value: trimmedVal,
        priority: Number(priority) || 100,
        rateLimitMax: Number(rateLimitMax) || 60,
        rateLimitWindowSec: Number(rateLimitWindowSec) || 60,
        confirmDestructive,
      });
      setName("");
      setValue("");
      onClose();
    } catch (err: any) {
      setError(err?.message || "Failed to create rule");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 font-sans">
      <div className="w-full max-w-lg rounded-xl border border-zinc-800 bg-[#141417] text-zinc-100 shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <ShieldPlus className="h-4 w-4 text-zinc-200" />
            <h2 className="text-[16px] font-semibold text-white">Configure Firewall Rule</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-zinc-400 hover:bg-[#1e1e24] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {/* Quick Safe Templates */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11.5px] font-medium text-zinc-500 mr-1">Presets:</span>
            <button
              type="button"
              onClick={() => applyPreset("Log Auth Traffic", "log", "path", "starts_with", "/api/auth")}
              className="rounded border border-zinc-800 bg-[#101013] px-2 py-0.5 text-[11.5px] text-zinc-300 hover:bg-[#1a1a20]"
            >
              Log /api/auth
            </button>
            <button
              type="button"
              onClick={() => applyPreset("Rate Limit Login", "rate_limit", "path", "starts_with", "/login", 20)}
              className="rounded border border-zinc-800 bg-[#101013] px-2 py-0.5 text-[11.5px] text-zinc-300 hover:bg-[#1a1a20]"
            >
              Rate Limit /login
            </button>
            <button
              type="button"
              onClick={() => applyPreset("Block Headless Curl", "deny", "user_agent", "contains", "python-requests")}
              className="rounded border border-zinc-800 bg-[#101013] px-2 py-0.5 text-[11.5px] text-zinc-300 hover:bg-[#1a1a20]"
            >
              Block Scrapers
            </button>
          </div>

          {error && (
            <div className="rounded-lg border border-red-900 bg-red-950/60 px-3 py-2 text-[13px] text-red-200">
              {error}
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-[13px] font-medium text-zinc-300">Rule Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Log auth traffic or rate limit /api/login"
              maxLength={80}
              className="h-10 w-full rounded-lg border border-zinc-800 bg-[#101013] px-3 text-[14px] text-white placeholder-zinc-500 focus:border-zinc-600 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-[13px] font-medium text-zinc-300">Field</label>
              <select
                value={conditionField}
                onChange={(e) => setConditionField(e.target.value as any)}
                className="h-10 w-full rounded-lg border border-zinc-800 bg-[#101013] px-2.5 text-[14px] text-white focus:border-zinc-600 focus:outline-none"
              >
                <option value="path">Request Path</option>
                <option value="ip">Client IP</option>
                <option value="country">Country Code</option>
                <option value="user_agent">User-Agent</option>
                <option value="method">HTTP Method</option>
                <option value="query">Query String</option>
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-[13px] font-medium text-zinc-300">Operator</label>
              <select
                value={operator}
                onChange={(e) => setOperator(e.target.value as any)}
                className="h-10 w-full rounded-lg border border-zinc-800 bg-[#101013] px-2.5 text-[14px] text-white focus:border-zinc-600 focus:outline-none"
              >
                <option value="starts_with">Starts with</option>
                <option value="eq">Equals</option>
                <option value="contains">Contains</option>
                <option value="neq">Not equals</option>
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-[13px] font-medium text-zinc-300">Priority</label>
              <input
                type="number"
                min={1}
                max={1000}
                value={priority}
                onChange={(e) => setPriority(Number(e.target.value))}
                className="h-10 w-full rounded-lg border border-zinc-800 bg-[#101013] px-3 text-[14px] text-white focus:border-zinc-600 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-[13px] font-medium text-zinc-300">Match Value</label>
            <input
              type="text"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder={
                conditionField === "path"
                  ? "/api/auth"
                  : conditionField === "country"
                    ? "CN"
                    : conditionField === "ip"
                      ? "203.0.113.0/24"
                      : "curl"
              }
              maxLength={256}
              className="h-10 w-full rounded-lg border border-zinc-800 bg-[#101013] px-3 text-[14px] text-white placeholder-zinc-500 focus:border-zinc-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-[13px] font-medium text-zinc-300">Action</label>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {(["allow", "log", "challenge", "deny", "rate_limit"] as FirewallAction[]).map((act) => (
                <button
                  key={act}
                  type="button"
                  onClick={() => setAction(act)}
                  className={`rounded-lg border px-2.5 py-2 text-[13px] font-medium transition-colors ${
                    action === act
                      ? "border-white bg-white text-black"
                      : "border-zinc-800 bg-[#101013] text-zinc-300 hover:bg-[#1a1a20]"
                  }`}
                >
                  {act === "rate_limit" ? "Rate Limit" : act.charAt(0).toUpperCase() + act.slice(1)}
                </button>
              ))}
            </div>
          </div>

          {action === "rate_limit" && (
            <div className="grid grid-cols-2 gap-3 rounded-lg border border-zinc-800 bg-[#101013] p-3">
              <div>
                <label className="mb-1 block text-[12px] font-medium text-zinc-400">
                  Max Requests / IP
                </label>
                <input
                  type="number"
                  min={1}
                  max={10000}
                  value={rateLimitMax}
                  onChange={(e) => setRateLimitMax(Number(e.target.value))}
                  className="h-9 w-full rounded border border-zinc-800 bg-[#141417] px-2.5 text-[14px] text-white focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-medium text-zinc-400">
                  Window (seconds)
                </label>
                <input
                  type="number"
                  min={1}
                  max={3600}
                  value={rateLimitWindowSec}
                  onChange={(e) => setRateLimitWindowSec(Number(e.target.value))}
                  className="h-9 w-full rounded border border-zinc-800 bg-[#141417] px-2.5 text-[14px] text-white focus:outline-none"
                />
              </div>
            </div>
          )}

          {isBroadPathBlock && (
            <label className="flex items-start gap-2.5 rounded-lg border border-amber-800/80 bg-amber-950/40 p-3 text-[12.5px] text-amber-200 cursor-pointer">
              <input
                type="checkbox"
                checked={confirmDestructive}
                onChange={(e) => setConfirmDestructive(e.target.checked)}
                className="mt-0.5 accent-amber-500"
              />
              <span>
                <span className="font-semibold inline-flex items-center gap-1">
                  <AlertTriangle className="h-3.5 w-3.5" /> High-Blast-Radius Guard:
                </span>{" "}
                Matching <code className="bg-[#101013] px-1 rounded">{trimmedVal}</code> with{" "}
                <span className="uppercase">{action}</span> can block normal traffic. I confirm this rule.
              </span>
            </label>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-zinc-800 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-zinc-800 bg-[#1a1a20] px-4 py-2 text-[14px] font-medium text-zinc-200 hover:bg-[#232329]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || isCatastrophicIp}
              className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-[14px] font-semibold text-black hover:bg-zinc-200 disabled:opacity-50"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Save Rule
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
