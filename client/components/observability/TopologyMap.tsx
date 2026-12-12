'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Edge,
  ReactFlow,
  ReactFlowInstance,
  Node,
  useNodesState,
  useEdgesState,
  Background,
  BackgroundVariant,
  MarkerType,
  Position,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import dagre from 'dagre';
import { RefreshCw, X, ArrowRight, Activity, ZoomIn, ZoomOut, Maximize2 } from 'lucide-react';
import {
  ServiceNode,
  ServiceNodeData,
  TopologyOperationMetric,
} from './nodes/ServiceNode';
import { AnimatedEdge } from './edges/AnimatedEdge';

const nodeTypes = {
  serviceNode: ServiceNode,
};

const edgeTypes = {
  animated: AnimatedEdge,
};

const nodeWidth = 296;
const nodeHeight = 310;

interface FlowNodeData extends ServiceNodeData, Record<string, unknown> {}

interface TopologyEdgeData extends Record<string, unknown> {
  requestCount?: number;
  errorCount?: number;
  errorRate?: number;
  avgLatency?: number;
  p95Latency?: number;
  edgeKind?: 'runtime' | 'config' | 'monitor';
  badgeText?: string;
}

type TopologyNode = Node<FlowNodeData>;
type TopologyEdge = Edge<TopologyEdgeData>;
type LayerFilter = 'all' | 'core' | 'integration' | 'monitor';

function formatMs(ms?: number) {
  const val = Number(ms || 0);
  if (val > 0 && val < 1) return '<1 ms';
  return `${Math.round(val).toLocaleString()} ms`;
}

const getLayoutedElements = (nodes: TopologyNode[], edges: TopologyEdge[], direction = 'LR') => {
  const isHorizontal = direction === 'LR';
  const graph = new dagre.graphlib.Graph();
  graph.setDefaultEdgeLabel(() => ({}));
  graph.setGraph({ rankdir: direction, ranksep: 230, nodesep: 68, marginx: 40, marginy: 40 });

  nodes.forEach((node) => {
    graph.setNode(node.id, { width: nodeWidth, height: nodeHeight });
  });

  edges.forEach((edge) => {
    if (graph.hasNode(edge.source) && graph.hasNode(edge.target)) {
      graph.setEdge(edge.source, edge.target);
    }
  });

  dagre.layout(graph);

  const newNodes = nodes.map((node, index) => {
    const nodeWithPosition = graph.node(node.id);
    const staggeredYOffset = nodes.length <= 3 && index % 2 === 1 ? 48 : 0;

    return {
      ...node,
      targetPosition: isHorizontal ? Position.Left : Position.Top,
      sourcePosition: isHorizontal ? Position.Right : Position.Bottom,
      position: {
        x: nodeWithPosition.x - nodeWidth / 2,
        y: nodeWithPosition.y - nodeHeight / 2 + staggeredYOffset,
      },
    };
  });

  return { nodes: newNodes, edges };
};

