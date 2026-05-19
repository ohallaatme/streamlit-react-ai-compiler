---
name: skill-charts-xy
version: 1.0
model: opus-4-7
elements: [st.line_chart, st.area_chart]
fsd_layer: widgets
registry_slice: compiler/registry/by-skill/skill-charts-xy.json
---

## Purpose

Converts Streamlit `st.line_chart` and `st.area_chart` elements into Visx XYChart React components using `LineSeries` and `AreaSeries`. All output renders against the page-level LCAG micro-cube (via `useCrossFilter()` from `skill-data-model`) — these widgets never fire their own Snowflake queries. The skill is responsible for:

1. Selecting the correct x-axis scale (`scaleTime` / `scaleLinear` / `scaleBand`) using Snowflake MCP column types.
2. Pivoting long-format multi-series data (Streamlit `color=` group key) into one Visx series per group.
3. Wrapping every chart in `<ParentSize>` for responsive sizing.
4. Wiring the built-in `<Tooltip>` with typed datum accessors.

## Input — Build Plan Section

Read the slice from `compiler/orchestrator/build-plan.json` whose `skill` field equals `skill-charts-xy`. Each entry has this shape:

```jsonc
{
  "skill": "skill-charts-xy",
  "element": "st.line_chart",            // or "st.area_chart"
  "sourceFile": "streamlit/dashboard.py",
  "sourceLine": 142,
  "pageRoute": "/dashboard",
  "componentName": "RevenueTrendChart",  // PascalCase, derived by Planner
  "props": {
    "data": "lcag.daily_revenue",        // reference into the page micro-cube
    "x": "ORDER_DATE",                   // column name in micro-cube
    "y": ["REVENUE_USD"],                // single OR list of columns
    "color": "REGION",                   // optional — group key for multi-series
    "stack": false,                      // st.area_chart only — normalized stack
    "height": 400,
    "useContainerWidth": true
  },
  "snowflakeColumnTypes": {
    "ORDER_DATE": "DATE",
    "REVENUE_USD": "NUMBER(18,2)",
    "REGION": "VARCHAR(64)"
  }
}
```

Also read `compiler/registry/by-skill/skill-charts-xy.json` for the shared visx import list and template paths.

## Conversion Patterns

### 1. Standard imports (every generated file)

```typescript
import { XYChart, LineSeries, AreaSeries, Axis, Grid, Tooltip } from '@visx/xychart';
import { ParentSize } from '@visx/responsive';
import { Legend, LegendOrdinal } from '@visx/legend';
import { scaleOrdinal } from '@visx/scale';
import { useCrossFilter } from '@/features/cross-filter/useCrossFilter';
import { useMemo } from 'react';
```

### 2. Scale-type decision tree (x-axis)

Use `snowflakeColumnTypes[props.x]` from the build-plan entry:

| Snowflake type                          | xScaleType   |
|-----------------------------------------|--------------|
| `DATE`, `TIMESTAMP_*`, `TIME`           | `'time'`     |
| `NUMBER`, `INT`, `FLOAT`, `DECIMAL`     | `'linear'`   |
| `VARCHAR`, `STRING`, `TEXT`, `BOOLEAN`  | `'band'`     |

The y-axis is **always** `'linear'` (Streamlit only accepts numeric y for line/area).

### 3. Element → Visx series mapping

| Streamlit element | Visx series  | Notes                                                                 |
|-------------------|--------------|-----------------------------------------------------------------------|
| `st.line_chart`   | `LineSeries` | One per y-column or one per color group.                              |
| `st.area_chart`   | `AreaSeries` | If `stack=true` OR multiple y-columns provided, set `stackOffset`.    |

### 4. Multi-series pivot (long → grouped)

When `props.color` is set, the micro-cube is in long format. Group it client-side and render one series per group key:

```typescript
const groupedData = useMemo(() => {
  if (!colorColumn) return { __single__: data };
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
  range: ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899'],
});
```

When `props.y` is a list of columns (wide format, no `color`), iterate the list directly and use each column name as both `dataKey` and y-accessor key.

### 5. Component shell (line_chart canonical pattern)

