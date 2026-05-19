---
name: skill-charts-scatter
version: 1.0
model: sonnet-4-6
elements: [st.scatter_chart]
fsd_layer: widgets
registry_slice: compiler/registry/by-skill/skill-charts-scatter.json
---

## Purpose

Converts Streamlit `st.scatter_chart` into a Visx `XYChart` + `GlyphSeries` React component. Output always consumes the page-level LCAG micro-cube via `useCrossFilter()` — this widget never fires its own Snowflake query. The skill is responsible for:

1. Mapping the first two numeric columns to x and y axes using `scaleLinear` on both axes.
2. Optionally mapping a third column (`sizeColumn`) to glyph radius via a `scaleLinear` size range.
3. Optionally mapping a fourth column (`colorColumn`) to distinct glyph colors by splitting data into one `GlyphSeries` per group.
4. Wrapping every chart in `<ParentSize>` for responsive sizing.
5. Wiring the built-in `<Tooltip>` with typed datum accessors.

## Input — Build Plan Section

Read the slice from `compiler/orchestrator/build-plan.json` whose `skill` field equals `skill-charts-scatter`. Each entry has this shape:

```jsonc
{
  "skill": "skill-charts-scatter",
  "element": "st.scatter_chart",
  "sourceFile": "streamlit/analytics.py",
  "sourceLine": 74,
  "pageRoute": "/analytics",
  "componentName": "SalesVsMarginScatter",   // PascalCase, derived by Planner
  "props": {
    "data": "lcag.product_metrics",          // reference into the page micro-cube
    "x": "REVENUE_USD",                      // numeric column — x axis
    "y": "MARGIN_PCT",                       // numeric column — y axis
    "size": "UNITS_SOLD",                    // optional numeric — glyph radius
    "color": "CATEGORY",                     // optional categorical — group key
    "height": 420,
    "useContainerWidth": true
  },
  "snowflakeColumnTypes": {
    "REVENUE_USD": "NUMBER(18,2)",
    "MARGIN_PCT": "NUMBER(5,4)",
    "UNITS_SOLD": "NUMBER(10,0)",
    "CATEGORY": "VARCHAR(64)"
  }
}
```

Also read `compiler/registry/by-skill/skill-charts-scatter.json` for the shared Visx import list and template path.

## Conversion Patterns

### 1. Standard imports (every generated file)

```typescript
import { XYChart, GlyphSeries, Axis, Grid, Tooltip } from '@visx/xychart';
import { ParentSize } from '@visx/responsive';
import { LegendOrdinal } from '@visx/legend';
import { scaleLinear, scaleOrdinal } from '@visx/scale';
import { GlyphCircle } from '@visx/glyph';
import { useCrossFilter } from '@/features/cross-filter/useCrossFilter';
import { useMemo } from 'react';
```

### 2. Axis scale selection

Both axes are always `scaleLinear` for scatter charts — Streamlit only supports numeric x and y for `st.scatter_chart`:

```typescript
xScale={{ type: 'linear' }}
yScale={{ type: 'linear' }}
```

### 3. Size encoding

When `props.size` is present, derive glyph radius from a `scaleLinear` mapping of the column's domain to a sensible radius range `[4, 20]`:

```typescript
const sizeScale = useMemo(() => {
  if (!sizeColumn) return () => 8; // default radius
  const values = data.map((d) => Number(d[sizeColumn]));
  const [minVal, maxVal] = [Math.min(...values), Math.max(...values)];
  return scaleLinear({ domain: [minVal, maxVal], range: [4, 20] });
}, [data, sizeColumn]);

// Pass to GlyphSeries:
// size={sizeScale(d[sizeColumn] as number)}
```

### 4. Color encoding (group splitting)

When `props.color` is set, split data into one `GlyphSeries` per unique group value. Each series receives its own color from the ordinal color scale:

```typescript
const groupedData = useMemo(() => {
  if (!colorColumn) return { __all__: data };
  const groups = new Map<string, typeof data>();
  for (const row of data) {
    const key = String(row[colorColumn]);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(row);
  }
  return Object.fromEntries(groups);
}, [data, colorColumn]);

const seriesKeys = Object.keys(groupedData);
const colorScale = scaleOrdinal({
  domain: seriesKeys,
  range: ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#14b8a6', '#f97316'],
});
```

### 5. Component shell (canonical pattern)