export function TopologyMap({ projectId }: { projectId: string }) {
  const [rawNodes, setRawNodes] = useState<TopologyNode[]>([]);
  const [rawEdges, setRawEdges] = useState<TopologyEdge[]>([]);
  const [layerFilter, setLayerFilter] = useState<LayerFilter>('all');
  const [nodes, setNodes, onNodesChange] = useNodesState<TopologyNode>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<TopologyEdge>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedNode, setSelectedNode] = useState<TopologyNode | null>(null);
  const [selectedEdge, setSelectedEdge] = useState<TopologyEdge | null>(null);
  const [zoomPct, setZoomPct] = useState<number>(100);
  const rfInstanceRef = useRef<ReactFlowInstance<TopologyNode, TopologyEdge> | null>(null);

  const smoothFitView = useCallback(() => {
    requestAnimationFrame(() => {
      setTimeout(() => {
        rfInstanceRef.current?.fitView({
          padding: 0.18,
          duration: 380,
          minZoom: 0.3,
          maxZoom: 1.15,
        });
      }, 40);
    });
  }, []);

  const applyFilterAndLayout = useCallback(
    (allNodes: TopologyNode[], allEdges: TopologyEdge[], filter: LayerFilter) => {
      let filteredNodes = allNodes;
      if (filter !== 'all') {
        filteredNodes = allNodes.filter((n) => {
          const layer = n.data.layer || 'core';
          if (filter === 'core') return layer === 'core';
          // Show core anchor services alongside integrations or monitors so connections stay meaningful
          return layer === filter || n.data.serviceType === 'service' || n.data.serviceType === 'frontend';
        });
      }
      const allowedIds = new Set(filteredNodes.map((n) => n.id));
      const filteredEdges = allEdges.filter(
        (e) => allowedIds.has(e.source) && allowedIds.has(e.target)
      );

      const { nodes: layoutedNodes, edges: layoutedEdges } = getLayoutedElements(
        filteredNodes,
        filteredEdges,
        'LR'
      );

      setNodes(layoutedNodes);
      setEdges(layoutedEdges);
      setSelectedNode((prev) =>
        prev ? layoutedNodes.find((n) => n.id === prev.id) || null : null
      );
      setSelectedEdge((prev) =>
        prev ? layoutedEdges.find((e) => e.id === prev.id) || null : null
      );
      smoothFitView();
    },
    [setNodes, setEdges, smoothFitView]
  );

  const ingestTopologyData = useCallback(
    (data: any) => {
      if (!data?.nodes || !data?.edges) return;
      const mappedEdges: TopologyEdge[] = data.edges.map((e: TopologyEdge) => {
        const edgeKind = e.data?.edgeKind || 'runtime';
        const isHighErr = (e.data?.errorRate ?? 0) > 0.05;
        return {
          ...e,
          type: 'animated',
          markerEnd: {
            type: MarkerType.ArrowClosed,
            width: 18,
            height: 18,
            color: isHighErr
              ? '#f87171'
              : edgeKind === 'monitor'
              ? '#34d399'
              : edgeKind === 'config'
              ? '#f59e0b'
              : '#a5b4fc',
          },
        };
      });

      const incomingNodes = data.nodes as TopologyNode[];
      setRawNodes(incomingNodes);
      setRawEdges(mappedEdges);
    },
    []
  );

  useEffect(() => {
    if (rawNodes.length > 0 || rawEdges.length > 0) {
      applyFilterAndLayout(rawNodes, rawEdges, layerFilter);
    } else {
      setNodes([]);
      setEdges([]);
    }
  }, [rawNodes, rawEdges, layerFilter, applyFilterAndLayout, setNodes, setEdges]);

  const loadTopology = useCallback(
    async (forceRefresh = false, attempt = 0) => {
      if (!projectId) return;
      const cacheKey = `topology_cache_v4_${projectId}`;
      let hasOptimisticCache = false;

      if (!forceRefresh && attempt === 0) {
        try {
          const raw = sessionStorage.getItem(cacheKey);
          if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed?.nodes) {
              ingestTopologyData(parsed);
              setLoading(false);
              hasOptimisticCache = true;
            }
          }
        } catch {}
      }

      if (forceRefresh || hasOptimisticCache) setRefreshing(true);
      else setLoading(true);
      setError(null);

      try {
        const qs = forceRefresh ? `&refresh=1` : '';
        const res = await fetch(
          `${process.env.NEXT_PUBLIC_API_URL || ''}/api/observability/topology?projectId=${projectId}${qs}`,
          { credentials: 'include' }
        );
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || `HTTP error! status: ${res.status}`);

        ingestTopologyData(data);
        try {
          sessionStorage.setItem(cacheKey, JSON.stringify(data));
        } catch {}
        setLoading(false);
        setRefreshing(false);
      } catch (err: any) {
        if (attempt === 0) {
          setTimeout(() => {
            void loadTopology(forceRefresh, 1);
          }, 1200);
          return;
        }
        console.error(err);
        if (!hasOptimisticCache) {
          setError(err.message || 'Failed to load topology');
        }
        setLoading(false);
        setRefreshing(false);
      }
    },
    [projectId, ingestTopologyData]
  );

  useEffect(() => {
    void loadTopology(false, 0);
  }, [loadTopology]);

  const counts = useMemo(() => {
    return {
      all: rawNodes.length,
      core: rawNodes.filter((n) => (n.data.layer || 'core') === 'core').length,
      integration: rawNodes.filter((n) => n.data.layer === 'integration').length,
      monitor: rawNodes.filter((n) => n.data.layer === 'monitor').length,
    };
  }, [rawNodes]);

  if (loading) {
    return (
      <div className="flex-1 min-h-[600px] flex items-center justify-center rounded-2xl border border-zinc-700/80 bg-[#18181b]">
        <div className="w-8 h-8 border-2 border-indigo-400 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-8 text-center bg-[#18181b] border border-red-500/40 rounded-2xl max-w-lg mx-auto space-y-4">
        <div>
          <p className="text-red-400 font-medium mb-2">Failed to load topology map</p>
          <p className="text-sm text-zinc-400">{error}</p>
        </div>
        <button
          onClick={() => void loadTopology(true, 0)}
          className="px-4 py-2 text-xs font-medium rounded-lg bg-[#272730] border border-zinc-600/80 text-zinc-100 hover:bg-[#31313c] transition-colors"
        >
          Retry
        </button>
      </div>
    );
  }

  if (rawNodes.length === 0) {
    return (
      <div className="p-10 text-center bg-[#18181b] border border-zinc-700/80 rounded-2xl max-w-lg mx-auto space-y-4">
        <div>
          <p className="text-zinc-100 font-medium mb-2">No service topology discovered yet</p>
          <p className="text-sm text-zinc-400">
            Generate live traffic or configure services/monitors to map services and hidden third-party connections.
          </p>
        </div>
        <button
          onClick={() => void loadTopology(true, 0)}
          disabled={refreshing}
          className="px-4 py-2 text-xs font-medium rounded-lg bg-[#272730] border border-zinc-600/80 text-zinc-100 hover:bg-[#31313c] transition-colors disabled:opacity-50"
        >
          {refreshing ? 'Refreshing...' : 'Refresh Map'}
        </button>
      </div>
    );
  }

  const probeTotal = Number(selectedNode?.data.probeCount || 0);
  const reqTotal = Number(selectedNode?.data.requestCount || 0);
  const appTotal = Math.max(0, reqTotal - probeTotal);
  const selDetails = selectedNode?.data.details || {};
  const selSources = selectedNode?.data.discoverySources || [];

  return (
    <div className="relative w-full h-[calc(100vh-145px)] min-h-[760px] rounded-2xl border border-zinc-800/90 bg-black overflow-hidden flex flex-col">
      {/* Top status + layer filter bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-[#09090b] border-b border-zinc-800/90 z-10">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-zinc-950 border border-zinc-800 text-zinc-200 font-medium">
            <Activity className="w-3.5 h-3.5 text-emerald-400" />
            {nodes.length} {nodes.length === 1 ? 'Node' : 'Nodes'} · {edges.length}{' '}
            {edges.length === 1 ? 'Connection' : 'Connections'}
          </span>

          <div className="inline-flex items-center rounded-lg bg-zinc-950 border border-zinc-800 p-0.5 gap-0.5">
            {(
              [
                { id: 'all', label: `All (${counts.all})` },
                { id: 'core', label: `Core (${counts.core})` },
                { id: 'integration', label: `3rd-Party & Hidden (${counts.integration})` },
                { id: 'monitor', label: `Monitors (${counts.monitor})` },
              ] as Array<{ id: LayerFilter; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                onClick={() => setLayerFilter(tab.id)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                  layerFilter === tab.id
                    ? 'bg-[#272730] text-white border border-zinc-600/80'
                    : 'text-zinc-400 hover:text-zinc-200 border border-transparent'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <button
          onClick={() => void loadTopology(true, 0)}
          disabled={refreshing}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#1e1e24] border border-zinc-600/80 text-zinc-100 hover:bg-[#2a2a34] hover:border-zinc-400 transition-colors disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          {refreshing ? 'Syncing...' : 'Refresh'}
        </button>
      </div>

      {/* Black grid canvas + smooth animated zoom controls + Inspector */}
      <div className="relative flex-1 min-h-0 bg-black">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onInit={(inst) => {
            rfInstanceRef.current = inst;
            setZoomPct(Math.round(inst.getZoom() * 100));
            smoothFitView();
          }}
          onMove={(_, viewport) => {
            setZoomPct(Math.round(viewport.zoom * 100));
          }}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onNodeClick={(_, node) => {
            setSelectedEdge(null);
            setSelectedNode(node);
          }}
          onEdgeClick={(_, edge) => {
            setSelectedNode(null);
            setSelectedEdge(edge);
          }}
          onPaneClick={() => {
            setSelectedNode(null);
            setSelectedEdge(null);
          }}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          minZoom={0.2}
          maxZoom={2.2}
          zoomOnScroll
          zoomOnPinch
          panOnDrag
          zoomOnDoubleClick
          fitView
          fitViewOptions={{ padding: 0.18, minZoom: 0.3, maxZoom: 1.15 }}
          className="bg-black"
        >
          <Background color="#18181b" gap={40} size={1} variant={BackgroundVariant.Lines} />
        </ReactFlow>

        {/* Sleek Bottom-Left Smooth Zoom Controls */}
        <div className="absolute bottom-4 left-4 z-10 inline-flex items-center rounded-xl bg-[#18181d]/95 border border-zinc-700/80 shadow-xl overflow-hidden divide-x divide-zinc-700/75">
          <button
            type="button"
            onClick={() => void rfInstanceRef.current?.zoomIn({ duration: 250 })}
            className="p-2 text-zinc-200 hover:text-white hover:bg-[#272732] transition-colors"
            title="Zoom in"
            aria-label="Zoom in"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <span className="px-2.5 text-[11px] font-medium text-zinc-300 tabular-nums select-none min-w-[48px] text-center">
            {zoomPct}%
          </span>
          <button
            type="button"
            onClick={() => void rfInstanceRef.current?.zoomOut({ duration: 250 })}
            className="p-2 text-zinc-200 hover:text-white hover:bg-[#272732] transition-colors"
            title="Zoom out"
            aria-label="Zoom out"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={smoothFitView}
            className="p-2 text-zinc-200 hover:text-white hover:bg-[#272732] transition-colors"
            title="Fit architecture to view"
            aria-label="Fit view"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
        </div>

        {selectedNode && (
          <div className="absolute top-3 right-3 bottom-3 w-[370px] max-w-[calc(100%-24px)] z-20 rounded-xl bg-[#18181b] border border-zinc-700/90 shadow-2xl flex flex-col overflow-hidden">
            <div className="flex items-start justify-between gap-3 px-4 py-3.5 bg-[#202026] border-b border-zinc-700/75">
              <div className="min-w-0">
                <p className="text-[10px] uppercase tracking-widest text-zinc-400 font-semibold">
                  {selectedNode.data.serviceType}
                  {selectedNode.data.sdkLanguage ? ` · ${selectedNode.data.sdkLanguage}` : ''}
                </p>
                <h4 className="text-sm font-semibold text-white truncate mt-0.5">
                  {selectedNode.data.label}
                </h4>
              </div>
              <button
                onClick={() => setSelectedNode(null)}
                className="p-1 rounded-md text-zinc-400 hover:text-white hover:bg-[#272730] transition-colors"
                aria-label="Close inspector"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {reqTotal > 0 && (
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="p-3 rounded-lg bg-[#202026] border border-zinc-700/75">
                    <p className="text-[11px] text-zinc-400">Requests (24h)</p>
                    <p className="text-base font-semibold text-white tabular-nums mt-0.5">
                      {reqTotal.toLocaleString()}
                    </p>
                    {probeTotal > 0 && (
                      <p className="text-[10px] text-zinc-400 mt-0.5">
                        {appTotal.toLocaleString()} app · {probeTotal.toLocaleString()} probes
                      </p>
                    )}
                  </div>
                  <div className="p-3 rounded-lg bg-[#202026] border border-zinc-700/75">
                    <p className="text-[11px] text-zinc-400">Error Rate</p>
                    <p className="text-base font-semibold text-white tabular-nums mt-0.5">
                      {(Number(selectedNode.data.errorRate || 0) * 100).toFixed(2)}%
                    </p>
                    <p className="text-[10px] text-zinc-400 mt-0.5">
                      {Math.round(Number(selectedNode.data.errorCount || 0)).toLocaleString()} failed spans
                    </p>
                  </div>
                  <div className="p-3 rounded-lg bg-[#202026] border border-zinc-700/75">
                    <p className="text-[11px] text-zinc-400">Avg / P50</p>
                    <p className="text-sm font-semibold text-zinc-100 tabular-nums mt-0.5">
                      {formatMs(selectedNode.data.avgLatency)}
                    </p>
                    <p className="text-[10px] text-zinc-400 mt-0.5">
                      Median: {formatMs(selectedNode.data.p50Latency)}
                    </p>
                  </div>
                  <div className="p-3 rounded-lg bg-[#202026] border border-zinc-700/75">
                    <p className="text-[11px] text-zinc-400">P95 Tail Latency</p>
                    <p className="text-sm font-semibold text-zinc-100 tabular-nums mt-0.5">
                      {formatMs(selectedNode.data.p95Latency)}
                    </p>
                    <p className="text-[10px] text-zinc-400 mt-0.5">Slowest 5% threshold</p>
                  </div>
                </div>
              )}

              {/* Discovery Proof & Hidden Connection Details */}
              <div className="rounded-lg bg-[#202026] border border-zinc-700/75 p-3.5 space-y-2.5">
                <h5 className="text-[11px] font-semibold text-zinc-300 uppercase tracking-wider">
                  Connection Proof & Infrastructure
                </h5>
                {selSources.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {selSources.map((src) => (
                      <span
                        key={src}
                        className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-[#272730] text-zinc-200 border border-zinc-600/80"
                      >
                        {src === 'runtime_trace'
                          ? 'Live Trace'
                          : src === 'env_config'
                          ? 'Env Variables'
                          : src === 'repo_code'
                          ? 'Repo SDK/Code'
                          : 'Platform Monitor'}
                      </span>
                    ))}
                  </div>
                )}
                {selDetails.host && (
                  <div className="text-xs">
                    <span className="text-zinc-400">Host: </span>
                    <span className="text-zinc-100 font-medium break-all">
                      {selDetails.host}
                      {selDetails.port ? `:${selDetails.port}` : ''}
                    </span>
                  </div>
                )}
                {selDetails.dbName && (
                  <div className="text-xs">
                    <span className="text-zinc-400">Database: </span>
                    <span className="text-zinc-100 font-medium">{selDetails.dbName}</span>
                  </div>
                )}
                {selDetails.platform && (
                  <div className="text-xs">
                    <span className="text-zinc-400">Hosting Platform: </span>
                    <span className="text-zinc-100 font-medium uppercase">{selDetails.platform}</span>
                  </div>
                )}
                {selDetails.envKeys && selDetails.envKeys.length > 0 && (
                  <div className="text-xs space-y-1">
                    <span className="text-zinc-400 block">Environment Keys Detected:</span>
                    <div className="flex flex-wrap gap-1">
                      {selDetails.envKeys.map((k) => (
                        <span
                          key={k}
                          className="px-2 py-0.5 rounded bg-[#18181b] border border-zinc-700 text-[10px] text-amber-200 font-medium"
                        >
                          {k}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                {selDetails.packages && selDetails.packages.length > 0 && (
                  <div className="text-xs space-y-1">
                    <span className="text-zinc-400 block">SDK Packages:</span>
                    <div className="flex flex-wrap gap-1">
                      {selDetails.packages.map((p) => (
                        <span
                          key={p}
                          className="px-2 py-0.5 rounded bg-[#18181b] border border-zinc-700 text-[10px] text-indigo-200 font-medium"
                        >
                          {p}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                {selDetails.endpoints && selDetails.endpoints.length > 0 && (
                  <div className="text-xs space-y-1">
                    <span className="text-zinc-400 block">Discovered URLs / Targets:</span>
                    <div className="space-y-1">
                      {selDetails.endpoints.map((ep, i) => (
                        <div
                          key={i}
                          className="px-2 py-1 rounded bg-[#18181b] border border-zinc-700/80 text-[11px] text-zinc-200 break-all"
                        >
                          {ep}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {selectedNode.data.topOperations && selectedNode.data.topOperations.length > 0 && (
                <div>
                  <h5 className="text-xs font-semibold text-zinc-300 uppercase tracking-wider mb-2">
                    Top Runtime Operations
                  </h5>
                  <div className="rounded-lg border border-zinc-700/75 overflow-hidden divide-y divide-zinc-800">
                    {selectedNode.data.topOperations.map((op, idx) => (
                      <div key={idx} className="px-3 py-2.5 bg-[#1c1c22] hover:bg-[#22222a] transition-colors">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-medium text-zinc-100 truncate" title={op.operation}>
                            {op.operation}
                          </span>
                          <span className="shrink-0 text-xs font-semibold text-zinc-200 tabular-nums">
                            {op.requestCount.toLocaleString()}
                          </span>
                        </div>
                        <div className="flex items-center gap-3 text-[11px] text-zinc-400 mt-1 tabular-nums">
                          <span>Avg {formatMs(op.avgLatency)}</span>
                          <span>P95 {formatMs(op.p95Latency)}</span>
                          {op.errorCount > 0 && (
                            <span className="text-red-400">{op.errorCount} err</span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {selectedEdge && (
          <div className="absolute top-3 right-3 w-[320px] max-w-[calc(100%-24px)] z-20 rounded-xl bg-[#18181b] border border-zinc-700/90 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between gap-2 px-4 py-3 bg-[#202026] border-b border-zinc-700/75">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-100 min-w-0">
                <span className="truncate">{selectedEdge.source}</span>
                <ArrowRight className="w-3.5 h-3.5 shrink-0 text-indigo-400" />
                <span className="truncate">{selectedEdge.target}</span>
              </div>
              <button
                onClick={() => setSelectedEdge(null)}
                className="p-1 rounded-md text-zinc-400 hover:text-white hover:bg-[#272730] transition-colors"
                aria-label="Close edge inspector"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 grid grid-cols-2 gap-2.5">
              <div className="p-3 rounded-lg bg-[#202026] border border-zinc-700/75">
                <p className="text-[11px] text-zinc-400">Connection Type</p>
                <p className="text-sm font-semibold text-white capitalize mt-0.5">
                  {selectedEdge.data?.edgeKind || 'runtime'}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-[#202026] border border-zinc-700/75">
                <p className="text-[11px] text-zinc-400">Calls (24h)</p>
                <p className="text-sm font-semibold text-white tabular-nums mt-0.5">
                  {Number(selectedEdge.data?.requestCount || 0).toLocaleString()}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-[#202026] border border-zinc-700/75">
                <p className="text-[11px] text-zinc-400">Avg Latency</p>
                <p className="text-sm font-semibold text-zinc-100 tabular-nums mt-0.5">
                  {formatMs(selectedEdge.data?.avgLatency)}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-[#202026] border border-zinc-700/75">
                <p className="text-[11px] text-zinc-400">P95 Latency</p>
                <p className="text-sm font-semibold text-zinc-100 tabular-nums mt-0.5">
                  {formatMs(selectedEdge.data?.p95Latency)}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
