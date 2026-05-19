---
name: skill-charts-radial
version: 1.0
model: sonnet-4-6
elements: []
fsd_layer: widgets
registry_slice: compiler/registry/by-skill/skill-charts-radial.json
---

## Purpose

Converts parsed chart intents of type `'pie'`, `'donut'`, or `'sunburst'` into Visx `@visx/shape` Pie + Arc React components. **This skill has no direct Streamlit element mapping.** It is exclusively invoked when `skill-charts-spec` parses an `st.altair_chart`, `st.vega_lite_chart`, or `st.plotly_chart` spec and resolves a `ChartIntent.type` of `'pie'`, `'donut'`, or `'sunburst'`. The skill never reads raw Streamlit AST nodes.

The skill is responsible for:

1. Consuming the normalized `ChartIntent` object produced by `skill-charts-spec`.
2. Rendering a `Pie` from `@visx/shape` with correct inner/outer radii for pie vs. donut vs. sunburst.
3. Applying an ordinal color scale to arc slices.
4. Rendering a custom HTML legend (Visx provides no built-in radial legend).
5. Wrapping output in `<ParentSize>` for responsive sizing.

## Input — Build Plan Section

This skill does **not** receive a raw build-plan entry from the Planner. Instead, it receives a `ChartIntent` object forwarded by `skill-charts-spec` after spec parsing. The `ChartIntent` shape is:

```jsonc
{
  "skill": "skill-charts-radial",           // set by skill-charts-spec routing
  "sourceSkill": "skill-charts-spec",
  "element": "st.altair_chart",             // original Streamlit element
  "sourceFile": "streamlit/dashboard.py",
  "sourceLine": 201,
  "pageRoute": "/dashboard",
  "componentName": "RevenueByRegionDonut",  // PascalCase, derived by Planner
  "chartIntent": {
    "type": "donut",                        // "pie" | "donut" | "sunburst"
    "xField": "REGION",                     // label / category field
    "yField": "REVENUE_USD",               // numeric value field
    "colorField": null,                     // optional — override color grouping
    "title": "Revenue by Region"
  },
  "props": {
    "data": "lcag.regional_revenue",        // reference into the page micro-cube
    "height": 400
  }
}
```

Also read `compiler/registry/by-skill/skill-charts-radial.json` for the shared `@visx/shape` import list and template paths.

## Conversion Patterns

### 1. Standard imports (every generated file)

```typescript
import { Pie } from '@visx/shape';
import { Group } from '@visx/group';
import { scaleOrdinal } from '@visx/scale';
import { ParentSize } from '@visx/responsive';
import { useCrossFilter } from '@/features/cross-filter/useCrossFilter';
import { useMemo } from 'react';
```

Note: no `Axis` or `Grid` — radial charts use polar coordinates; there are no cartesian axes.

### 2. Pie vs. donut vs. sunburst selection

| `chartIntent.type` | `innerRadius`               | Notes                                         |
|--------------------|-----------------------------|-----------------------------------------------|
| `'pie'`            | `0`                         | Full filled pie; no center hole.              |
| `'donut'`          | `outerRadius * 0.6`         | Standard donut proportions.                   |
| `'sunburst'`       | `outerRadius * 0.3`         | Narrow center hole; two-level arc if data has a `parentField`. |

`outerRadius` is derived from the available dimensions: `Math.min(width, height) / 2 - margin`.

### 3. Color scale

```typescript
const colorScale = scaleOrdinal({
  domain: data.map((d) => String(d[labelField])),
  range: ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#14b8a6', '#f97316'],
});
```

### 4. Component shell (donut canonical pattern)