```tsx
export function SalesVsMarginScatter() {
  const { data } = useCrossFilter<ProductMetricsRow>('lcag.product_metrics');
  const xColumn = 'REVENUE_USD';
  const yColumn = 'MARGIN_PCT';
  const sizeColumn: string | undefined = 'UNITS_SOLD';
  const colorColumn: string | undefined = 'CATEGORY';

  const sizeScale = useMemo(() => {
    if (!sizeColumn) return () => 8;
    const values = data.map((d) => Number(d[sizeColumn]));
    return scaleLinear({ domain: [Math.min(...values), Math.max(...values)], range: [4, 20] });
  }, [data, sizeColumn]);

  const { groupedData, seriesKeys, colorScale } = useGroupedScatter(data, colorColumn);

  return (
    <div className="w-full h-[420px]">
      <ParentSize>
        {({ width, height }) => (
          <XYChart
            width={width}
            height={height}
            xScale={{ type: 'linear' }}
            yScale={{ type: 'linear' }}
          >
            <Grid numTicks={4} />
            <Axis orientation="bottom" label={xColumn} />
            <Axis orientation="left" label={yColumn} />
            {seriesKeys.map((key) => (
              <GlyphSeries
                key={key}
                dataKey={key}
                data={groupedData[key]}
                xAccessor={(d) => Number(d[xColumn])}
                yAccessor={(d) => Number(d[yColumn])}
                renderGlyph={({ x, y, datum }) => (
                  <GlyphCircle
                    left={x}
                    top={y}
                    size={sizeColumn ? sizeScale(Number(datum[sizeColumn])) ** 2 : 64}
                    fill={colorScale(key)}
                    fillOpacity={0.75}
                    stroke={colorScale(key)}
                    strokeWidth={1}
                  />
                )}
              />
            ))}
            <Tooltip
              renderTooltip={({ tooltipData }) => {
                const datum = tooltipData?.nearestDatum?.datum as Record<string, unknown> | undefined;
                if (!datum) return null;
                return (
                  <div className="text-xs space-y-0.5 p-1">
                    <div><span className="font-medium">{xColumn}:</span> {Number(datum[xColumn]).toLocaleString()}</div>
                    <div><span className="font-medium">{yColumn}:</span> {Number(datum[yColumn]).toLocaleString()}</div>
                    {sizeColumn && <div><span className="font-medium">{sizeColumn}:</span> {Number(datum[sizeColumn]).toLocaleString()}</div>}
                    {colorColumn && <div><span className="font-medium">{colorColumn}:</span> {String(datum[colorColumn])}</div>}
                  </div>
                );
              }}
            />
          </XYChart>
        )}
      </ParentSize>
      {colorColumn && (
        <LegendOrdinal scale={colorScale} direction="row" className="mt-2 text-xs flex-wrap gap-y-1" />
      )}
    </div>
  );
}
```

### 6. Shared helper

Co-locate `useGroupedScatter` at `react-app/src/widgets/charts/useGroupedScatter.ts`. It accepts `(data, colorColumn)` and returns `{ groupedData, seriesKeys, colorScale }`. Write once per compilation run; overwrite is safe — content is deterministic.

### 7. Props interface derivation

From `st.scatter_chart(data, *, x=None, y=None, size=None, color=None, width=None, height=None, use_container_width=True)`:

```typescript
interface ScatterPlotProps {
  data: Record<string, unknown>[];
  xColumn: string;       // numeric
  yColumn: string;       // numeric
  sizeColumn?: string;   // optional — maps to glyph radius via scaleLinear
  colorColumn?: string;  // optional — splits into one GlyphSeries per group
  height?: number;
  useContainerWidth?: boolean;
}
```

Always emit `useContainerWidth=true` behavior via `ParentSize` — the prop is preserved for future override.

## Output — File Writing

- Write one `.tsx` file per build-plan entry to `react-app/src/widgets/charts/{ComponentName}.tsx`.
- Co-locate the grouped-scatter helper at `react-app/src/widgets/charts/useGroupedScatter.ts` (write once per compilation run; overwrite OK).
- Export each chart from `react-app/src/widgets/charts/index.ts` as a named export.
- File header comment must reference the source: `// Generated from streamlit/analytics.py:74 (st.scatter_chart) via skill-charts-scatter`.

## Hook Signal

On successful completion of all build-plan entries for this skill, write the sentinel file:

```
compiler/orchestrator/signals/skill-charts-scatter.done
```

Content: `{ "skill": "skill-charts-scatter", "filesWritten": ["..."], "timestamp": "..." }`.

## Gemini Review Trigger

Call `gemini_review` before writing output (and halt this skill's writes) when **any** of:

1. `props.x` or `props.y` is missing AND the source dataframe has more than two numeric columns — the correct x/y pair is ambiguous.
2. `snowflakeColumnTypes[props.x]` or `snowflakeColumnTypes[props.y]` is absent — column types could not be verified; a non-numeric axis would cause a runtime crash.
3. `props.color` is set and column cardinality > 12 — the legend becomes illegible; Gemini decides whether to top-N cap the groups.
4. `props.size` maps to a column that contains negative values — radius scale domain would be invalid.
5. The element appeared with a `dynamic` flag in the conversion manifest (data shape inferred at runtime).

If `gemini_review` returns `approve`, proceed. If `revise`, halt and write the diagnostic to `compiler/orchestrator/diagnostics/skill-charts-scatter.review.md` for the Orchestrator to surface.
