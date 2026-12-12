'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import {
  PlayCircle,
  Plus,
  Trash2,
  Save,
  FileText,
  CheckCircle2,
  AlertCircle,
  Filter,
  Activity,
  Server,
  Pencil,
  ArrowUp,
  ArrowDown,
  Pause,
  Play,
  X,
  FlaskConical,
  Loader2,
  Sparkles,
  ExternalLink,
} from 'lucide-react';

interface PipelineRule {
  _id: string;
  name: string;
  patternType: 'regex' | 'grok';
  pattern: string;
  active: boolean;
}

const PRESETS: Array<{
  label: string;
  name: string;
  patternType: 'regex' | 'grok';
  pattern: string;
  sample: string;
}> = [
  {
    label: 'Nginx Access (Regex)',
    name: 'Nginx Access Logs',
    patternType: 'regex',
    pattern:
      '^(?<ip>\\S+) \\S+ \\S+ \\[(?<time>[^\\]]+)\\] "(?<method>\\S+) (?<path>\\S+)[^"]*" (?<status>\\d{3})',
    sample: '127.0.0.1 - - [12/Dec/2026:10:00:00 +0000] "GET /api/users HTTP/1.1" 200',
  },
  {
    label: 'Nginx Access (Grok)',
    name: 'Grok HTTP Access',
    patternType: 'grok',
    pattern: '%{IP:client_ip} - %{USER:user} \\[%{HTTPDATE:timestamp}\\] "%{WORD:method} %{URIPATHPARAM:path} [^"]+" %{INT:status}',
    sample: '10.24.8.15 - deployra [12/Dec/2026:10:00:00 +0000] "POST /api/webhooks/stripe HTTP/1.1" 201',
  },
  {
    label: 'Structured App Log (Grok)',
    name: 'App Request Trace Log',
    patternType: 'grok',
    pattern: '%{TIMESTAMP_ISO8601:ts} \\[%{LOGLEVEL:severity}\\] trace=%{UUID:trace_id} latency=%{NUMBER:latency_ms}ms %{GREEDYDATA:detail}',
    sample: '2026-12-12T10:15:42.128Z [ERROR] trace=550e8400-e29b-41d4-a716-446655440000 latency=482.5ms upstream timeout on /v1/checkout',
  },
  {
    label: 'Key-Value Error (Regex)',
    name: 'Service KV Errors',
    patternType: 'regex',
    pattern: 'service=(?<service>\\S+)\\s+route=(?<route>\\S+)\\s+status=(?<status>\\d+)\\s+duration=(?<duration_ms>[\\d.]+)ms',
    sample: 'level=error service=payments-api route=/api/charge status=502 duration=1840.2ms reason=bad_gateway',
  },
];

const GROK_CHIPS = [
  '%{IP:ip}',
  '%{HTTPDATE:time}',
  '%{TIMESTAMP_ISO8601:ts}',
  '%{WORD:method}',
  '%{URIPATHPARAM:path}',
  '%{INT:status}',
  '%{NUMBER:latency_ms}',
  '%{UUID:trace_id}',
  '%{LOGLEVEL:level}',
  '%{GREEDYDATA:msg}',
];

