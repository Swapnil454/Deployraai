"use client";

import React, { useState, useEffect, useMemo } from "react";
import {
  Folder,
  FolderOpen,
  FileCode2,
  FileText,
  ChevronRight,
  ChevronDown,
  Search,
  Copy,
  Check,
  ExternalLink,
  GitBranch,
  GitCommit,
  Layers,
  Loader2,
  AlertTriangle,
} from "lucide-react";

interface SourceEntry {
  path: string;
  type: "file" | "directory" | "lambda";
  size: number;
  sha?: string;
  fileId?: string | null;
}

interface TreeNode {
  name: string;
  path: string;
  type: "directory" | "file";
  size: number;
  fileId?: string | null;
  children: TreeNode[];
}

interface FileResponse {
  path: string;
  mode: string;
  language: string;
  size: number;
  sha?: string;
  htmlUrl?: string | null;
  isBinary: boolean;
  truncated: boolean;
  content: string | null;
}

function formatBytes(bytes: number): string {
  if (!bytes) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function buildHierarchy(entries: SourceEntry[]): TreeNode[] {
  const root: TreeNode[] = [];
  const dirMap = new Map<string, TreeNode>();

  const ensureDir = (dirPath: string): TreeNode[] => {
    if (!dirPath) return root;
    const parts = dirPath.split("/").filter(Boolean);
    let currentChildren = root;
    let built = "";
    for (const part of parts) {
      built = built ? `${built}/${part}` : part;
      let existing = dirMap.get(built);
      if (!existing) {
        existing = {
          name: part,
          path: built,
          type: "directory",
          size: 0,
          children: [],
        };
        dirMap.set(built, existing);
        currentChildren.push(existing);
      }
      currentChildren = existing.children;
    }
    return currentChildren;
  };

  for (const entry of entries) {
    if (!entry.path) continue;
    const clean = entry.path.replace(/^\/+/, "");
    const parts = clean.split("/").filter(Boolean);
    if (parts.length === 0) continue;

    if (entry.type === "directory") {
      ensureDir(clean);
      continue;
    }

    const parentPath = parts.slice(0, -1).join("/");
    const fileName = parts[parts.length - 1];
    const targetList = ensureDir(parentPath);

    if (!targetList.some((n) => n.path === clean && n.type === "file")) {
      targetList.push({
        name: fileName,
        path: clean,
        type: "file",
        size: entry.size || 0,
        fileId: entry.fileId || null,
        children: [],
      });
    }
  }

  const sortNodes = (nodes: TreeNode[]) => {
    nodes.sort((a, b) => {
      if (a.type !== b.type) return a.type === "directory" ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
    for (const n of nodes) {
      if (n.type === "directory") sortNodes(n.children);
    }
  };
  sortNodes(root);
  return root;
}

export function DeploymentSourceTab({ deploymentId }: { deploymentId: string }) {
  const [mode, setMode] = useState<"git" | "output">("git");
  const [treeState, setTreeState] = useState<{
    available: boolean;
    reason?: string;
    entries: SourceEntry[];
    meta?: any;
  } | null>(null);
  const [loadingTree, setLoadingTree] = useState(true);
  const [filterText, setFilterText] = useState("");
  const [expandedDirs, setExpandedDirs] = useState<Set<string>>(new Set());

  const [selectedEntry, setSelectedEntry] = useState<SourceEntry | null>(null);
  const [fileData, setFileData] = useState<FileResponse | null>(null);
  const [loadingFile, setLoadingFile] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [copiedFile, setCopiedFile] = useState(false);

  const loadTree = async (targetMode: "git" | "output") => {
    try {
      setLoadingTree(true);
      setFileData(null);
      setSelectedEntry(null);
      setFileError(null);
      const res = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/api/deployments/${deploymentId}/source?mode=${targetMode}`,
        { credentials: "include" }
      );
      const json = await res.json();
      setTreeState(json);

      const entries: SourceEntry[] = json.entries || [];
      const initialExpanded = new Set<string>();
      if (json.meta?.rootDirectory) {
        initialExpanded.add(json.meta.rootDirectory);
      }
      setExpandedDirs(initialExpanded);

      const fileEntries = entries.filter((e) => e.type !== "directory");
      const preferredOrder = [
        "package.json",
        "vercel.json",
        "netlify.toml",
        "next.config.ts",
        "next.config.mjs",
        "next.config.js",
        "README.md",
      ];
      let defaultFile = fileEntries.find((e) => preferredOrder.includes(e.path));
      if (!defaultFile && fileEntries.length > 0) {
        defaultFile = fileEntries[0];
      }
      if (defaultFile) {
        loadFile(defaultFile, targetMode);
      }
    } catch (err: any) {
      setTreeState({
        available: false,
        reason: err.message || "Failed to load source tree",
        entries: [],
      });
    } finally {
      setLoadingTree(false);
    }
  };

  const loadFile = async (entry: SourceEntry, activeMode: "git" | "output" = mode) => {
    try {
      setSelectedEntry(entry);
      setLoadingFile(true);
      setFileError(null);

      const parts = entry.path.split("/").slice(0, -1);
      if (parts.length > 0) {
        setExpandedDirs((prev) => {
          const next = new Set(prev);
          let acc = "";
          for (const p of parts) {
            acc = acc ? `${acc}/${p}` : p;
            next.add(acc);
          }
          return next;
        });
      }

      const qs = new URLSearchParams({
        mode: activeMode,
        path: entry.path,
      });
      if (entry.fileId) qs.set("fileId", entry.fileId);

      const res = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/api/deployments/${deploymentId}/source/file?${qs.toString()}`,
        { credentials: "include" }
      );
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Failed to fetch file content");
      }
      setFileData(json);
    } catch (err: any) {
      setFileError(err.message || "Could not read file");
      setFileData(null);
    } finally {
      setLoadingFile(false);
    }
  };

  useEffect(() => {
    loadTree(mode);
  }, [deploymentId, mode]);

  const filteredEntries = useMemo(() => {
    const raw = treeState?.entries || [];
    const q = filterText.trim().toLowerCase();
    if (!q) return raw;
    return raw.filter((e) => e.type !== "directory" && e.path.toLowerCase().includes(q));
  }, [treeState?.entries, filterText]);

  const treeNodes = useMemo(() => buildHierarchy(filteredEntries), [filteredEntries]);

  const toggleDir = (dirPath: string) => {
    setExpandedDirs((prev) => {
      const next = new Set(prev);
      if (next.has(dirPath)) next.delete(dirPath);
      else next.add(dirPath);
      return next;
    });
  };

  const renderTree = (nodes: TreeNode[], depth = 0) => {
    const isSearching = filterText.trim().length > 0;
    return nodes.map((node) => {
      if (node.type === "directory") {
        const isOpen = isSearching || expandedDirs.has(node.path);
        return (
          <div key={node.path}>
            <button
              type="button"
              onClick={() => toggleDir(node.path)}
              style={{ paddingLeft: `${12 + depth * 14}px` }}
              className="w-full flex items-center gap-2 py-2 pr-3 text-left text-[14px] text-zinc-200 hover:bg-[#1e1e24] hover:text-white transition-colors"
            >
              {isOpen ? (
                <ChevronDown className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
              )}
              {isOpen ? (
                <FolderOpen className="h-4 w-4 text-zinc-300 shrink-0" />
              ) : (
                <Folder className="h-4 w-4 text-zinc-400 shrink-0" />
              )}
              <span className="truncate font-medium">{node.name}</span>
            </button>
            {isOpen && <div>{renderTree(node.children, depth + 1)}</div>}
          </div>
        );
      }

      const isActive = selectedEntry?.path === node.path;
      return (
        <button
          key={node.path}
          type="button"
          onClick={() =>
            loadFile(
              { path: node.path, type: "file", size: node.size, fileId: node.fileId },
              mode
            )
          }
          style={{ paddingLeft: `${28 + depth * 14}px` }}
          className={`w-full flex items-center justify-between gap-2 py-2 pr-3 text-left text-[14px] transition-colors ${
            isActive
              ? "bg-[#232329] text-white font-semibold"
              : "text-zinc-300 hover:bg-[#1a1a20] hover:text-white"
          }`}
        >
          <span className="flex items-center gap-2 min-w-0">
            <FileCode2 className="h-4 w-4 text-zinc-400 shrink-0" />
            <span className="truncate">{node.name}</span>
          </span>
          {node.size > 0 && (
            <span className="text-[12px] font-medium text-zinc-400 tabular-nums shrink-0">
              {formatBytes(node.size)}
            </span>
          )}
        </button>
      );
    });
  };

  const lines = useMemo(() => {
    if (!fileData?.content) return [];
    return fileData.content.split(/\r?\n/);
  }, [fileData?.content]);

  const copyContent = () => {
    if (!fileData?.content) return;
    navigator.clipboard.writeText(fileData.content);
    setCopiedFile(true);
    setTimeout(() => setCopiedFile(false), 1500);
  };

  return (
    <div className="space-y-5 font-sans">
      {/* Top Source Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-[#141417] border border-zinc-800 rounded-2xl px-5 py-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex p-1 rounded-xl bg-[#101013] border border-zinc-800">
            <button
              type="button"
              onClick={() => setMode("git")}
              className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-lg text-[13px] font-semibold transition-colors ${
                mode === "git" ? "bg-white text-black" : "text-zinc-300 hover:text-white"
              }`}
            >
              <GitBranch className="h-3.5 w-3.5" /> Git Source
            </button>
            <button
              type="button"
              onClick={() => setMode("output")}
              className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-lg text-[13px] font-semibold transition-colors ${
                mode === "output" ? "bg-white text-black" : "text-zinc-300 hover:text-white"
              }`}
            >
              <Layers className="h-3.5 w-3.5" /> Build Output
            </button>
          </div>

          {treeState?.meta?.repoFullName && (
            <div className="flex flex-wrap items-center gap-2.5 text-[14px] text-zinc-200">
              <span className="font-semibold text-white">{treeState.meta.repoFullName}</span>
              {treeState.meta.branch && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#27272e] text-[12px] font-semibold text-white">
                  <GitBranch className="h-3.5 w-3.5" /> {treeState.meta.branch}
                </span>
              )}
              {treeState.meta.commitSha && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#27272e] text-[12px] font-semibold text-white tabular-nums">
                  <GitCommit className="h-3.5 w-3.5" /> {treeState.meta.commitSha.slice(0, 7)}
                </span>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-3 text-[13px] text-zinc-300">
          {typeof treeState?.meta?.totalFiles === "number" && (
            <span className="px-3 py-1 rounded-lg bg-[#1e1e24] font-medium text-zinc-200 tabular-nums">
              {treeState.meta.totalFiles} files · {formatBytes(treeState.meta.totalBytes || 0)}
            </span>
          )}
          {treeState?.meta?.githubUrl && (
            <a
              href={treeState.meta.githubUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#232329] hover:bg-[#2d2d35] border border-zinc-700 text-white font-semibold transition-colors"
            >
              GitHub Tree <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </div>
      </div>

      {/* Main Split Code Browser */}
      {loadingTree ? (
        <div className="h-[580px] rounded-2xl border border-zinc-800 bg-[#141417] flex items-center justify-center gap-3 text-zinc-300">
          <Loader2 className="h-5 w-5 animate-spin" />
          <span className="text-[14px] font-medium">Loading deployment file tree...</span>
        </div>
      ) : !treeState?.available ? (
        <div className="rounded-2xl border border-zinc-800 bg-[#141417] p-10 text-center space-y-4">
          <AlertTriangle className="h-8 w-8 text-amber-400 mx-auto" />
          <div className="text-[17px] font-semibold text-white">
            {mode === "output" ? "Build Output Tree Unavailable" : "Git Source Unavailable"}
          </div>
          <p className="text-[14px] text-zinc-300 max-w-xl mx-auto">
            {treeState?.reason || "Source tree is not exposed for this deployment."}
          </p>
          {mode === "output" && (
            <button
              type="button"
              onClick={() => setMode("git")}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white text-black text-[14px] font-semibold hover:bg-zinc-200 transition-colors"
            >
              <GitBranch className="h-4 w-4" /> Inspect Git Commit Source
            </button>
          )}
        </div>
      ) : (
        <div className="border border-zinc-800 rounded-2xl bg-[#141417] overflow-hidden grid grid-cols-1 lg:grid-cols-[320px_1fr] min-h-[640px]">
          {/* Left File Tree */}
          <div className="border-b lg:border-b-0 lg:border-r border-zinc-800 flex flex-col bg-[#141417] max-h-[720px]">
            <div className="p-3.5 border-b border-zinc-800 bg-[#1a1a20]">
              <div className="relative">
                <Search className="h-4 w-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={filterText}
                  onChange={(e) => setFilterText(e.target.value)}
                  placeholder="Search files..."
                  className="w-full bg-[#101013] border border-zinc-800 focus:border-zinc-600 rounded-xl pl-9 pr-3 py-2 text-[14px] text-white placeholder:text-zinc-500 outline-none"
                />
              </div>
            </div>
            <div className="flex-1 overflow-y-auto sidebar-scrollbar py-2">
              {treeNodes.length === 0 ? (
                <div className="px-4 py-6 text-center text-[14px] text-zinc-400">
                  No files match "{filterText}"
                </div>
              ) : (
                renderTree(treeNodes)
              )}
            </div>
          </div>

          {/* Right File Viewer */}
          <div className="flex flex-col bg-[#101013] min-w-0 max-h-[720px]">
            <div className="px-5 py-3.5 bg-[#1a1a20] border-b border-zinc-800 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <FileText className="h-4 w-4 text-zinc-300 shrink-0" />
                <span className="text-[14px] font-semibold text-white truncate">
                  {selectedEntry?.path || "Select a file"}
                </span>
                {fileData?.language && (
                  <span className="px-2.5 py-0.5 rounded-md bg-[#27272e] text-[12px] uppercase font-semibold text-white">
                    {fileData.language}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2.5">
                {fileData && (
                  <span className="text-[13px] font-medium text-zinc-300 tabular-nums">
                    {lines.length} lines · {formatBytes(fileData.size)}
                  </span>
                )}
                {fileData?.content && (
                  <button
                    type="button"
                    onClick={copyContent}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#232329] hover:bg-[#2d2d35] border border-zinc-700 text-[13px] font-semibold text-white transition-colors"
                  >
                    {copiedFile ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedFile ? "Copied" : "Copy"}
                  </button>
                )}
                {fileData?.htmlUrl && (
                  <a
                    href={fileData.htmlUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#232329] hover:bg-[#2d2d35] border border-zinc-700 text-[13px] text-white"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>
            </div>

            <div className="flex-1 overflow-auto sidebar-scrollbar">
              {loadingFile ? (
                <div className="h-full flex items-center justify-center gap-2 text-zinc-300 py-20">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span className="text-[14px]">Fetching file content...</span>
                </div>
              ) : fileError ? (
                <div className="p-8 text-center text-[14px] text-red-400">{fileError}</div>
              ) : fileData?.isBinary ? (
                <div className="p-12 text-center text-zinc-300 space-y-2">
                  <div className="text-[16px] font-semibold text-white">Binary File</div>
                  <div className="text-[14px]">
                    {fileData.path} ({formatBytes(fileData.size)}) cannot be rendered as plain text.
                  </div>
                </div>
              ) : fileData?.content !== undefined && fileData?.content !== null ? (
                <div className="font-[ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace] text-[13.5px] leading-[1.65] text-zinc-100 py-3">
                  {fileData.truncated && (
                    <div className="mx-4 mb-3 px-3.5 py-2 rounded-xl bg-amber-950/40 border border-amber-700 text-amber-200 text-[13px] font-sans font-medium">
                      File exceeds 1 MB preview limit; showing first 1 MB.
                    </div>
                  )}
                  <table className="w-full border-collapse">
                    <tbody>
                      {lines.map((line, i) => (
                        <tr key={i} className="hover:bg-[#1a1a20]/60">
                          <td className="select-none text-right pr-4 pl-4 text-zinc-500 w-14 align-top tabular-nums text-[12px]">
                            {i + 1}
                          </td>
                          <td className="pr-6 whitespace-pre text-zinc-100">{line || " "}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="p-12 text-center text-[14px] text-zinc-400">
                  Select a file from the explorer on the left to view its contents.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
