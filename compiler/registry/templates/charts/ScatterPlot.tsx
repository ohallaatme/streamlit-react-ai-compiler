// compiler/registry/templates/charts/ScatterPlot.tsx
// Template for: st.scatter_chart
// Skill: skill-charts-scatter
// FSD Layer: widgets
// React Target: @visx/xychart GlyphSeries

import { XYChart, GlyphSeries, Axis, Grid, Tooltip } from '@visx/xychart';
import { ParentSize } from '@visx/responsive';
import { LegendOrdinal } from '@visx/legend';
import { scaleLinear, scaleOrdinal } from '@visx/scale';
import { GlyphCircle } from '@visx/glyph';
import { useCrossFilter } from '@/features/cross-filter/useCrossFilter';
import { useMemo } from 'react';

// TODO: Replace with the generated row type for the page's LCAG micro-cube
type DataRow = Record<string, unknown>;

interface ScatterPlotProps {
  data: DataRow[];
  xColumn: string;       // numeric column — x axis (scaleLinear)
  yColumn: string;       // numeric column — y axis (scaleLinear)
  sizeColumn?: string;   // optional numeric — maps to glyph radius via scaleLinear [4, 20]
  colorColumn?: string;  // optional categorical — one GlyphSeries per group
  height?: number;
}

export function ScatterPlot({
  data,
  xColumn,
  yColumn,
  sizeColumn,
  colorColumn,
  height = 400,
}: ScatterPlotProps) {
  // TODO: Replace with actual micro-cube key from build-plan props.data
  // const { data } = useCrossFilter<DataRow>('lcag.__replace_with_cube_key__');

  // TODO: 1. Size scale — maps sizeColumn domain to glyph radius range [4, 20]
  const sizeScale = useMemo(() => {
    if (!sizeColumn) return () => 8;
    const values = data.map((d) => Number(d[sizeColumn]));
    const minVal = Math.min(...values);
    const maxVal = Math.max(...values);
    return scaleLinear({ domain: [minVal, maxVal], range: [4, 20] });
  }, [data, sizeColumn]);

  // TODO: 2. Color grouping — split data into one series per unique colorColumn value
  const groupedData = useMemo(() => {
    if (!colorColumn) return { __all__: data };
    const groups = new Map<string, DataRow[]>();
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

  return (
    <div className="w-full flex flex-col gap-2">
      <ParentSize>
        {({ width }) => (
          <XYChart
            width={width}
            height={height}
            // TODO: 3. Both axes scaleLinear — do not change for scatter charts
            xScale={{ type: 'linear' }}
            yScale={{ type: 'linear' }}
          >
            <Grid numTicks={4} />
            <Axis orientation="bottom" label={xColumn} />
            <Axis orientation="left" label={yColumn} />

            {/* TODO: 4. One GlyphSeries per color group (or __all__ when no color) */}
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
                    // TODO: 5. sizeColumn → radius via sizeScale; squared because GlyphCircle accepts area
                    size={sizeColumn ? sizeScale(Number(datum[sizeColumn])) ** 2 : 64}
                    fill={colorScale(key)}
                    fillOpacity={0.75}
                    stroke={colorScale(key)}
                    strokeWidth={1}
                  />
                )}
              />
            ))}

            {/* TODO: 6. Tooltip — show x, y, optional size and color values */}
            <Tooltip
              renderTooltip={({ tooltipData }) => {
                const datum = tooltipData?.nearestDatum?.datum as DataRow | undefined;
                if (!datum) return null;
                return (
                  <div className="text-xs space-y-0.5 p-1">
                    <div>
                      <span className="font-medium">{xColumn}:</span>{' '}
                      {Number(datum[xColumn]).toLocaleString()}
                    </div>
                    <div>
                      <span className="font-medium">{yColumn}:</span>{' '}
                      {Number(datum[yColumn]).toLocaleString()}
                    </div>
                    {sizeColumn && (
                      <div>
                        <span className="font-medium">{sizeColumn}:</span>{' '}
                        {Number(datum[sizeColumn]).toLocaleString()}
                      </div>
                    )}
                    {colorColumn && (
                      <div>
                        <span className="font-medium">{colorColumn}:</span>{' '}
                        {String(datum[colorColumn])}
                      </div>
                    )}
                  </div>
                );
              }}
            />
          </XYChart>
        )}
      </ParentSize>

      {/* TODO: 7. Legend — render only when colorColumn is set */}
      {colorColumn && (
        <LegendOrdinal
          scale={colorScale}
          direction="row"
          className="text-xs flex-wrap gap-y-1"
        />
      )}
    </div>
  );
}
