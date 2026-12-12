"use client";

import { useEffect, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";

export function normalizeStatusSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-+|-+$/g, "");
}

function sanitizeTypingSlug(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-{2,}/g, "-")
    .replace(/^-+/, "");
}

interface SlugInputProps {
  value: string;
  onChange: (nextSlug: string, fromUserInput?: boolean) => void;
  apiBase: string;
  excludeId?: string;
  onStatusChange?: (status: { checking: boolean; available: boolean | null }) => void;
}

/**
 * URL slug input with lowercase sanitization, debounced global availability checking,
 * and one-click collision suggestion pills.
 */
export default function SlugInput({
  value,
  onChange,
  apiBase,
  excludeId,
  onStatusChange,
}: SlugInputProps) {
  const [result, setResult] = useState<{
    slug: string;
    available: boolean | null;
    suggestion: string | null;
  }>({ slug: "", available: null, suggestion: null });

  const statusCallbackRef = useRef(onStatusChange);
  useEffect(() => {
    statusCallbackRef.current = onStatusChange;
  }, [onStatusChange]);

  const normalized = normalizeStatusSlug(value);
  const isResultCurrent = Boolean(normalized) && result.slug === normalized;
  const checking = Boolean(normalized) && !isResultCurrent;
  const available = isResultCurrent ? result.available : null;
  const suggestion = isResultCurrent ? result.suggestion : null;

  useEffect(() => {
    if (!normalized) {
      statusCallbackRef.current?.({ checking: false, available: null });
      return;
    }

    const controller = new AbortController();
    statusCallbackRef.current?.({ checking: true, available: null });

    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({ slug: normalized });
        if (excludeId) params.set("excludeId", excludeId);

        const res = await fetch(`${apiBase}/status-pages/check-slug?${params}`, {
          credentials: "include",
          signal: controller.signal,
        });
        if (!res.ok) throw new Error("Check failed");
        const data = await res.json();
        if (controller.signal.aborted) return;

        const isAvail = Boolean(data.available);
        setResult({
          slug: data.slug || normalized,
          available: isAvail,
          suggestion: data.suggestion || null,
        });
        statusCallbackRef.current?.({ checking: false, available: isAvail });
      } catch {
        if (controller.signal.aborted) return;
        setResult({ slug: normalized, available: null, suggestion: null });
        statusCallbackRef.current?.({ checking: false, available: null });
      }
    }, 280);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [normalized, apiBase, excludeId]);

  const showMismatchRed = !checking && available === false;

  return (
    <div className="block lg:col-span-4">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="text-[12.5px] font-medium text-zinc-300">URL Slug</span>
        {checking && (
          <span className="inline-flex items-center gap-1 text-[11px] text-zinc-500">
            <Loader2 className="h-3 w-3 animate-spin" />
            Checking…
          </span>
        )}
        {!checking && available === true && (
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-400">
            <CheckCircle2 className="h-3 w-3" />
            Available
          </span>
        )}
        {showMismatchRed && (
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-red-400">
            <AlertCircle className="h-3 w-3" />
            Already taken
          </span>
        )}
      </div>

      <div
        className={`flex h-10 overflow-hidden rounded-lg border bg-[#111114] transition-colors ${
          showMismatchRed
            ? "border-red-500/70 focus-within:border-red-400"
            : "border-zinc-700/80 focus-within:border-zinc-500"
        }`}
      >
        <span className="inline-flex shrink-0 items-center whitespace-nowrap border-r border-zinc-700/80 bg-[#202025] px-3 font-mono text-[12px] text-zinc-300">
          /status-page/
        </span>
        <input
          required
          type="text"
          value={value}
          onChange={(e) => onChange(sanitizeTypingSlug(e.target.value), true)}
          onBlur={() => {
            const clean = normalizeStatusSlug(value);
            if (clean !== value) onChange(clean, true);
          }}
          placeholder="my-company"
          className="min-w-0 flex-1 bg-transparent px-3 text-[13.5px] text-white placeholder-zinc-500 outline-none"
        />
      </div>

      {showMismatchRed && suggestion && (
        <div className="mt-1.5 flex items-center gap-1.5 text-[11.5px] text-zinc-400">
          <span>Try available:</span>
          <button
            type="button"
            onClick={() => onChange(suggestion, true)}
            className="rounded border border-zinc-700 bg-[#242429] px-1.5 py-0.5 font-mono text-[11px] font-medium text-white transition-colors hover:border-zinc-500 hover:bg-[#2c2c33]"
          >
            {suggestion}
          </button>
        </div>
      )}
    </div>
  );
}
