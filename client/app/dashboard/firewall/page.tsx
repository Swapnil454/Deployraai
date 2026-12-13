"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Plus, Loader2, Shield } from "lucide-react";
import { ProjectAvatar } from "@/components/dashboard/ProjectAvatar";

export default function FirewallProjectSelectorPage() {
  const router = useRouter();
  const [projects, setProjects] = useState<any[]>([]);
  const [loadingProjects, setLoadingProjects] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");

  const fetchProjects = useCallback(async () => {
    setLoadingProjects(true);
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || ""}/api/projects`, {
        credentials: "include",
      });
      if (res.ok) {
        const list = await res.json();
        setProjects(Array.isArray(list) ? list : []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingProjects(false);
    }
  }, []);

  useEffect(() => {
    fetchProjects();
  }, [fetchProjects]);

  const filtered = projects.filter((p) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      String(p.repoName || "").toLowerCase().includes(q) ||
      String(p.repoFullName || "").toLowerCase().includes(q)
    );
  });

  return (
    <div
      className="w-full flex-1 flex flex-col items-center bg-black px-8 font-sans"
      style={{ paddingTop: "11vh" }}
    >
      <div className="max-w-md w-full flex flex-col items-center">
        <div className="flex flex-col items-center mb-8">
          <div className="h-12 w-12 rounded-xl border border-zinc-800 flex items-center justify-center mb-4 bg-[#141417]">
            <Shield className="h-5 w-5 text-white" />
          </div>
          <h1 className="text-2xl font-semibold text-white mb-1.5">Firewall & WAF</h1>
          <p className="text-[15px] text-zinc-400">Choose a project to manage edge rules & traffic</p>
        </div>

        <div className="w-full flex flex-col gap-0">
          <input
            type="text"
            placeholder="Find Project..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-[#141417] border border-zinc-800 rounded-xl h-11 px-4 text-[15px] font-medium text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-600 transition-colors mb-3"
          />

          <div className="flex flex-col gap-1.5 w-full max-h-[320px] overflow-y-auto sidebar-scrollbar pr-1">
            {loadingProjects ? (
              <div className="py-8 flex justify-center">
                <Loader2 className="h-5 w-5 text-zinc-400 animate-spin" />
              </div>
            ) : filtered.length > 0 ? (
              filtered.map((p: any) => (
                <button
                  key={p._id}
                  onClick={() => router.push(`/dashboard/firewall/${p._id}`)}
                  className="w-full flex items-center justify-between gap-3.5 py-2.5 px-3.5 rounded-xl bg-[#141417] hover:bg-[#1e1e24] border border-zinc-800/80 text-left transition-colors group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-7 w-7 shrink-0 flex items-center justify-center overflow-hidden rounded-full">
                      <ProjectAvatar project={p} />
                    </div>
                    <span className="text-[15px] font-medium text-zinc-100 group-hover:text-white truncate">
                      {p.repoName}
                    </span>
                  </div>
                  <span className="text-[12px] font-semibold px-2 py-0.5 rounded bg-[#232329] text-zinc-200 shrink-0">
                    Open WAF
                  </span>
                </button>
              ))
            ) : (
              <div className="text-center py-6 text-[14px] text-zinc-500">No matching projects found.</div>
            )}
          </div>

          <button
            onClick={() => router.push("/dashboard/new-deployment")}
            className="w-full flex items-center gap-3.5 py-2.5 px-3.5 rounded-xl bg-[#141417] hover:bg-[#1e1e24] border border-zinc-800/80 text-left transition-colors mt-3 group"
          >
            <div className="h-7 w-7 rounded-full border border-zinc-700 flex items-center justify-center shrink-0">
              <Plus className="h-4 w-4 text-zinc-400 group-hover:text-white" />
            </div>
            <span className="text-[15px] font-medium text-zinc-200 group-hover:text-white">
              Deploy a New Project
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
