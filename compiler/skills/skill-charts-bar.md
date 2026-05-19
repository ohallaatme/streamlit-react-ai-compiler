---
name: skill-charts-bar
version: 1.0
model: opus-4-7
elements: [st.bar_chart]
fsd_layer: widgets
registry_slice: compiler/registry/by-skill/skill-charts-bar.json
---

## Purpose

Converts Streamlit `st.bar_chart` into Visx XYChart bar components — choosing between `BarSeries`, `BarGroup`, and `BarStack` based on element props and data shape. Output consumes the page LCAG micro-cube via `useCrossFilter()`. The skill is responsible for:

1. Selecting the right Visx primitive (single/grouped/stacked) from Streamlit args.
2. Swapping x/y scales when `horizontal=True`.
3. Using `scaleBand` on the categorical axis and `scaleLinear` on the value axis.
4. Handling long-format multi-series via a `color=` group key (pivoted to wide before passing to BarGroup/BarStack).

## Input — Build Plan Section

Read the slice from `compiler/orchestrator/build-plan.json` whose `skill` field equals `skill-charts-bar`. Each entry has this shape:

```jsonc
{
  "skill": "skill-charts-bar",
  "element": "st.bar_chart",
  "sourceFile": "streamlit/sales.py",
  "sourceLine": 88,
  "pageRoute": "/sales",
  "componentName": "RegionRevenueBarChart",
  "props": {
    "data": "lcag.monthly_sales",
    "x": "REGION",
    "y": ["REVENUE", "COST"],
    "color": null,                  // null OR string group key
    "horizontal": false,
    "stack": false,                 // true → BarStack; "normalize" → percent stack
    "height": 380,
    "useContainerWidth": true
  },
  "snowflakeColumnTypes": {
    "REGION": "VARCHAR(64)",
    "REVENUE": "NUMBER(18,2)",
    "COST": "NUMBER(18,2)"
  }
}
```

Also read `compiler/registry/by-skill/skill-charts-bar.json`.

## Conversion Patterns

### 1. Standard imports

```typescript
import { XYChart, BarSeries, BarGroup, BarStack, Axis, Grid, Tooltip } from '@visx/xychart';
import { ParentSize } from '@visx/responsive';
import { LegendOrdinal } from '@visx/legend';
import { scaleOrdinal } from '@visx/scale';
import { useCrossFilter } from '@/features/cross-filter/useCrossFilter';
import { useMemo } from 'react';
```

### 2. Variant decision tree

Evaluate in this order — first match wins:

1. **`props.stack === true` OR `props.stack === 'normalize'`** AND (`yColumns.length > 1` OR `colorColumn` present) → **`BarStack`**.
2. **`yColumns.length > 1` OR `colorColumn` present** (and not stacked) → **`BarGroup`**.
3. Otherwise (single numeric series) → plain **`BarSeries`**.

### 3. Orientation decision tree

| `horizontal` | x-axis scale            | y-axis scale            | category accessor   |
|--------------|-------------------------|-------------------------|---------------------|
| `false`      | `{ type: 'band' }`      | `{ type: 'linear' }`    | `xAccessor`         |
| `true`       | `{ type: 'linear' }`    | `{ type: 'band' }`      | `yAccessor`         |

The categorical scale (band) always uses the column listed in `props.x` (vertical) or the column listed in `props.x` mapped to the y-axis (horizontal). Vertical is the default.

### 4. Long → wide pivot (when `color` is set)

Streamlit's `color=` produces long-format data: each row has one value plus a group key. Both `BarGroup` and `BarStack` need wide-format rows (`{ category, group1: v1, group2: v2, ... }`). Pivot client-side:

```typescript
const wideData = useMemo(() => {
  if (!colorColumn) return data;
  const buckets = new Map<string | number, Record<string, unknown>>();
  for (const row of data) {
    const cat = row[xColumn] as string | number;
    if (!buckets.has(cat)) buckets.set(cat, { [xColumn]: cat });
    buckets.get(cat)![String(row[colorColumn])] = row[yColumns[0]];
  }
  return Array.from(buckets.values());
}, [data, colorColumn, xColumn, yColumns]);

const seriesKeys = useMemo(() => {
  if (colorColumn) return Array.from(new Set(data.map((r) => String(r[colorColumn]))));
  return yColumns;
}, [data, colorColumn, yColumns]);
```

### 5. Single BarSeries pattern

```tsx
<ParentSize>
  {({ width, height }) => (
    <XYChart
      width={width}
      height={height}
      xScale={{ type: 'band', padding: 0.2 }}
      yScale={{ type: 'linear' }}
    >
      <Grid rows columns={false} numTicks={4} />
      <Axis orientation="bottom" />
      <Axis orientation="left" />
      <BarSeries
        dataKey={yColumns[0]}
        data={data}
        xAccessor={(d) => String(d[xColumn])}
        yAccessor={(d) => Number(d[yColumns[0]])}
        colorAccessor={() => '#3b82f6'}
      />
      <Tooltip renderTooltip={renderBarTooltip(xColumn, yColumns[0])} />
    </XYChart>
  )}
</ParentSize>
```