export default function LogSettingsPage() {
  const params = useParams();
  const projectId = params.id as string;
  const apiBase = process.env.NEXT_PUBLIC_API_URL || '';

  const [pipelines, setPipelines] = useState<PipelineRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Banner feedback
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Create / Edit pipeline form
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [patternType, setPatternType] = useState<'regex' | 'grok'>('regex');
  const [pattern, setPattern] = useState('');

  // Testing Sandbox
  const [testLog, setTestLog] = useState(
    '127.0.0.1 - - [12/Dec/2026:10:00:00 +0000] "GET /api/users HTTP/1.1" 200'
  );
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<Record<string, string> | null>(null);
  const [compiledPreview, setCompiledPreview] = useState<string | null>(null);
  const [matchedRuleInfo, setMatchedRuleInfo] = useState<{ name: string; patternType: string } | null>(null);
  const [testError, setTestError] = useState('');

  const showBanner = (type: 'success' | 'error', text: string) => {
    setBanner({ type, text });
  };

  const fetchPipelines = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch(`${apiBase}/api/observability/projects/${projectId}/pipelines`, {
        credentials: 'include',
      });
      if (res.ok) {
        const data = await res.json();
        setPipelines(Array.isArray(data) ? data : []);
      }
    } catch (e) {
      console.error(e);
      showBanner('error', 'Failed to load log pipelines.');
    } finally {
      setLoading(false);
    }
  }, [apiBase, projectId]);

  useEffect(() => {
    void fetchPipelines();
  }, [fetchPipelines]);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setPatternType('regex');
    setPattern('');
  };

  const handleSubmitPipeline = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !pattern.trim()) return;
    setBanner(null);

    try {
      setSaving(true);
      const isEdit = Boolean(editingId);
      const url = isEdit
        ? `${apiBase}/api/observability/projects/${projectId}/pipelines/${editingId}`
        : `${apiBase}/api/observability/projects/${projectId}/pipelines`;

      const res = await fetch(url, {
        method: isEdit ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          name: name.trim(),
          patternType,
          pattern: pattern.trim(),
        }),
      });

      const data = await res.json();
      if (res.ok) {
        setPipelines(isEdit ? data.logPipelines || [] : Array.isArray(data) ? data : []);
        showBanner('success', isEdit ? `Updated rule "${name.trim()}".` : `Saved rule "${name.trim()}".`);
        resetForm();
      } else {
        showBanner('error', data.error || 'Failed to save pipeline rule');
      }
    } catch (err) {
      console.error(err);
      showBanner('error', 'Network error saving pipeline rule.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (rule: PipelineRule) => {
    setBanner(null);
    setBusyId(rule._id);
    try {
      const res = await fetch(
        `${apiBase}/api/observability/projects/${projectId}/pipelines/${rule._id}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ active: !rule.active }),
        }
      );
      const data = await res.json();
      if (res.ok) {
        setPipelines(data.logPipelines || []);
        showBanner('success', `${rule.name} ${rule.active ? 'paused' : 'activated'}.`);
      } else {
        showBanner('error', data.error || 'Failed to toggle rule state');
      }
    } catch (err) {
      console.error(err);
      showBanner('error', 'Failed to toggle rule state.');
    } finally {
      setBusyId(null);
    }
  };

  const handleMove = async (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= pipelines.length) return;

    const next = [...pipelines];
    const [item] = next.splice(index, 1);
    next.splice(targetIndex, 0, item);

    setPipelines(next);
    setBusyId(item._id);
    try {
      const res = await fetch(
        `${apiBase}/api/observability/projects/${projectId}/pipelines/reorder`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ orderedIds: next.map((p) => p._id) }),
        }
      );
      const data = await res.json();
      if (res.ok && Array.isArray(data.logPipelines)) {
        setPipelines(data.logPipelines);
      } else {
        void fetchPipelines();
      }
    } catch {
      void fetchPipelines();
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (pipelineId: string) => {
    setBanner(null);
    setBusyId(pipelineId);
    try {
      const res = await fetch(
        `${apiBase}/api/observability/projects/${projectId}/pipelines/${pipelineId}`,
        {
          method: 'DELETE',
          credentials: 'include',
        }
      );
      const data = await res.json();
      if (res.ok) {
        setPipelines(data.logPipelines || []);
        if (editingId === pipelineId) resetForm();
        setConfirmDeleteId(null);
        showBanner('success', 'Pipeline rule deleted.');
      } else {
        showBanner('error', data.error || 'Failed to delete pipeline');
      }
    } catch (e) {
      console.error(e);
      showBanner('error', 'Failed to delete pipeline.');
    } finally {
      setBusyId(null);
    }
  };

  const handleEdit = (rule: PipelineRule) => {
    setEditingId(rule._id);
    setName(rule.name);
    setPatternType(rule.patternType);
    setPattern(rule.pattern);
    setBanner(null);
  };

  const runSandboxTest = async (mode: 'single' | 'all') => {
    setTestError('');
    setTestResult(null);
    setCompiledPreview(null);
    setMatchedRuleInfo(null);

    if (mode === 'single' && !pattern.trim()) {
      setTestError('Pattern is empty.');
      return;
    }
    if (!testLog.trim()) {
      setTestError('Sample raw log line is empty.');
      return;
    }

    setTesting(true);
    try {
      const res = await fetch(
        `${apiBase}/api/observability/projects/${projectId}/pipelines/test`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            mode,
            patternType,
            pattern: pattern.trim(),
            sampleLog: testLog.trim(),
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setTestError(data.error || 'Pattern test failed.');
        return;
      }

      if (data.compiledRegex) setCompiledPreview(data.compiledRegex);
      if (data.matched && data.fields) {
        setTestResult(data.fields);
        if (data.matchedPipeline) {
          setMatchedRuleInfo(data.matchedPipeline);
        }
      } else {
        setTestError(data.error || 'No named fields matched the sample log.');
      }
    } catch (err: any) {
      setTestError(err?.message || 'Failed to execute sandbox test.');
    } finally {
      setTesting(false);
    }
  };

  const activeCount = pipelines.filter((p) => p.active).length;

  return (
    <div className="w-full flex-1 bg-black px-5 sm:px-8 py-8 text-white">
      <div className="mx-auto w-full max-w-[1440px] space-y-6">
        {/* Header */}
        <header className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-zinc-800 pb-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500 mb-1">
              Log Ingestion Processing
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight flex items-center gap-3">
              <Filter className="h-6 w-6 text-indigo-400" />
              Log Parsing Pipelines
            </h1>
            <p className="text-sm text-zinc-400 mt-1 max-w-2xl">
              Extract structured attributes from raw Vercel, Railway, Render, and custom logs using ReDoS-safe Named Regex or Grok syntax before writing to ClickHouse.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-2 h-9 px-3.5 rounded-lg border border-zinc-700/80 bg-[#18181d] text-xs font-medium text-zinc-200">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              {activeCount} Active · {pipelines.length}/10 Rules
            </span>
            <Link
              href={`/dashboard/${projectId}/logs`}
              className="inline-flex items-center gap-2 h-9 px-3.5 rounded-lg border border-zinc-600/80 bg-[#272730] hover:bg-[#31313c] text-xs font-medium text-zinc-100 transition-colors"
            >
              View Live Logs
              <ExternalLink className="h-3.5 w-3.5 text-zinc-400" />
            </Link>
          </div>
        </header>

        {/* Feedback Banner */}
        {banner && (
          <div
            className={`rounded-xl border px-4 py-3 flex items-center justify-between gap-3 text-sm font-medium ${
              banner.type === 'success'
                ? 'border-emerald-600 bg-emerald-950 text-emerald-100'
                : 'border-rose-600 bg-rose-950 text-rose-100'
            }`}
          >
            <div className="flex items-center gap-2.5">
              {banner.type === 'success' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0" />
              )}
              <span>{banner.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setBanner(null)}
              className="text-zinc-400 hover:text-white p-1 rounded"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="h-[460px] rounded-2xl border border-zinc-700/80 bg-[#18181d] animate-pulse" />
            <div className="h-[460px] rounded-2xl border border-zinc-700/80 bg-[#18181d] animate-pulse" />
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Column: Rule Inventory + Create/Edit Form */}
            <div className="lg:col-span-6 space-y-6">
              {/* Rule Inventory Card */}
              <section className="rounded-2xl border border-zinc-700/80 bg-[#18181d] overflow-hidden">
                <div className="px-5 py-4 bg-[#21212a] border-b border-zinc-700/75 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <Server className="w-4 h-4 text-indigo-400" />
                    <h2 className="text-base font-semibold text-white">Active Pipelines</h2>
                  </div>
                  <span className="text-xs font-mono text-zinc-400">
                    Evaluated top-to-bottom
                  </span>
                </div>

                <div className="p-5 bg-[#141418] space-y-3">
                  {pipelines.length === 0 ? (
                    <div className="text-sm text-zinc-400 bg-[#121216] p-6 rounded-xl border border-zinc-800 text-center">
                      No pipelines defined yet. Incoming logs are stored as raw text until a rule matches.
                    </div>
                  ) : (
                    pipelines.map((p, idx) => (
                      <div
                        key={p._id}
                        className={`p-4 rounded-xl border transition-colors ${
                          editingId === p._id
                            ? 'border-indigo-500/70 bg-[#1b1b24]'
                            : 'border-zinc-700/80 bg-[#18181d]'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="text-xs font-mono font-semibold text-zinc-400 bg-[#272730] border border-zinc-600/70 rounded-md px-2 py-0.5">
                              #{idx + 1}
                            </span>
                            <span className="font-semibold text-white text-sm truncate">
                              {p.name}
                            </span>
                            <span className="text-[11px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-md bg-[#272730] border border-zinc-600/80 text-indigo-300">
                              {p.patternType}
                            </span>
                            <span
                              className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border ${
                                p.active
                                  ? 'bg-emerald-950/60 border-emerald-700/70 text-emerald-300'
                                  : 'bg-zinc-900 border-zinc-700 text-zinc-400'
                              }`}
                            >
                              {p.active ? 'Active' : 'Paused'}
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleMove(idx, -1)}
                              disabled={idx === 0 || busyId === p._id}
                              title="Move up priority"
                              className="p-1.5 rounded-lg border border-zinc-700 bg-[#272730] text-zinc-300 hover:bg-[#31313c] hover:text-white disabled:opacity-35 transition-colors"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMove(idx, 1)}
                              disabled={idx === pipelines.length - 1 || busyId === p._id}
                              title="Move down priority"
                              className="p-1.5 rounded-lg border border-zinc-700 bg-[#272730] text-zinc-300 hover:bg-[#31313c] hover:text-white disabled:opacity-35 transition-colors"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleActive(p)}
                              disabled={busyId === p._id}
                              title={p.active ? 'Pause rule' : 'Activate rule'}
                              className="p-1.5 rounded-lg border border-zinc-700 bg-[#272730] text-zinc-300 hover:bg-[#31313c] hover:text-white disabled:opacity-40 transition-colors"
                            >
                              {p.active ? (
                                <Pause className="w-3.5 h-3.5 text-amber-400" />
                              ) : (
                                <Play className="w-3.5 h-3.5 text-emerald-400" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleEdit(p)}
                              title="Edit rule & load into sandbox"
                              className="p-1.5 rounded-lg border border-zinc-700 bg-[#272730] text-zinc-300 hover:bg-[#31313c] hover:text-white transition-colors"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            {confirmDeleteId === p._id ? (
                              <div className="flex items-center gap-1 ml-1">
                                <button
                                  type="button"
                                  onClick={() => handleDelete(p._id)}
                                  disabled={busyId === p._id}
                                  className="px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white transition-colors"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="p-1 rounded-lg bg-[#272730] text-zinc-300 hover:text-white"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(p._id)}
                                title="Delete rule"
                                className="p-1.5 rounded-lg border border-zinc-700 bg-[#272730] text-zinc-400 hover:text-rose-400 hover:border-rose-700/70 transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        <code className="text-xs text-indigo-300 bg-[#121216] p-3 rounded-lg block break-all font-mono border border-zinc-800">
                          {p.pattern}
                        </code>
                      </div>
                    ))
                  )}
                </div>
              </section>

              {/* Create / Edit Rule Card */}
              <section className="rounded-2xl border border-zinc-700/80 bg-[#18181d] overflow-hidden">
                <div className="px-5 py-4 bg-[#21212a] border-b border-zinc-700/75 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    {editingId ? (
                      <Pencil className="w-4 h-4 text-amber-400" />
                    ) : (
                      <Plus className="w-4 h-4 text-emerald-400" />
                    )}
                    <h2 className="text-base font-semibold text-white">
                      {editingId ? 'Edit Pipeline Rule' : 'Create New Pipeline'}
                    </h2>
                  </div>

                  {editingId && (
                    <button
                      type="button"
                      onClick={resetForm}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-zinc-600/80 bg-[#272730] hover:bg-[#31313c] text-xs font-medium text-zinc-200 transition-colors"
                    >
                      <X className="w-3.5 h-3.5" />
                      Cancel Edit
                    </button>
                  )}
                </div>

                <div className="p-5 bg-[#141418] space-y-5">
                  {/* Presets */}
                  <div>
                    <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-2">
                      <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
                      Quick Templates
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {PRESETS.map((preset) => (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => {
                            setName(preset.name);
                            setPatternType(preset.patternType);
                            setPattern(preset.pattern);
                            setTestLog(preset.sample);
                            setTestError('');
                            setTestResult(null);
                            setCompiledPreview(null);
                          }}
                          className="px-2.5 py-1.5 rounded-lg border border-zinc-700/80 bg-[#272730] hover:bg-[#31313c] text-xs font-medium text-zinc-200 transition-colors"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <form onSubmit={handleSubmitPipeline} className="space-y-4">
                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-2">
                        Pipeline Name
                      </label>
                      <input
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        type="text"
                        className="w-full bg-[#121216] border border-zinc-700/80 rounded-xl px-4 py-2.5 text-white text-sm placeholder:text-zinc-500 focus:outline-none focus:border-indigo-500 transition-colors"
                        placeholder="e.g. Nginx Access Logs"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-2">
                        Pattern Type
                      </label>
                      <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#121216] border border-zinc-700/80">
                        <button
                          type="button"
                          onClick={() => setPatternType('regex')}
                          className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors ${
                            patternType === 'regex'
                              ? 'bg-[#272730] text-white border border-zinc-600/80'
                              : 'text-zinc-400 hover:text-white'
                          }`}
                        >
                          Native Regex (Named Groups)
                        </button>
                        <button
                          type="button"
                          onClick={() => setPatternType('grok')}
                          className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors ${
                            patternType === 'grok'
                              ? 'bg-[#272730] text-white border border-zinc-600/80'
                              : 'text-zinc-400 hover:text-white'
                          }`}
                        >
                          Grok Syntax
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-2">
                        Pattern
                      </label>
                      <textarea
                        required
                        value={pattern}
                        onChange={(e) => setPattern(e.target.value)}
                        className="w-full h-24 bg-[#121216] border border-zinc-700/80 rounded-xl px-4 py-3 text-white font-mono text-xs placeholder:text-zinc-500 focus:outline-none focus:border-indigo-500 transition-colors resize-y"
                        placeholder={
                          patternType === 'regex'
                            ? '^(?<ip>\\S+) \\S+ \\S+ \\[(?<time>[^\\]]+)\\] "(?<method>\\S+)'
                            : '%{IP:client_ip} - %{USER:user} \\[%{HTTPDATE:timestamp}\\]'
                        }
                      />
                      <p className="text-xs text-zinc-400 mt-1.5">
                        {patternType === 'regex'
                          ? 'Use (?<field_name>...) syntax to extract named attributes.'
                          : 'Click any Grok token below to append %{TOKEN:field_name}:'}
                      </p>

                      {patternType === 'grok' && (
                        <div className="flex flex-wrap gap-1.5 mt-2">
                          {GROK_CHIPS.map((chip) => (
                            <button
                              key={chip}
                              type="button"
                              onClick={() =>
                                setPattern((prev) => (prev ? `${prev} ${chip}` : chip))
                              }
                              className="px-2 py-1 rounded-md border border-zinc-700/80 bg-[#18181d] hover:bg-[#272730] font-mono text-[11px] text-indigo-300 transition-colors"
                            >
                              {chip}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-col sm:flex-row gap-3 pt-2">
                      <button
                        type="submit"
                        disabled={saving}
                        className="flex-1 inline-flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white px-4 py-2.5 rounded-xl text-sm font-semibold transition-colors"
                      >
                        {saving ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Save className="w-4 h-4" />
                        )}
                        {editingId ? 'Save Changes' : 'Save Rule'}
                      </button>
                      <button
                        type="button"
                        onClick={() => runSandboxTest('single')}
                        disabled={testing}
                        className="flex-1 inline-flex items-center justify-center gap-2 bg-[#272730] hover:bg-[#31313c] disabled:opacity-50 text-white px-4 py-2.5 rounded-xl text-sm font-semibold border border-zinc-600/80 transition-colors"
                      >
                        {testing ? (
                          <Loader2 className="w-4 h-4 animate-spin text-emerald-400" />
                        ) : (
                          <PlayCircle className="w-4 h-4 text-emerald-400" />
                        )}
                        Test Pattern
                      </button>
                    </div>
                  </form>
                </div>
              </section>
            </div>

            {/* Right Column: Pipeline Sandbox */}
            <div className="lg:col-span-6">
              <section className="rounded-2xl border border-zinc-700/80 bg-[#18181d] overflow-hidden flex flex-col">
                <div className="px-5 py-4 bg-[#21212a] border-b border-zinc-700/75 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <FileText className="w-4 h-4 text-emerald-400" />
                    <h2 className="text-base font-semibold text-white">Pipeline Sandbox</h2>
                  </div>

                  <button
                    type="button"
                    onClick={() => runSandboxTest('all')}
                    disabled={testing || pipelines.length === 0}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-600/80 bg-[#272730] hover:bg-[#31313c] disabled:opacity-40 text-xs font-semibold text-zinc-100 transition-colors"
                  >
                    <FlaskConical className="w-3.5 h-3.5 text-indigo-400" />
                    Test Active Chain
                  </button>
                </div>

                <div className="p-5 bg-[#141418] space-y-5">
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-2">
                      Sample Raw Log Line
                    </label>
                    <textarea
                      value={testLog}
                      onChange={(e) => setTestLog(e.target.value)}
                      className="w-full h-28 bg-[#121216] border border-zinc-700/80 rounded-xl px-4 py-3 text-zinc-200 font-mono text-xs placeholder:text-zinc-500 focus:outline-none focus:border-indigo-500 transition-colors resize-y"
                      placeholder='127.0.0.1 - - [12/Dec/2026:10:00:00 +0000] "GET /api/users HTTP/1.1" 200'
                    />
                  </div>

                  {compiledPreview && (
                    <div>
                      <div className="text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">
                        Compiled Regex (ReDoS Validated)
                      </div>
                      <code className="block p-3 rounded-xl bg-[#121216] border border-zinc-800 text-xs font-mono text-zinc-300 break-all">
                        {compiledPreview}
                      </code>
                    </div>
                  )}

                  <div className="pt-4 border-t border-zinc-800 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                        Extracted JSON Result
                      </h3>
                      {matchedRuleInfo && (
                        <span className="text-xs font-medium text-indigo-300 bg-[#272730] border border-zinc-600/80 px-2.5 py-0.5 rounded-md">
                          Matched: {matchedRuleInfo.name} ({matchedRuleInfo.patternType})
                        </span>
                      )}
                    </div>

                    {testError && (
                      <div className="p-4 rounded-xl bg-rose-950/40 border border-rose-700/60 flex items-start gap-3">
                        <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
                        <div className="text-sm text-rose-300 leading-relaxed font-medium">
                          {testError}
                        </div>
                      </div>
                    )}

                    {testResult && (
                      <div className="space-y-3">
                        <div className="p-3 rounded-xl bg-emerald-950/40 border border-emerald-700/60 flex items-center gap-2 text-sm text-emerald-300 font-medium">
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          Successfully extracted {Object.keys(testResult).length} fields
                        </div>
                        <pre className="p-4 rounded-xl bg-[#121216] border border-zinc-700/80 text-xs text-emerald-300 font-mono overflow-auto max-h-[380px]">
                          {JSON.stringify(testResult, null, 2)}
                        </pre>
                      </div>
                    )}

                    {!testError && !testResult && (
                      <div className="p-8 rounded-xl border border-zinc-800 bg-[#121216] flex flex-col items-center justify-center text-center min-h-[220px]">
                        <Activity className="w-7 h-7 text-zinc-600 mb-3" />
                        <div className="text-zinc-400 text-sm font-medium max-w-xs">
                          Click &ldquo;Test Pattern&rdquo; for your draft rule or &ldquo;Test Active Chain&rdquo; to verify saved rules against this log sample.
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </section>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
