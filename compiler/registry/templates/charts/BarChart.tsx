// compiler/registry/templates/charts/BarChart.tsx
// Template for: st.bar_chart (single-series variant)
// Skill: skill-charts-bar
// FSD Layer: widgets
// React Target: @visx/xychart BarSeries

import { XYChart, BarSeries, Axis, Grid, Tooltip } from '@visx/xychart';
import { ParentSize } from '@visx/responsive';

export interface BarChartProps {
  /** Rows from the page LCAG micro-cube (post cross-filter). */
  data: Record<string, unknown>[];
  /** Categorical column for the band axis. */
  xColumn: string;
  /** Single numeric column for the value axis. */
  yColumn: string;
  /** When true, swap axes: category on y, value on x. */
  horizontal?: boolean;
  /** Bar color (defaults to brand blue). */
  color?: string;
  /** Chart height in px; width is always responsive via ParentSize. */
  height?: number;
  /** Preserved from Streamlit API; behavior is always responsive via ParentSize. */
  useContainerWidth?: boolean;
}

export function BarChart({
  data,
  xColumn,
  yColumn,
  horizontal = false,
  color = '#3b82f6',
  height = 380,
}: BarChartProps) {
  // TODO: implement from skill-charts-bar.md §5
  // 1. Vertical (default): xScale = band, yScale = linear.
  //    Horizontal: xScale = linear, yScale = band.
  // 2. xAccessor / yAccessor swap roles based on `horizontal`.
  // 3. Use colorAccessor returning the static `color` prop for single-series.
  // 4. Tooltip: render category label + formatted numeric value.
  // 5. Wrap in ParentSize for responsive width.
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
            <BarSeries
              dataKey={yColumn}
              data={data}
              xAccessor={(d) => horizontal ? Number(d[yColumn]) : String(d[xColumn])}
              yAccessor={(d) => horizontal ? String(d[xColumn]) : Number(d[yColumn])}
              colorAccessor={() => color}
            />
            <Tooltip
              snapTooltipToDatumX={!horizontal}
              snapTooltipToDatumY={horizontal}
              renderTooltip={() => null /* TODO: { xColumn }: {value} formatter */}
            />
          </XYChart>
        )}
      </ParentSize>
    </div>
  );
}