```tsx
export function RevenueTrendChart() {
  const { data } = useCrossFilter<DailyRevenueRow>('lcag.daily_revenue');
  const xColumn = 'ORDER_DATE';
  const yColumns = ['REVENUE_USD'];
  const colorColumn: string | undefined = 'REGION';
  const xScaleType = 'time' as const;

  const { groupedData, seriesKeys, colorScale } = useGroupedSeries(data, colorColumn, yColumns);

  return (
    <div className="w-full h-[400px]">
      <ParentSize>
        {({ width, height }) => (
          <XYChart
            width={width}
            height={height}
            xScale={{ type: xScaleType }}
            yScale={{ type: 'linear' }}
          >
            <Grid columns={false} numTicks={4} />
            <Axis orientation="bottom" />
            <Axis orientation="left" />
            {seriesKeys.map((key) => (
              <LineSeries
                key={key}
                dataKey={key}
                data={groupedData[key]}
                xAccessor={(d) => xScaleType === 'time' ? new Date(d[xColumn]) : d[xColumn]}
                yAccessor={(d) => Number(d[yColumns[0]])}
                stroke={colorScale(key)}
              />
            ))}
            <Tooltip
              snapTooltipToDatumX
              snapTooltipToDatumY
              showSeriesGlyphs
              renderTooltip={({ tooltipData, colorScale: cs }) => (
                <div className="text-xs">
                  {Object.entries(tooltipData?.datumByKey ?? {}).map(([key, val]) => (
                    <div key={key} style={{ color: cs?.(key) }}>
                      {key}: {Number(val.datum[yColumns[0]]).toLocaleString()}
                    </div>
                  ))}
                </div>
              )}
            />
          </XYChart>
        )}
      </ParentSize>
      {colorColumn && (
        <LegendOrdinal scale={colorScale} direction="row" className="mt-2 text-xs" />
      )}
    </div>
  );
}
```

### 6. Area chart specifics

For `st.area_chart`, swap `LineSeries` → `AreaSeries`. If there are multiple y-columns OR `props.stack === true`, wrap series in stacked layout:

```tsx
<AreaSeries
  dataKey={key}
  data={groupedData[key]}
  xAccessor={(d) => /* ... */}
  yAccessor={(d) => Number(d[yColumns[0]])}
  fill={colorScale(key)}
  fillOpacity={0.4}
  stroke={colorScale(key)}
/>
```

For stacked areas, use `<AreaStack>` from `@visx/xychart` and nest `AreaSeries` children identical to the BarStack pattern documented in `skill-charts-bar`.

### 7. Props interface derivation

From the Streamlit signature `st.line_chart(data, *, x=None, y=None, color=None, width=None, height=None, use_container_width=True)`:

```typescript
interface LineChartProps {
  data: Record<string, unknown>[];
  xColumn: string;
  yColumns: string[];
  colorColumn?: string;
  xScaleType: 'time' | 'linear' | 'band';
  height?: number;
  useContainerWidth?: boolean;
}
```

Always emit `useContainerWidth=true` behavior via `ParentSize` — the prop is preserved for future override but defaults true.

## Output — File Writing

- Write one `.tsx` file per build-plan entry to `react-app/src/widgets/charts/{ComponentName}.tsx`.
- Co-locate the grouped-series helper at `react-app/src/widgets/charts/useGroupedSeries.ts` (write once per compilation run; overwrite OK — content is deterministic).
- Export each chart from `react-app/src/widgets/charts/index.ts` as a named export.
- File header comment must reference the source: `// Generated from streamlit/dashboard.py:142 (st.line_chart) via skill-charts-xy`.

## Hook Signal

On successful completion of all build-plan entries for this skill, write the sentinel file:

```
compiler/orchestrator/signals/skill-charts-xy.done
```

The file content is a JSON summary: `{ "skill": "skill-charts-xy", "filesWritten": ["..."], "timestamp": "..." }`.

## Gemini Review Trigger

Call `gemini_review` before writing output (and halt this skill's writes) when **any** of:

1. `props.x` is missing AND the source dataframe has more than one non-numeric column (ambiguous x selection).
2. `snowflakeColumnTypes[props.x]` is absent — Phase 0 did not classify the x column, scale cannot be chosen safely.
3. `props.color` is set but the column has cardinality > 12 (legend would be illegible — Gemini decides whether to top-N filter).
4. `props.y` is a list with mixed dtypes (some integer, some float-with-units) — unit harmonization required.
5. The element appeared with a `dynamic` flag in the conversion manifest (data shape inferred at runtime).

If `gemini_review` returns `approve`, proceed. If `revise`, halt and write the diagnostic to `compiler/orchestrator/diagnostics/skill-charts-xy.review.md` for the Orchestrator to surface.
