"use client";

import React, { useEffect, useState } from "react";
import { Loader2, Target, AlertCircle } from "lucide-react";

interface SLO {
  id: string;
  metric: string;
  target: number;
  windowDays: number;
  currentPerformance: number;
  isMet: boolean;
  budget: {
    total: number;
    consumed: number;
    remaining: number;
    status: string;
  };
}

export default function SLOWidget({ projectId }: { projectId: string }) {
  const [slos, setSlos] = useState<SLO[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchSLOs = async () => {
      try {
        const apiBase = process.env.NEXT_PUBLIC_API_URL || "";
        const res = await fetch(`${apiBase}/api/projects/${projectId}/slos`, {
          credentials: "include",
        });
        if (res.ok) {
          const rows = await res.json();
          const list = Array.isArray(rows) ? rows : rows?.slos || [];
          const withStatus = await Promise.all(
            list.map(async (s: any) => {
              if (s.budget) return s;
              const sr = await fetch(`${apiBase}/api/projects/${projectId}/slos/${s.id}/status`, {
                credentials: "include",
              });
              const st = sr.ok ? await sr.json() : null;
              return {
                id: s.id,
                metric: s.name || s.type,
                target: Number(s.target_percentage || 99.9),
                windowDays: s.window_days || 30,
                currentPerformance: Number((st?.actualSuccessPercentage ?? 100).toFixed(2)),
                isMet: st ? st.isMet : true,
                budget: {
                  total: 100,
                  consumed: Math.max(0, Number(st?.budgetUsedPercentage ?? 0)),
                  remaining: Math.max(0, Number(st?.budgetRemainingPercentage ?? 100)),
                  status: st?.hasData ? "active" : "no_data",
                },
              };
            })
          );
          setSlos(withStatus);
        }
      } catch (err) {
        console.error("Failed to fetch SLOs", err);
      } finally {
        setLoading(false);
      }
    };
    fetchSLOs();
  }, [projectId]);

  if (loading) {
    return (
      <div className="flex justify-center items-center h-48 bg-[#18181d] rounded-2xl border border-zinc-700/80">
        <Loader2 className="h-6 w-6 animate-spin text-indigo-400" />
      </div>
    );
  }

  if (slos.length === 0) {
    return (
      <div className="flex flex-col justify-center items-center h-48 bg-[#18181d] rounded-2xl border border-zinc-700/80 p-6 text-center">
        <Target className="h-8 w-8 text-zinc-500 mb-2" />
        <h3 className="text-zinc-200 font-medium">No SLOs defined</h3>
        <p className="text-xs text-zinc-400 mt-1">Configure Service Level Objectives to track error budgets.</p>
      </div>
    );
  }

  return (
    <div className="bg-[#18181d] border border-zinc-700/80 rounded-2xl p-5 sm:p-6 h-full flex flex-col overflow-y-auto">
      <h3 className="text-base font-semibold text-white mb-4 flex items-center gap-2">
        <Target className="h-4 w-4 text-indigo-400" />
        Service Level Objectives
      </h3>
      <div className="space-y-4">
        {slos.map(slo => {
          const budgetPercent = slo.budget.total > 0 ? Math.max(0, Math.min(100, (slo.budget.remaining / slo.budget.total) * 100)) : 100;
          return (
            <div key={slo.id} className="border border-zinc-700/80 rounded-xl p-4 bg-[#141418]">
              <div className="flex justify-between items-center mb-2">
                <span className="font-medium capitalize text-sm">{slo.metric.replace('_', ' ')} (Last {slo.windowDays}d)</span>
                <span className={`text-xs px-2 py-1 rounded-full ${slo.isMet ? 'bg-emerald-500/10 text-emerald-500' : 'bg-red-500/10 text-red-500'}`}>
                  {slo.currentPerformance}% / {slo.target}%
                </span>
              </div>
              
              <div className="mt-3">
                <div className="flex justify-between text-xs text-zinc-400 mb-1">
                  <span>Error Budget Remaining</span>
                  <span>{Math.round(budgetPercent)}%</span>
                </div>
                <div className="h-2 w-full bg-zinc-800 rounded-full overflow-hidden">
                  <div 
                    className={`h-full ${budgetPercent > 50 ? 'bg-emerald-500' : budgetPercent > 20 ? 'bg-yellow-500' : 'bg-red-500'}`} 
                    style={{ width: `${budgetPercent}%` }}
                  ></div>
                </div>
                {budgetPercent <= 20 && (
                  <p className="text-xs text-red-500 mt-2 flex items-center gap-1">
                    <AlertCircle className="h-3 w-3" />
                    Error budget is nearly exhausted. Freeze deployments recommended.
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
