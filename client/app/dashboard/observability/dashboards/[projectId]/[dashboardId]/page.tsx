"use client";

import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useParams, useRouter } from "next/navigation";
import { Loader2, Plus, ArrowLeft, X, LayoutDashboard, ChevronDown, Check, Edit2, LayoutGrid } from "lucide-react";
import Link from "next/link";
import GridLayout from "react-grid-layout";
import "react-grid-layout/css/styles.css";
import "react-resizable/css/styles.css";
import { debounce } from "lodash";
import { DashboardWidget, WidgetDef } from "@/components/observability/DashboardWidget";
import { toast } from "sonner";

function CustomSelect({ value, onChange, options, label, direction = 'down' }: { value: string, onChange: (v: string) => void, options: {label: string, value: string}[], label: string, direction?: 'up' | 'down' }) {
  const [open, setOpen] = useState(false);
  
  useEffect(() => {
    const handleClick = () => setOpen(false);
    if (open) window.addEventListener('click', handleClick);
    return () => window.removeEventListener('click', handleClick);
  }, [open]);

  return (
    <div className="relative" onClick={(e) => e.stopPropagation()}>
      <label className="block text-xs font-semibold text-zinc-400 mb-1.5 tracking-tight uppercase">{label}</label>
      <button 
        type="button"
        onClick={() => setOpen(!open)}
        className="w-full bg-[#272730] border border-zinc-600/80 hover:border-zinc-500 rounded-lg px-3.5 py-2.5 text-sm text-white focus:outline-none transition-colors flex items-center justify-between"
      >
        <span className="truncate pr-2">{options.find(o => o.value === value)?.label || "Select..."}</span>
        <ChevronDown className={`h-4 w-4 text-zinc-400 transition-transform ${open ? 'rotate-180' : ''} shrink-0`} />
      </button>
      
      {open && (
        <div className={`absolute z-50 ${direction === 'up' ? 'bottom-full mb-2' : 'top-full mt-2'} w-full bg-[#1c1c22] border border-zinc-700 rounded-lg shadow-2xl py-1.5 overflow-hidden animate-in fade-in zoom-in-95 duration-100`}>
          {options.map(opt => (
            <button
              key={opt.value}
              type="button"
              onClick={() => { onChange(opt.value); setOpen(false); }}
              className={`w-full text-left px-3.5 py-2.5 text-sm flex items-center justify-between hover:bg-[#272730] transition-colors ${value === opt.value ? 'text-white font-medium bg-[#2c2c36]' : 'text-zinc-300'}`}
            >
              <span className="truncate pr-2">{opt.label}</span>
              {value === opt.value && <Check className="h-4 w-4 shrink-0 text-white" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function SingleDashboardPage() {
  const params = useParams();
  const projectId = params?.projectId as string;
  const dashboardId = params?.dashboardId as string;
  const router = useRouter();

  const [dashboard, setDashboard] = useState<any>(null);
  const [layout, setLayout] = useState<any[]>([]);
  const [widgets, setWidgets] = useState<WidgetDef[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [availableEvents, setAvailableEvents] = useState<string[]>([]);

  // Widget Builder State
  const [wTitle, setWTitle] = useState("");
  const [wEventName, setWEventName] = useState("");
  const [wType, setWType] = useState<'line' | 'bar' | 'number'>('line');
  const [wAgg, setWAgg] = useState<'COUNT' | 'SUM' | 'AVG' | 'MIN' | 'MAX'>('COUNT');
  const [wProp, setWProp] = useState("");
  const [wWindow, setWWindow] = useState<'1h' | '24h' | '7d'>('24h');
  const [errorMsg, setErrorMsg] = useState("");
  const gridContainerRef = useRef<HTMLDivElement | null>(null);
  const [gridWidth, setGridWidth] = useState(1120);

  useEffect(() => {
    const el = gridContainerRef.current;
    if (!el) return;
    const updateWidth = () => {
      const inner = Math.max(360, el.clientWidth - 32);
      setGridWidth(inner);
    };
    updateWidth();
    const ro = new ResizeObserver(updateWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, [loading, widgets.length]);

  const handleAutoAlign = () => {
    let curX = 0;
    let curY = 0;
    let rowH = 0;
    const aligned = widgets.map((w) => {
      const prev = layout.find((l) => l.i === w.id);
      const itemW = Math.max(3, prev?.w || 6);
      const itemH = Math.max(3, prev?.h || 3);
      if (curX + itemW > 12) {
        curX = 0;
        curY += rowH;
        rowH = 0;
      }
      const nextItem = {
        i: w.id,
        x: curX,
        y: curY,
        w: itemW,
        h: itemH,
        minW: 3,
        minH: 3,
      };
      curX += itemW;
      rowH = Math.max(rowH, itemH);
      return nextItem;
    });
    setLayout(aligned);
    saveLayout(aligned, widgets);
    toast.success("Widgets aligned cleanly", { position: "bottom-right" });
  };

  const fetchAvailableEvents = useCallback(async () => {
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || ''}/api/observability/custom-dashboards/events?projectId=${projectId}`, { credentials: 'include' });
      if (res.ok) {
        const data = await res.json();
        setAvailableEvents(data.events || []);
      }
    } catch (err) {
      console.error(err);
    }
  }, [projectId]);

  const fetchDashboard = useCallback(async () => {
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || ''}/api/observability/custom-dashboards/${dashboardId}?projectId=${projectId}`, { credentials: 'include' });
      if (res.ok) {
        const data = await res.json();
        setDashboard(data.dashboard);
        setLayout(data.dashboard.layout_json || []);
        setWidgets(data.dashboard.widgets_json || []);
      } else {
        router.push(`/dashboard/observability/dashboards/${projectId}`);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [dashboardId, projectId, router]);

  useEffect(() => {
    fetchDashboard();
    fetchAvailableEvents();
  }, [fetchDashboard, fetchAvailableEvents]);

  // Handle Debounced Save Layout
  const saveLayout = useMemo(
    () => debounce(async (newLayout: any[], currentWidgets: WidgetDef[]) => {
      try {
        await fetch(`${process.env.NEXT_PUBLIC_API_URL || ''}/api/observability/custom-dashboards/${dashboardId}?projectId=${projectId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ layout_json: newLayout, widgets_json: currentWidgets }),
        });
      } catch (err) {
        console.error("Failed to save layout:", err);
      }
    }, 1000),
    [dashboardId, projectId]
  );

  const onLayoutChange = (newLayout: any) => {
    setLayout(newLayout as any[]);
    if (!loading && dashboard) {
      saveLayout(newLayout as any[], widgets);
    }
  };

  const handleAddWidget = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");

    if (!wTitle.trim() || !wEventName.trim()) {
      setErrorMsg("Title and Event Name are required.");
      return;
    }
    if (wAgg !== 'COUNT' && !wProp.trim()) {
      setErrorMsg(`Property name is required for ${wAgg} aggregation.`);
      return;
    }
    if (wProp && !/^[a-zA-Z0-9_.]{1,64}$/.test(wProp)) {
      setErrorMsg("Property name must be alphanumeric, dots, or underscores only (max 64 chars).");
      return;
    }

    const newWidget: WidgetDef = {
      id: crypto.randomUUID(),
      title: wTitle.trim(),
      eventName: wEventName.trim(),
      chartType: wType,
      aggregation: wAgg,
      property: wAgg !== 'COUNT' ? wProp.trim() : undefined,
      window: wWindow
    };

    const newLayoutItem = {
      i: newWidget.id,
      x: (layout.length * 6) % 12,
      y: Infinity, // puts it at the bottom
      w: 6,
      h: 3,
      minW: 3,
      minH: 3
    };

    const updatedWidgets = [...widgets, newWidget];
    const updatedLayout = [...layout, newLayoutItem];
    
    setWidgets(updatedWidgets);
    setLayout(updatedLayout);
    saveLayout(updatedLayout, updatedWidgets);
    
    setModalOpen(false);
    toast.success("Widget saved successfully!", { position: 'bottom-right' });
    
    // Reset form
    setWTitle(""); setWEventName(""); setWProp("");
    setWType("line"); setWAgg("COUNT"); setWWindow("24h");
  };

  const removeWidget = (id: string) => {
    const updatedWidgets = widgets.filter(w => w.id !== id);
    const updatedLayout = layout.filter(l => l.i !== id);
    setWidgets(updatedWidgets);
    setLayout(updatedLayout);
    saveLayout(updatedLayout, updatedWidgets);
  };

  const handleNameChange = async (e: React.FocusEvent<HTMLInputElement>) => {
    const newName = e.target.value.trim();
    if (!newName || newName === dashboard?.name) return;
    
    setDashboard({ ...dashboard, name: newName });
    await fetch(`${process.env.NEXT_PUBLIC_API_URL || ''}/api/observability/custom-dashboards/${dashboardId}?projectId=${projectId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ name: newName }),
    });
  };

  if (loading) {
    return (
      <div className="w-full min-h-screen bg-black flex items-center justify-center text-zinc-400">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-full bg-black text-white p-4 sm:p-8 flex flex-col">
      <div className="w-full flex-1 flex flex-col space-y-5">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800/80 pb-5 shrink-0">
          <div className="flex items-start gap-3">
            <Link
              href={`/dashboard/observability/dashboards/${projectId}`}
              className="mt-1 p-2.5 bg-[#18181b] border border-zinc-700/80 hover:border-zinc-500 rounded-lg text-zinc-300 hover:text-white transition-colors"
              title="Back to Custom Dashboards"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-zinc-400">
                Custom Dashboard
              </span>
              <div className="relative flex items-center group mt-1">
                <input
                  type="text"
                  defaultValue={dashboard?.name}
                  onBlur={handleNameChange}
                  className="bg-transparent text-2xl font-bold text-white tracking-tight outline-none focus:bg-[#18181b] focus:ring-1 focus:ring-zinc-600 hover:bg-[#18181b] rounded-lg px-2.5 py-1 -ml-2.5 transition-all w-64 sm:w-80 pr-8"
                  placeholder="Dashboard Name"
                />
                <Edit2 className="h-3.5 w-3.5 text-zinc-400 absolute right-2.5 opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity" />
              </div>
              <p className="text-xs sm:text-sm text-zinc-400 mt-1">
                Drag widget headers or resize corners freely · Changes auto-save
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {widgets.length > 0 && (
              <>
                <span className="hidden sm:inline-flex items-center px-3 py-1.5 rounded-lg bg-[#18181b] border border-zinc-700/80 text-xs font-medium text-zinc-300">
                  {widgets.length} {widgets.length === 1 ? "Widget" : "Widgets"}
                </span>
                <button
                  type="button"
                  onClick={handleAutoAlign}
                  className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-[#272730] border border-zinc-600/80 text-zinc-100 hover:bg-[#31313c] hover:border-zinc-500 transition-colors"
                  title="Pack all widgets neatly from left to right"
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                  Auto-Align
                </button>
              </>
            )}
            <button
              onClick={() => setModalOpen(true)}
              className="flex items-center gap-2 bg-white text-black hover:bg-zinc-200 px-4 py-2 text-sm font-semibold rounded-lg transition-colors shadow-sm"
            >
              <Plus className="h-4 w-4" />
              Add Widget
            </button>
          </div>
        </header>

        {/* Grid Workspace Container */}
        <div
          ref={gridContainerRef}
          className="flex-1 min-h-[600px] rounded-2xl border border-zinc-800/90 bg-[#09090b] p-4"
          style={
            widgets.length > 0
              ? {
                  backgroundImage: 'radial-gradient(#27272a 1px, transparent 1px)',
                  backgroundSize: '24px 24px',
                }
              : undefined
          }
        >
          {widgets.length === 0 ? (
            <div className="h-full min-h-[540px] border border-dashed border-zinc-700/80 bg-[#18181b] rounded-2xl flex flex-col items-center justify-center text-center p-6">
              <div className="h-14 w-14 rounded-2xl bg-[#202026] border border-zinc-700/80 flex items-center justify-center mb-5">
                <LayoutDashboard className="h-6 w-6 text-zinc-300" />
              </div>
              <h3 className="text-lg font-semibold text-white mb-2 tracking-tight">This dashboard is empty</h3>
              <p className="text-sm text-zinc-400 mb-6 max-w-sm leading-relaxed">
                Add your first widget to start visualizing custom business metrics and event data.
              </p>
              <button
                onClick={() => setModalOpen(true)}
                className="flex items-center gap-2 bg-white text-black hover:bg-zinc-200 px-5 py-2.5 text-sm font-semibold rounded-lg transition-colors shadow-sm"
              >
                <Plus className="h-4 w-4" />
                Add First Widget
              </button>
            </div>
          ) : (
            <GridLayout
              className="layout"
              layout={layout}
              width={gridWidth}
              {...({ cols: 12 } as any)}
              rowHeight={118}
              margin={[16, 16]}
              draggableHandle=".drag-handle"
              onLayoutChange={onLayoutChange}
            >
              {widgets.map(w => (
                <div key={w.id} className="relative group h-full">
                  <DashboardWidget
                    projectId={projectId}
                    widget={w}
                    onDelete={() => removeWidget(w.id)}
                  />
                </div>
              ))}
            </GridLayout>
          )}
        </div>
      </div>

      {/* Add Widget Modal */}
      {modalOpen && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-[#18181b] border border-zinc-700/80 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between p-5 bg-[#202026] border-b border-zinc-700/75">
              <h2 className="text-lg font-semibold text-white tracking-tight">Add Widget</h2>
              <button onClick={() => setModalOpen(false)} className="text-zinc-400 hover:text-white transition-colors p-1 rounded-md hover:bg-[#272730]">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleAddWidget} className="p-6 flex flex-col gap-5">
              {errorMsg && (
                <div className="bg-red-500/10 border border-red-500/30 text-red-400 text-sm p-3 rounded-lg">
                  {errorMsg}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-zinc-400 mb-1.5 tracking-tight uppercase">Widget Title</label>
                <input
                  type="text"
                  value={wTitle}
                  onChange={e => setWTitle(e.target.value)}
                  placeholder="e.g., Pro Plan Signups"
                  className="w-full bg-[#202026] border border-zinc-700 rounded-lg px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-zinc-500 transition-colors"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-400 mb-1.5 tracking-tight uppercase">Event Name (Exact Match)</label>
                <input
                  type="text"
                  value={wEventName}
                  onChange={e => setWEventName(e.target.value)}
                  placeholder="e.g., User Signed Up"
                  list="eventNamesList"
                  className="w-full bg-[#202026] border border-zinc-700 rounded-lg px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-zinc-500 transition-colors"
                />
                <datalist id="eventNamesList">
                  {availableEvents.map(ev => (
                    <option key={ev} value={ev} />
                  ))}
                </datalist>
              </div>

              <div className="grid grid-cols-2 gap-5">
                <CustomSelect
                  label="Chart Type"
                  value={wType}
                  onChange={(v) => setWType(v as any)}
                  options={[
                    { label: 'Line Chart', value: 'line' },
                    { label: 'Bar Chart', value: 'bar' },
                    { label: 'Big Number', value: 'number' }
                  ]}
                />
                <CustomSelect
                  label="Time Window"
                  value={wWindow}
                  onChange={(v) => setWWindow(v as any)}
                  options={[
                    { label: 'Last 1 Hour', value: '1h' },
                    { label: 'Last 24 Hours', value: '24h' },
                    { label: 'Last 7 Days', value: '7d' }
                  ]}
                />
              </div>

              <div className="grid grid-cols-2 gap-5">
                <CustomSelect
                  label="Aggregation"
                  value={wAgg}
                  onChange={(v) => setWAgg(v as any)}
                  direction="up"
                  options={[
                    { label: 'Count Total Events', value: 'COUNT' },
                    { label: 'Sum of Property', value: 'SUM' },
                    { label: 'Average of Property', value: 'AVG' },
                    { label: 'Max of Property', value: 'MAX' },
                    { label: 'Min of Property', value: 'MIN' }
                  ]}
                />
                {wAgg !== 'COUNT' && (
                  <div>
                    <label className="block text-xs font-semibold text-zinc-400 mb-1.5 tracking-tight uppercase">Property to Aggregate</label>
                    <input
                      type="text"
                      value={wProp}
                      onChange={e => setWProp(e.target.value)}
                      placeholder="e.g., revenue"
                      className="w-full bg-[#202026] border border-zinc-700 rounded-lg px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-zinc-500 transition-colors"
                    />
                  </div>
                )}
              </div>

              <div className="mt-2 flex items-center justify-end gap-3 border-t border-zinc-800 pt-5">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="text-sm font-medium text-zinc-400 hover:text-white px-4 py-2.5 rounded-lg hover:bg-[#272730] transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="bg-white text-black hover:bg-zinc-200 text-sm font-semibold px-5 py-2.5 rounded-lg transition-colors shadow-sm"
                >
                  Save Widget
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
