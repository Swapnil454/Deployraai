"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Bot,
  Check,
  Loader2,
  Plus,
  Send,
  Sparkles,
  Terminal,
  Trash2,
  User as UserIcon,
} from "lucide-react";

interface ToolInvocation {
  name: string;
  summary?: string;
}

interface ChatMsg {
  role: "user" | "assistant";
  content: string;
  toolCalls?: ToolInvocation[];
}

const STARTER_PROMPTS = [
  "Inspect my latest deployments and explain any build failures or errors",
  "Audit my configured environment variable keys against my repository code",
  "Check firewall rules and review any open pull requests in this project",
  "Summarize my repository structure and suggest reliability improvements",
];

export function AgentChatWorkspace({
  initialThreadId,
  initialProjectId,
}: {
  initialThreadId?: string;
  initialProjectId?: string;
}) {
  const router = useRouter();
  const [threadId, setThreadId] = useState<string | null>(initialThreadId || null);
  const [title, setTitle] = useState<string>("New Agent Chat");
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState("");
  const [loadingThread, setLoadingThread] = useState(Boolean(initialThreadId));
  const [sending, setSending] = useState(false);
  const [activeTools, setActiveTools] = useState<string[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const scrollEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setThreadId(initialThreadId || null);
    if (!initialThreadId) {
      setTitle("New Agent Chat");
      setMessages([]);
      setLoadingThread(false);
      return;
    }

    let cancelled = false;
    setLoadingThread(true);
    fetch(`${process.env.NEXT_PUBLIC_API_URL || ""}/api/agent/chat/threads/${initialThreadId}`, {
      credentials: "include",
    })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to load thread");
        if (!cancelled && data.thread) {
          setTitle(data.thread.title || "Agent Chat");
          setMessages(Array.isArray(data.thread.messages) ? data.thread.messages : []);
        }
      })
      .catch((err) => {
        if (!cancelled) setErrorMsg(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoadingThread(false);
      });

    return () => {
      cancelled = true;
    };
  }, [initialThreadId]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, activeTools]);

  const sendMessage = async (textOverride?: string) => {
    const cleanText = (textOverride ?? input).trim();
    if (!cleanText || sending) return;

    setErrorMsg(null);
    if (!textOverride) setInput("");
    setSending(true);
    setActiveTools([]);

    setMessages((prev) => [
      ...prev,
      { role: "user", content: cleanText },
      { role: "assistant", content: "", toolCalls: [] },
    ]);

    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || ""}/api/agent/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          message: cleanText,
          threadId: threadId || undefined,
          projectId: initialProjectId || undefined,
        }),
      });

      if (!res.ok || !res.body) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "Chat request failed");
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let resolvedThreadId = threadId;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const parts = buffer.split("\n\n");
        buffer = parts.pop() || "";

        for (const chunk of parts) {
          const lines = chunk.split("\n");
          let eventType = "message";
          let dataRaw = "";
          for (const line of lines) {
            if (line.startsWith("event:")) eventType = line.slice(6).trim();
            else if (line.startsWith("data:")) dataRaw += line.slice(5).trim();
          }
          if (!dataRaw) continue;
          let payload: any = {};
          try {
            payload = JSON.parse(dataRaw);
          } catch {
            continue;
          }

          if (eventType === "thread") {
            resolvedThreadId = payload.threadId;
            setThreadId(payload.threadId);
            if (payload.title) setTitle(payload.title);
            window.dispatchEvent(new Event("agent-threads-updated"));
          } else if (eventType === "tool_call") {
            setActiveTools((prev) => [...prev, payload.name]);
          } else if (eventType === "tool_result") {
            setMessages((prev) => {
              const next = [...prev];
              const last = next[next.length - 1];
              if (last?.role === "assistant") {
                last.toolCalls = [...(last.toolCalls || []), { name: payload.name, summary: payload.summary }];
              }
              return next;
            });
          } else if (eventType === "token") {
            setMessages((prev) => {
              const next = [...prev];
              const last = next[next.length - 1];
              if (last?.role === "assistant") {
                last.content = (last.content || "") + (payload.text || "");
              }
              return next;
            });
          } else if (eventType === "error") {
            setErrorMsg(payload.error || "Agent error");
          } else if (eventType === "done") {
            window.dispatchEvent(new Event("agent-threads-updated"));
            if (!initialThreadId && resolvedThreadId) {
              router.replace(`/dashboard/agent/chat/${resolvedThreadId}`);
            }
          }
        }
      }
    } catch (err: any) {
      setErrorMsg(err.message || "Failed sending message");
    } finally {
      setSending(false);
      setActiveTools([]);
    }
  };

  const handleDeleteThread = async () => {
    if (!threadId) return;
    await fetch(`${process.env.NEXT_PUBLIC_API_URL || ""}/api/agent/chat/threads/${threadId}`, {
      method: "DELETE",
      credentials: "include",
    }).catch(() => {});
    window.dispatchEvent(new Event("agent-threads-updated"));
    router.push(initialProjectId ? `/dashboard/agent/chat?projectId=${initialProjectId}` : "/dashboard/agent/chat");
  };

  return (
    <div className="min-h-[calc(100vh-56px)] bg-black text-zinc-100 font-sans flex flex-col">
      {/* Sub-header */}
      <div className="border-b border-zinc-800 bg-[#0d0d11] px-5 sm:px-8 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Sparkles className="h-4 w-4 text-zinc-300 shrink-0" />
          <h1 className="text-[16px] font-semibold text-white truncate">{title}</h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              router.push(
                initialProjectId ? `/dashboard/agent/chat?projectId=${initialProjectId}` : "/dashboard/agent/chat"
              )
            }
            className="h-8 px-3 rounded-lg border border-zinc-700 bg-[#18181f] hover:bg-[#22222c] text-[13px] font-medium text-zinc-100 flex items-center gap-1.5"
          >
            <Plus className="h-3.5 w-3.5" />
            New Chat
          </button>
          {threadId && (
            <button
              type="button"
              onClick={handleDeleteThread}
              title="Delete thread"
              className="h-8 w-8 rounded-lg border border-zinc-800 bg-[#141418] hover:bg-red-950/50 text-zinc-400 hover:text-red-300 flex items-center justify-center"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Messages Container */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-6">
        <div className="max-w-3xl mx-auto space-y-5">
          {loadingThread ? (
            <div className="py-20 flex justify-center">
              <Loader2 className="h-6 w-6 animate-spin text-zinc-400" />
            </div>
          ) : messages.length === 0 ? (
            <div className="py-10 space-y-6">
              <div className="text-center space-y-2">
                <div className="mx-auto h-12 w-12 rounded-xl border border-zinc-800 bg-[#141418] flex items-center justify-center">
                  <Bot className="h-6 w-6 text-white" />
                </div>
                <h2 className="text-[22px] font-semibold text-white">Ask DeployAI Agent</h2>
                <p className="text-[14.5px] text-zinc-400 max-w-lg mx-auto">
                  Live tool-calling engineer connected to your GitHub codebases, deployments, firewall rules, and env keys.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {STARTER_PROMPTS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => sendMessage(p)}
                    className="rounded-xl border border-zinc-800 bg-[#111115] hover:bg-[#17171d] hover:border-zinc-700 p-4 text-left text-[13.5px] text-zinc-200 transition-colors"
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m, idx) => (
              <div
                key={idx}
                className={`flex gap-3.5 ${m.role === "user" ? "justify-end" : "justify-start"}`}
              >
                {m.role === "assistant" && (
                  <div className="h-8 w-8 rounded-lg border border-zinc-800 bg-[#141418] flex items-center justify-center shrink-0 mt-0.5">
                    <Bot className="h-4 w-4 text-white" />
                  </div>
                )}

                <div
                  className={`max-w-[85%] rounded-xl px-4 py-3 text-[14.5px] leading-relaxed ${
                    m.role === "user"
                      ? "bg-[#1e1e26] border border-zinc-700 text-white"
                      : "bg-[#111115] border border-zinc-800 text-zinc-100"
                  }`}
                >
                  {m.toolCalls && m.toolCalls.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mb-2.5">
                      {m.toolCalls.map((tc, tIdx) => (
                        <span
                          key={tIdx}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-zinc-700 bg-[#18181f] text-[11.5px] text-zinc-300"
                        >
                          <Check className="h-3 w-3 text-emerald-400" />
                          {tc.name}
                        </span>
                      ))}
                    </div>
                  )}

                  {m.role === "assistant" && !m.content && sending && idx === messages.length - 1 ? (
                    <div className="flex items-center gap-2 text-zinc-400 text-[13.5px]">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      {activeTools.length > 0
                        ? `Inspecting workspace (${activeTools[activeTools.length - 1]})...`
                        : "Thinking..."}
                    </div>
                  ) : (
                    <div className="whitespace-pre-wrap break-words">{m.content}</div>
                  )}
                </div>

                {m.role === "user" && (
                  <div className="h-8 w-8 rounded-lg border border-zinc-700 bg-[#1c1c24] flex items-center justify-center shrink-0 mt-0.5">
                    <UserIcon className="h-4 w-4 text-zinc-200" />
                  </div>
                )}
              </div>
            ))
          )}

          {errorMsg && (
            <div className="rounded-xl border border-red-900/70 bg-red-950/45 px-4 py-3 text-[13.5px] text-red-200">
              {errorMsg}
            </div>
          )}

          <div ref={scrollEndRef} />
        </div>
      </div>

      {/* Input Dock */}
      <div className="border-t border-zinc-800 bg-[#0b0b0e] px-4 sm:px-8 py-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
          className="max-w-3xl mx-auto flex items-end gap-2.5"
        >
          <textarea
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                sendMessage();
              }
            }}
            placeholder="Ask about failed builds, security issues, code files, firewall, or env keys..."
            className="flex-1 rounded-xl border border-zinc-800 bg-[#141418] px-4 py-3 text-[14.5px] text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-600 resize-none"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            className="h-11 px-4 rounded-xl bg-white hover:bg-zinc-200 text-black font-semibold text-[14px] flex items-center gap-2 disabled:opacity-40 shrink-0 transition-colors"
          >
            {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            Send
          </button>
        </form>
      </div>
    </div>
  );
}
