---
name: skill-charts-network
version: 1.0
model: sonnet-4-6
elements: [st.graphviz_chart]
fsd_layer: widgets
registry_slice: compiler/registry/by-skill/skill-charts-network.json
---

## Purpose

Converts Streamlit `st.graphviz_chart` — which accepts a Graphviz DOT language string — into a `react-flow` graph component with automatic `dagre` layout. Output consumes the page-level LCAG micro-cube via `useCrossFilter()` when the DOT source references dynamic data columns; otherwise the graph is rendered as a static component. The skill is responsible for:

1. Parsing the DOT language string extracted by the Analyzer to produce node and edge lists.
2. Running the `@dagrejs/dagre` layout algorithm to assign `x`/`y` positions to nodes.
3. Assembling a `<ReactFlow>` component with `<Background>`, `<Controls>`, and optional `<MiniMap>`.
4. Choosing layout direction (`'LR'` for left-to-right DAGs, `'TB'` for top-to-bottom hierarchies) based on the DOT graph type or explicit `rankdir` attribute.

## Input — Build Plan Section

Read the slice from `compiler/orchestrator/build-plan.json` whose `skill` field equals `skill-charts-network`. Each entry has this shape:

```jsonc
{
  "skill": "skill-charts-network",
  "element": "st.graphviz_chart",
  "sourceFile": "streamlit/pipeline.py",
  "sourceLine": 38,
  "pageRoute": "/pipeline",
  "componentName": "DataPipelineGraph",    // PascalCase, derived by Planner
  "props": {
    "dotSource": "digraph G { A -> B -> C; B -> D [label=\"branch\"]; }",
    "useContainerWidth": true,
    "height": 500,
    "expandGraph": false                  // Streamlit's expand_graph — use as initialFitView
  },
  "dynamic": false                        // true if DOT string is built from DataFrame columns
}
```

Also read `compiler/registry/by-skill/skill-charts-network.json` for the shared `react-flow` import list and template path.

## Conversion Patterns

### 1. Standard imports (every generated file)

```typescript
import ReactFlow, {
  Background,
  Controls,
  MiniMap,
  useNodesState,
  useEdgesState,
  type Node,
  type Edge,
} from 'reactflow';
import dagre from '@dagrejs/dagre';
import { useMemo } from 'react';
import 'reactflow/dist/style.css';
```

### 2. DOT language parser

The Analyzer extracts the DOT string from the Python source and stores it in `props.dotSource`. The converter implements a minimal DOT parser sufficient for the subset Streamlit users write:

```typescript
interface DotParseResult {
  nodes: string[];
  edges: Array<{ source: string; target: string; label?: string }>;
  rankdir: 'LR' | 'TB' | 'BT' | 'RL';
  isDirected: boolean;
}

function parseDot(dot: string): DotParseResult {
  const isDirected = /^\s*digraph\b/.test(dot);
  const rankdirMatch = dot.match(/rankdir\s*=\s*["']?([A-Z]{2})["']?/i);
  const rankdir = (rankdirMatch?.[1] ?? 'TB') as DotParseResult['rankdir'];

  // Extract edges: "A -> B" or "A -- B" with optional [label="..."]
  const edgePattern = isDirected
    ? /(\w[\w\s]*?)\s*->\s*(\w[\w\s]*?)(?:\s*\[([^\]]*)\])?(?:\s*;|\s*\n|$)/g
    : /(\w[\w\s]*?)\s*--\s*(\w[\w\s]*?)(?:\s*\[([^\]]*)\])?(?:\s*;|\s*\n|$)/g;

  const edges: DotParseResult['edges'] = [];
  const nodeSet = new Set<string>();
  let match: RegExpExecArray | null;

  while ((match = edgePattern.exec(dot)) !== null) {
    const source = match[1].trim().replace(/^"|"$/g, '');
    const target = match[2].trim().replace(/^"|"$/g, '');
    const attrStr = match[3] ?? '';
    const labelMatch = attrStr.match(/label\s*=\s*["']([^"']*)["']/);
    edges.push({ source, target, label: labelMatch?.[1] });
    nodeSet.add(source);
    nodeSet.add(target);
  }

  // Extract standalone node declarations: 'NodeName [label="Display"]'
  const nodePattern = /^\s*"?(\w[\w\s]*?)"?\s*\[([^\]]*)\]\s*;?\s*$/gm;
  while ((match = nodePattern.exec(dot)) !== null) {
    nodeSet.add(match[1].trim());
  }

  return { nodes: Array.from(nodeSet), edges, rankdir, isDirected };
}
```

### 3. Dagre layout

After parsing, compute `x`/`y` positions using `@dagrejs/dagre`:

```typescript
const NODE_WIDTH = 140;
const NODE_HEIGHT = 40;

function applyDagreLayout(
  nodes: Node[],
  edges: Edge[],
  direction: 'LR' | 'TB' = 'TB'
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
    const dagreNode = g.node(node.id);
    return {
      ...node,
      position: {
        x: dagreNode.x - NODE_WIDTH / 2,
        y: dagreNode.y - NODE_HEIGHT / 2,
      },
    };
  });

  return { nodes: layoutedNodes, edges };
}
```

### 4. DOT → react-flow node/edge conversion

