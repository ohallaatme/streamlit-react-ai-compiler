---
name: skill-charts-spec
version: 1.0
model: opus-4-7
elements: [st.altair_chart, st.vega_lite_chart, st.plotly_chart, st.pyplot]
fsd_layer: widgets
registry_slice: compiler/registry/by-skill/skill-charts-spec.json
---

## Purpose

This skill is a **parser and router**, not a chart generator. It analyzes spec-based Streamlit chart elements (Altair, Vega-Lite, Plotly, matplotlib) and emits a normalized `ChartIntent` describing what the chart *means*. The intent is then handed off to the appropriate concrete chart skill (`skill-charts-xy`, `skill-charts-bar`, `skill-charts-scatter`, `skill-charts-radial`, `skill-charts-geo`, or `skill-charts-network`) via the orchestrator's re-route mechanism.

This skill **never writes a .tsx file directly**. It writes one `ChartIntent` JSON per build-plan entry and appends a re-route record to the build plan for the downstream skill.

## Input — Build Plan Section

Read the slice from `compiler/orchestrator/build-plan.json` whose `skill` field equals `skill-charts-spec`. Entry shape:

```jsonc
{
  "skill": "skill-charts-spec",
  "element": "st.altair_chart",    // or vega_lite_chart | plotly_chart | pyplot
  "sourceFile": "streamlit/exploration.py",
  "sourceLine": 64,
  "pageRoute": "/exploration",
  "componentName": "OrdersByCategoryChart",
  "spec": { /* the raw Vega-Lite JSON | Plotly figure dict | matplotlib AST node */ },
  "specSource": "vega-lite",       // 'vega-lite' | 'plotly' | 'matplotlib'
  "dataRef": "lcag.orders_explore"
}
```

## Conversion Patterns

### 1. ChartIntent interface

Every parse path emits this normalized shape:

```typescript
interface ChartIntent {
  type: 'line' | 'area' | 'bar' | 'scatter' | 'pie' | 'donut' | 'map' | 'network' | 'unknown';
  xField: string | null;
  yField: string | string[];
  colorField: string | null;
  dataShape: 'wide' | 'long' | 'unknown';
  confidence: number;       // 0–1 — heuristic certainty of the classification
  sourceSpec: 'vega-lite' | 'plotly' | 'matplotlib';
  // Optional carry-throughs for the downstream skill:
  stack?: boolean | 'normalize';
  horizontal?: boolean;
  title?: string;
}
```

### 2. Routing table (intent → skill)

```typescript
const INTENT_TO_SKILL: Record<ChartIntent['type'], string> = {
  'line':    'skill-charts-xy',
  'area':    'skill-charts-xy',
  'bar':     'skill-charts-bar',
  'scatter': 'skill-charts-scatter',
  'pie':     'skill-charts-radial',
  'donut':   'skill-charts-radial',
  'map':     'skill-charts-geo',
  'network': 'skill-charts-network',
  'unknown': 'HALT_GEMINI_REVIEW',
};
```

### 3. Vega-Lite parser (`st.altair_chart`, `st.vega_lite_chart`)

Altair compiles to Vega-Lite JSON; both elements share this parser. Read `spec.mark` and `spec.encoding`.

