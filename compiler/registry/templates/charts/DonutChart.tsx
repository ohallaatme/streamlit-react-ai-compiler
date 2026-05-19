// compiler/registry/templates/charts/DonutChart.tsx
// Template for: Radial donut variant (ChartIntent.type = 'donut')
// Skill: skill-charts-radial
// Routed from: skill-charts-spec (not a direct st.* element)
// FSD Layer: widgets
// React Target: @visx/shape Pie + Arc, @visx/group Group

import { Pie } from '@visx/shape';
import { Group } from '@visx/group';
import { scaleOrdinal } from '@visx/scale';
import { ParentSize } from '@visx/responsive';
import { useMemo } from 'react';

// TODO: Replace with the generated row type for the page's LCAG micro-cube
type DataRow = Record<string, unknown>;

interface DonutChartProps {
  data: DataRow[];
  labelField: string;      // categorical column — slice labels (ChartIntent.xField)
  valueField: string;      // numeric column — slice sizes  (ChartIntent.yField)
  height?: number;
  showCenterLabel?: boolean; // render total or a custom string in the center hole
  centerLabel?: string;
  showPercentLabels?: boolean;
}

export function DonutChart({
  data,
  labelField,
  valueField,
  height = 400,
  showCenterLabel = false,
  centerLabel,
  showPercentLabels = true,
}: DonutChartProps) {
  // TODO: Replace with actual micro-cube key from build-plan props.data
  // const { data } = useCrossFilter<DataRow>('lcag.__replace_with_cube_key__');

  // TODO: 1. Normalize data into { label, value } shape for @visx/shape Pie
  const pieData = useMemo(
    () =>
      data.map((d) => ({
        label: String(d[labelField]),
        value: Number(d[valueField]),
      })),
    [data, labelField, valueField]
  );

  const total = useMemo(() => pieData.reduce((s, d) => s + d.value, 0), [pieData]);

  // TODO: 2. Ordinal color scale — extend range if > 8 groups expected
  const colorScale = scaleOrdinal({
    domain: pieData.map((d) => d.label),
    range: ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#14b8a6', '#f97316'],
  });

  return (
    <div className="w-full flex flex-col items-center gap-4">
      <ParentSize>
        {({ width }) => {
          const margin = 24;
          const size = Math.min(width, height);
          const outerRadius = size / 2 - margin;
          // TODO: 3. innerRadius = outerRadius * 0.6 creates the donut hole
          //          For sunburst use outerRadius * 0.3 (narrower hole)
          const innerRadius = outerRadius * 0.6;

          const formattedTotal = total.toLocaleString();

          return (
            <svg width={size} height={size}>
              <Group top={size / 2} left={size / 2}>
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
                      const pct = ((arc.data.value / total) * 100).toFixed(1);

                      return (
                        <g key={arc.data.label}>
                          <path
                            d={pie.path(arc) ?? ''}
                            fill={colorScale(arc.data.label)}
                            stroke="white"
                            strokeWidth={2}
                          />
                          {/* TODO: 4. Hide labels on narrow slices (angle < ~14°) */}
                          {showPercentLabels && sliceAngle > 0.25 && (
                            <text
                              x={centroidX}
                              y={centroidY}
                              textAnchor="middle"
                              dominantBaseline="middle"
                              className="text-[11px] fill-white font-medium pointer-events-none select-none"
                            >
                              {pct}%
                            </text>
                          )}
                        </g>
                      );
                    })
                  }
                </Pie>

                {/* TODO: 5. Center label — renders inside the donut hole */}
                {showCenterLabel && (
                  <>
                    <text
                      textAnchor="middle"
                      dominantBaseline="middle"
                      y={-10}
                      className="text-lg font-bold fill-slate-800 pointer-events-none select-none"
                    >
                      {centerLabel ?? formattedTotal}
                    </text>
                    {!centerLabel && (
                      <text
                        textAnchor="middle"
                        dominantBaseline="middle"
                        y={10}
                        className="text-[10px] fill-slate-500 pointer-events-none select-none"
                      >
                        Total
                      </text>
                    )}
                  </>
                )}
              </Group>
            </svg>
          );
        }}
      </ParentSize>

      {/* TODO: 6. Custom HTML legend — Visx has no built-in radial legend */}
      <div className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs">
        {pieData.map((d) => (
          <div key={d.label} className="flex items-center gap-1.5">
            <span
              className="inline-block w-3 h-3 rounded-sm flex-shrink-0"
              style={{ background: colorScale(d.label) }}
            />
            <span className="text-slate-700">{d.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
