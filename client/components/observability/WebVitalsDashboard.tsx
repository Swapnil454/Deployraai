"use client";

import React from "react";
import { Layout, MousePointer2, Activity, Timer, Zap } from "lucide-react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';

interface VitalScore {
  metric: string;
  p75_value: number;
  sample_count: number;
}

interface RouteVital {
  route: string;
  metrics: Record<string, { p75_value: number; sample_count: number }>;
}

export function WebVitalsDashboard({ 
  vitals, 
  routeVitals, 
  timeseries = []
}: { 
  vitals: VitalScore[], 
  routeVitals: RouteVital[],
  timeseries?: any[]
}) {
  
  const getVitalScore = (name: string): VitalScore | undefined => {
    return vitals.find(v => v.metric === name);
  };

  const getGrade = (metricName: string, value: number) => {
    if (metricName === 'LCP') {
      if (value <= 2500) return 'good';
      if (value <= 4000) return 'needs-improvement';
      return 'poor';
    }
    if (metricName === 'INP') {
      if (value <= 200) return 'good';
      if (value <= 500) return 'needs-improvement';
      return 'poor';
    }
    if (metricName === 'FCP') {
      if (value <= 1800) return 'good';
      if (value <= 3000) return 'needs-improvement';
      return 'poor';
    }
    if (metricName === 'TTFB') {
      if (value <= 800) return 'good';
      if (value <= 1800) return 'needs-improvement';
      return 'poor';
    }
    if (metricName === 'CLS') {
      if (value <= 0.1) return 'good';
      if (value <= 0.25) return 'needs-improvement';
      return 'poor';
    }
    return 'unknown';
  };

  const getGradeColor = (grade: string) => {
    if (grade === 'good') return 'text-emerald-400';
    if (grade === 'needs-improvement') return 'text-amber-400';
    if (grade === 'poor') return 'text-rose-500';
    return 'text-zinc-500';
  };

  const getGradeLabel = (grade: string) => {
    if (grade === 'good') return 'Good';
    if (grade === 'needs-improvement') return 'Needs Work';
    if (grade === 'poor') return 'Poor';
    return 'N/A';
  };

  const getGradeBg = (grade: string) => {
    if (grade === 'good') return 'bg-emerald-500/10 border-emerald-500/20';
    if (grade === 'needs-improvement') return 'bg-amber-500/10 border-amber-500/20';
    if (grade === 'poor') return 'bg-rose-500/10 border-rose-500/20';
    return 'bg-zinc-800/50 border-zinc-800';
  };

  const formatValue = (metric: string, value: number) => {
    if (metric === 'CLS') return value.toFixed(3);
    return Math.round(value) + 'ms';
  };

  const renderSummaryCard = (
    name: string, 
    label: string, 
    icon: React.ReactNode, 
    isTimeBased: boolean = true
  ) => {
    const data = getVitalScore(name);
    
    if (!data || data.sample_count < 1) {
      return (
        <div className="bg-[#18181d] border border-zinc-700/80 rounded-2xl p-5 flex flex-col justify-between hover:border-zinc-600 transition-colors min-h-[148px]">
          <div className="flex items-start justify-between gap-2 mb-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-[#272730] border border-zinc-600/80 shrink-0 flex items-center justify-center text-zinc-300">
                {icon}
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-zinc-200 tracking-tight truncate">{name}</h3>
                <p className="text-[11px] text-zinc-500 truncate">{label}</p>
              </div>
            </div>
          </div>
          <div className="flex items-center justify-between mt-auto pt-2 border-t border-zinc-800/80">
            <span className="text-xs font-medium text-zinc-500">No data in window</span>
            <span className="text-[11px] font-mono text-zinc-600">0 samples</span>
          </div>
        </div>
      );
    }

    const grade = getGrade(name, data.p75_value);
    const gradeColor = getGradeColor(grade);
    
    const formatted = isTimeBased ? Math.round(data.p75_value) : data.p75_value.toFixed(3);
    const unit = isTimeBased ? 'ms' : '';

    return (
      <div className="bg-[#18181d] border border-zinc-700/80 rounded-2xl p-5 flex flex-col justify-between hover:border-zinc-600 transition-colors min-h-[148px]">
        
        <div className="flex items-start justify-between gap-2 mb-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#272730] border border-zinc-600/80 shrink-0 flex items-center justify-center text-zinc-200">
              {icon}
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-white tracking-tight truncate">{name}</h3>
              <p className="text-[11px] text-zinc-400 truncate" title={label}>{label}</p>
            </div>
          </div>
          <span className={`px-2 py-0.5 text-[11px] font-medium rounded-md border shrink-0 ${getGradeBg(grade)} ${gradeColor}`}>
            {getGradeLabel(grade)}
          </span>
        </div>
        
        <div className="mt-auto flex flex-col">
          <div className="flex items-baseline justify-between gap-2 mb-3">
            <div className="flex items-baseline gap-1">
              <span className={`text-3xl font-bold tracking-tight tabular-nums ${gradeColor}`}>
                {formatted}
              </span>
              {unit && <span className="text-xs font-medium text-zinc-400">{unit}</span>}
            </div>
            <span className="text-[11px] text-zinc-400 font-mono">
              p75 · {data.sample_count}
            </span>
          </div>

          {/* Threshold Progress Bar */}
          <div className="w-full bg-[#121216] rounded-full h-1.5 overflow-hidden flex relative border border-zinc-700/70">
            {name === 'CLS' ? (
               <>
                 <div className="h-full bg-emerald-500/60" style={{ width: '33.33%' }}></div>
                 <div className="h-full bg-amber-500/60" style={{ width: '50%' }}></div>
                 <div className="h-full bg-rose-500/60" style={{ width: '16.67%' }}></div>
                 <div className="absolute top-0 bottom-0 w-1.5 bg-white rounded-full z-10" 
                      style={{ left: `${Math.min((data.p75_value / 0.3) * 100, 97)}%` }}></div>
               </>
            ) : (
              <>
                 <div className="h-full bg-emerald-500/60" style={{ width: '33.33%' }}></div>
                 <div className="h-full bg-amber-500/60" style={{ width: '33.33%' }}></div>
                 <div className="h-full bg-rose-500/60" style={{ width: '33.34%' }}></div>
                 <div className="absolute top-0 bottom-0 w-1.5 bg-white rounded-full z-10" 
                      style={{ 
                        left: `${Math.min(
                          (data.p75_value / (name === 'INP' ? 750 : name === 'TTFB' ? 2500 : 6000)) * 100, 
                          97
                        )}%` 
                      }}></div>
              </>
            )}
          </div>
        </div>
      </div>
    );
  };

  // Process route breakdown (always show real measurements even with < 10 samples)
  const routeRows = routeVitals.map(r => {
    const lcp = r.metrics['LCP'];
    const inp = r.metrics['INP'];
    const cls = r.metrics['CLS'];

    const samples = (lcp?.sample_count || 0) + (inp?.sample_count || 0) + (cls?.sample_count || 0);
    const hasData = Boolean(lcp || inp || cls || Object.keys(r.metrics || {}).length > 0);

    let routeGrade = 'insufficient';
    if (hasData) {
      const grades = [];
      if (lcp) grades.push(getGrade('LCP', lcp.p75_value));
      if (inp) grades.push(getGrade('INP', inp.p75_value));
      if (cls) grades.push(getGrade('CLS', cls.p75_value));

      if (grades.includes('poor')) routeGrade = 'poor';
      else if (grades.includes('needs-improvement')) routeGrade = 'needs-improvement';
      else if (grades.length > 0) routeGrade = 'good';
    }

    return { ...r, samples, routeGrade, lcp, inp, cls, hasData };
  }).sort((a, b) => b.samples - a.samples);

  return (
    <div className="space-y-6 mb-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
        {renderSummaryCard('LCP', 'Largest Contentful Paint', <Layout className="h-4 w-4" />)}
        {renderSummaryCard('INP', 'Interaction to Next Paint', <MousePointer2 className="h-4 w-4" />)}
        {renderSummaryCard('CLS', 'Cumulative Layout Shift', <Activity className="h-4 w-4" />, false)}
        {renderSummaryCard('FCP', 'First Contentful Paint', <Timer className="h-4 w-4" />)}
        {renderSummaryCard('TTFB', 'Time to First Byte', <Zap className="h-4 w-4" />)}
      </div>

      <div className="bg-[#18181d] border border-zinc-700/80 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 bg-[#21212a] border-b border-zinc-700/75 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-white">Vitals Overview</h2>
            <p className="text-xs text-zinc-400 mt-0.5">p75 LCP, INP, and CLS trends across the selected time window</p>
          </div>
          <span className="px-2.5 py-1 rounded-md bg-[#272730] border border-zinc-600/80 text-[11px] font-mono text-zinc-300">
            {timeseries.length} buckets
          </span>
        </div>
        <div className="p-5 sm:p-6 h-[320px] relative bg-[#141418]">
          {timeseries.length === 0 ? (
            <div className="absolute inset-0 flex items-center justify-center text-sm text-zinc-500">
              No timeseries data recorded in this window yet.
            </div>
          ) : null}
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={timeseries} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="rumLcpGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#34d399" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#34d399" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="rumInpGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#60a5fa" stopOpacity={0.18} />
                    <stop offset="95%" stopColor="#60a5fa" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="rumClsGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#fbbf24" stopOpacity={0.16} />
                    <stop offset="95%" stopColor="#fbbf24" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                <XAxis 
                  dataKey="timestamp" 
                  type="number"
                  domain={['dataMin', 'dataMax']}
                  tickFormatter={(unixTime) => {
                    const d = new Date(unixTime);
                    const range = timeseries.length > 1
                      ? timeseries[timeseries.length - 1].timestamp - timeseries[0].timestamp
                      : 0;
                    if (range > 24 * 60 * 60 * 1000) return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
                    return d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
                  }}
                  stroke="#52525b" 
                  tick={{ fill: '#a1a1aa', fontSize: 12 }} 
                  minTickGap={30}
                />
                
                {/* Left Axis for LCP/INP (ms) */}
                <YAxis 
                  yAxisId="time" 
                  orientation="left" 
                  stroke="#52525b" 
                  tick={{ fill: '#a1a1aa', fontSize: 12 }}
                  tickFormatter={(val) => `${val}ms`}
                />
                
                {/* Right Axis for CLS (score) */}
                <YAxis 
                  yAxisId="score" 
                  orientation="right" 
                  stroke="#52525b" 
                  tick={{ fill: '#a1a1aa', fontSize: 12 }}
                  tickFormatter={(val) => val.toFixed(2)}
                  domain={[0, (dataMax: number) => Math.max(0.25, dataMax * 1.2)]}
                />
                
                <Tooltip 
                  contentStyle={{ backgroundColor: '#121216', borderColor: '#3f3f46', borderRadius: '10px', color: '#f4f4f5' }}
                  labelFormatter={(label) => new Date(label).toLocaleString()}
                  formatter={(value: any, name: any) => {
                    if (name === 'CLS') return [Number(value).toFixed(3), name];
                    return [`${Math.round(value)}ms`, name];
                  }}
                />
                <Legend iconType="circle" wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }} />
                
                <Area 
                  yAxisId="time"
                  type="monotone" 
                  dataKey="LCP.p75_value" 
                  name="LCP" 
                  stroke="#34d399" 
                  fill="url(#rumLcpGrad)"
                  strokeWidth={2} 
                  dot={false}
                  activeDot={{ r: 4, strokeWidth: 0, fill: '#34d399' }}
                  connectNulls
                />
                <Area 
                  yAxisId="time"
                  type="monotone" 
                  dataKey="INP.p75_value" 
                  name="INP" 
                  stroke="#60a5fa" 
                  fill="url(#rumInpGrad)"
                  strokeWidth={2} 
                  dot={false}
                  activeDot={{ r: 4, strokeWidth: 0, fill: '#60a5fa' }}
                  connectNulls
                />
                <Area 
                  yAxisId="score"
                  type="monotone" 
                  dataKey="CLS.p75_value" 
                  name="CLS" 
                  stroke="#fbbf24" 
                  fill="url(#rumClsGrad)"
                  strokeWidth={2} 
                  dot={false}
                  activeDot={{ r: 4, strokeWidth: 0, fill: '#fbbf24' }}
                  connectNulls
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

      <div className="bg-[#18181d] border border-zinc-700/80 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 bg-[#21212a] border-b border-zinc-700/75 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-white">Route Breakdown (p75)</h2>
            <p className="text-xs text-zinc-400 mt-0.5">{routeRows.length} measured route{routeRows.length !== 1 ? 's' : ''}</p>
          </div>
          <span className="px-2.5 py-1 rounded-md bg-[#272730] border border-zinc-600/80 text-[11px] text-zinc-300">Excludes TTFB &amp; FCP</span>
        </div>
        
        {routeRows.length === 0 ? (
           <div className="p-10 text-center text-sm text-zinc-500 bg-[#141418]">No route vitals recorded yet.</div>
        ) : (
          <div className="overflow-x-auto bg-[#141418]">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#1b1b22] border-b border-zinc-700/75 text-zinc-300 text-xs uppercase tracking-wider">
                <tr>
                  <th className="px-5 py-3.5 font-semibold">Route</th>
                  <th className="px-5 py-3.5 font-semibold">LCP</th>
                  <th className="px-5 py-3.5 font-semibold">INP</th>
                  <th className="px-5 py-3.5 font-semibold">CLS</th>
                  <th className="px-5 py-3.5 font-semibold">Overall Grade</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/80">
                {routeRows.map(row => (
                  <tr key={row.route} className="hover:bg-[#1f1f27] transition-colors group">
                    <td className="px-5 py-4 font-mono text-zinc-200 group-hover:text-white font-medium">
                      {row.route || '/'}
                    </td>
                    <td className="px-5 py-4">
                      {row.lcp && row.hasData ? (
                        <span className={getGradeColor(getGrade('LCP', row.lcp.p75_value))}>
                          {formatValue('LCP', row.lcp.p75_value)}
                        </span>
                      ) : <span className="text-zinc-600">-</span>}
                    </td>
                    <td className="px-5 py-4">
                      {row.inp && row.hasData ? (
                        <span className={getGradeColor(getGrade('INP', row.inp.p75_value))}>
                          {formatValue('INP', row.inp.p75_value)}
                        </span>
                      ) : <span className="text-zinc-600">-</span>}
                    </td>
                    <td className="px-5 py-4">
                      {row.cls && row.hasData ? (
                        <span className={getGradeColor(getGrade('CLS', row.cls.p75_value))}>
                          {formatValue('CLS', row.cls.p75_value)}
                        </span>
                      ) : <span className="text-zinc-600">-</span>}
                    </td>
                    <td className="px-5 py-4">
                      {row.routeGrade === 'insufficient' ? (
                        <span className="px-2 py-1 bg-zinc-800/50 text-zinc-400 text-xs rounded-md border border-zinc-800">
                          Insufficient Data
                        </span>
                      ) : (
                        <span className={`px-2.5 py-1 text-xs font-medium rounded-md border capitalize ${getGradeBg(row.routeGrade)} ${getGradeColor(row.routeGrade)}`}>
                          {row.routeGrade.replace('-', ' ')}{row.samples < 10 ? ` (${row.samples})` : ''}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