```typescript
function parseVegaLite(spec: VegaLiteSpec): ChartIntent {
  const markType = typeof spec.mark === 'string' ? spec.mark : spec.mark?.type;
  const enc = spec.encoding ?? {};

  const typeMap: Record<string, ChartIntent['type']> = {
    line: 'line',
    area: 'area',
    bar: 'bar',
    point: 'scatter',
    circle: 'scatter',
    square: 'scatter',
    tick: 'scatter',
    arc: 'pie',          // refined below (pie vs donut)
    geoshape: 'map',
    rect: 'bar',         // heatmap-like; fall back to bar with color encoding
  };

  let type: ChartIntent['type'] = typeMap[markType ?? ''] ?? 'unknown';

  // Pie vs donut: arc with innerRadius > 0 is donut
  if (markType === 'arc') {
    const inner = typeof spec.mark === 'object' ? spec.mark.innerRadius : undefined;
    type = inner && inner > 0 ? 'donut' : 'pie';
  }

  const xField  = enc.x?.field ?? null;
  const yField  = enc.y?.field ?? null;
  const colorField = enc.color?.field ?? null;

  // Stacked area/bar: encoding.y.stack === 'normalize' | true | null
  const stack =
    enc.y?.stack === 'normalize' ? 'normalize' :
    enc.y?.stack === null || enc.y?.stack === false ? false :
    (type === 'area' || type === 'bar') && colorField ? true : false;

  // Confidence: known mark + x + y = 1.0; missing any encoding lowers it.
  let confidence = 1.0;
  if (type === 'unknown') confidence = 0.2;
  if (!xField && type !== 'pie' && type !== 'donut') confidence -= 0.3;
  if (!yField && type !== 'pie' && type !== 'donut') confidence -= 0.3;

  return {
    type,
    xField,
    yField: yField ?? [],
    colorField,
    dataShape: colorField ? 'long' : 'wide',
    confidence: Math.max(0, confidence),
    sourceSpec: 'vega-lite',
    stack,
    title: spec.title?.toString() ?? undefined,
  };
}
```

### 4. Plotly parser (`st.plotly_chart`)

Plotly figures are `{ data: Trace[], layout: {...} }`. Inspect `data[0]`:

```typescript
function parsePlotly(spec: PlotlyFigure): ChartIntent {
  const trace = spec.data?.[0];
  if (!trace) return { type: 'unknown', xField: null, yField: [], colorField: null, dataShape: 'unknown', confidence: 0, sourceSpec: 'plotly' };

  const traceType = trace.type as string;
  const mode = (trace.mode as string) ?? '';

  let type: ChartIntent['type'];
  switch (traceType) {
    case 'scatter':
    case 'scattergl':
      // mode='lines' → line, 'markers' → scatter, 'lines+markers' → line
      type = mode.includes('lines') ? 'line' : 'scatter';
      break;
    case 'bar':       type = 'bar'; break;
    case 'pie':       type = (trace.hole && trace.hole > 0) ? 'donut' : 'pie'; break;
    case 'choropleth':
    case 'scattergeo':
    case 'choroplethmapbox':
    case 'scattermapbox':
      type = 'map'; break;
    case 'sankey':
    case 'sunburst':  type = 'unknown'; break;  // unsupported in current skill set
    default:          type = 'unknown';
  }

  const xField = (trace.x && typeof trace.x === 'string') ? trace.x : null;
  const yField = (trace.y && typeof trace.y === 'string') ? trace.y : null;
  const colorField = trace.marker?.color && typeof trace.marker.color === 'string' ? trace.marker.color : null;

  const horizontal = traceType === 'bar' && trace.orientation === 'h';
  const stack =
    spec.layout?.barmode === 'stack' ? true :
    spec.layout?.barmode === 'relative' ? 'normalize' :
    false;

  let confidence = type === 'unknown' ? 0.2 : 0.85;
  if (spec.data && spec.data.length > 1) confidence -= 0.1; // multi-trace ambiguity

  return {
    type,
    xField,
    yField: yField ?? [],
    colorField,
    dataShape: colorField ? 'long' : 'wide',
    confidence: Math.max(0, confidence),
    sourceSpec: 'plotly',
    stack,
    horizontal,
    title: typeof spec.layout?.title === 'string' ? spec.layout.title : spec.layout?.title?.text,
  };
}
```

### 5. matplotlib AST parser (`st.pyplot`)

For `st.pyplot(fig)`, the Analyzer agent (Phase 1) extracts the AST nodes that constructed `fig`. The spec payload here is a `MatplotlibAST` summary like `{ calls: [{ name: 'plot', args: [...] }, ...] }`.

