// compiler/registry/templates/charts/AreaChart.tsx
// Template for: st.area_chart
// Skill: skill-charts-xy
// FSD Layer: widgets
// React Target: @visx/xychart AreaSeries / AreaStack

import { useMemo } from 'react';
import { XYChart, AreaSeries, AreaStack, Axis, Grid, Tooltip } from '@visx/xychart';
import { ParentSize } from '@visx/responsive';
import { LegendOrdinal } from '@visx/legend';
import { scaleOrdinal } from '@visx/scale';

export interface AreaChartProps {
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
  /** When true OR when multiple yColumns are present, render via AreaStack. */
  stack?: boolean | 'normalize';
  /** Chart height in px; width is always responsive via ParentSize. */
  height?: number;
  /** Preserved from Streamlit API; behavior is always responsive via ParentSize. */
  useContainerWidth?: boolean;
}

const DEFAULT_PALETTE = [
  '#3b82f6', '#10b981', '#f59e0b', '#ef4444',
  '#8b5cf6', '#ec4899', '#14b8a6', '#f97316',
];

export function AreaChart({
  data,
  xColumn,
  yColumns,
  colorColumn,
  xScaleType,
  stack = false,
  height = 400,
}: AreaChartProps) {
  // TODO: implement from skill-charts-xy.md
  // 1. Resolve seriesKeys:
  //    - colorColumn set    → unique values of colorColumn in data
  //    - colorColumn unset  → yColumns (wide format)
  // 2. Pivot long → wide when colorColumn is set (same logic as skill-charts-bar §4).
  // 3. Choose layout:
  //    - stack === 'normalize' → <AreaStack offset="expand">
  //    - stack === true OR seriesKeys.length > 1 (with intent to stack) → <AreaStack>
  //    - otherwise (overlay or single series) → flat <AreaSeries> per seriesKey
  // 4. xScale: { type: xScaleType }; yScale: { type: 'linear' } always.
  // 5. Wrap in ParentSize. Render LegendOrdinal when seriesKeys.length > 1.
  const seriesKeys = useMemo(() => {
    if (colorColumn) {
      return Array.from(new Set(data.map((r) => String(r[colorColumn]))));
    }
    return yColumns;
  }, [data, colorColumn, yColumns]);

  const colorScale = useMemo(
    () => scaleOrdinal({ domain: seriesKeys, range: DEFAULT_PALETTE }),
    [seriesKeys],
  );

  const stackOffset = stack === 'normalize' ? 'expand' : 'none';
  const useStack = stack === true || stack === 'normalize';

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
            {useStack ? (
              <AreaStack offset={stackOffset}>
                {/* TODO: render <AreaSeries /> per seriesKey inside stack */}
              </AreaStack>
            ) : (
              <>
                {/* TODO: render flat <AreaSeries /> per seriesKey (overlay mode) */}
                {/* fillOpacity ~0.4 for overlay, ~0.85 for single series */}
              </>
            )}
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
