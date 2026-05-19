// compiler/registry/templates/charts/BarStackChart.tsx
// Template for: st.bar_chart (stacked multi-series variant)
// Skill: skill-charts-bar
// FSD Layer: widgets
// React Target: @visx/xychart BarStack + BarSeries

import { useMemo } from 'react';
import { XYChart, BarStack, BarSeries, Axis, Grid, Tooltip } from '@visx/xychart';
import { ParentSize } from '@visx/responsive';
import { LegendOrdinal } from '@visx/legend';
import { scaleOrdinal } from '@visx/scale';

export interface BarStackChartProps {
  /** Rows from the page LCAG micro-cube (post cross-filter). May be long or wide. */
  data: Record<string, unknown>[];
  /** Categorical column for the band axis. */
  xColumn: string;
  /** Numeric columns to stack. Ignored when colorColumn is set (long format). */
  yColumns: string[];
  /** Group key — when set, data is pivoted long→wide and groups become the stack layers. */
  colorColumn?: string;
  /** true = absolute stack; 'normalize' = percent stack (offset='expand'). */
  stack?: boolean | 'normalize';
  /** When true, swap axes: category on y, values on x. */
  horizontal?: boolean;
  /** Chart height in px; width is always responsive via ParentSize. */
  height?: number;
  /** Preserved from Streamlit API; behavior is always responsive via ParentSize. */
  useContainerWidth?: boolean;
}

const DEFAULT_PALETTE = [
  '#3b82f6', '#10b981', '#f59e0b', '#ef4444',
  '#8b5cf6', '#ec4899', '#14b8a6', '#f97316',
];

export function BarStackChart({
  data,
  xColumn,
  yColumns,
  colorColumn,
  stack = true,
  horizontal = false,
  height = 380,
}: BarStackChartProps) {
  // TODO: implement from skill-charts-bar.md §7
  // 1. If colorColumn set, pivot long→wide (same helper as BarGroupChart).
  // 2. seriesKeys: colorColumn ? unique colorColumn values : yColumns.
  // 3. stackOffset: stack === 'normalize' ? 'expand' : 'none'.
  // 4. Render <BarStack offset={stackOffset}> wrapping one <BarSeries> per seriesKey.
  // 5. colorAccessor uses scaleOrdinal(domain=seriesKeys, range=DEFAULT_PALETTE).
  // 6. Vertical: xScale=band, yScale=linear; Horizontal: swap.
  // 7. Tooltip: showSeriesGlyphs + render the full stack breakdown for the hovered category.
  // 8. Always render <LegendOrdinal>.
  const { wideData, seriesKeys } = useMemo(() => {
    if (!colorColumn) return { wideData: data, seriesKeys: yColumns };
    const buckets = new Map<string, Record<string, unknown>>();
    for (const row of data) {
      const cat = String(row[xColumn]);
      if (!buckets.has(cat)) buckets.set(cat, { [xColumn]: cat });
      buckets.get(cat)![String(row[colorColumn])] = row[yColumns[0]];
    }
    const keys = Array.from(new Set(data.map((r) => String(r[colorColumn]))));
    return { wideData: Array.from(buckets.values()), seriesKeys: keys };
  }, [data, colorColumn, xColumn, yColumns]);

  const colorScale = useMemo(
    () => scaleOrdinal({ domain: seriesKeys, range: DEFAULT_PALETTE }),
    [seriesKeys],
  );

  const stackOffset: 'none' | 'expand' = stack === 'normalize' ? 'expand' : 'none';
  const xScale = horizontal ? ({ type: 'linear' } as const) : ({ type: 'band', padding: 0.2 } as const);
  const yScale = horizontal ? ({ type: 'band', padding: 0.2 } as const) : ({ type: 'linear' } as const);

  return (
    <div className="w-full" style={{ height }}>
      <ParentSize>
        {({ width, height: h }) => (
          <XYChart width={width} height={h} xScale={xScale} yScale={yScale}>
            <Grid rows={!horizontal} columns={horizontal} numTicks={4} />
            <Axis orientation="bottom" />
            <Axis orientation="left" />
            <BarStack offset={stackOffset}>
              {/* TODO: seriesKeys.map((key) => <BarSeries key={key} dataKey={key} data={wideData} ... />) */}
              {/* xAccessor: horizontal ? Number(d[key]) : String(d[xColumn]) */}
              {/* yAccessor: horizontal ? String(d[xColumn]) : Number(d[key]) */}
              {/* colorAccessor: () => colorScale(key) */}
            </BarStack>
            <Tooltip
              showSeriesGlyphs
              renderTooltip={() => null /* TODO: full-stack breakdown tooltip */}
            />
          </XYChart>
        )}
      </ParentSize>
      <LegendOrdinal scale={colorScale} direction="row" className="mt-2 text-xs" />
    </div>
  );
}