```typescript
function parseMatplotlib(spec: MatplotlibAST): ChartIntent {
  const calls = spec.calls ?? [];

  const callTypeMap: Record<string, ChartIntent['type']> = {
    plot:    'line',
    scatter: 'scatter',
    bar:     'bar',
    barh:    'bar',
    hist:    'bar',
    pie:     'pie',
    fill_between: 'area',
  };

  // First plotting call wins; subsequent calls of a different type → 'unknown'.
  let type: ChartIntent['type'] = 'unknown';
  let confidence = 0.2;
  for (const c of calls) {
    if (callTypeMap[c.name]) {
      if (type === 'unknown') {
        type = callTypeMap[c.name];
        confidence = 0.7;       // matplotlib intent is always weaker than vega/plotly
      } else if (callTypeMap[c.name] !== type) {
        type = 'unknown';
        confidence = 0.1;
        break;
      }
    }
  }

  const horizontal = calls.some((c) => c.name === 'barh');

  return {
    type,
    xField: null,        // matplotlib uses positional arrays; column names are not in the AST
    yField: [],
    colorField: null,
    dataShape: 'unknown',
    confidence,
    sourceSpec: 'matplotlib',
    horizontal,
  };
}
```

### 6. Dispatcher

```typescript
function classify(entry: BuildPlanEntry): ChartIntent {
  switch (entry.specSource) {
    case 'vega-lite': return parseVegaLite(entry.spec);
    case 'plotly':    return parsePlotly(entry.spec);
    case 'matplotlib':return parseMatplotlib(entry.spec);
  }
}
```

### 7. Re-routing the build plan

After classifying, append a new entry to `compiler/orchestrator/build-plan.json` with:

```jsonc
{
  "skill": "skill-charts-xy",                 // or whichever INTENT_TO_SKILL maps to
  "element": "st.line_chart",                 // synthetic — pretend it was a native line_chart
  "sourceFile": entry.sourceFile,
  "sourceLine": entry.sourceLine,
  "pageRoute": entry.pageRoute,
  "componentName": entry.componentName,
  "reroutedFrom": entry.element,              // breadcrumb
  "props": {
    "data": entry.dataRef,
    "x": chartIntent.xField,
    "y": Array.isArray(chartIntent.yField) ? chartIntent.yField : [chartIntent.yField],
    "color": chartIntent.colorField,
    "stack": chartIntent.stack ?? false,
    "horizontal": chartIntent.horizontal ?? false
  },
  "snowflakeColumnTypes": { /* copy from page micro-cube manifest */ }
}
```

## Output — File Writing

This skill writes **two** artifact types per build-plan entry, but **no .tsx files**:

1. `compiler/orchestrator/intents/{componentName}.intent.json` — the full `ChartIntent` object (for debugging and Gemini review).
2. An appended entry in `compiler/orchestrator/build-plan.json` targeting the downstream skill.

After writing both, the orchestrator re-invokes the downstream skill on the new entry.

## Hook Signal

On successful classification of all entries, write:

```
compiler/orchestrator/signals/skill-charts-spec.done
```

Content: `{ "skill": "skill-charts-spec", "intentsWritten": N, "reroutedTo": { "skill-charts-xy": N, "skill-charts-bar": N, ... }, "geminiReviews": N, "timestamp": "..." }`.

## Gemini Review Trigger

Call `gemini_review` (and write the intent to `compiler/orchestrator/diagnostics/skill-charts-spec.{componentName}.review.md`) when **any** of:

1. `chartIntent.confidence < 0.7`.
2. `chartIntent.type === 'unknown'`.
3. `chartIntent.sourceSpec === 'matplotlib'` AND `xField === null` (always true for raw matplotlib — Gemini infers column names from surrounding Python code).
4. Plotly figure with `spec.data.length > 1` and heterogeneous trace types (e.g. bar + line overlay).
5. Vega-Lite spec contains `layer`, `concat`, `hconcat`, `vconcat`, `repeat`, or `facet` — these are composite specs not supported by single-skill routing.

If Gemini returns a revised intent, use it; otherwise halt the entry and surface the diagnostic to the Orchestrator.