```typescript
function dotToReactFlow(parsedDot: DotParseResult): { nodes: Node[]; edges: Edge[] } {
  const rfNodes: Node[] = parsedDot.nodes.map((id) => ({
    id,
    data: { label: id },
    position: { x: 0, y: 0 }, // overwritten by dagre
    type: 'default',
    style: {
      background: '#fff',
      border: '1px solid #e2e8f0',
      borderRadius: 6,
      padding: '6px 12px',
      fontSize: 12,
    },
  }));

  const rfEdges: Edge[] = parsedDot.edges.map(({ source, target, label }, i) => ({
    id: `e-${source}-${target}-${i}`,
    source,
    target,
    label,
    type: parsedDot.isDirected ? 'smoothstep' : 'straight',
    animated: false,
    style: { stroke: '#94a3b8', strokeWidth: 1.5 },
    labelStyle: { fontSize: 10, fill: '#64748b' },
    markerEnd: parsedDot.isDirected ? { type: 'arrowclosed' as const, color: '#94a3b8' } : undefined,
  }));

  return { nodes: rfNodes, edges: rfEdges };
}
```

### 5. Component shell (canonical pattern)

```tsx
export function DataPipelineGraph() {
  const DOT_SOURCE = `digraph G { A -> B -> C; B -> D [label="branch"]; }`;

  const { nodes: initialNodes, edges: initialEdges } = useMemo(() => {
    const parsed = parseDot(DOT_SOURCE);
    const { nodes: rfNodes, edges: rfEdges } = dotToReactFlow(parsed);
    return applyDagreLayout(rfNodes, rfEdges, parsed.rankdir);
  }, [DOT_SOURCE]);

  const [nodes, , onNodesChange] = useNodesState(initialNodes);
  const [edges, , onEdgesChange] = useEdgesState(initialEdges);

  return (
    <div className="w-full rounded-lg border border-slate-200 overflow-hidden" style={{ height: 500 }}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        fitView
        fitViewOptions={{ padding: 0.2 }}
        nodesDraggable
        nodesConnectable={false}
        elementsSelectable
        attributionPosition="bottom-right"
      >
        <Background color="#f1f5f9" gap={16} />
        <Controls showInteractive={false} />
        <MiniMap
          nodeColor="#3b82f6"
          maskColor="rgba(241,245,249,0.7)"
          style={{ background: '#fff', border: '1px solid #e2e8f0' }}
        />
      </ReactFlow>
    </div>
  );
}
```

### 6. Layout direction selection

| DOT graph type / `rankdir` attr | `dagre` direction |
|---------------------------------|-------------------|
| `digraph` with no `rankdir`     | `'TB'` (default)  |
| `rankdir=LR` in DOT attrs       | `'LR'`            |
| `rankdir=RL` in DOT attrs       | `'RL'`            |
| `rankdir=BT` in DOT attrs       | `'BT'`            |
| `graph` (undirected)            | `'TB'`            |

### 7. Dynamic DOT (when `dynamic: true`)

When the `dynamic` flag is set, the DOT string is built from DataFrame column values at runtime (e.g., the Python code calls `graphviz_chart` inside a loop or formats node names from data). In this case:

1. Generate a `buildDotFromData(data: Row[], ...)` helper function whose logic mirrors the Python formatting logic.
2. Call `parseDot` and `applyDagreLayout` inside a `useMemo` that depends on `data` from `useCrossFilter`.
3. Always trigger `gemini_review` for dynamic entries (see §Gemini Review Trigger).

### 8. Props interface derivation

From `st.graphviz_chart(figure_or_dot, *, use_container_width=False, expand_graph=False)`:

```typescript
interface NetworkGraphProps {
  dotSource: string;             // DOT language string
  height?: number;
  fitView?: boolean;             // maps from expand_graph
  showMiniMap?: boolean;         // shown when node count > 15
  useContainerWidth?: boolean;
}
```

### 9. MiniMap threshold

Render `<MiniMap>` automatically when the parsed node count exceeds 15. Below this threshold, omit it to reduce visual noise.

## Output — File Writing

- Write one `.tsx` file per build-plan entry to `react-app/src/widgets/charts/{ComponentName}.tsx`.
- Co-locate `parseDot.ts`, `applyDagreLayout.ts`, and `dotToReactFlow.ts` at `react-app/src/widgets/charts/graphUtils/` (write once; overwrite OK — content is deterministic).
- Export each chart from `react-app/src/widgets/charts/index.ts` as a named export.
- File header comment: `// Generated from streamlit/pipeline.py:38 (st.graphviz_chart) via skill-charts-network`.

## Hook Signal

On successful completion of all build-plan entries for this skill, write the sentinel file:

```
compiler/orchestrator/signals/skill-charts-network.done
```

Content: `{ "skill": "skill-charts-network", "filesWritten": ["..."], "graphStats": { "totalNodes": N, "totalEdges": N, "dynamicGraphs": N }, "timestamp": "..." }`.

## Gemini Review Trigger

Call `gemini_review` before writing output (and halt this skill's writes) when **any** of:

1. The parsed DOT contains node IDs with spaces or special characters that the minimal parser cannot reliably tokenize — full DOT spec compliance is required.
2. The DOT source contains `subgraph` clusters — dagre supports cluster layout but the conversion is non-trivial; Gemini decides the approach.
3. `dynamic: true` is set — runtime-generated graph structure requires bespoke `buildDotFromData` logic that must be reviewed.
4. Node count > 100 after parsing — large graphs cause react-flow performance issues; Gemini decides whether to enable virtualization or cap the graph.
5. The DOT source contains HTML-like node labels (`<B>Label</B>`) — these require react-flow custom node renderers, not simple string labels.

If `gemini_review` returns `approve`, proceed. If `revise`, halt and write the diagnostic to `compiler/orchestrator/diagnostics/skill-charts-network.review.md` for the Orchestrator to surface.