```tsx
export function RevenueByRegionDonut() {
  const { data } = useCrossFilter<RegionalRevenueRow>('lcag.regional_revenue');
  const labelField = 'REGION';
  const valueField = 'REVENUE_USD';

  const pieData = useMemo(
    () => data.map((d) => ({ label: String(d[labelField]), value: Number(d[valueField]) })),
    [data]
  );

  const colorScale = scaleOrdinal({
    domain: pieData.map((d) => d.label),
    range: ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#14b8a6', '#f97316'],
  });

  return (
    <div className="w-full flex flex-col items-center gap-4">
      <ParentSize>
        {({ width }) => {
          const height = Math.min(width, 400);
          const margin = 20;
          const outerRadius = Math.min(width, height) / 2 - margin;
          const innerRadius = outerRadius * 0.6; // 0 for pie, outerRadius * 0.6 for donut

          return (
            <svg width={width} height={height}>
              <Group top={height / 2} left={width / 2}>
                <Pie
                  data={pieData}
                  pieValue={(d) => d.value}
                  outerRadius={outerRadius}
                  innerRadius={innerRadius}
                  padAngle={0.02}
                >
                  {(pie) =>
                    pie.arcs.map((arc) => {
                      const [centroidX, centroidY] = pie.path.centroid(arc);
                      const sliceAngle = arc.endAngle - arc.startAngle;
                      return (
                        <g key={arc.data.label}>
                          <path
                            d={pie.path(arc) ?? ''}
                            fill={colorScale(arc.data.label)}
                            stroke="white"
                            strokeWidth={2}
                          />
                          {sliceAngle > 0.25 && (
                            <text
                              x={centroidX}
                              y={centroidY}
                              textAnchor="middle"
                              dominantBaseline="middle"
                              className="text-[11px] fill-white font-medium pointer-events-none"
                            >
                              {`${((arc.data.value / pieData.reduce((s, d) => s + d.value, 0)) * 100).toFixed(1)}%`}
                            </text>
                          )}
                        </g>
                      );
                    })
                  }
                </Pie>
              </Group>
            </svg>
          );
        }}
      </ParentSize>
      {/* Custom HTML legend — Visx has no built-in radial legend */}
      <div className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs">
        {pieData.map((d) => (
          <div key={d.label} className="flex items-center gap-1.5">
            <span
              className="inline-block w-3 h-3 rounded-sm flex-shrink-0"
              style={{ background: colorScale(d.label) }}
            />
            <span>{d.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
```

### 5. Pie variant (innerRadius = 0)

Same pattern as donut above; set `innerRadius={0}`. Omit the percentage labels inside arcs when `sliceAngle < 0.15` (too narrow to fit text).

### 6. Sunburst variant (two-level, if `parentField` present)

When the `ChartIntent` includes a `parentField` (nested categories), render two concentric `Pie` components sharing the same `Group` center:

- Inner ring: aggregate values by `parentField`, `innerRadius=outerRadius*0.3`, `outerRadius=outerRadius*0.55`.
- Outer ring: leaf-level data, `innerRadius=outerRadius*0.6`, `outerRadius=outerRadius`.

If `parentField` is absent, render a single-level donut with `innerRadius=outerRadius*0.3`.

### 7. Props interface derivation

```typescript
interface RadialChartProps {
  data: { label: string; value: number }[];
  innerRadius?: number;      // 0 = pie, outerRadius*0.6 = donut, outerRadius*0.3 = sunburst
  height?: number;
  showPercentLabels?: boolean;
}
```

`innerRadius` is computed by the skill from `chartIntent.type` — it is not passed through from Streamlit directly.

## Output — File Writing

- Write one `.tsx` file per ChartIntent entry forwarded by `skill-charts-spec` to `react-app/src/widgets/charts/{ComponentName}.tsx`.
- Export each chart from `react-app/src/widgets/charts/index.ts` as a named export.
- File header comment must reference the source skill and original element: `// Generated from streamlit/dashboard.py:201 (st.altair_chart → ChartIntent:donut) via skill-charts-spec → skill-charts-radial`.

## Hook Signal

This skill writes the sentinel file **only when it is actually invoked** (i.e., when `skill-charts-spec` routes at least one chart to it). If no radial charts exist in the app, this signal file is absent and the Orchestrator must treat its absence as a valid no-op, not an error:

```
compiler/orchestrator/signals/skill-charts-radial.done
```

Content: `{ "skill": "skill-charts-radial", "filesWritten": ["..."], "chartsRendered": { "pie": N, "donut": N, "sunburst": N }, "timestamp": "..." }`.

## Gemini Review Trigger

Call `gemini_review` before writing output (and halt this skill's writes) when **any** of:

1. `chartIntent.type` is `'sunburst'` but no `parentField` is present — a sunburst with flat data is semantically equivalent to a donut; Gemini decides which to emit.
2. `chartIntent.yField` maps to a column containing negative values — negative arc sizes are mathematically invalid for `Pie`.
3. The number of unique label values exceeds 12 — pie charts with > 12 slices are illegible; Gemini decides whether to apply a top-N + "Other" rollup.
4. `chartIntent.type` is `'sunburst'` AND nesting depth > 2 — multi-level sunburst is not supported by the single `@visx/shape Pie` primitive and requires a custom recursive layout.
5. The element appeared with a `dynamic` flag in the conversion manifest (data shape inferred at runtime).

If `gemini_review` returns `approve`, proceed. If `revise`, halt and write the diagnostic to `compiler/orchestrator/diagnostics/skill-charts-radial.review.md` for the Orchestrator to surface.
