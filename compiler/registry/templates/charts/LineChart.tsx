// compiler/registry/templates/charts/LineChart.tsx
// Template for: st.line_chart
// Skill: skill-charts-xy
// FSD Layer: widgets
// React Target: @visx/xychart LineSeries

import { useMemo } from 'react';
import { XYChart, LineSeries, Axis, Grid, Tooltip } from '@visx/xychart';
import { ParentSize } from '@visx/responsive';
import { LegendOrdinal } from '@visx/legend';
import { scaleOrdinal } from '@visx/scale';

export interface LineChartProps {
  /** Rows from the page LCAG micro-cube (post cross-filter). */
  data: Record<string, unknown>[];
  /** Column name for the x-axis. */
  xColumn: string;
  /** One or more numeric columns for the y-axis. */
  yColumns: string[];
  /** Optional group key for multi-series rendering. */
  colorColumn?: string;
  /** Selected from Snowflake MCP column type: DATE/TIMESTAMP→time, NUMBER→linear, VARCHAR→band. */
  xScaleType: 'time' | 'linear' | 'band';
  /** Chart height in px; width is always responsive via ParentSize. */
  height?: number;
  /** Preserved from Streamlit API; behavior is always responsive via ParentSize. */
  useContainerWidth?: boolean;
}

const DEFAULT_PALETTE = [
  '#3b82f6', '#10b981', '#f59e0b', '#ef4444',
  '#8b5cf6', '#ec4899', '#14b8a6', '#f97316',
];

export function LineChart({
  data,
  xColumn,
  yColumns,
  colorColumn,
  xScaleType,
  height = 400,
}: LineChartProps) {
  // TODO: implement from skill-charts-xy.md
  // 1. If colorColumn present: group data by colorColumn → Map<string, DataPoint[]>.
  //    Otherwise: emit one series per entry in yColumns (wide-format pivot is implicit).
  // 2. Build scaleOrdinal color scale over the resolved seriesKeys.
  // 3. Render one LineSeries per group/column with matching xAccessor / yAccessor.
  // 4. xScale: { type: xScaleType } — informed by Snowflake MCP column type.
  // 5. yScale: { type: 'linear' } always (Streamlit line_chart only accepts numeric y).
  // 6. Wrap in ParentSize for responsive width; height stays fixed.
  // 7. Render <LegendOrdinal> below chart whenever seriesKeys.length > 1.
  const { groupedData, seriesKeys } = useMemo(() => {
    // TODO: pivot/group long-format data when colorColumn is set
    if (!colorColumn) {
      return { groupedData: { [yColumns[0]]: data }, seriesKeys: yColumns };
    }
    const groups = new Map<string, Record<string, unknown>[]>();
    for (const row of data) {
      const key = String(row[colorColumn]);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(row);
    }
    return { groupedData: Object.fromEntries(groups), seriesKeys: Array.from(groups.keys()) };
  }, [data, colorColumn, yColumns]);

  const colorScale = useMemo(
    () => scaleOrdinal({ domain: seriesKeys, range: DEFAULT_PALETTE }),
    [seriesKeys],
  );

  return (
    <div className="w-full" style={{ height }}>
      <ParentSize>
        {({ width, height: h }) => (
          <XYChart
            width={width}
            height={h}
            xScale={{ type: xScaleType }}
            yScale={{ type: 'linear' }}
          >
            <Grid columns={false} numTicks={4} />
            <Axis orientation="bottom" />
            <Axis orientation="left" />
            {/* TODO: render <LineSeries /> per seriesKey using groupedData[key] */}
            {/* xAccessor: xScaleType === 'time' ? (d) => new Date(d[xColumn]) : (d) => d[xColumn] */}
            {/* yAccessor: (d) => Number(d[colorColumn ? yColumns[0] : key]) */}
            <Tooltip
              snapTooltipToDatumX
              snapTooltipToDatumY
              showSeriesGlyphs
              renderTooltip={() => null /* TODO: typed datum formatter */}
            />
          </XYChart>
        )}
      </ParentSize>
      {seriesKeys.length > 1 && (
        <LegendOrdinal scale={colorScale} direction="row" className="mt-2 text-xs" />
      )}
    </div>
  );
}