### 6. BarGroup pattern (side-by-side multi-series)

```tsx
<XYChart xScale={{ type: 'band', padding: 0.2 }} yScale={{ type: 'linear' }} {...sizing}>
  <Grid rows columns={false} numTicks={4} />
  <Axis orientation="bottom" />
  <Axis orientation="left" />
  <BarGroup>
    {seriesKeys.map((key) => (
      <BarSeries
        key={key}
        dataKey={key}
        data={wideData}
        xAccessor={(d) => String(d[xColumn])}
        yAccessor={(d) => Number(d[key])}
        colorAccessor={() => colorScale(key)}
      />
    ))}
  </BarGroup>
  <Tooltip showSeriesGlyphs renderTooltip={renderGroupedTooltip(xColumn, seriesKeys)} />
</XYChart>
```

### 7. BarStack pattern

```tsx
<XYChart xScale={{ type: 'band', padding: 0.2 }} yScale={{ type: 'linear' }} {...sizing}>
  <Grid rows columns={false} numTicks={4} />
  <Axis orientation="bottom" />
  <Axis orientation="left" />
  <BarStack offset={stackOffset /* 'none' | 'expand' (for normalize) */}>
    {seriesKeys.map((key) => (
      <BarSeries
        key={key}
        dataKey={key}
        data={wideData}
        xAccessor={(d) => String(d[xColumn])}
        yAccessor={(d) => Number(d[key])}
        colorAccessor={() => colorScale(key)}
      />
    ))}
  </BarStack>
  <Tooltip showSeriesGlyphs renderTooltip={renderStackedTooltip(xColumn, seriesKeys)} />
</XYChart>
```

`stackOffset` is `'expand'` when `props.stack === 'normalize'`, otherwise `'none'`.

### 8. Horizontal orientation

When `props.horizontal === true`, every pattern above remains structurally identical, but:

- `xScale={{ type: 'linear' }}` and `yScale={{ type: 'band', padding: 0.2 }}`
- `xAccessor` returns the **numeric** value, `yAccessor` returns the **category**
- `<Axis orientation="bottom" />` becomes the value axis; `<Axis orientation="left" />` becomes the category axis (already correct, just swap roles in tooltips/labels).

### 9. Color scale

```typescript
const colorScale = scaleOrdinal({
  domain: seriesKeys,
  range: ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#14b8a6', '#f97316'],
});
```

Render `<LegendOrdinal>` below the chart whenever `seriesKeys.length > 1`.

### 10. Props interface derivation

From `st.bar_chart(data, *, x=None, y=None, color=None, horizontal=False, stack=None, width=None, height=None, use_container_width=True)`:

```typescript
interface BarChartProps {
  data: Record<string, unknown>[];
  xColumn: string;
  yColumns: string[];
  colorColumn?: string;
  horizontal?: boolean;
  stack?: boolean | 'normalize';
  height?: number;
  useContainerWidth?: boolean;
}
```

### 11. Template selection

Even though all three variants live in three template files (`BarChart.tsx`, `BarGroupChart.tsx`, `BarStackChart.tsx`), the converter agent picks **one** template per build-plan entry based on the decision tree in §2 and copies/customizes only that file into `react-app/src/widgets/charts/`.

## Output — File Writing

- Write one `.tsx` file per build-plan entry to `react-app/src/widgets/charts/{ComponentName}.tsx`.
- Share the tooltip render helpers via `react-app/src/widgets/charts/barTooltips.tsx` (write once; deterministic).
- Export each generated chart from `react-app/src/widgets/charts/index.ts`.
- File header comment: `// Generated from streamlit/sales.py:88 (st.bar_chart, variant=BarGroup) via skill-charts-bar`.

## Hook Signal

On successful completion, write:

```
compiler/orchestrator/signals/skill-charts-bar.done
```

Content: `{ "skill": "skill-charts-bar", "filesWritten": ["..."], "variantsUsed": { "single": N, "group": N, "stack": N }, "timestamp": "..." }`.

## Gemini Review Trigger

Call `gemini_review` before writing output when **any** of:

1. `props.stack === true` AND `yColumns.length === 1` AND `colorColumn` is `null` — stack flag has no series to stack; intent unclear.
2. `colorColumn` is set AND cardinality > 8 (grouped/stacked bars become unreadable).
3. `props.horizontal === true` AND the category column is numeric (Streamlit allows this but Visx scaleBand requires string-coercible domain).
4. `yColumns.length > 1` with heterogeneous units (e.g. revenue in USD and count in units) — Gemini decides whether to split into two charts or use dual-axis.
5. The element appeared with a `dynamic` flag in the conversion manifest.

If `gemini_review` returns `revise`, halt and write to `compiler/orchestrator/diagnostics/skill-charts-bar.review.md`.
