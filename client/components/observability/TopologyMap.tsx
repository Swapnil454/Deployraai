'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Edge,
  ReactFlow,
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
import { ServiceNode } from './nodes/ServiceNode';
import { AnimatedEdge } from './edges/AnimatedEdge';

const nodeTypes = {
  serviceNode: ServiceNode,
};

const edgeTypes = {
  animated: AnimatedEdge,
};

const dagreGraph = new dagre.graphlib.Graph();
dagreGraph.setDefaultEdgeLabel(() => ({}));

const nodeWidth = 240;
const nodeHeight = 200;

interface ServiceNodeData extends Record<string, unknown> {
  label: string;
  serviceType: 'service' | 'database' | 'frontend';
  errorRate: number;
  avgLatency: number;
  requestCount: number;
}

interface TopologyEdgeData extends Record<string, unknown> {
  errorRate?: number;
}

type TopologyNode = Node<ServiceNodeData>;
type TopologyEdge = Edge<TopologyEdgeData>;

const getLayoutedElements = (nodes: TopologyNode[], edges: TopologyEdge[], direction = 'TB') => {
  const isHorizontal = direction === 'LR';
  dagreGraph.setGraph({ rankdir: direction, ranksep: 160, nodesep: 80 });

  nodes.forEach((node) => {
    dagreGraph.setNode(node.id, { width: nodeWidth, height: nodeHeight });
  });

  edges.forEach((edge) => {
    dagreGraph.setEdge(edge.source, edge.target);
  });

  dagre.layout(dagreGraph);

  const newNodes = nodes.map((node, index) => {
    const nodeWithPosition = dagreGraph.node(node.id);
    
    // Add a staggered vertical offset for alternating nodes to create that "stepped" visual by default
    const staggeredYOffset = index % 2 === 1 ? 140 : 0;
    
    return {
      ...node,
      targetPosition: isHorizontal ? Position.Left : Position.Top,
      sourcePosition: isHorizontal ? Position.Right : Position.Bottom,
      position: {
        x: nodeWithPosition.x - nodeWidth / 2,
        y: (nodeWithPosition.y - nodeHeight / 2) + staggeredYOffset,
      },
    };
  });

  return { nodes: newNodes, edges };
};

export function TopologyMap({ projectId }: { projectId: string }) {
  const [nodes, setNodes, onNodesChange] = useNodesState<TopologyNode>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<TopologyEdge>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const applyTopologyData = useCallback((data: any) => {
    if (!data?.nodes || !data?.edges) return;
    const mappedEdges: TopologyEdge[] = data.edges.map((e: TopologyEdge) => ({
      ...e,
      type: 'animated',
      markerEnd: {
        type: MarkerType.ArrowClosed,
        width: 20,
        height: 20,
        color: (e.data?.errorRate ?? 0) > 0.05 ? '#ef4444' : '#6366f1',
      }
    }));

    const { nodes: layoutedNodes, edges: layoutedEdges } = getLayoutedElements(
      data.nodes as TopologyNode[],
      mappedEdges,
      'LR'
    );

    setNodes(layoutedNodes);
    setEdges(layoutedEdges);
  }, [setNodes, setEdges]);

  const loadTopology = useCallback(async (forceRefresh = false, attempt = 0) => {
    if (!projectId) return;
    const cacheKey = `topology_cache_${projectId}`;
    let hasOptimisticCache = false;

    if (!forceRefresh && attempt === 0) {
      try {
        const raw = sessionStorage.getItem(cacheKey);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed?.nodes) {
            applyTopologyData(parsed);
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

      applyTopologyData(data);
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
  }, [projectId, applyTopologyData]);

  useEffect(() => {
    void loadTopology(false, 0);
  }, [loadTopology]);

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-8 text-center bg-red-500/10 border border-red-500/20 rounded-xl max-w-lg mx-auto space-y-4">
        <div>
          <p className="text-red-400 font-medium mb-2">Failed to load topology map</p>
          <p className="text-sm text-red-400/80">{error}</p>
        </div>
        <button
          onClick={() => void loadTopology(true, 0)}
          className="px-4 py-2 text-xs font-medium rounded-lg bg-zinc-900 border border-zinc-700 text-zinc-200 hover:bg-zinc-800 transition-colors"
        >
          Retry
        </button>
      </div>
    );
  }

  if (nodes.length === 0) {
    return (
      <div className="p-10 text-center bg-zinc-950 border border-zinc-800 rounded-xl max-w-lg mx-auto space-y-4">
        <div>
          <p className="text-zinc-200 font-medium mb-2">No service topology discovered yet</p>
          <p className="text-sm text-zinc-400">
            Generate live traffic or browser sessions with the TracePilot SDK to map services and dependencies.
          </p>
        </div>
        <button
          onClick={() => void loadTopology(true, 0)}
          disabled={refreshing}
          className="px-4 py-2 text-xs font-medium rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-200 hover:bg-zinc-800 transition-colors disabled:opacity-50"
        >
          {refreshing ? 'Refreshing...' : 'Refresh Map'}
        </button>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full min-h-[600px] bg-black">
      <button
        onClick={() => void loadTopology(true, 0)}
        disabled={refreshing}
        className="absolute top-3 right-3 z-10 px-3 py-1.5 text-xs font-medium rounded-lg bg-zinc-900/90 border border-zinc-800 text-zinc-300 hover:text-white hover:bg-zinc-800 transition-colors disabled:opacity-50"
      >
        {refreshing ? 'Syncing...' : 'Refresh'}
      </button>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        fitView
        className="bg-black"
      >
        <Background color="#18181b" gap={40} size={1} variant={BackgroundVariant.Lines} />
      </ReactFlow>
    </div>
  );
}
