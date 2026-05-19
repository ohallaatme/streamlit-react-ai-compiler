// compiler/registry/templates/charts/NetworkGraph.tsx
// Template for: st.graphviz_chart
// Skill: skill-charts-network
// FSD Layer: widgets
// React Target: react-flow + @dagrejs/dagre (automatic layout)

import ReactFlow, {
  Background,
  Controls,
  MiniMap,
  useNodesState,
  useEdgesState,
  type Node,
  type Edge,
  type MarkerType,
} from 'reactflow';
import dagre from '@dagrejs/dagre';
import { useMemo } from 'react';
import 'reactflow/dist/style.css';

// ---------------------------------------------------------------------------
// DOT language parser (minimal — covers the subset Streamlit apps produce)
// Full parser is co-located at react-app/src/widgets/charts/graphUtils/parseDot.ts
// ---------------------------------------------------------------------------

interface DotParseResult {
  nodes: string[];
  edges: Array<{ source: string; target: string; label?: string }>;
  rankdir: 'LR' | 'TB' | 'BT' | 'RL';
  isDirected: boolean;
}

// TODO: Replace with import from graphUtils once full utility is written
function parseDot(dot: string): DotParseResult {
  const isDirected = /^\s*digraph\b/i.test(dot);
  const rankdirMatch = dot.match(/rankdir\s*=\s*["']?([A-Z]{2})["']?/i);
  const rankdir = (rankdirMatch?.[1] ?? 'TB') as DotParseResult['rankdir'];

  const edgePattern = isDirected
    ? /["']?([\w ]+)["']?\s*->\s*["']?([\w ]+)["']?(?:\s*\[([^\]]*)\])?/g
    : /["']?([\w ]+)["']?\s*--\s*["']?([\w ]+)["']?(?:\s*\[([^\]]*)\])?/g;

  const edges: DotParseResult['edges'] = [];
  const nodeSet = new Set<string>();
  let match: RegExpExecArray | null;

  while ((match = edgePattern.exec(dot)) !== null) {
    const source = match[1].trim();
    const target = match[2].trim();
    const attrStr = match[3] ?? '';
    const labelMatch = attrStr.match(/label\s*=\s*["']([^"']*)["']/);
    edges.push({ source, target, label: labelMatch?.[1] });
    nodeSet.add(source);
    nodeSet.add(target);
  }

  return { nodes: Array.from(nodeSet), edges, rankdir, isDirected };
}

// ---------------------------------------------------------------------------
// Dagre layout
// ---------------------------------------------------------------------------

const NODE_WIDTH = 140;
const NODE_HEIGHT = 40;

// TODO: Replace with import from graphUtils once full utility is written
function applyDagreLayout(
  nodes: Node[],
  edges: Edge[],
  direction: 'LR' | 'TB' | 'BT' | 'RL' = 'TB'
): { nodes: Node[]; edges: Edge[] } {
  const g = new dagre.graphlib.Graph();
  g.setGraph({ rankdir: direction, nodesep: 60, ranksep: 80 });
  g.setDefaultEdgeLabel(() => ({}));

  for (const node of nodes) {
    g.setNode(node.id, { width: NODE_WIDTH, height: NODE_HEIGHT });
  }
  for (const edge of edges) {
    g.setEdge(edge.source, edge.target);
  }

  dagre.layout(g);

  const layoutedNodes = nodes.map((node) => {
    const dn = g.node(node.id);
    return { ...node, position: { x: dn.x - NODE_WIDTH / 2, y: dn.y - NODE_HEIGHT / 2 } };
  });

  return { nodes: layoutedNodes, edges };
}

// ---------------------------------------------------------------------------
// DOT → react-flow nodes/edges
// ---------------------------------------------------------------------------

// TODO: Replace with import from graphUtils once full utility is written
function dotToReactFlow(parsed: DotParseResult): { nodes: Node[]; edges: Edge[] } {
  const rfNodes: Node[] = parsed.nodes.map((id) => ({
    id,
    data: { label: id },
    position: { x: 0, y: 0 }, // overwritten by dagre
    type: 'default',
    style: {
      background: '#ffffff',
      border: '1px solid #e2e8f0',
      borderRadius: 6,
      padding: '6px 12px',
      fontSize: 12,
      color: '#1e293b',
    },
  }));

  const rfEdges: Edge[] = parsed.edges.map(({ source, target, label }, i) => ({
    id: `e-${source}-${target}-${i}`,
    source,
    target,
    label,
    type: parsed.isDirected ? 'smoothstep' : 'straight',
    animated: false,
    style: { stroke: '#94a3b8', strokeWidth: 1.5 },
    labelStyle: { fontSize: 10, fill: '#64748b' },
    labelBgStyle: { fill: '#f8fafc', fillOpacity: 0.9 },
    ...(parsed.isDirected
      ? { markerEnd: { type: 'arrowclosed' as MarkerType, color: '#94a3b8', width: 16, height: 16 } }
      : {}),
  }));

  return { nodes: rfNodes, edges: rfEdges };
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

interface NetworkGraphProps {
  // TODO: Replace with the actual DOT string extracted from st.graphviz_chart call
  dotSource: string;
  height?: number;
  fitView?: boolean;       // maps from st.graphviz_chart expand_graph param
  showMiniMap?: boolean;   // auto-enabled when nodeCount > 15 (overrideable)
  useContainerWidth?: boolean;
}

// TODO: MiniMap visibility threshold — shown automatically above this node count
const MINIMAP_THRESHOLD = 15;

export function NetworkGraph({
  dotSource,
  height = 500,
  fitView = true,
  showMiniMap,
}: NetworkGraphProps) {
  // TODO: 1. Parse DOT and apply dagre layout — recomputes only when dotSource changes
  //          For dynamic graphs (built from DataFrame columns), move dotSource into a
  //          useMemo that depends on useCrossFilter() data instead of a string literal.
  const { nodes: initialNodes, edges: initialEdges } = useMemo(() => {
    const parsed = parseDot(dotSource);
    const { nodes: rfNodes, edges: rfEdges } = dotToReactFlow(parsed);
    return applyDagreLayout(rfNodes, rfEdges, parsed.rankdir);
  }, [dotSource]);

  // TODO: 2. useNodesState/useEdgesState allow user drag interactions without remounting
  const [nodes, , onNodesChange] = useNodesState(initialNodes);
  const [edges, , onEdgesChange] = useEdgesState(initialEdges);

  // TODO: 3. Auto-show MiniMap when graph is large — override with showMiniMap prop
  const shouldShowMiniMap = showMiniMap ?? nodes.length > MINIMAP_THRESHOLD;

  return (
    <div
      className="w-full rounded-lg border border-slate-200 overflow-hidden"
      style={{ height }}
    >
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        // TODO: 4. fitView centers and zooms to show all nodes on first render
        fitView={fitView}
        fitViewOptions={{ padding: 0.2 }}
        // TODO: 5. Nodes are draggable for manual rearrangement; new connections disabled
        nodesDraggable
        nodesConnectable={false}
        elementsSelectable
        attributionPosition="bottom-right"
      >
        {/* TODO: 6. Background grid — slate-100 dots on white */}
        <Background color="#f1f5f9" gap={16} size={1} />

        {/* TODO: 7. Controls — zoom in/out/reset; interactive toggle hidden (graph is read-only) */}
        <Controls showInteractive={false} />

        {/* TODO: 8. MiniMap — shown automatically for large graphs */}
        {shouldShowMiniMap && (
          <MiniMap
            nodeColor="#3b82f6"
            maskColor="rgba(241,245,249,0.7)"
            style={{
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: 4,
            }}
          />
        )}
      </ReactFlow>
    </div>
  );
}
